const { query } = require('../database/connection');

/**
 * Resolve qual portfolio_id usar na query com base no usuário logado.
 *
 * - analyst_admin: pode passar ?portfolio=bunzl|sp  (null = todos)
 * - portfolio_user: sempre usa o portfolio_id do JWT (query param ignorado)
 *
 * Define req.portfolioId (integer | null) e req.portfolioSlug (string | null).
 */
const portfolioMiddleware = async (req, res, next) => {
  try {
    const user = req.user;

    if (user.role === 'analyst_admin') {
      const slug = req.query.portfolio;
      // 'comparativo' é o modo de visão cruzada do admin → trata como 'all' (sem filtro)
      if (!slug || slug === 'all' || slug === 'comparativo') {
        req.portfolioId = null;
        req.portfolioSlug = 'all';
        return next();
      }
      const result = await query('SELECT id, slug FROM portfolios WHERE slug = $1 AND ativo = true', [slug]);
      if (result.rows.length === 0) {
        return res.status(400).json({ error: `Portfólio '${slug}' não encontrado` });
      }
      req.portfolioId = result.rows[0].id;
      req.portfolioSlug = result.rows[0].slug;
    } else {
      // portfolio_user: usa o portfolio_id do JWT, sem exceção
      if (!user.portfolio_id) {
        return res.status(403).json({ error: 'Usuário sem portfólio associado' });
      }
      req.portfolioId = user.portfolio_id;
      req.portfolioSlug = user.portfolio_slug;
    }

    next();
  } catch (err) {
    console.error('Portfolio middleware error:', err);
    res.status(500).json({ error: 'Erro ao verificar portfólio' });
  }
};

module.exports = portfolioMiddleware;
