const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const ExcelJS = require('exceljs');

const requireAdmin = auth([], ['analyst_admin']);

async function getPortfolios() {
  const r = await query('SELECT id, slug, nome, cor_tema FROM portfolios WHERE ativo = true ORDER BY id');
  return r.rows;
}

// ── Score de Maturidade ────────────────────────────────────────────────────────
async function calcularScorePortfolio(portfolioId) {
  const [totais, nrCov, marcas, cats, seg] = await Promise.all([
    query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ca IS NOT NULL AND ca != 'N/A' AND ca_status != 'vencido') AS com_ca_valido,
        COUNT(*) FILTER (WHERE ca IS NULL OR ca = 'N/A') AS sem_ca
      FROM produtos WHERE portfolio_id = $1 AND ativo = true
    `, [portfolioId]),
    query(`
      SELECT COUNT(DISTINCT pn.norma_id) AS cnt
      FROM produtos_nr pn JOIN produtos p ON p.id = pn.produto_id
      WHERE p.portfolio_id = $1 AND p.ativo = true
    `, [portfolioId]),
    query(`SELECT COUNT(DISTINCT marca_id) AS cnt FROM produtos WHERE portfolio_id = $1 AND ativo = true AND marca_id IS NOT NULL`, [portfolioId]),
    query(`SELECT COUNT(DISTINCT familia_risco_id) AS cnt FROM produtos WHERE portfolio_id = $1 AND ativo = true AND familia_risco_id IS NOT NULL`, [portfolioId]),
    query(`
      SELECT COUNT(DISTINCT ps.segmento_id) AS cnt
      FROM produtos_segmentos ps JOIN produtos p ON p.id = ps.produto_id
      WHERE p.portfolio_id = $1 AND p.ativo = true
    `, [portfolioId]),
  ]);

  const total     = parseInt(totais.rows[0].total)      || 0;
  const comCa     = parseInt(totais.rows[0].com_ca_valido) || 0;
  const semCa     = parseInt(totais.rows[0].sem_ca)     || 0;
  const nrCount   = parseInt(nrCov.rows[0].cnt)         || 0;
  const mCount    = parseInt(marcas.rows[0].cnt)        || 0;
  const catCount  = parseInt(cats.rows[0].cnt)          || 0;
  const segCount  = parseInt(seg.rows[0].cnt)           || 0;

  const sNR   = Math.round(Math.min(nrCount  / 15  * 25, 25));
  const sProd = Math.round(Math.min(total    / 3000 * 20, 20));
  const sCA   = total > 0 ? Math.round((comCa / total) * 15) : 0;
  const sMarca= Math.round(Math.min(mCount   / 25  * 15, 15));
  const sCat  = Math.round(Math.min(catCount / 13  * 15, 15));
  const sReg  = total > 0 ? Math.round(Math.max(0, (1 - semCa / total) * 10)) : 0;

  return {
    score_total: Math.min(sNR + sProd + sCA + sMarca + sCat + sReg, 100),
    score_cobertura_nr:         sNR,
    score_volume_produtos:      sProd,
    score_regularidade_ca:      sCA,
    score_diversidade_marcas:   sMarca,
    score_cobertura_categorias: sCat,
    score_saude_regulatoria:    sReg,
    meta: { total, com_ca: comCa, sem_ca: semCa, nr_count: nrCount, marca_count: mCount, cat_count: catCount, seg_count: segCount }
  };
}

// ── Overview Executivo ─────────────────────────────────────────────────────────
router.get('/overview', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const scores = await Promise.all(portfolios.map(async pf => ({
      portfolio: pf,
      score: await calcularScorePortfolio(pf.id)
    })));

    // Cobertura por NR (top NRs)
    const nrCovRows = await query(`
      SELECT nr.codigo, nr.nome,
        p.portfolio_id,
        COUNT(DISTINCT p.id) AS total
      FROM produtos p
      JOIN produtos_nr pn ON pn.produto_id = p.id
      JOIN normas_nr nr ON nr.id = pn.norma_id
      WHERE p.ativo = true
      GROUP BY nr.codigo, nr.nome, p.portfolio_id
      ORDER BY nr.codigo
    `);

    // Pivot por portfolio
    const nrMap = new Map();
    for (const row of nrCovRows.rows) {
      if (!nrMap.has(row.codigo)) nrMap.set(row.codigo, { nr: row.codigo, nome: row.nome });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) nrMap.get(row.codigo)[pf.slug] = parseInt(row.total);
    }
    // Fill zeros
    for (const [, v] of nrMap) portfolios.forEach(pf => { if (!v[pf.slug]) v[pf.slug] = 0; });

    // Gaps: categorias com zero em algum portfólio
    const famRes = await query(`
      SELECT fr.codigo, fr.nome, fr.cor_hex, p.portfolio_id, COUNT(*) AS total
      FROM produtos p
      JOIN familias_risco fr ON fr.id = p.familia_risco_id
      WHERE p.ativo = true
      GROUP BY fr.codigo, fr.nome, fr.cor_hex, p.portfolio_id
    `);
    const famMap = new Map();
    for (const row of famRes.rows) {
      if (!famMap.has(row.codigo)) famMap.set(row.codigo, { codigo: row.codigo, nome: row.nome, cor: row.cor_hex });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) famMap.get(row.codigo)[pf.slug] = parseInt(row.total);
    }
    for (const [, v] of famMap) portfolios.forEach(pf => { if (!v[pf.slug]) v[pf.slug] = 0; });

    // Total de insights (gap count)
    const gapCount = Array.from(famMap.values()).filter(f => portfolios.some(pf => (f[pf.slug] || 0) === 0)).length;

    res.json({
      portfolios,
      scores,
      heatmap: Array.from(nrMap.values()),
      categorias: Array.from(famMap.values()),
      resumo: {
        total_nrs_analisadas: nrMap.size,
        total_categorias: famMap.size,
        gaps_detectados: gapCount,
      }
    });
  } catch (err) {
    console.error('Erro overview:', err);
    res.status(500).json({ error: 'Erro ao buscar overview' });
  }
});

// ── Score ──────────────────────────────────────────────────────────────────────
router.get('/score', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const data = await Promise.all(portfolios.map(async pf => ({
      portfolio: pf,
      ...await calcularScorePortfolio(pf.id)
    })));
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao calcular score' });
  }
});

// ── Heatmap NR ─────────────────────────────────────────────────────────────────
router.get('/heatmap', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();

    const rows = await query(`
      SELECT nr.id, nr.codigo, nr.nome,
        p.portfolio_id,
        COUNT(DISTINCT p.id) AS total,
        COUNT(DISTINCT p.marca_id) AS marcas
      FROM normas_nr nr
      LEFT JOIN produtos_nr pn ON pn.norma_id = nr.id
      LEFT JOIN produtos p ON p.id = pn.produto_id AND p.ativo = true
      GROUP BY nr.id, nr.codigo, nr.nome, p.portfolio_id
      ORDER BY nr.codigo
    `);

    const nrMap = new Map();
    for (const row of rows.rows) {
      if (!nrMap.has(row.id)) nrMap.set(row.id, { nr: row.codigo, nome: row.nome, portfolios: {} });
      if (row.portfolio_id) {
        const pf = portfolios.find(p => p.id === row.portfolio_id);
        if (pf) {
          const total = parseInt(row.total) || 0;
          nrMap.get(row.id).portfolios[pf.slug] = {
            total,
            marcas: parseInt(row.marcas) || 0,
            nivel: total === 0 ? 'inexistente' : total <= 10 ? 'fraco' : total <= 50 ? 'parcial' : 'forte'
          };
        }
      }
    }

    // Garante que todos portfolios aparecem em cada NR
    for (const [, v] of nrMap) {
      portfolios.forEach(pf => {
        if (!v.portfolios[pf.slug]) v.portfolios[pf.slug] = { total: 0, marcas: 0, nivel: 'inexistente' };
      });
    }

    // Filtra NRs que tem ao menos algum produto
    const result = Array.from(nrMap.values()).filter(r => portfolios.some(pf => (r.portfolios[pf.slug]?.total || 0) > 0));

    res.json({ portfolios, data: result });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar heatmap' });
  }
});

// ── Cobertura NR (detalhada) ───────────────────────────────────────────────────
router.get('/cobertura-nr', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();

    const rows = await query(`
      SELECT
        nr.id, nr.codigo, nr.nome,
        p.portfolio_id,
        COUNT(DISTINCT p.id) AS total_produtos,
        COUNT(DISTINCT p.marca_id) AS total_marcas,
        COUNT(DISTINCT p.familia_risco_id) AS total_categorias,
        COUNT(DISTINCT p.id) FILTER (WHERE p.ca_status = 'valido' OR (p.ca IS NOT NULL AND p.ca != 'N/A')) AS com_ca
      FROM normas_nr nr
      JOIN produtos_nr pn ON pn.norma_id = nr.id
      JOIN produtos p ON p.id = pn.produto_id AND p.ativo = true
      GROUP BY nr.id, nr.codigo, nr.nome, p.portfolio_id
      ORDER BY nr.codigo, p.portfolio_id
    `);

    const nrMap = new Map();
    for (const row of rows.rows) {
      if (!nrMap.has(row.id)) nrMap.set(row.id, { id: row.id, nr: row.codigo, nome: row.nome, portfolios: {} });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) {
        const total = parseInt(row.total_produtos) || 0;
        nrMap.get(row.id).portfolios[pf.slug] = {
          total,
          marcas: parseInt(row.total_marcas) || 0,
          categorias: parseInt(row.total_categorias) || 0,
          com_ca: parseInt(row.com_ca) || 0,
          nivel: total === 0 ? 'inexistente' : total <= 10 ? 'fraco' : total <= 50 ? 'parcial' : 'forte'
        };
      }
    }

    for (const [, v] of nrMap) {
      portfolios.forEach(pf => {
        if (!v.portfolios[pf.slug]) v.portfolios[pf.slug] = { total: 0, marcas: 0, categorias: 0, com_ca: 0, nivel: 'inexistente' };
      });
    }

    res.json({ portfolios, data: Array.from(nrMap.values()) });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar cobertura NR' });
  }
});

// ── Cobertura por Categoria ────────────────────────────────────────────────────
router.get('/cobertura-categoria', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();

    const rows = await query(`
      SELECT
        fr.id, fr.nome, fr.cor_hex, fr.icone,
        p.portfolio_id,
        COUNT(DISTINCT p.id) AS total,
        COUNT(DISTINCT p.marca_id) AS marcas,
        COUNT(DISTINCT p.nr_principal_id) AS nrs
      FROM familias_risco fr
      LEFT JOIN produtos p ON p.familia_risco_id = fr.id AND p.ativo = true
      GROUP BY fr.id, fr.nome, fr.cor_hex, fr.icone, p.portfolio_id
      ORDER BY fr.nome, p.portfolio_id
    `);

    const catMap = new Map();
    for (const row of rows.rows) {
      if (!catMap.has(row.id)) catMap.set(row.id, { id: row.id, nome: row.nome, cor: row.cor_hex, icone: row.icone, portfolios: {} });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) {
        catMap.get(row.id).portfolios[pf.slug] = {
          total: parseInt(row.total) || 0,
          marcas: parseInt(row.marcas) || 0,
          nrs: parseInt(row.nrs) || 0
        };
      }
    }
    for (const [, v] of catMap) {
      portfolios.forEach(pf => { if (!v.portfolios[pf.slug]) v.portfolios[pf.slug] = { total: 0, marcas: 0, nrs: 0 }; });
    }

    const data = Array.from(catMap.values()).filter(c => portfolios.some(pf => c.portfolios[pf.slug]?.total > 0));
    data.sort((a, b) => {
      const totA = portfolios.reduce((s, pf) => s + (a.portfolios[pf.slug]?.total || 0), 0);
      const totB = portfolios.reduce((s, pf) => s + (b.portfolios[pf.slug]?.total || 0), 0);
      return totB - totA;
    });

    res.json({ portfolios, data });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar cobertura de categoria' });
  }
});

// ── Calcular Equivalências SKU × SKU (async, por familia) ─────────────────────
router.post('/calcular-equivalencias', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    if (portfolios.length < 2) return res.status(400).json({ error: 'Precisa de ao menos 2 portfólios' });
    const [pf1, pf2] = portfolios;

    // Verifica se já há cálculo em andamento
    const running = await query(
      `SELECT id FROM insights_executivos WHERE titulo = 'CALCULO_EM_ANDAMENTO' AND gerado_em > NOW() - INTERVAL '10 minutes'`
    );
    if (running.rows.length > 0) return res.json({ status: 'ja_calculando', message: 'Cálculo já em andamento.' });

    // Marca início
    await query(`INSERT INTO insights_executivos (tipo, prioridade, titulo, descricao, ativo) VALUES ('sistema','baixa','CALCULO_EM_ANDAMENTO','Cálculo de equivalências iniciado', false)`);

    res.json({ status: 'iniciado', message: `Calculando equivalências entre ${pf1.nome} e ${pf2.nome}. Aguarde 1-3 minutos.` });

    setImmediate(async () => {
      try {
        // Limpa equivalências entre-portfolios anteriores
        await query(`DELETE FROM sku_equivalencias WHERE portfolio_a_id = $1 AND portfolio_b_id = $2`, [pf1.id, pf2.id]);

        const familias = await query(`
          SELECT DISTINCT p.familia_risco_id FROM produtos p WHERE p.ativo = true AND p.familia_risco_id IS NOT NULL
        `);

        for (const fam of familias.rows) {
          // Pula famílias muito grandes (> 3000 p2)
          const p2Count = await query(
            `SELECT COUNT(*) AS cnt FROM produtos WHERE portfolio_id = $1 AND ativo = true AND familia_risco_id = $2`,
            [pf2.id, fam.familia_risco_id]
          );
          if (parseInt(p2Count.rows[0].cnt) > 3000) {
            console.log(`Pulando familia ${fam.familia_risco_id} (${p2Count.rows[0].cnt} produtos em p2)`);
            continue;
          }

          // Score = descrição (0-70) + CA (0-30)
          // CA bonus: mesmo CA number = 30, ambos têm CA diferente = 5, senão 0
          await query(`
            INSERT INTO sku_equivalencias (produto_a_id, produto_b_id, portfolio_a_id, portfolio_b_id, score_equivalencia, score_descricao, score_nr, status)
            SELECT p1.id, p2.id, $1, $2,
              LEAST(100,
                ROUND(similarity(lower(p1.descricao), lower(p2.descricao)) * 70)::int +
                CASE
                  WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p1.ca = p2.ca THEN 30
                  WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A'
                   AND p2.ca IS NOT NULL AND p2.ca != '' AND p2.ca != 'N/A' THEN 5
                  ELSE 0
                END
              )::int,
              ROUND(similarity(lower(p1.descricao), lower(p2.descricao)) * 100)::int,
              CASE
                WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p1.ca = p2.ca THEN 30
                WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A'
                 AND p2.ca IS NOT NULL AND p2.ca != '' AND p2.ca != 'N/A' THEN 5
                ELSE 0
              END,
              CASE
                WHEN LEAST(100,
                  ROUND(similarity(lower(p1.descricao), lower(p2.descricao)) * 70)::int +
                  CASE WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p1.ca = p2.ca THEN 30
                       WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p2.ca IS NOT NULL AND p2.ca != '' AND p2.ca != 'N/A' THEN 5
                       ELSE 0 END
                ) >= 65 THEN 'equivalente'
                WHEN LEAST(100,
                  ROUND(similarity(lower(p1.descricao), lower(p2.descricao)) * 70)::int +
                  CASE WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p1.ca = p2.ca THEN 30
                       WHEN p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p2.ca IS NOT NULL AND p2.ca != '' AND p2.ca != 'N/A' THEN 5
                       ELSE 0 END
                ) >= 35 THEN 'similar'
                ELSE 'relacionado'
              END
            FROM (SELECT * FROM produtos WHERE portfolio_id = $1 AND ativo = true AND familia_risco_id = $3 LIMIT 200) p1
            JOIN produtos p2 ON p2.portfolio_id = $2 AND p2.ativo = true AND p2.familia_risco_id = $3
            WHERE similarity(lower(p1.descricao), lower(p2.descricao)) > 0.15
               OR (p1.ca IS NOT NULL AND p1.ca != '' AND p1.ca != 'N/A' AND p1.ca = p2.ca)
            ON CONFLICT (produto_a_id, produto_b_id) DO UPDATE
              SET score_equivalencia = EXCLUDED.score_equivalencia,
                  score_descricao = EXCLUDED.score_descricao,
                  score_nr = EXCLUDED.score_nr,
                  status = EXCLUDED.status,
                  calculado_em = NOW()
          `, [pf1.id, pf2.id, fam.familia_risco_id]).catch(e => console.warn('Familia err:', e.message));
        }

        await query(`DELETE FROM insights_executivos WHERE titulo = 'CALCULO_EM_ANDAMENTO'`);
        console.log('✅ Equivalências calculadas com sucesso');
      } catch (e) {
        console.error('Erro ao calcular equiv:', e.message);
        await query(`DELETE FROM insights_executivos WHERE titulo = 'CALCULO_EM_ANDAMENTO'`).catch(() => {});
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao iniciar cálculo' });
  }
});

// ── Status do cálculo ──────────────────────────────────────────────────────────
router.get('/sku-sku/status', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const [pf1, pf2] = portfolios;
    const running = await query(
      `SELECT id FROM insights_executivos WHERE titulo = 'CALCULO_EM_ANDAMENTO' AND gerado_em > NOW() - INTERVAL '10 minutes'`
    );
    const total = await query(`SELECT COUNT(*) AS cnt FROM sku_equivalencias WHERE portfolio_a_id = $1 AND portfolio_b_id = $2`, [pf1?.id, pf2?.id]);
    res.json({ calculando: running.rows.length > 0, total_calculado: parseInt(total.rows[0]?.cnt || 0) });
  } catch { res.json({ calculando: false, total_calculado: 0 }); }
});

// ── SKU × SKU (lê do cache sku_equivalencias) ──────────────────────────────────
router.get('/sku-sku', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    if (portfolios.length < 2) return res.json({ portfolios, data: [], total: 0 });

    const [pf1, pf2] = portfolios;
    const page      = Math.max(1, parseInt(req.query.page)  || 1);
    const limit     = Math.min(100, parseInt(req.query.limit) || 50);
    const offset    = (page - 1) * limit;
    const nrFilter  = req.query.nr     || null;
    const catFilter = req.query.cat    || null;
    const scoreMin  = parseInt(req.query.score_min) || 0;
    const statusFilter = req.query.status || null;

    // Verifica se há dados pré-computados
    const cacheCheck = await query(
      `SELECT COUNT(*) AS cnt FROM sku_equivalencias WHERE portfolio_a_id = $1 AND portfolio_b_id = $2`,
      [pf1.id, pf2.id]
    );
    const fromCache = parseInt(cacheCheck.rows[0].cnt) > 0;

    if (!fromCache) {
      return res.json({ portfolios, data: [], total: 0, page, limit, sem_cache: true,
        message: 'Clique em "Calcular Equivalências" para gerar o comparativo SKU × SKU.' });
    }

    let whereExtra = '';
    const params = [pf1.id, pf2.id];
    if (nrFilter) {
      params.push(nrFilter);
      whereExtra += ` AND nr.codigo = $${params.length}`;
    }
    if (catFilter) {
      params.push(`%${catFilter}%`);
      whereExtra += ` AND fr.nome ILIKE $${params.length}`;
    }
    if (scoreMin > 0) {
      params.push(scoreMin);
      whereExtra += ` AND se.score_equivalencia >= $${params.length}`;
    }
    if (statusFilter && statusFilter !== 'todos') {
      params.push(statusFilter);
      whereExtra += ` AND se.status = $${params.length}`;
    }

    const dataQuery = `
      SELECT
        pa.sku AS sku_a, pa.descricao AS desc_a, ma.nome AS marca_a,
        pa.ca AS ca_a, pa.ca_status AS ca_status_a,
        pb.sku AS sku_b, pb.descricao AS desc_b, mb.nome AS marca_b,
        pb.ca AS ca_b, pb.ca_status AS ca_status_b,
        nr.codigo AS nr_codigo, nr.nome AS nr_nome,
        fr.nome AS categoria, fr.cor_hex AS categoria_cor,
        se.score_equivalencia AS score, se.status
      FROM sku_equivalencias se
      JOIN produtos pa ON pa.id = se.produto_a_id
      JOIN produtos pb ON pb.id = se.produto_b_id
      LEFT JOIN marcas ma ON ma.id = pa.marca_id
      LEFT JOIN marcas mb ON mb.id = pb.marca_id
      LEFT JOIN normas_nr nr ON nr.id = pa.nr_principal_id
      LEFT JOIN familias_risco fr ON fr.id = pa.familia_risco_id
      WHERE se.portfolio_a_id = $1 AND se.portfolio_b_id = $2 ${whereExtra}
      ORDER BY se.score_equivalencia DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM sku_equivalencias se
      JOIN produtos pa ON pa.id = se.produto_a_id
      LEFT JOIN normas_nr nr ON nr.id = pa.nr_principal_id
      LEFT JOIN familias_risco fr ON fr.id = pa.familia_risco_id
      WHERE se.portfolio_a_id = $1 AND se.portfolio_b_id = $2 ${whereExtra}
    `;

    const [dataRes, countRes] = await Promise.all([
      query(dataQuery, params).catch(() => ({ rows: [] })),
      query(countQuery, params).catch(() => ({ rows: [{ total: '0' }] }))
    ]);

    res.json({
      portfolios,
      data: dataRes.rows,
      total: parseInt(countRes.rows[0]?.total || 0),
      page, limit, from_cache: true
    });
  } catch (err) {
    console.error('Erro sku-sku:', err);
    res.status(500).json({ error: 'Erro ao buscar comparativo SKU' });
  }
});

// ── Dependência de Marca ───────────────────────────────────────────────────────
router.get('/marcas', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();

    const totaisPorPf = {};
    for (const pf of portfolios) {
      const r = await query(`SELECT COUNT(*) AS total FROM produtos WHERE portfolio_id = $1 AND ativo = true`, [pf.id]);
      totaisPorPf[pf.slug] = parseInt(r.rows[0].total) || 1;
    }

    const rows = await query(`
      SELECT
        COALESCE(m.nome, 'Sem marca') AS marca,
        p.portfolio_id,
        COUNT(*) AS total
      FROM produtos p
      LEFT JOIN marcas m ON m.id = p.marca_id
      WHERE p.ativo = true
      GROUP BY m.nome, p.portfolio_id
      ORDER BY total DESC
    `);

    const marcaMap = new Map();
    for (const row of rows.rows) {
      const marca = row.marca;
      if (!marcaMap.has(marca)) marcaMap.set(marca, { marca, portfolios: {} });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) {
        const total = parseInt(row.total);
        marcaMap.get(marca).portfolios[pf.slug] = {
          total,
          percentual: parseFloat((total / totaisPorPf[pf.slug] * 100).toFixed(1))
        };
      }
    }

    // Garante zero para portfólios ausentes
    for (const [, v] of marcaMap) {
      portfolios.forEach(pf => {
        if (!v.portfolios[pf.slug]) v.portfolios[pf.slug] = { total: 0, percentual: 0 };
      });
    }

    // Sort por total combinado
    const data = Array.from(marcaMap.values()).sort((a, b) => {
      const totA = portfolios.reduce((s, pf) => s + (a.portfolios[pf.slug]?.total || 0), 0);
      const totB = portfolios.reduce((s, pf) => s + (b.portfolios[pf.slug]?.total || 0), 0);
      return totB - totA;
    }).filter(m => m.marca !== 'Sem marca' || portfolios.some(pf => m.portfolios[pf.slug]?.total > 0));

    // Detecta concentração
    const dependencias = {};
    for (const pf of portfolios) {
      const top = data.slice(0, 3).map(m => ({ marca: m.marca, pct: m.portfolios[pf.slug]?.percentual || 0 }));
      const topPct = top.reduce((s, m) => s + m.pct, 0);
      dependencias[pf.slug] = { top3: top, concentracao: topPct };
    }

    res.json({ portfolios, data: data.slice(0, 50), dependencias });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar dependência de marca' });
  }
});

// ── Calcular Redundâncias (async, armazena em sku_equivalencias) ───────────────
router.post('/calcular-redundancias', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const pfSlug = req.body.portfolio || portfolios[0]?.slug;
    const pf = portfolios.find(p => p.slug === pfSlug);
    if (!pf) return res.status(404).json({ error: 'Portfólio não encontrado' });

    // Responde imediatamente, processa em background
    res.json({ status: 'calculando', portfolio: pf.nome });

    // Background: calcula por familia (limitado a familias com <= 400 produtos)
    setImmediate(async () => {
      try {
        // Apaga redundâncias antigas deste portfólio
        await query(`DELETE FROM sku_equivalencias WHERE portfolio_a_id = $1 AND portfolio_b_id = $1`, [pf.id]);

        const familias = await query(`
          SELECT familia_risco_id, COUNT(*) AS cnt
          FROM produtos WHERE portfolio_id = $1 AND ativo = true AND familia_risco_id IS NOT NULL
          GROUP BY familia_risco_id HAVING COUNT(*) BETWEEN 2 AND 400
          ORDER BY cnt DESC
        `, [pf.id]);

        for (const fam of familias.rows) {
          const pairs = await query(`
            SELECT p1.id AS id_a, p2.id AS id_b,
              ROUND(similarity(lower(p1.descricao), lower(p2.descricao)) * 100)::int AS score
            FROM produtos p1
            JOIN produtos p2 ON p2.portfolio_id = p1.portfolio_id AND p2.id > p1.id
              AND p2.familia_risco_id = p1.familia_risco_id
              AND similarity(lower(p1.descricao), lower(p2.descricao)) > 0.65
            WHERE p1.portfolio_id = $1 AND p1.familia_risco_id = $2 AND p1.ativo = true AND p2.ativo = true
            LIMIT 500
          `, [pf.id, fam.familia_risco_id]);

          for (const pair of pairs.rows) {
            await query(`
              INSERT INTO sku_equivalencias (produto_a_id, produto_b_id, portfolio_a_id, portfolio_b_id, score_equivalencia, status)
              VALUES ($1, $2, $3, $3, $4, 'redundante')
              ON CONFLICT (produto_a_id, produto_b_id) DO UPDATE SET score_equivalencia = EXCLUDED.score_equivalencia, calculado_em = NOW()
            `, [pair.id_a, pair.id_b, pf.id, pair.score]).catch(() => {});
          }
        }
        console.log(`✅ Redundâncias calculadas para ${pf.nome}`);
      } catch (e) {
        console.error('Erro ao calcular redundâncias:', e.message);
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao iniciar cálculo' });
  }
});

// ── Redundâncias (lê do cache ou faz cálculo rápido) ──────────────────────────
router.get('/redundancias', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const pfSlug = req.query.portfolio || portfolios[0]?.slug;
    const page   = Math.max(1, parseInt(req.query.page) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit) || 50);
    const offset = (page - 1) * limit;

    const pf = portfolios.find(p => p.slug === pfSlug);
    if (!pf) return res.status(404).json({ error: 'Portfólio não encontrado' });

    // Tenta usar cache de sku_equivalencias primeiro
    const cacheCheck = await query(
      `SELECT COUNT(*) AS total FROM sku_equivalencias WHERE portfolio_a_id = $1 AND portfolio_b_id = $1 AND status = 'redundante'`,
      [pf.id]
    );
    const fromCache = parseInt(cacheCheck.rows[0].total) > 0;

    if (fromCache) {
      const rows = await query(`
        SELECT
          pa.sku AS sku_a, pa.descricao AS desc_a, ma.nome AS marca_a,
          pb.sku AS sku_b, pb.descricao AS desc_b, mb.nome AS marca_b,
          fr.nome AS categoria, fr.cor_hex AS categoria_cor,
          se.score_equivalencia AS score
        FROM sku_equivalencias se
        JOIN produtos pa ON pa.id = se.produto_a_id
        JOIN produtos pb ON pb.id = se.produto_b_id
        LEFT JOIN marcas ma ON ma.id = pa.marca_id
        LEFT JOIN marcas mb ON mb.id = pb.marca_id
        LEFT JOIN familias_risco fr ON fr.id = pa.familia_risco_id
        WHERE se.portfolio_a_id = $1 AND se.portfolio_b_id = $1 AND se.status = 'redundante'
        ORDER BY se.score_equivalencia DESC
        LIMIT ${limit} OFFSET ${offset}
      `, [pf.id]);

      return res.json({
        portfolios, portfolio_ativo: pf,
        data: rows.rows, total: parseInt(cacheCheck.rows[0].total),
        page, limit, from_cache: true
      });
    }

    // Cálculo rápido em tempo real: só familias com <= 150 produtos
    const rows = await query(`
      WITH familias_ok AS (
        SELECT familia_risco_id FROM produtos WHERE portfolio_id = $1 AND ativo = true
        GROUP BY familia_risco_id HAVING COUNT(*) BETWEEN 2 AND 150
      )
      SELECT
        p1.sku AS sku_a, p1.descricao AS desc_a, m1.nome AS marca_a,
        p2.sku AS sku_b, p2.descricao AS desc_b, m2.nome AS marca_b,
        fr.nome AS categoria, fr.cor_hex AS categoria_cor,
        ROUND(similarity(lower(p1.descricao), lower(p2.descricao)) * 100)::int AS score
      FROM produtos p1
      JOIN familias_ok fo ON fo.familia_risco_id = p1.familia_risco_id
      JOIN produtos p2 ON p2.portfolio_id = p1.portfolio_id
        AND p2.id > p1.id AND p2.familia_risco_id = p1.familia_risco_id
        AND similarity(lower(p1.descricao), lower(p2.descricao)) > 0.65
      LEFT JOIN marcas m1 ON m1.id = p1.marca_id
      LEFT JOIN marcas m2 ON m2.id = p2.marca_id
      LEFT JOIN familias_risco fr ON fr.id = p1.familia_risco_id
      WHERE p1.portfolio_id = $1 AND p1.ativo = true AND p2.ativo = true
      ORDER BY score DESC
      LIMIT ${limit} OFFSET ${offset}
    `, [pf.id]);

    const countRes = await query(`
      SELECT COUNT(*) AS total FROM (
        WITH familias_ok AS (
          SELECT familia_risco_id FROM produtos WHERE portfolio_id = $1 AND ativo = true
          GROUP BY familia_risco_id HAVING COUNT(*) BETWEEN 2 AND 150
        )
        SELECT p1.id FROM produtos p1 JOIN familias_ok fo ON fo.familia_risco_id = p1.familia_risco_id
        JOIN produtos p2 ON p2.portfolio_id = p1.portfolio_id AND p2.id > p1.id
          AND p2.familia_risco_id = p1.familia_risco_id
          AND similarity(lower(p1.descricao), lower(p2.descricao)) > 0.65
        WHERE p1.portfolio_id = $1 AND p1.ativo = true AND p2.ativo = true LIMIT 300
      ) sub
    `, [pf.id]);

    res.json({
      portfolios, portfolio_ativo: pf,
      data: rows.rows, total: parseInt(countRes.rows[0]?.total || 0),
      page, limit, from_cache: false,
      dica: 'Para análise completa, clique em "Calcular Redundâncias".'
    });
  } catch (err) {
    console.error('Erro redundancias:', err);
    res.status(500).json({ error: 'Erro ao buscar redundâncias' });
  }
});

// ── Gaps Comerciais ────────────────────────────────────────────────────────────
router.get('/gaps', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();

    // Categorias com zero em algum portfolio
    const catRows = await query(`
      SELECT fr.nome AS categoria, fr.cor_hex AS cor, p.portfolio_id, COUNT(*) AS total
      FROM familias_risco fr
      LEFT JOIN produtos p ON p.familia_risco_id = fr.id AND p.ativo = true
      GROUP BY fr.nome, fr.cor_hex, p.portfolio_id
      ORDER BY fr.nome
    `);

    const catMap = new Map();
    for (const row of catRows.rows) {
      if (!catMap.has(row.categoria)) catMap.set(row.categoria, { categoria: row.categoria, cor: row.cor });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) catMap.get(row.categoria)[pf.slug] = parseInt(row.total) || 0;
    }
    for (const [, v] of catMap) portfolios.forEach(pf => { if (!v[pf.slug]) v[pf.slug] = 0; });

    // NRs com zero em algum portfolio
    const nrRows = await query(`
      SELECT nr.codigo, nr.nome, p.portfolio_id, COUNT(DISTINCT pn.produto_id) AS total
      FROM normas_nr nr
      LEFT JOIN produtos_nr pn ON pn.norma_id = nr.id
      LEFT JOIN produtos p ON p.id = pn.produto_id AND p.ativo = true
      GROUP BY nr.codigo, nr.nome, p.portfolio_id
      ORDER BY nr.codigo
    `);

    const nrMap = new Map();
    for (const row of nrRows.rows) {
      if (!nrMap.has(row.codigo)) nrMap.set(row.codigo, { nr: row.codigo, nome: row.nome });
      const pf = portfolios.find(p => p.id === row.portfolio_id);
      if (pf) nrMap.get(row.codigo)[pf.slug] = parseInt(row.total) || 0;
    }
    for (const [, v] of nrMap) portfolios.forEach(pf => { if (!v[pf.slug]) v[pf.slug] = 0; });

    const catGaps = Array.from(catMap.values()).filter(c => portfolios.some(pf => (c[pf.slug] || 0) === 0));
    const nrGaps  = Array.from(nrMap.values()).filter(n => portfolios.some(pf => (n[pf.slug] || 0) === 0));

    res.json({ portfolios, gap_categorias: catGaps, gap_nrs: nrGaps });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar gaps' });
  }
});

// ── Risco Regulatório ──────────────────────────────────────────────────────────
router.get('/risco-regulatorio', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();

    const data = await Promise.all(portfolios.map(async pf => {
      const [totRes, issRes] = await Promise.all([
        query(`SELECT COUNT(*) AS total FROM produtos WHERE portfolio_id = $1 AND ativo = true`, [pf.id]),
        query(`
          SELECT
            COUNT(*) FILTER (WHERE ca IS NULL OR ca = 'N/A') AS sem_ca,
            COUNT(*) FILTER (WHERE ca_status = 'vencido') AS ca_vencido,
            COUNT(*) FILTER (WHERE ca_status = 'vencendo') AS ca_vencendo,
            COUNT(*) FILTER (WHERE nr_principal_id IS NULL) AS sem_nr,
            COUNT(*) FILTER (WHERE familia_risco_id IS NULL) AS sem_categoria,
            COUNT(*) FILTER (WHERE confianca_classificacao < 50) AS baixa_confianca
          FROM produtos WHERE portfolio_id = $1 AND ativo = true
        `, [pf.id])
      ]);
      const total = parseInt(totRes.rows[0].total) || 1;
      const iss   = issRes.rows[0];
      return {
        portfolio: pf,
        total,
        problemas: {
          sem_ca:           { qty: parseInt(iss.sem_ca),          pct: parseFloat((iss.sem_ca  / total * 100).toFixed(1)) },
          ca_vencido:       { qty: parseInt(iss.ca_vencido),      pct: parseFloat((iss.ca_vencido / total * 100).toFixed(1)) },
          ca_vencendo:      { qty: parseInt(iss.ca_vencendo),     pct: parseFloat((iss.ca_vencendo / total * 100).toFixed(1)) },
          sem_nr:           { qty: parseInt(iss.sem_nr),          pct: parseFloat((iss.sem_nr  / total * 100).toFixed(1)) },
          sem_categoria:    { qty: parseInt(iss.sem_categoria),   pct: parseFloat((iss.sem_categoria / total * 100).toFixed(1)) },
          baixa_confianca:  { qty: parseInt(iss.baixa_confianca), pct: parseFloat((iss.baixa_confianca / total * 100).toFixed(1)) },
        }
      };
    }));

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar risco regulatório' });
  }
});

// ── Insights Automáticos ───────────────────────────────────────────────────────
router.get('/insights', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const insights = [];

    for (const pf of portfolios) {
      // 1. Categorias sem cobertura
      const catZero = await query(`
        SELECT fr.nome FROM familias_risco fr
        WHERE fr.codigo != 'geral' AND NOT EXISTS (
          SELECT 1 FROM produtos p WHERE p.familia_risco_id = fr.id AND p.portfolio_id = $1 AND p.ativo = true
        )
      `, [pf.id]);
      for (const c of catZero.rows) {
        insights.push({ tipo: 'gap', prioridade: 'alta', portfolio: pf.nome, portfolio_cor: pf.cor_tema,
          titulo: `Gap em ${c.nome}`, descricao: `${pf.nome} não possui produtos em ${c.nome}.` });
      }

      // 2. NRs sem cobertura
      const nrZero = await query(`
        SELECT nr.codigo, nr.nome FROM normas_nr nr
        WHERE NOT EXISTS (
          SELECT 1 FROM produtos_nr pn JOIN produtos p ON p.id = pn.produto_id
          WHERE pn.norma_id = nr.id AND p.portfolio_id = $1 AND p.ativo = true
        )
        AND nr.codigo IN ('NR-6','NR-10','NR-35','NR-33','NR-32','NR-20','NR-23','NR-18','NR-15','NR-9')
      `, [pf.id]);
      for (const n of nrZero.rows) {
        insights.push({ tipo: 'gap', prioridade: 'critica', portfolio: pf.nome, portfolio_cor: pf.cor_tema,
          titulo: `Sem cobertura ${n.codigo}`, descricao: `${pf.nome} não possui nenhum produto classificado para ${n.codigo} — ${n.nome}.` });
      }

      // 3. Dependência de marca alta
      const brandConc = await query(`
        WITH totais AS (SELECT COUNT(*) AS total FROM produtos WHERE portfolio_id = $1 AND ativo = true),
        por_marca AS (
          SELECT m.nome AS marca, COUNT(*) AS qtd FROM produtos p
          LEFT JOIN marcas m ON m.id = p.marca_id
          WHERE p.portfolio_id = $1 AND p.ativo = true GROUP BY m.nome ORDER BY qtd DESC LIMIT 1
        )
        SELECT pm.marca, pm.qtd, t.total,
          ROUND(pm.qtd::numeric / NULLIF(t.total, 0) * 100, 1) AS pct
        FROM por_marca pm, totais t
      `, [pf.id]);
      if (brandConc.rows.length && parseFloat(brandConc.rows[0].pct) > 35) {
        const b = brandConc.rows[0];
        insights.push({ tipo: 'dependencia', prioridade: 'alta', portfolio: pf.nome, portfolio_cor: pf.cor_tema,
          titulo: `Alta dependência: ${b.marca}`,
          descricao: `${b.pct}% do portfólio ${pf.nome} concentrado em ${b.marca} (${b.qtd} SKUs).` });
      }

      // 4. CA vencido / sem CA
      const caIss = await query(`
        SELECT
          COUNT(*) FILTER (WHERE ca_status = 'vencido') AS vencidos,
          COUNT(*) FILTER (WHERE ca IS NULL OR ca = 'N/A') AS sem_ca,
          COUNT(*) AS total
        FROM produtos WHERE portfolio_id = $1 AND ativo = true
      `, [pf.id]);
      const ci = caIss.rows[0];
      const pctVenc = parseFloat((ci.vencidos / ci.total * 100).toFixed(1));
      const pctSemCa = parseFloat((ci.sem_ca / ci.total * 100).toFixed(1));
      if (pctVenc > 5) {
        insights.push({ tipo: 'alerta', prioridade: 'critica', portfolio: pf.nome, portfolio_cor: pf.cor_tema,
          titulo: `${pctVenc}% CAs vencidos`,
          descricao: `${pf.nome} possui ${ci.vencidos} produtos com CA vencido (${pctVenc}% do portfólio).` });
      }
      if (pctSemCa > 20) {
        insights.push({ tipo: 'alerta', prioridade: 'alta', portfolio: pf.nome, portfolio_cor: pf.cor_tema,
          titulo: `${pctSemCa}% sem CA`,
          descricao: `${pf.nome} possui ${ci.sem_ca} produtos sem Certificado de Aprovação (${pctSemCa}% do portfólio).` });
      }

      // 5. Forças do portfólio (top categorias)
      const topCat = await query(`
        SELECT fr.nome, COUNT(*) AS total FROM produtos p
        JOIN familias_risco fr ON fr.id = p.familia_risco_id
        WHERE p.portfolio_id = $1 AND p.ativo = true
        GROUP BY fr.nome ORDER BY total DESC LIMIT 2
      `, [pf.id]);
      for (const tc of topCat.rows) {
        insights.push({ tipo: 'forca', prioridade: 'baixa', portfolio: pf.nome, portfolio_cor: pf.cor_tema,
          titulo: `Forte em ${tc.nome}`,
          descricao: `${pf.nome} possui forte presença em ${tc.nome} com ${tc.total} SKUs.` });
      }
    }

    // Comparativo: oportunidades de expansão
    if (portfolios.length >= 2) {
      const [pf1, pf2] = portfolios;
      const compCat = await query(`
        SELECT fr.nome AS cat,
          SUM(CASE WHEN p.portfolio_id = $1 THEN 1 ELSE 0 END) AS total_a,
          SUM(CASE WHEN p.portfolio_id = $2 THEN 1 ELSE 0 END) AS total_b
        FROM produtos p JOIN familias_risco fr ON fr.id = p.familia_risco_id
        WHERE p.ativo = true AND p.portfolio_id IN ($1, $2)
        GROUP BY fr.nome
        HAVING SUM(CASE WHEN p.portfolio_id = $1 THEN 1 ELSE 0 END) > 50
           AND SUM(CASE WHEN p.portfolio_id = $2 THEN 1 ELSE 0 END) < 10
        ORDER BY total_a DESC LIMIT 3
      `, [pf1.id, pf2.id]);
      for (const row of compCat.rows) {
        insights.push({ tipo: 'oportunidade', prioridade: 'alta', portfolio: pf2.nome, portfolio_cor: pf2.cor_tema,
          titulo: `Oportunidade em ${row.cat}`,
          descricao: `${pf2.nome} possui apenas ${row.total_b} SKUs em ${row.cat}, enquanto ${pf1.nome} tem ${row.total_a}.` });
      }
    }

    // Sort: critica > alta > media > baixa
    const prioOrder = { critica: 0, alta: 1, media: 2, baixa: 3, oportunidade: 1 };
    insights.sort((a, b) => (prioOrder[a.prioridade] ?? 3) - (prioOrder[b.prioridade] ?? 3));

    res.json({ portfolios, data: insights });
  } catch (err) {
    console.error('Erro insights:', err);
    res.status(500).json({ error: 'Erro ao gerar insights' });
  }
});

// ── Exportação Executiva ───────────────────────────────────────────────────────
router.get('/export', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolios();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EPI System';
    workbook.created = new Date();

    const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    const altFill    = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F4F8' } };

    function styleHeader(ws) {
      ws.getRow(1).font = headerFont;
      ws.getRow(1).fill = headerFill;
      ws.getRow(1).height = 22;
    }

    // ── Aba 1: Score Executivo
    const wsScore = workbook.addWorksheet('Score Executivo');
    wsScore.columns = [
      { header: 'Portfólio', key: 'nome', width: 20 },
      { header: 'Score Total', key: 'score_total', width: 14 },
      { header: 'Cobertura NR', key: 'cobertura_nr', width: 16 },
      { header: 'Volume Produtos', key: 'volume', width: 18 },
      { header: 'Regularidade CA', key: 'ca', width: 18 },
      { header: 'Diversidade Marcas', key: 'marcas', width: 20 },
      { header: 'Cobertura Categorias', key: 'categorias', width: 22 },
      { header: 'Saúde Regulatória', key: 'regulatorio', width: 20 },
    ];
    styleHeader(wsScore);
    for (const pf of portfolios) {
      const s = await calcularScorePortfolio(pf.id);
      wsScore.addRow({ nome: pf.nome, score_total: s.score_total, cobertura_nr: s.score_cobertura_nr,
        volume: s.score_volume_produtos, ca: s.score_regularidade_ca, marcas: s.score_diversidade_marcas,
        categorias: s.score_cobertura_categorias, regulatorio: s.score_saude_regulatoria });
    }

    // ── Aba 2: Cobertura NR
    const wsCovNR = workbook.addWorksheet('Cobertura NR');
    wsCovNR.columns = [
      { header: 'NR', key: 'nr', width: 10 },
      { header: 'Nome', key: 'nome', width: 40 },
      ...portfolios.flatMap(pf => [
        { header: `${pf.nome} - Total`, key: `${pf.slug}_total`, width: 16 },
        { header: `${pf.nome} - Nível`, key: `${pf.slug}_nivel`, width: 16 },
      ])
    ];
    styleHeader(wsCovNR);
    const nrRes = await query(`
      SELECT nr.codigo, nr.nome, p.portfolio_id, COUNT(DISTINCT p.id) AS total
      FROM normas_nr nr JOIN produtos_nr pn ON pn.norma_id = nr.id JOIN produtos p ON p.id = pn.produto_id AND p.ativo = true
      GROUP BY nr.codigo, nr.nome, p.portfolio_id ORDER BY nr.codigo
    `);
    const nrMapE = new Map();
    for (const r of nrRes.rows) {
      if (!nrMapE.has(r.codigo)) nrMapE.set(r.codigo, { nr: r.codigo, nome: r.nome });
      const pf = portfolios.find(p => p.id === r.portfolio_id);
      if (pf) { const t = parseInt(r.total); nrMapE.get(r.codigo)[`${pf.slug}_total`] = t; nrMapE.get(r.codigo)[`${pf.slug}_nivel`] = t===0?'Inexistente':t<=10?'Fraco':t<=50?'Parcial':'Forte'; }
    }
    Array.from(nrMapE.values()).forEach((row, i) => {
      const r = wsCovNR.addRow(row);
      if (i % 2 === 1) r.eachCell(c => { c.fill = altFill; });
    });

    // ── Aba 3: Cobertura Categoria
    const wsCat = workbook.addWorksheet('Cobertura Categoria');
    wsCat.columns = [
      { header: 'Categoria', key: 'cat', width: 30 },
      ...portfolios.map(pf => ({ header: pf.nome, key: pf.slug, width: 16 })),
      { header: 'Gap?', key: 'gap', width: 10 }
    ];
    styleHeader(wsCat);
    const catRes = await query(`
      SELECT fr.nome, p.portfolio_id, COUNT(*) AS total FROM familias_risco fr
      LEFT JOIN produtos p ON p.familia_risco_id = fr.id AND p.ativo = true
      GROUP BY fr.nome, p.portfolio_id ORDER BY fr.nome
    `);
    const catMapE = new Map();
    for (const r of catRes.rows) {
      if (!catMapE.has(r.nome)) catMapE.set(r.nome, { cat: r.nome });
      const pf = portfolios.find(p => p.id === r.portfolio_id);
      if (pf) catMapE.get(r.nome)[pf.slug] = parseInt(r.total) || 0;
    }
    Array.from(catMapE.values()).forEach((row, i) => {
      portfolios.forEach(pf => { if (!row[pf.slug]) row[pf.slug] = 0; });
      row.gap = portfolios.some(pf => (row[pf.slug] || 0) === 0) ? 'Sim' : 'Não';
      const r = wsCat.addRow(row);
      if (i % 2 === 1) r.eachCell(c => { c.fill = altFill; });
      if (row.gap === 'Sim') r.getCell('gap').font = { color: { argb: 'FFEF4444' }, bold: true };
    });

    // ── Aba 4: Dependência de Marca (top 30)
    const wsBrand = workbook.addWorksheet('Dependência de Marca');
    wsBrand.columns = [
      { header: 'Marca', key: 'marca', width: 25 },
      ...portfolios.flatMap(pf => [
        { header: `${pf.nome} - Total`, key: `${pf.slug}_total`, width: 18 },
        { header: `${pf.nome} - %`, key: `${pf.slug}_pct`, width: 12 },
      ])
    ];
    styleHeader(wsBrand);
    const brandRes = await query(`
      SELECT COALESCE(m.nome, 'Sem marca') AS marca, p.portfolio_id, COUNT(*) AS total
      FROM produtos p LEFT JOIN marcas m ON m.id = p.marca_id WHERE p.ativo = true
      GROUP BY m.nome, p.portfolio_id ORDER BY total DESC
    `);
    const brandMapE = new Map();
    const totaisPf = {};
    for (const pf of portfolios) {
      const r = await query(`SELECT COUNT(*) AS t FROM produtos WHERE portfolio_id = $1 AND ativo = true`, [pf.id]);
      totaisPf[pf.id] = parseInt(r.rows[0].t) || 1;
    }
    for (const r of brandRes.rows) {
      if (!brandMapE.has(r.marca)) brandMapE.set(r.marca, { marca: r.marca });
      const pf = portfolios.find(p => p.id === r.portfolio_id);
      if (pf) { const t = parseInt(r.total); brandMapE.get(r.marca)[`${pf.slug}_total`] = t; brandMapE.get(r.marca)[`${pf.slug}_pct`] = parseFloat((t / totaisPf[pf.id] * 100).toFixed(1)); }
    }
    const brandArr = Array.from(brandMapE.values()).sort((a,b)=>{
      const tA=portfolios.reduce((s,pf)=>s+(a[`${pf.slug}_total`]||0),0);
      const tB=portfolios.reduce((s,pf)=>s+(b[`${pf.slug}_total`]||0),0);
      return tB-tA;
    }).slice(0,30);
    brandArr.forEach((row, i) => {
      portfolios.forEach(pf => { if(!row[`${pf.slug}_total`]) { row[`${pf.slug}_total`]=0; row[`${pf.slug}_pct`]=0; } });
      const r = wsBrand.addRow(row);
      if (i % 2 === 1) r.eachCell(c => { c.fill = altFill; });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=inteligencia_portfolio_${Date.now()}.xlsx`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Erro export:', err);
    res.status(500).json({ error: 'Erro ao exportar' });
  }
});

module.exports = router;
