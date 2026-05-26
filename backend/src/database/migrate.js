/**
 * Runner de migrations idempotente.
 * Lê todos os arquivos .sql de /migrations em ordem alfabética e aplica os que ainda não foram executados.
 */
const fs = require('fs');
const path = require('path');
const { pool } = require('./connection');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function runMigrations() {
  const client = await pool.connect();
  try {
    // Tabela de controle de migrations
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    const files = fs.readdirSync(MIGRATIONS_DIR)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const applied = await client.query(
        'SELECT 1 FROM schema_migrations WHERE filename = $1', [file]
      );
      if (applied.rows.length > 0) continue;

      console.log(`📦 Aplicando migration: ${file}`);
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');

      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING', [file]
        );
        await client.query('COMMIT');
        console.log(`✅ Migration aplicada: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        // Se a migration falhou por já existir (idempotente), registra mesmo assim
        if (err.message.includes('already exists') || err.message.includes('duplicate')) {
          await client.query(
            'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING', [file]
          );
          console.log(`⚠️  Migration ${file} parcialmente aplicada (objetos já existiam)`);
        } else {
          console.error(`❌ Falha na migration ${file}:`, err.message);
          // Não falha o boot — tenta continuar
        }
      }
    }
  } finally {
    client.release();
  }
}

module.exports = { runMigrations };
