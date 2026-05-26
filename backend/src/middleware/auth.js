const jwt = require('jsonwebtoken');

/**
 * Middleware de autenticação + autorização por perfil
 * @param {string[]} perfisPermitidos - ['admin', 'comercial', ...] (vazio = qualquer autenticado)
 * @param {string[]} rolesPermitidos  - ['analyst_admin', 'portfolio_user'] (vazio = qualquer)
 */
const auth = (perfisPermitidos = [], rolesPermitidos = []) => (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token não fornecido' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;

    if (perfisPermitidos.length > 0 && !perfisPermitidos.includes(decoded.perfil)) {
      return res.status(403).json({ error: 'Acesso negado para este perfil' });
    }

    if (rolesPermitidos.length > 0 && !rolesPermitidos.includes(decoded.role)) {
      return res.status(403).json({ error: 'Acesso negado para este papel' });
    }

    next();
  } catch {
    return res.status(401).json({ error: 'Token inválido ou expirado' });
  }
};

module.exports = auth;
