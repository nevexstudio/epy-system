const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const portfolio = require('../middleware/portfolio');

function pFilter(portfolioId, alias = 'p') {
  return portfolioId ? `AND ${alias}.portfolio_id = ${portfolioId}` : '';
}

// GET /api/riscos
router.get('/', auth(), portfolio, async (req, res) => {
  try {
    const pf = pFilter(req.portfolioId);
    const result = await query(`
      SELECT r.id, r.codigo, r.nome, r.tipo,
        COUNT(DISTINCT p.id) AS total_produtos,
        COUNT(DISTINCT p.familia_risco_id) AS total_familias
      FROM riscos r
      LEFT JOIN produtos_riscos pr ON pr.risco_id = r.id
      LEFT JOIN produtos p ON p.id = pr.produto_id AND p.ativo = true ${pf}
      GROUP BY r.id, r.codigo, r.nome, r.tipo
      ORDER BY total_produtos DESC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar riscos' });
  }
});

// GET /api/riscos/:codigo/detalhe
router.get('/:codigo/detalhe', auth(), portfolio, async (req, res) => {
  try {
    const { codigo } = req.params;
    const { page = 1, limit = 30 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const pf = pFilter(req.portfolioId);

    const riscoRes = await query('SELECT * FROM riscos WHERE codigo = $1', [codigo]);
    if (riscoRes.rows.length === 0) return res.status(404).json({ error: 'Risco não encontrado' });
    const risco = riscoRes.rows[0];

    const [nrs, familias, segmentos, produtos, total] = await Promise.all([
      query(`
        SELECT DISTINCT nr.codigo, nr.nome, COUNT(DISTINCT pn.produto_id) AS total
        FROM normas_nr nr
        JOIN produtos_nr pn ON pn.norma_id = nr.id
        JOIN produtos_riscos pr ON pr.produto_id = pn.produto_id AND pr.risco_id = $1
        JOIN produtos p ON p.id = pn.produto_id AND 1=1 ${pf}
        GROUP BY nr.id, nr.codigo, nr.nome ORDER BY total DESC
      `, [risco.id]),
      query(`
        SELECT fr.nome, fr.cor_hex, fr.icone, COUNT(p.id) AS total
        FROM familias_risco fr
        JOIN produtos p ON p.familia_risco_id = fr.id AND 1=1 ${pf}
        JOIN produtos_riscos pr ON pr.produto_id = p.id AND pr.risco_id = $1
        WHERE p.ativo = true
        GROUP BY fr.id, fr.nome, fr.cor_hex, fr.icone ORDER BY total DESC
      `, [risco.id]),
      query(`
        SELECT s.nome, COUNT(DISTINCT ps.produto_id) AS total
        FROM segmentos s
        JOIN produtos_segmentos ps ON ps.segmento_id = s.id
        JOIN produtos p ON p.id = ps.produto_id AND 1=1 ${pf}
        JOIN produtos_riscos pr ON pr.produto_id = p.id AND pr.risco_id = $1
        GROUP BY s.id, s.nome ORDER BY total DESC
      `, [risco.id]),
      query(`
        SELECT p.id, p.sku, p.descricao, p.ca, p.ca_status,
               fr.nome AS familia_risco, fr.cor_hex
        FROM produtos p
        JOIN produtos_riscos pr ON pr.produto_id = p.id AND pr.risco_id = $1
        LEFT JOIN familias_risco fr ON fr.id = p.familia_risco_id
        WHERE p.ativo = true ${pf}
        ORDER BY p.sku LIMIT $2 OFFSET $3
      `, [risco.id, parseInt(limit), offset]),
      query(`
        SELECT COUNT(*) AS total FROM produtos p
        JOIN produtos_riscos pr ON pr.produto_id = p.id AND pr.risco_id = $1
        WHERE p.ativo = true ${pf}
      `, [risco.id])
    ]);

    res.json({
      risco, nrs: nrs.rows, familias: familias.rows, segmentos: segmentos.rows,
      produtos: produtos.rows,
      pagination: { page: parseInt(page), limit: parseInt(limit), total: parseInt(total.rows[0].total), pages: Math.ceil(parseInt(total.rows[0].total) / parseInt(limit)) }
    });
  } catch (err) {
    console.error('Erro mapa risco:', err);
    res.status(500).json({ error: 'Erro ao buscar mapa de risco' });
  }
});

module.exports = router;
