const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const portfolio = require('../middleware/portfolio');
const ExcelJS = require('exceljs');

// ── Helper: cláusula de filtro de portfólio ───────────────────
function portfolioClause(portfolioId, tableAlias, paramIdx) {
  if (!portfolioId) return { sql: '', params: [], nextIdx: paramIdx };
  return {
    sql: `${tableAlias}.portfolio_id = $${paramIdx}`,
    params: [portfolioId],
    nextIdx: paramIdx + 1
  };
}

// ================================================
// GET /api/produtos
// ================================================
router.get('/', auth(), portfolio, async (req, res) => {
  try {
    const {
      page = 1, limit = 50, search = '',
      familia, nr, segmento, marca, ca_status, ativo, prod_venda, cod_linha,
      sort = 'sku', dir = 'asc'
    } = req.query;

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit)));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    const params = [];
    let idx = 1;

    // Filtro de portfólio — obrigatório
    const pClause = portfolioClause(req.portfolioId, 'p', idx);
    if (pClause.sql) { conditions.push(pClause.sql); params.push(...pClause.params); idx = pClause.nextIdx; }

    if (search && search.trim().length >= 2) {
      const s = search.trim();
      conditions.push(`(p.sku ILIKE $${idx} OR p.descricao ILIKE $${idx} OR p.palavras_chave ILIKE $${idx} OR p.ca = $${idx + 1})`);
      params.push(`%${s}%`, s);
      idx += 2;
    }
    if (familia)   { conditions.push(`p.familia_risco_id = $${idx++}`); params.push(parseInt(familia)); }
    if (nr)        { conditions.push(`EXISTS (SELECT 1 FROM produtos_nr pn WHERE pn.produto_id = p.id AND pn.norma_id = $${idx++})`); params.push(parseInt(nr)); }
    if (segmento)  { conditions.push(`p.segmento_id = $${idx++}`); params.push(parseInt(segmento)); }
    if (marca)     { conditions.push(`p.marca_id = $${idx++}`); params.push(parseInt(marca)); }
    if (ca_status) { conditions.push(`p.ca_status = $${idx++}`); params.push(ca_status); }
    if (ativo !== undefined && ativo !== '') { conditions.push(`p.ativo = $${idx++}`); params.push(ativo === 'true'); }
    if (prod_venda) { conditions.push(`p.prod_venda = $${idx++}`); params.push(prod_venda); }
    if (cod_linha)  { conditions.push(`p.cod_linha = $${idx++}`); params.push(cod_linha); }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sortMap = { sku: 'p.sku', descricao: 'p.descricao', ca_status: 'p.ca_status', validade_ca: 'p.validade_ca', familia: 'fr.nome', nr: 'nr.codigo' };
    const sortCol = sortMap[sort] || 'p.sku';
    const sortDir = dir === 'desc' ? 'DESC' : 'ASC';

    const [dataRes, countRes] = await Promise.all([
      query(`
        SELECT p.id, p.sku, p.descricao, p.tipo, p.ca, p.validade_ca, p.ca_status,
               p.ativo, p.prod_venda, p.cod_linha, p.confianca_classificacao,
               p.peso_liquido, p.qtd_embalagem, p.prazo_entrega,
               fr.nome AS familia_risco, fr.cor_hex AS familia_cor,
               nr.codigo AS nr_principal,
               s.nome AS segmento, m.codigo AS marca_codigo,
               pf.slug AS portfolio_slug, pf.nome AS portfolio_nome, pf.cor_tema AS portfolio_cor
        FROM produtos p
        LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
        LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
        LEFT JOIN segmentos s ON s.id = p.segmento_id
        LEFT JOIN marcas m ON m.id = p.marca_id
        LEFT JOIN portfolios pf ON pf.id = p.portfolio_id
        ${where}
        ORDER BY ${sortCol} ${sortDir}
        LIMIT $${idx} OFFSET $${idx + 1}
      `, [...params, limitNum, offset]),
      query(`
        SELECT COUNT(*) AS total FROM produtos p
        LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
        LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
        ${where}
      `, params)
    ]);

    res.json({
      data: dataRes.rows,
      pagination: { page: pageNum, limit: limitNum, total: parseInt(countRes.rows[0].total), pages: Math.ceil(parseInt(countRes.rows[0].total) / limitNum) }
    });
  } catch (err) {
    console.error('Erro listar produtos:', err);
    res.status(500).json({ error: 'Erro ao buscar produtos' });
  }
});

// ================================================
// GET /api/produtos/export
// ================================================
router.get('/export', auth(), portfolio, async (req, res) => {
  try {
    const { search, familia, nr, ca_status } = req.query;
    const conditions = [];
    const params = [];
    let idx = 1;

    const pClause = portfolioClause(req.portfolioId, 'p', idx);
    if (pClause.sql) { conditions.push(pClause.sql); params.push(...pClause.params); idx = pClause.nextIdx; }

    if (search && search.trim().length >= 2) { conditions.push(`(p.sku ILIKE $${idx} OR p.descricao ILIKE $${idx})`); params.push(`%${search.trim()}%`); idx++; }
    if (familia)   { conditions.push(`p.familia_risco_id = $${idx++}`); params.push(parseInt(familia)); }
    if (ca_status) { conditions.push(`p.ca_status = $${idx++}`); params.push(ca_status); }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await query(`
      SELECT p.sku, p.descricao, p.tipo, p.ca, p.validade_ca, p.ca_status,
             p.ativo, p.prod_venda, p.cod_linha, p.observacao,
             fr.nome AS familia_risco, nr.codigo AS nr_principal,
             s.nome AS segmento, m.codigo AS marca,
             pf.nome AS portfolio
      FROM produtos p
      LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
      LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
      LEFT JOIN segmentos s ON s.id = p.segmento_id
      LEFT JOIN marcas m ON m.id = p.marca_id
      LEFT JOIN portfolios pf ON pf.id = p.portfolio_id
      ${where}
      ORDER BY pf.slug, p.sku
      LIMIT 50000
    `, params);

    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('Produtos EPI');
    ws.columns = [
      { header: 'Portfólio', key: 'portfolio', width: 20 },
      { header: 'SKU', key: 'sku', width: 20 },
      { header: 'Descrição', key: 'descricao', width: 50 },
      { header: 'Tipo', key: 'tipo', width: 8 },
      { header: 'CA', key: 'ca', width: 15 },
      { header: 'Validade CA', key: 'validade_ca', width: 15 },
      { header: 'Status CA', key: 'ca_status', width: 15 },
      { header: 'Família de Risco', key: 'familia_risco', width: 25 },
      { header: 'NR Principal', key: 'nr_principal', width: 12 },
      { header: 'Segmento', key: 'segmento', width: 25 },
      { header: 'Marca', key: 'marca', width: 12 },
      { header: 'Cod. Linha', key: 'cod_linha', width: 12 },
      { header: 'Prod. Venda', key: 'prod_venda', width: 12 },
      { header: 'Ativo', key: 'ativo', width: 8 },
    ];
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    ws.getRow(1).alignment = { horizontal: 'center' };

    const statusColors = { valido: 'FF22C55E', vencendo: 'FFF97316', vencido: 'FFEF4444', sem_ca: 'FF6B7280' };
    result.rows.forEach((row, idx) => {
      const r = ws.addRow({ ...row, ativo: row.ativo ? 'Sim' : 'Não', validade_ca: row.validade_ca ? new Date(row.validade_ca).toLocaleDateString('pt-BR') : '' });
      if (row.ca_status) {
        const cell = r.getCell('ca_status');
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusColors[row.ca_status] || 'FF6B7280' } };
        cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      }
      if (idx % 2 === 0) r.eachCell(c => { if (!c.fill || c.fill.fgColor?.argb === 'FFFFFFFF') c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }; });
    });

    const portfolioLabel = req.portfolioSlug === 'all' ? 'todos' : req.portfolioSlug;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=produtos_${portfolioLabel}_${Date.now()}.xlsx`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Erro exportar:', err);
    res.status(500).json({ error: 'Erro ao exportar produtos' });
  }
});

// ================================================
// GET /api/produtos/options/filters
// ================================================
router.get('/options/filters', auth(), portfolio, async (req, res) => {
  try {
    const pFilter = req.portfolioId ? `AND p.portfolio_id = ${req.portfolioId}` : '';
    const [familias, nrs, segmentos, marcas] = await Promise.all([
      query(`SELECT DISTINCT fr.id, fr.codigo, fr.nome, fr.cor_hex FROM familias_risco fr JOIN produtos p ON p.familia_risco_id = fr.id WHERE 1=1 ${pFilter} ORDER BY fr.nome`),
      query(`SELECT DISTINCT nr.id, nr.codigo, nr.nome FROM normas_nr nr JOIN produtos_nr pn ON pn.norma_id = nr.id JOIN produtos p ON p.id = pn.produto_id WHERE 1=1 ${pFilter} ORDER BY nr.codigo`),
      query(`SELECT DISTINCT s.id, s.codigo, s.nome FROM segmentos s JOIN produtos p ON p.segmento_id = s.id WHERE 1=1 ${pFilter} ORDER BY s.nome`),
      query(`SELECT DISTINCT m.id, m.codigo FROM marcas m JOIN produtos p ON p.marca_id = m.id WHERE 1=1 ${pFilter} AND m.codigo IS NOT NULL ORDER BY m.codigo LIMIT 500`),
    ]);
    res.json({
      familias: familias.rows, nrs: nrs.rows, segmentos: segmentos.rows, marcas: marcas.rows,
      ca_status: [
        { value: 'valido', label: 'Válido' }, { value: 'vencendo', label: 'Vencendo (< 90 dias)' },
        { value: 'vencido', label: 'Vencido' }, { value: 'sem_ca', label: 'Sem CA' }
      ]
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar filtros' });
  }
});

// ================================================
// GET /api/produtos/:id
// ================================================
router.get('/:id', auth(), portfolio, async (req, res) => {
  try {
    const idNum = parseInt(req.params.id);
    if (isNaN(idNum)) return res.status(400).json({ error: 'ID inválido' });

    const prodRes = await query(`
      SELECT p.*,
        fr.nome AS familia_risco_nome, fr.cor_hex AS familia_cor, fr.icone AS familia_icone,
        r.nome AS risco_nome,
        nr.codigo AS nr_principal_codigo, nr.nome AS nr_principal_nome,
        s.nome AS segmento_nome, m.codigo AS marca_codigo,
        pf.slug AS portfolio_slug, pf.nome AS portfolio_nome, pf.cor_tema AS portfolio_cor
      FROM produtos p
      LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
      LEFT JOIN riscos r ON r.id = p.risco_principal_id
      LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
      LEFT JOIN segmentos s ON s.id = p.segmento_id
      LEFT JOIN marcas m ON m.id = p.marca_id
      LEFT JOIN portfolios pf ON pf.id = p.portfolio_id
      WHERE p.id = $1
        ${req.portfolioId ? 'AND p.portfolio_id = $2' : ''}
    `, req.portfolioId ? [idNum, req.portfolioId] : [idNum]);

    if (prodRes.rows.length === 0) return res.status(404).json({ error: 'Produto não encontrado' });
    const produto = prodRes.rows[0];

    const [nrsRes, riscosRes, segmentosRes, similares] = await Promise.all([
      query(`SELECT nr.codigo, nr.nome, pn.is_principal FROM produtos_nr pn JOIN normas_nr nr ON nr.id = pn.norma_id WHERE pn.produto_id = $1 ORDER BY pn.is_principal DESC`, [idNum]),
      query(`SELECT r.codigo, r.nome, r.tipo, pr.is_principal FROM produtos_riscos pr JOIN riscos r ON r.id = pr.risco_id WHERE pr.produto_id = $1 ORDER BY pr.is_principal DESC`, [idNum]),
      query(`SELECT s.codigo, s.nome FROM produtos_segmentos ps JOIN segmentos s ON s.id = ps.segmento_id WHERE ps.produto_id = $1`, [idNum]),
      query(`SELECT id, sku, descricao, ca, ca_status FROM produtos WHERE familia_risco_id = $1 AND id != $2 AND ativo = true AND portfolio_id = $3 ORDER BY RANDOM() LIMIT 6`, [produto.familia_risco_id, idNum, produto.portfolio_id])
    ]);

    res.json({ ...produto, nrs: nrsRes.rows, riscos: riscosRes.rows, segmentos: segmentosRes.rows, similares: similares.rows });
  } catch (err) {
    console.error('Erro buscar produto:', err);
    res.status(500).json({ error: 'Erro ao buscar produto' });
  }
});

module.exports = router;
