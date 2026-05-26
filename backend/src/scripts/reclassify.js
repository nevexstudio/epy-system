#!/usr/bin/env node
/**
 * Re-classifica todos os produtos usando o classificador atualizado.
 * Roda em batch para não sobrecarregar o banco.
 */
require('dotenv').config();
const { query, pool } = require('../database/connection');
const { classificarProduto } = require('../utils/classifier_v2');

const BATCH = 500;

async function getFamiliaId(cache, codigo) {
  if (cache[codigo] !== undefined) return cache[codigo];
  const r = await query('SELECT id FROM familias_risco WHERE codigo = $1', [codigo]);
  cache[codigo] = r.rows[0]?.id || null;
  return cache[codigo];
}
async function getNrId(cache, codigo) {
  if (cache[codigo] !== undefined) return cache[codigo];
  const r = await query('SELECT id FROM normas_nr WHERE codigo = $1', [codigo]);
  cache[codigo] = r.rows[0]?.id || null;
  return cache[codigo];
}
async function getSegId(cache, codigo) {
  if (cache[codigo] !== undefined) return cache[codigo];
  const r = await query('SELECT id FROM segmentos WHERE codigo = $1', [codigo]);
  cache[codigo] = r.rows[0]?.id || null;
  return cache[codigo];
}
async function getRiscoId(cache, codigo) {
  if (cache[codigo] !== undefined) return cache[codigo];
  const r = await query('SELECT id FROM riscos WHERE codigo = $1', [codigo]);
  cache[codigo] = r.rows[0]?.id || null;
  return cache[codigo];
}

async function main() {
  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║   EPI System — Re-classificação em Batch     ║');
  console.log('╚══════════════════════════════════════════════╝\n');

  const totalRes = await query('SELECT COUNT(*) FROM produtos');
  const total = parseInt(totalRes.rows[0].count);
  console.log(`Total de produtos: ${total}`);

  const familiaCache = {}, nrCache = {}, segCache = {}, riscoCache = {};
  let offset = 0, processados = 0, alterados = 0;

  while (offset < total) {
    const rows = await query(
      'SELECT id, sku, descricao FROM produtos ORDER BY id LIMIT $1 OFFSET $2',
      [BATCH, offset]
    );
    if (rows.rows.length === 0) break;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const p of rows.rows) {
        const classif = classificarProduto(p.descricao, p.sku);

        const familiaId  = await getFamiliaId(familiaCache,  classif.familia);
        const nrId       = await getNrId(nrCache,             classif.nr_principal);
        const segId      = await getSegId(segCache,           classif.segmentos[0] || 'geral');
        const riscoId    = await getRiscoId(riscoCache,       classif.riscos[0] || 'geral');

        await client.query(`
          UPDATE produtos SET
            familia_risco_id       = $1,
            nr_principal_id        = $2,
            segmento_id            = $3,
            risco_principal_id     = $4,
            aplicacao              = $5,
            argumento_comercial    = $6,
            classificado_auto      = $7,
            confianca_classificacao= $8,
            updated_at             = NOW()
          WHERE id = $9
        `, [familiaId, nrId, segId, riscoId,
            classif.aplicacao, classif.argumento,
            classif.classificado, classif.confianca, p.id]);

        // Atualiza NRs relacionadas
        await client.query('DELETE FROM produtos_nr WHERE produto_id = $1', [p.id]);
        for (let i = 0; i < classif.nrs.length; i++) {
          const nrRowId = await getNrId(nrCache, classif.nrs[i]);
          if (nrRowId) {
            await client.query(
              'INSERT INTO produtos_nr (produto_id, norma_id, is_principal) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
              [p.id, nrRowId, i === 0]
            );
          }
        }

        // Atualiza riscos
        await client.query('DELETE FROM produtos_riscos WHERE produto_id = $1', [p.id]);
        for (let i = 0; i < classif.riscos.length; i++) {
          const rId = await getRiscoId(riscoCache, classif.riscos[i]);
          if (rId) {
            await client.query(
              'INSERT INTO produtos_riscos (produto_id, risco_id, is_principal) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
              [p.id, rId, i === 0]
            );
          }
        }

        // Atualiza segmentos
        await client.query('DELETE FROM produtos_segmentos WHERE produto_id = $1', [p.id]);
        for (const segCod of classif.segmentos) {
          const sId = await getSegId(segCache, segCod);
          if (sId) {
            await client.query(
              'INSERT INTO produtos_segmentos (produto_id, segmento_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
              [p.id, sId]
            );
          }
        }

        if (classif.classificado) alterados++;
        processados++;
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`Erro no batch offset ${offset}:`, err.message);
    } finally {
      client.release();
    }

    offset += BATCH;
    const pct = Math.min(100, Math.floor((processados / total) * 100));
    const bar = '█'.repeat(Math.floor(pct / 5)) + '░'.repeat(20 - Math.floor(pct / 5));
    process.stdout.write(`\r[${bar}] ${pct}% (${processados}/${total})`);
  }

  console.log('\n');

  // Relatório final
  const dist = await query(`
    SELECT fr.codigo, COUNT(*) as total
    FROM produtos p
    JOIN familias_risco fr ON fr.id = p.familia_risco_id
    GROUP BY fr.codigo ORDER BY total DESC
  `);

  console.log('╔══════════════════════════════════╗');
  console.log('║  Distribuição por Família        ║');
  console.log('╠══════════════════════════════════╣');
  dist.rows.forEach(r => {
    const pct = Math.round((r.total / total) * 100);
    console.log(`║  ${r.codigo.padEnd(18)} ${String(r.total).padStart(6)}  (${String(pct).padStart(2)}%) ║`);
  });
  console.log('╠══════════════════════════════════╣');
  console.log(`║  Classificados: ${String(alterados).padStart(6)} / ${total}  ║`);
  console.log('╚══════════════════════════════════╝\n');

  await pool.end();
}

main().catch(err => { console.error(err); process.exit(1); });
