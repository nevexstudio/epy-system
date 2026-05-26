const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const ExcelJS = require('exceljs');

// Todas as rotas deste arquivo exigem analyst_admin
const requireAdmin = auth([], ['analyst_admin']);

async function getPortfolioIds() {
  const res = await query("SELECT id, slug, nome, cor_tema FROM portfolios WHERE ativo = true ORDER BY id");
  return res.rows;
}

// GET /api/comparativo/stats
router.get('/stats', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();

    const stats = await Promise.all(portfolios.map(async pf => {
      const [totais, caStatus, nrsCobertos] = await Promise.all([
        query(`
          SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE ca IS NOT NULL AND ca != 'N/A') AS com_ca,
            COUNT(*) FILTER (WHERE ca IS NULL OR ca = 'N/A') AS sem_ca,
            COUNT(*) FILTER (WHERE ca_status = 'vencido') AS ca_vencido,
            COUNT(*) FILTER (WHERE ca_status = 'vencendo') AS ca_vencendo
          FROM produtos WHERE portfolio_id = $1 AND ativo = true
        `, [pf.id]),
        query(`SELECT ca_status, COUNT(*) AS total FROM produtos WHERE portfolio_id = $1 GROUP BY ca_status`, [pf.id]),
        query(`SELECT COUNT(DISTINCT pn.norma_id) AS total FROM produtos_nr pn JOIN produtos p ON p.id = pn.produto_id WHERE p.portfolio_id = $1 AND p.ativo = true`, [pf.id])
      ]);
      const t = totais.rows[0];
      return {
        portfolio: pf,
        total: parseInt(t.total),
        com_ca: parseInt(t.com_ca),
        sem_ca: parseInt(t.sem_ca),
        ca_vencido: parseInt(t.ca_vencido),
        ca_vencendo: parseInt(t.ca_vencendo),
        nrs_cobertas: parseInt(nrsCobertos.rows[0].total),
        ca_status: Object.fromEntries(caStatus.rows.map(r => [r.ca_status, parseInt(r.total)]))
      };
    }));

    res.json(stats);
  } catch (err) {
    console.error('Erro comparativo stats:', err);
    res.status(500).json({ error: 'Erro ao buscar comparativo' });
  }
});

// GET /api/comparativo/por-nr
router.get('/por-nr', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();

    const nrData = await query(`
      SELECT nr.id, nr.codigo, nr.nome
      FROM normas_nr nr
      WHERE EXISTS (
        SELECT 1 FROM produtos_nr pn JOIN produtos p ON p.id = pn.produto_id
        WHERE pn.norma_id = nr.id AND p.ativo = true
      )
      ORDER BY nr.codigo
    `);

    const result = await Promise.all(nrData.rows.map(async nr => {
      const counts = {};
      await Promise.all(portfolios.map(async pf => {
        const r = await query(`
          SELECT COUNT(DISTINCT pn.produto_id) AS total
          FROM produtos_nr pn
          JOIN produtos p ON p.id = pn.produto_id
          WHERE pn.norma_id = $1 AND p.portfolio_id = $2 AND p.ativo = true
        `, [nr.id, pf.id]);
        counts[pf.slug] = parseInt(r.rows[0].total);
      }));
      return { nr: nr.codigo, nome: nr.nome, ...counts };
    }));

    res.json({ portfolios, data: result });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar comparativo por NR' });
  }
});

// GET /api/comparativo/por-familia
router.get('/por-familia', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();

    const familiaData = await query(`
      SELECT fr.id, fr.nome, fr.cor_hex FROM familias_risco fr
      WHERE EXISTS (SELECT 1 FROM produtos p WHERE p.familia_risco_id = fr.id AND p.ativo = true)
      ORDER BY fr.nome
    `);

    const result = await Promise.all(familiaData.rows.map(async fr => {
      const counts = {};
      await Promise.all(portfolios.map(async pf => {
        const r = await query(`SELECT COUNT(*) AS total FROM produtos WHERE familia_risco_id = $1 AND portfolio_id = $2 AND ativo = true`, [fr.id, pf.id]);
        counts[pf.slug] = parseInt(r.rows[0].total);
      }));
      return { familia: fr.nome.replace('Proteção ', '').replace(' e ', '/'), nome_completo: fr.nome, cor: fr.cor_hex, ...counts };
    }));

    res.json({ portfolios, data: result.filter(r => portfolios.some(pf => r[pf.slug] > 0)) });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar comparativo por família' });
  }
});

// GET /api/comparativo/por-risco
router.get('/por-risco', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();

    const riscoData = await query(`
      SELECT r.id, r.nome, r.tipo FROM riscos r
      WHERE EXISTS (SELECT 1 FROM produtos_riscos pr JOIN produtos p ON p.id = pr.produto_id WHERE pr.risco_id = r.id AND p.ativo = true)
      ORDER BY r.nome
    `);

    const result = await Promise.all(riscoData.rows.map(async r => {
      const counts = {};
      await Promise.all(portfolios.map(async pf => {
        const res = await query(`
          SELECT COUNT(DISTINCT pr.produto_id) AS total
          FROM produtos_riscos pr JOIN produtos p ON p.id = pr.produto_id
          WHERE pr.risco_id = $1 AND p.portfolio_id = $2 AND p.ativo = true
        `, [r.id, pf.id]);
        counts[pf.slug] = parseInt(res.rows[0].total);
      }));
      return { risco: r.nome, tipo: r.tipo, ...counts };
    }));

    res.json({ portfolios, data: result.filter(r => portfolios.some(pf => r[pf.slug] > 0)) });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar comparativo por risco' });
  }
});

// GET /api/comparativo/lacunas
router.get('/lacunas', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();

    const rows = await query(`
      SELECT
        nr.codigo AS nr,
        nr.nome AS nr_nome,
        fr.nome AS categoria,
        fr.cor_hex AS categoria_cor,
        r.nome AS risco,
        pf.slug AS portfolio_slug,
        COUNT(DISTINCT p.id) AS total
      FROM produtos p
      JOIN portfolios pf ON pf.id = p.portfolio_id
      LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
      LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
      LEFT JOIN riscos r ON r.id = p.risco_principal_id
      WHERE p.ativo = true AND nr.id IS NOT NULL
      GROUP BY nr.id, nr.codigo, nr.nome, fr.nome, fr.cor_hex, r.nome, pf.slug
      ORDER BY nr.codigo, fr.nome
    `);

    // Pivô: agrupa por (nr, categoria, risco) e cria colunas por portfolio
    const map = new Map();
    for (const row of rows.rows) {
      const key = `${row.nr}|${row.categoria}|${row.risco}`;
      if (!map.has(key)) {
        map.set(key, { nr: row.nr, nr_nome: row.nr_nome, categoria: row.categoria, categoria_cor: row.categoria_cor, risco: row.risco });
        portfolios.forEach(pf => map.get(key)[pf.slug] = 0);
      }
      map.get(key)[row.portfolio_slug] = parseInt(row.total);
    }

    const lacunas = Array.from(map.values()).map(item => {
      const totals = portfolios.map(pf => item[pf.slug] || 0);
      const max = Math.max(...totals);
      const min = Math.min(...totals);
      const diferenca = max - min;
      const temLacuna = totals.some(t => t === 0);

      let nivel_oportunidade = 'nenhum';
      if (temLacuna && max > 50) nivel_oportunidade = 'alta';
      else if (temLacuna && max > 10) nivel_oportunidade = 'media';
      else if (temLacuna) nivel_oportunidade = 'baixa';
      else if (diferenca > 20) nivel_oportunidade = 'media';

      const portZero = portfolios.filter(pf => (item[pf.slug] || 0) === 0).map(pf => pf.nome);
      const sugestao = portZero.length > 0
        ? `${portZero.join(', ')} não possui cobertura em ${item.categoria || item.nr}`
        : `Diferença de ${diferenca} produtos — avaliar equilíbrio`;

      return { ...item, diferenca, nivel_oportunidade, sugestao, tem_lacuna: temLacuna };
    });

    // Ordenar: lacunas primeiro, depois maior diferença
    lacunas.sort((a, b) => (b.tem_lacuna ? 1 : 0) - (a.tem_lacuna ? 1 : 0) || b.diferenca - a.diferenca);

    res.json({ portfolios, data: lacunas });
  } catch (err) {
    console.error('Erro lacunas:', err);
    res.status(500).json({ error: 'Erro ao buscar lacunas' });
  }
});

// GET /api/comparativo/produtos-equivalentes
router.get('/produtos-equivalentes', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();
    if (portfolios.length < 2) return res.json([]);

    const [pf1, pf2] = portfolios;

    const result = await query(`
      SELECT
        p1.id AS id_a, p1.sku AS sku_a, p1.descricao AS descricao_a, p1.ca AS ca_a,
        p1.ca_status AS ca_status_a, p1.validade_ca AS validade_ca_a,
        fr1.nome AS familia_a,
        p2.id AS id_b, p2.sku AS sku_b, p2.descricao AS descricao_b, p2.ca AS ca_b,
        p2.ca_status AS ca_status_b, p2.validade_ca AS validade_ca_b,
        fr2.nome AS familia_b,
        nr.codigo AS nr
      FROM produtos p1
      JOIN produtos p2 ON p2.familia_risco_id = p1.familia_risco_id
        AND p2.portfolio_id = $2 AND p2.ativo = true
      LEFT JOIN familias_risco fr1 ON fr1.id = p1.familia_risco_id
      LEFT JOIN familias_risco fr2 ON fr2.id = p2.familia_risco_id
      LEFT JOIN normas_nr nr ON nr.id = p1.nr_principal_id
      WHERE p1.portfolio_id = $1 AND p1.ativo = true
        AND similarity(lower(p1.descricao), lower(p2.descricao)) > 0.25
      ORDER BY similarity(lower(p1.descricao), lower(p2.descricao)) DESC
      LIMIT 200
    `, [pf1.id, pf2.id]).catch(() => ({ rows: [] }));

    res.json({ portfolios, data: result.rows });
  } catch (err) {
    console.error('Erro produtos equivalentes:', err);
    res.status(500).json({ error: 'Erro ao buscar produtos equivalentes' });
  }
});

// GET /api/comparativo/export-lacunas
router.get('/export-lacunas', requireAdmin, async (req, res) => {
  try {
    const portfolios = await getPortfolioIds();

    const rows = await query(`
      SELECT nr.codigo AS nr, nr.nome AS nr_nome, fr.nome AS categoria, r.nome AS risco,
             pf.slug AS portfolio_slug, COUNT(DISTINCT p.id) AS total
      FROM produtos p
      JOIN portfolios pf ON pf.id = p.portfolio_id
      LEFT JOIN normas_nr nr ON nr.id = p.nr_principal_id
      LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
      LEFT JOIN riscos r ON r.id = p.risco_principal_id
      WHERE p.ativo = true AND nr.id IS NOT NULL
      GROUP BY nr.codigo, nr.nome, fr.nome, r.nome, pf.slug
      ORDER BY nr.codigo, fr.nome
    `);

    const map = new Map();
    for (const row of rows.rows) {
      const key = `${row.nr}|${row.categoria}|${row.risco}`;
      if (!map.has(key)) { map.set(key, { nr: row.nr, nr_nome: row.nr_nome, categoria: row.categoria, risco: row.risco }); portfolios.forEach(pf => map.get(key)[pf.slug] = 0); }
      map.get(key)[row.portfolio_slug] = parseInt(row.total);
    }

    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('Análise de Lacunas');
    const cols = [
      { header: 'NR', key: 'nr', width: 10 },
      { header: 'Nome NR', key: 'nr_nome', width: 30 },
      { header: 'Categoria', key: 'categoria', width: 30 },
      { header: 'Risco', key: 'risco', width: 25 },
      ...portfolios.map(pf => ({ header: `Qtd ${pf.nome}`, key: pf.slug, width: 15 })),
      { header: 'Diferença', key: 'diferenca', width: 12 },
      { header: 'Lacuna?', key: 'lacuna', width: 10 },
    ];
    ws.columns = cols;
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };

    Array.from(map.values()).forEach((item, idx) => {
      const totals = portfolios.map(pf => item[pf.slug] || 0);
      const diferenca = Math.max(...totals) - Math.min(...totals);
      const lacuna = totals.some(t => t === 0) ? 'Sim' : 'Não';
      const r = ws.addRow({ ...item, diferenca, lacuna });
      if (idx % 2 === 0) r.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }; });
      if (lacuna === 'Sim') r.getCell('lacuna').font = { color: { argb: 'FFEF4444' }, bold: true };
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=lacunas_comparativo_${Date.now()}.xlsx`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Erro export lacunas:', err);
    res.status(500).json({ error: 'Erro ao exportar lacunas' });
  }
});

module.exports = router;
