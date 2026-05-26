const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../database/connection');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, senha } = req.body;
    if (!email || !senha) return res.status(400).json({ error: 'Email e senha obrigatórios' });

    const result = await query(`
      SELECT u.id, u.nome, u.email, u.senha_hash, u.perfil, u.ativo,
             u.role, u.portfolio_id,
             p.slug AS portfolio_slug, p.nome AS portfolio_nome, p.cor_tema AS portfolio_cor
      FROM usuarios u
      LEFT JOIN portfolios p ON p.id = u.portfolio_id
      WHERE u.email = $1
    `, [email.toLowerCase().trim()]);

    if (result.rows.length === 0) return res.status(401).json({ error: 'Credenciais inválidas' });

    const user = result.rows[0];
    if (!user.ativo) return res.status(401).json({ error: 'Usuário inativo' });

    const senhaValida = await bcrypt.compare(senha, user.senha_hash);
    if (!senhaValida) return res.status(401).json({ error: 'Credenciais inválidas' });

    await query('UPDATE usuarios SET ultimo_acesso = NOW() WHERE id = $1', [user.id]);

    // Para analyst_admin: buscar todos os portfólios disponíveis
    let portfolios = [];
    if (user.role === 'analyst_admin') {
      const pRes = await query('SELECT id, slug, nome, cor_tema FROM portfolios WHERE ativo = true ORDER BY id');
      portfolios = pRes.rows;
    }

    const payload = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      perfil: user.perfil,
      role: user.role || 'portfolio_user',
      portfolio_id: user.portfolio_id,
      portfolio_slug: user.portfolio_slug,
      portfolio_nome: user.portfolio_nome,
      portfolio_cor: user.portfolio_cor
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '8h'
    });

    res.json({
      token,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        perfil: user.perfil,
        role: payload.role,
        portfolio_id: user.portfolio_id,
        portfolio_slug: user.portfolio_slug,
        portfolio_nome: user.portfolio_nome,
        portfolio_cor: user.portfolio_cor,
        portfolios
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// GET /api/auth/me
router.get('/me', require('../middleware/auth')(), async (req, res) => {
  try {
    const result = await query(`
      SELECT u.id, u.nome, u.email, u.perfil, u.role, u.portfolio_id,
             p.slug AS portfolio_slug, p.nome AS portfolio_nome, p.cor_tema AS portfolio_cor
      FROM usuarios u
      LEFT JOIN portfolios p ON p.id = u.portfolio_id
      WHERE u.id = $1
    `, [req.user.id]);

    if (result.rows.length === 0) return res.status(404).json({ error: 'Usuário não encontrado' });

    const user = result.rows[0];
    let portfolios = [];
    if (user.role === 'analyst_admin') {
      const pRes = await query('SELECT id, slug, nome, cor_tema FROM portfolios WHERE ativo = true ORDER BY id');
      portfolios = pRes.rows;
    }

    res.json({ user: { ...user, portfolios } });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar usuário' });
  }
});

module.exports = router;
