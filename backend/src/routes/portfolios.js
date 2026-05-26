const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');

// GET /api/portfolios - lista portfólios acessíveis ao usuário
router.get('/', auth(), async (req, res) => {
  try {
    let sql = 'SELECT id, slug, nome, descricao, empresa, cor_tema, ativo FROM portfolios WHERE ativo = true ORDER BY id';
    const params = [];

    if (req.user.role !== 'analyst_admin') {
      sql = 'SELECT id, slug, nome, descricao, empresa, cor_tema, ativo FROM portfolios WHERE id = $1 AND ativo = true';
      params.push(req.user.portfolio_id);
    }

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar portfólios' });
  }
});

module.exports = router;
