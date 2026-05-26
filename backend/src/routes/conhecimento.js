const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const { classificarProdutoRico, reClassificarProduto } = require('../utils/classifier_v2');

// ── GET /api/conhecimento/nr/:codigo ─────────────────────────
// Retorna o contexto completo de uma NR: contexto, palavras-chave,
// famílias, riscos, segmentos, aplicações e argumentos
router.get('/nr/:codigo', auth(), async (req, res) => {
  try {
    const { codigo } = req.params;

    const [norma, conhecimento, palavrasChave, familias, riscos,
           segmentos, aplicacoes, argumentos, relacoes] = await Promise.all([
      query('SELECT * FROM normas_nr WHERE codigo = $1', [codigo]),
      query('SELECT * FROM nr_conhecimento WHERE codigo = $1', [codigo]),
      query(`
        SELECT palavra, peso, tipo, contexto
        FROM nr_palavras_chave nk
        JOIN normas_nr n ON n.id = nk.norma_id AND n.codigo = $1
        ORDER BY peso DESC LIMIT 50
      `, [codigo]),
      query(`
        SELECT f.codigo, f.nome, f.cor_hex, f.icone, nf.forca
        FROM nr_familias nf
        JOIN normas_nr n ON n.id = nf.norma_id AND n.codigo = $1
        JOIN familias_risco f ON f.id = nf.familia_id
        ORDER BY nf.forca DESC
      `, [codigo]),
      query(`
        SELECT r.codigo, r.nome, r.tipo, nrm.descricao_mitigacao
        FROM nr_riscos_mitigados nrm
        JOIN normas_nr n ON n.id = nrm.norma_id AND n.codigo = $1
        JOIN riscos r ON r.id = nrm.risco_id
      `, [codigo]),
      query(`
        SELECT s.codigo, s.nome, nsa.relevancia
        FROM nr_segmentos_aplicacao nsa
        JOIN normas_nr n ON n.id = nsa.norma_id AND n.codigo = $1
        JOIN segmentos s ON s.id = nsa.segmento_id
        ORDER BY nsa.relevancia DESC
      `, [codigo]),
      query(`
        SELECT titulo, descricao, exemplo_produto, exemplo_atividade, ordem
        FROM nr_aplicacoes na
        JOIN normas_nr n ON n.id = na.norma_id AND n.codigo = $1
        ORDER BY na.ordem
      `, [codigo]),
      query(`
        SELECT na.argumento, na.tipo, f.nome AS familia_nome, s.nome AS segmento_nome
        FROM nr_argumentos na
        JOIN normas_nr n ON n.id = na.norma_id AND n.codigo = $1
        LEFT JOIN familias_risco f ON f.id = na.familia_id
        LEFT JOIN segmentos s ON s.id = na.segmento_id
        ORDER BY na.ordem
      `, [codigo]),
      query(`
        SELECT nr2.codigo AS nr_relacionada, nr.tipo_relacao, nr.descricao
        FROM nr_relacoes nr
        JOIN normas_nr n1 ON n1.id = nr.norma_origem_id AND n1.codigo = $1
        JOIN normas_nr nr2 ON nr2.id = nr.norma_destino_id
        UNION
        SELECT nr1.codigo, r.tipo_relacao, r.descricao
        FROM nr_relacoes r
        JOIN normas_nr nr2 ON nr2.id = r.norma_destino_id AND nr2.codigo = $1
        JOIN normas_nr nr1 ON nr1.id = r.norma_origem_id
      `, [codigo])
    ]);

    if (!norma.rows.length) return res.status(404).json({ error: 'NR não encontrada' });

    res.json({
      norma: norma.rows[0],
      conhecimento: conhecimento.rows[0] || null,
      palavras_chave: palavrasChave.rows,
      familias: familias.rows,
      riscos: riscos.rows,
      segmentos: segmentos.rows,
      aplicacoes: aplicacoes.rows,
      argumentos: argumentos.rows,
      relacoes: relacoes.rows
    });
  } catch (err) {
    console.error('Erro conhecimento NR:', err);
    res.status(500).json({ error: 'Erro ao buscar conhecimento da NR' });
  }
});

// ── GET /api/conhecimento/nr ─────────────────────────────────
// Lista resumida de todas as NRs com metadata
router.get('/nr', auth(), async (req, res) => {
  try {
    const result = await query(`
      SELECT
        n.id, n.codigo, n.nome,
        c.titulo_curto, c.grau_criticidade, c.epi_obrigatorio, c.ca_obrigatorio, c.revogada,
        COUNT(DISTINCT p.id) AS total_produtos,
        COUNT(DISTINCT nf.familia_id) AS total_familias,
        COUNT(DISTINCT nsa.segmento_id) AS total_segmentos
      FROM normas_nr n
      LEFT JOIN nr_conhecimento c ON c.norma_id = n.id
      LEFT JOIN nr_familias nf ON nf.norma_id = n.id
      LEFT JOIN nr_segmentos_aplicacao nsa ON nsa.norma_id = n.id
      LEFT JOIN produtos_nr pn ON pn.norma_id = n.id
      LEFT JOIN produtos p ON p.id = pn.produto_id AND p.ativo = true
      WHERE COALESCE(c.revogada, false) = false
      GROUP BY n.id, n.codigo, n.nome, c.titulo_curto, c.grau_criticidade,
               c.epi_obrigatorio, c.ca_obrigatorio, c.revogada
      ORDER BY n.codigo
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar NRs' });
  }
});

// ── POST /api/conhecimento/classificar ───────────────────────
// Classifica uma descrição de produto (preview, sem salvar)
router.post('/classificar', auth(), async (req, res) => {
  try {
    const { descricao, sku } = req.body;
    if (!descricao) return res.status(400).json({ error: 'Descrição obrigatória' });

    const resultado = await classificarProdutoRico(descricao, sku || '');
    res.json(resultado);
  } catch (err) {
    console.error('Erro classificar:', err);
    res.status(500).json({ error: 'Erro ao classificar produto' });
  }
});

// ── POST /api/conhecimento/reclassificar/:id ─────────────────
// Re-classifica um produto existente usando o classificador híbrido
router.post('/reclassificar/:id', auth(['admin', 'comercial']), async (req, res) => {
  try {
    const { id } = req.params;
    const resultado = await reClassificarProduto(parseInt(id));
    res.json({ ok: true, ...resultado });
  } catch (err) {
    console.error('Erro re-classificar:', err);
    res.status(500).json({ error: 'Erro ao re-classificar produto' });
  }
});

// ── POST /api/conhecimento/reclassificar-lote ────────────────
// Re-classifica um lote de produtos com baixa confiança
router.post('/reclassificar-lote', auth(['admin']), async (req, res) => {
  try {
    const { limite = 100, confianca_maxima = 50 } = req.body;

    const produtos = await query(`
      SELECT id FROM produtos
      WHERE confianca_classificacao < $1 AND ativo = true
      ORDER BY confianca_classificacao ASC
      LIMIT $2
    `, [confianca_maxima, Math.min(limite, 500)]);

    let ok = 0, erros = 0;
    for (const p of produtos.rows) {
      try {
        await reClassificarProduto(p.id);
        ok++;
      } catch { erros++; }
    }

    res.json({ total: produtos.rows.length, reclassificados: ok, erros });
  } catch (err) {
    res.status(500).json({ error: 'Erro no lote de re-classificação' });
  }
});

// ── GET /api/conhecimento/busca-semantica ────────────────────
// Busca produtos por contexto NR + risco + segmento
router.get('/busca-semantica', auth(), async (req, res) => {
  try {
    const { nr, risco, segmento, familia, page = 1, limit = 30 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let pi = 1;

    if (nr) {
      conditions.push(`EXISTS (SELECT 1 FROM produtos_nr pn JOIN normas_nr nn ON nn.id = pn.norma_id AND nn.codigo = $${pi++} WHERE pn.produto_id = p.id)`);
      params.push(nr);
    }
    if (risco) {
      conditions.push(`EXISTS (SELECT 1 FROM produtos_riscos pr JOIN riscos r ON r.id = pr.risco_id AND r.codigo = $${pi++} WHERE pr.produto_id = p.id)`);
      params.push(risco);
    }
    if (segmento) {
      conditions.push(`EXISTS (SELECT 1 FROM produtos_segmentos ps JOIN segmentos s ON s.id = ps.segmento_id AND s.codigo = $${pi++} WHERE ps.produto_id = p.id)`);
      params.push(segmento);
    }
    if (familia) {
      conditions.push(`fr.codigo = $${pi++}`);
      params.push(familia);
    }

    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') + ' AND p.ativo = true' : 'WHERE p.ativo = true';

    const [data, count] = await Promise.all([
      query(`
        SELECT p.id, p.sku, p.descricao, p.ca, p.ca_status, p.confianca_classificacao,
               fr.nome AS familia_risco, fr.cor_hex, nr.codigo AS nr_principal,
               p.aplicacao, p.argumento_comercial
        FROM produtos p
        LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
        LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
        ${where}
        ORDER BY p.confianca_classificacao DESC, p.sku
        LIMIT $${pi} OFFSET $${pi + 1}
      `, [...params, parseInt(limit), offset]),
      query(`SELECT COUNT(*) AS total FROM produtos p LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id ${where}`, params)
    ]);

    res.json({
      data: data.rows,
      pagination: {
        page: parseInt(page), limit: parseInt(limit),
        total: parseInt(count.rows[0].total),
        pages: Math.ceil(parseInt(count.rows[0].total) / parseInt(limit))
      }
    });
  } catch (err) {
    console.error('Erro busca semântica:', err);
    res.status(500).json({ error: 'Erro na busca semântica' });
  }
});

// ── GET /api/conhecimento/stats ──────────────────────────────
// Estatísticas do banco de conhecimento
router.get('/stats', auth(), async (req, res) => {
  try {
    const [nrs, palavras, familias, relacoes, aplicacoes, argumentos] = await Promise.all([
      query('SELECT COUNT(*) AS total FROM nr_conhecimento'),
      query('SELECT COUNT(*) AS total FROM nr_palavras_chave'),
      query('SELECT COUNT(*) AS total FROM nr_familias'),
      query('SELECT COUNT(*) AS total FROM nr_relacoes'),
      query('SELECT COUNT(*) AS total FROM nr_aplicacoes'),
      query('SELECT COUNT(*) AS total FROM nr_argumentos')
    ]);

    res.json({
      nrs_com_contexto: parseInt(nrs.rows[0].total),
      palavras_chave: parseInt(palavras.rows[0].total),
      vinculos_familia: parseInt(familias.rows[0].total),
      relacoes_nr: parseInt(relacoes.rows[0].total),
      aplicacoes_documentadas: parseInt(aplicacoes.rows[0].total),
      argumentos_comerciais: parseInt(argumentos.rows[0].total)
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar stats do conhecimento' });
  }
});

module.exports = router;
