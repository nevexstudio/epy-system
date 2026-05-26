require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const { pool, query } = require('./database/connection');
const { runMigrations } = require('./database/migrate');

const app = express();
const PORT = process.env.PORT || 4000;

// Confia no primeiro proxy (Nginx) para leitura correta de X-Forwarded-For
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.CORS_ORIGIN || '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'], allowedHeaders: ['Content-Type', 'Authorization'] }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 500, standardHeaders: true });
app.use('/api/', limiter);

async function healthCheck(req, res) {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '2.0.0' });
  } catch {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
}

app.get('/health', healthCheck);
app.get('/api/health', healthCheck);

app.use('/api/auth',        require('./routes/auth'));
app.use('/api/portfolios',  require('./routes/portfolios'));
app.use('/api/produtos',    require('./routes/produtos'));
app.use('/api/dashboard',   require('./routes/dashboard'));
app.use('/api/normas',      require('./routes/normas'));
app.use('/api/riscos',      require('./routes/riscos'));
app.use('/api/conhecimento',require('./routes/conhecimento'));
app.use('/api/comparativo',  require('./routes/comparativo'));
app.use('/api/inteligencia', require('./routes/inteligencia'));

app.use((req, res) => res.status(404).json({ error: 'Rota não encontrada' }));
app.use((err, req, res, next) => { console.error('Unhandled error:', err); res.status(500).json({ error: 'Erro interno do servidor' }); });

// ── Seed automático ───────────────────────────────────────────
async function runSeed() {
  try {
    // Garante portfólios
    await query(`
      INSERT INTO portfolios (nome, slug, descricao, empresa, cor_tema) VALUES
        ('Bunzl EPI',       'bunzl', 'Portfólio de produtos EPI da Bunzl',      'Bunzl Brasil',    '#3B82F6'),
        ('SP Equipamentos', 'sp',    'Portfólio de produtos da SP Equipamentos', 'SP Equipamentos', '#10B981')
      ON CONFLICT (slug) DO UPDATE SET nome=EXCLUDED.nome, cor_tema=EXCLUDED.cor_tema
    `);

    const pRes = await query("SELECT id, slug FROM portfolios WHERE slug IN ('bunzl','sp')");
    const pfMap = Object.fromEntries(pRes.rows.map(r => [r.slug, r.id]));

    const users = [
      { nome: 'Cauã Bunzl',    email: 'caua@bunzl',    senha: process.env.SEED_PASS_BUNZL || 'Bunzl@123', perfil: 'comercial', role: 'portfolio_user', portfolio_id: pfMap['bunzl'] },
      { nome: 'Cauã SP',       email: 'caua@sp',       senha: process.env.SEED_PASS_SP    || 'Sp@123',    perfil: 'comercial', role: 'portfolio_user', portfolio_id: pfMap['sp']    },
      { nome: 'Admin Analista',email: 'admin@analista', senha: process.env.SEED_PASS_ADMIN || 'Admin@123', perfil: 'admin',     role: 'analyst_admin',  portfolio_id: null           }
    ];

    for (const u of users) {
      const existing = await query('SELECT id FROM usuarios WHERE email = $1', [u.email]);
      if (existing.rows.length === 0) {
        const hash = await bcrypt.hash(u.senha, 10);
        await query(
          'INSERT INTO usuarios (nome, email, senha_hash, perfil, role, portfolio_id) VALUES ($1,$2,$3,$4,$5,$6)',
          [u.nome, u.email, hash, u.perfil, u.role, u.portfolio_id]
        );
        console.log(`✅ Usuário criado: ${u.email}`);
      } else {
        // Garante role e portfolio_id mesmo se usuário já existia
        await query(
          'UPDATE usuarios SET role=$1, portfolio_id=$2 WHERE email=$3',
          [u.role, u.portfolio_id, u.email]
        );
      }
    }
    console.log('✅ Seed multiportfólio concluído');
  } catch (err) {
    console.warn('⚠️  Seed parcial (pode ser primeira execução):', err.message);
  }
}

async function start() {
  let retries = 10;
  while (retries > 0) {
    try {
      await pool.query('SELECT 1');
      console.log('✅ PostgreSQL conectado');
      break;
    } catch {
      retries--;
      console.log(`⏳ Aguardando PostgreSQL... (${retries} tentativas restantes)`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  if (retries === 0) { console.error('❌ Falha ao conectar ao PostgreSQL'); process.exit(1); }

  await runMigrations();
  await runSeed();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 EPI System Backend v2.0 (Multiportfólio) na porta ${PORT}\n`);
  });
}

start();
