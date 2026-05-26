#!/usr/bin/env node
/**
 * Seed — portfólios e usuários iniciais do sistema multiportfólio
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { query, pool } = require('../database/connection');

async function seed() {
  console.log('\n🌱 Executando seed multiportfólio...\n');

  // ── Portfólios ────────────────────────────────────────────────
  await query(`
    INSERT INTO portfolios (nome, slug, descricao, empresa, cor_tema) VALUES
      ('Bunzl EPI',       'bunzl', 'Portfólio de produtos EPI da Bunzl',          'Bunzl Brasil',    '#3B82F6'),
      ('SP Equipamentos', 'sp',    'Portfólio de produtos da SP Equipamentos',     'SP Equipamentos', '#10B981')
    ON CONFLICT (slug) DO UPDATE SET
      nome      = EXCLUDED.nome,
      cor_tema  = EXCLUDED.cor_tema,
      empresa   = EXCLUDED.empresa
  `);
  console.log('✅ Portfólios criados/atualizados');

  // ── Carregar IDs ──────────────────────────────────────────────
  const pRes = await query('SELECT id, slug FROM portfolios WHERE slug IN ($1,$2)', ['bunzl', 'sp']);
  const pfMap = Object.fromEntries(pRes.rows.map(r => [r.slug, r.id]));

  // ── Usuários ──────────────────────────────────────────────────
  const SALT = 10;
  const users = [
    {
      nome: 'Cauã Bunzl',
      email: 'caua@bunzl',
      senha: 'Bunzl@123',
      perfil: 'comercial',
      role: 'portfolio_user',
      portfolio_id: pfMap['bunzl']
    },
    {
      nome: 'Cauã SP',
      email: 'caua@sp',
      senha: 'Sp@123',
      perfil: 'comercial',
      role: 'portfolio_user',
      portfolio_id: pfMap['sp']
    },
    {
      nome: 'Admin Analista',
      email: 'admin@analista',
      senha: 'Admin@123',
      perfil: 'admin',
      role: 'analyst_admin',
      portfolio_id: null
    }
  ];

  for (const u of users) {
    const hash = await bcrypt.hash(u.senha, SALT);
    await query(`
      INSERT INTO usuarios (nome, email, senha_hash, perfil, role, portfolio_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (email) DO UPDATE SET
        nome         = EXCLUDED.nome,
        senha_hash   = EXCLUDED.senha_hash,
        perfil       = EXCLUDED.perfil,
        role         = EXCLUDED.role,
        portfolio_id = EXCLUDED.portfolio_id
    `, [u.nome, u.email, hash, u.perfil, u.role, u.portfolio_id]);
    console.log(`✅ Usuário: ${u.email}`);
  }

  console.log('\n✨ Seed concluído!\n');
  await pool.end();
}

seed().catch(err => {
  console.error('❌ Erro no seed:', err);
  process.exit(1);
});
