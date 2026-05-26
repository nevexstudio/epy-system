const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const portfolio = require('../middleware/portfolio');

function pFilter(portfolioId, alias = 'p') {
  return portfolioId ? `AND ${alias}.portfolio_id = ${portfolioId}` : '';
}

// GET /api/normas
router.get('/', auth(), portfolio, async (req, res) => {
  try {
    const pf = pFilter(req.portfolioId);
    const result = await query(`
      SELECT nr.id, nr.codigo, nr.nome, nr.descricao,
        COUNT(DISTINCT p.id) AS total_produtos,
        COUNT(DISTINCT p.familia_risco_id) AS total_familias
      FROM normas_nr nr
      LEFT JOIN produtos_nr pn ON pn.norma_id = nr.id
      LEFT JOIN produtos p ON p.id = pn.produto_id AND p.ativo = true ${pf}
      GROUP BY nr.id, nr.codigo, nr.nome, nr.descricao
      ORDER BY nr.codigo
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar NRs' });
  }
});

// GET /api/normas/:codigo/detalhe
router.get('/:codigo/detalhe', auth(), portfolio, async (req, res) => {
  try {
    const { codigo } = req.params;
    const { page = 1, limit = 30 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const pf = pFilter(req.portfolioId);

    const normaRes = await query('SELECT * FROM normas_nr WHERE codigo = $1', [codigo]);
    if (normaRes.rows.length === 0) return res.status(404).json({ error: 'NR não encontrada' });
    const norma = normaRes.rows[0];

    const [familias, segmentos, riscos, produtos, total] = await Promise.all([
      query(`
        SELECT fr.nome, fr.cor_hex, fr.icone, COUNT(p.id) AS total
        FROM familias_risco fr
        JOIN produtos p ON p.familia_risco_id = fr.id AND 1=1 ${pf}
        JOIN produtos_nr pn ON pn.produto_id = p.id AND pn.norma_id = $1
        WHERE p.ativo = true
        GROUP BY fr.id, fr.nome, fr.cor_hex, fr.icone ORDER BY total DESC
      `, [norma.id]),
      query(`
        SELECT s.nome, COUNT(DISTINCT ps.produto_id) AS total
        FROM segmentos s
        JOIN produtos_segmentos ps ON ps.segmento_id = s.id
        JOIN produtos p ON p.id = ps.produto_id AND 1=1 ${pf}
        JOIN produtos_nr pn ON pn.produto_id = p.id AND pn.norma_id = $1
        GROUP BY s.id, s.nome ORDER BY total DESC
      `, [norma.id]),
      query(`
        SELECT r.nome, r.tipo, COUNT(DISTINCT pr.produto_id) AS total
        FROM riscos r
        JOIN produtos_riscos pr ON pr.risco_id = r.id
        JOIN produtos p ON p.id = pr.produto_id AND 1=1 ${pf}
        JOIN produtos_nr pn ON pn.produto_id = p.id AND pn.norma_id = $1
        GROUP BY r.id, r.nome, r.tipo ORDER BY total DESC
      `, [norma.id]),
      query(`
        SELECT p.id, p.sku, p.descricao, p.ca, p.ca_status, p.validade_ca,
               fr.nome AS familia_risco, fr.cor_hex
        FROM produtos p
        JOIN produtos_nr pn ON pn.produto_id = p.id AND pn.norma_id = $1
        LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
        WHERE p.ativo = true ${pf}
        ORDER BY p.sku LIMIT $2 OFFSET $3
      `, [norma.id, parseInt(limit), offset]),
      query(`
        SELECT COUNT(*) AS total FROM produtos p
        JOIN produtos_nr pn ON pn.produto_id = p.id AND pn.norma_id = $1
        WHERE p.ativo = true ${pf}
      `, [norma.id])
    ]);

    res.json({
      norma, familias: familias.rows, segmentos: segmentos.rows,
      riscos: riscos.rows, produtos: produtos.rows,
      total_produtos: parseInt(total.rows[0].total),
      pagination: { page: parseInt(page), limit: parseInt(limit), total: parseInt(total.rows[0].total), pages: Math.ceil(parseInt(total.rows[0].total) / parseInt(limit)) }
    });
  } catch (err) {
    console.error('Erro mapa NR:', err);
    res.status(500).json({ error: 'Erro ao buscar mapa da NR' });
  }
});

module.exports = router;
