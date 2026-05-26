#!/usr/bin/env node
/**
 * Atualiza validade_ca e ca_status dos produtos BUNZL com base no relatório MTE.
 *
 * Uso:
 *   npm run update:ca -- --portfolio=bunzl --file=/app/import/RelatorioCA_20260508_123434.csv
 *
 * O CSV do MTE usa separador ; e tem colunas:
 *   NR Registro CA | DATA DE VALIDADE | SITUACAO | ...
 */

require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const readline = require('readline');
const { query, pool } = require('../database/connection');

const IMPORT_DIR = path.resolve(process.env.IMPORT_DIR || '/app/import');

const log = {
  info:  (m) => console.log(`\x1b[36m[INFO]\x1b[0m ${m}`),
  ok:    (m) => console.log(`\x1b[32m[OK]\x1b[0m ${m}`),
  warn:  (m) => console.log(`\x1b[33m[WARN]\x1b[0m ${m}`),
  error: (m) => console.log(`\x1b[31m[ERROR]\x1b[0m ${m}`),
};

function parseArgs() {
  const args = process.argv.slice(2);
  const result = {};
  for (const arg of args) {
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq < 0) { result[arg.slice(2)] = true; continue; }
    result[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  return result;
}

// Normaliza número CA: extrai apenas dígitos para comparação
function normalizarCA(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  const digits = s.replace(/\D/g, '');
  return digits || null;
}

// Converte DD/MM/YYYY → Date
function parseDataBR(str) {
  if (!str) return null;
  const m = String(str).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}`);
  return isNaN(d.getTime()) ? null : d;
}

// Calcula status CA igual ao classifier
function calcularStatus(validadeCA) {
  if (!validadeCA) return 'valido';
  const hoje = new Date();
  const diffDays = Math.floor((validadeCA - hoje) / 86400000);
  if (diffDays < 0) return 'vencido';
  if (diffDays <= 90) return 'vencendo';
  return 'valido';
}

async function carregarCSV(filePath) {
  log.info(`Lendo CSV: ${filePath}`);
  const map = new Map(); // ca_norm → { validade, status }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: fs.createReadStream(filePath, { encoding: 'utf-8' }),
      crlfDelay: Infinity,
    });

    let lineNum = 0;
    let headers = null;
    let idxCA = -1, idxValidade = -1;
    let duplicatas = 0;

    rl.on('line', (line) => {
      // Remove BOM se houver
      const clean = line.replace(/^﻿/, '').trim();
      if (!clean) return;
      lineNum++;

      const cols = clean.split(';');

      if (lineNum === 1) {
        headers = cols.map(h => h.trim().toUpperCase());
        idxCA       = headers.findIndex(h => h.includes('NR REGISTRO CA') || h === 'CA');
        idxValidade = headers.findIndex(h => h.includes('DATA DE VALIDADE'));
        log.info(`Colunas detectadas — CA: col ${idxCA}, Validade: col ${idxValidade}`);
        if (idxCA < 0 || idxValidade < 0) {
          rl.close();
          reject(new Error('Colunas "NR Registro CA" ou "DATA DE VALIDADE" não encontradas no CSV.'));
        }
        return;
      }

      const caNorm    = normalizarCA(cols[idxCA]);
      const validade  = parseDataBR(cols[idxValidade]);

      if (!caNorm) return;

      if (map.has(caNorm)) {
        // Mantém a entrada com validade mais recente (CA pode ter renovações)
        const existing = map.get(caNorm);
        if (validade && existing.validade && validade > existing.validade) {
          map.set(caNorm, { validade, status: calcularStatus(validade) });
          duplicatas++;
        } else if (validade && !existing.validade) {
          map.set(caNorm, { validade, status: calcularStatus(validade) });
          duplicatas++;
        }
        return;
      }

      map.set(caNorm, { validade: validade || null, status: calcularStatus(validade) });
    });

    rl.on('close', () => {
      log.ok(`CSV carregado: ${map.size} CAs únicos (${duplicatas} atualizações por renovação)`);
      resolve(map);
    });

    rl.on('error', reject);
  });
}

async function main() {
  console.log('\n╔══════════════════════════════════════════════════╗');
  console.log('║  EPI System — Atualizar Vencimentos CA (MTE)    ║');
  console.log('╚══════════════════════════════════════════════════╝\n');

  const args = parseArgs();
  const portfolioSlug = args.portfolio || 'bunzl';

  // Resolve arquivo CSV
  let csvPath = args.file;
  if (!csvPath) {
    // Tenta encontrar automaticamente na pasta import
    const candidates = fs.readdirSync(IMPORT_DIR).filter(f => f.toLowerCase().includes('relatorioca') || f.toLowerCase().includes('ca_'));
    if (candidates.length > 0) {
      csvPath = path.join(IMPORT_DIR, candidates[0]);
      log.info(`Arquivo encontrado automaticamente: ${candidates[0]}`);
    } else {
      log.error('Arquivo CSV não especificado. Use: --file=/app/import/RelatorioCA_*.csv');
      process.exit(1);
    }
  }

  if (!path.isAbsolute(csvPath)) {
    csvPath = path.join(IMPORT_DIR, csvPath);
  }

  if (!fs.existsSync(csvPath)) {
    log.error(`Arquivo não encontrado: ${csvPath}`);
    process.exit(1);
  }

  // Resolve portfolio
  const pfRes = await query('SELECT id, nome FROM portfolios WHERE slug = $1', [portfolioSlug]);
  if (pfRes.rows.length === 0) {
    log.error(`Portfólio '${portfolioSlug}' não encontrado.`);
    process.exit(1);
  }
  const pf = pfRes.rows[0];
  log.ok(`Portfólio: ${pf.nome} (id=${pf.id})`);

  // Carrega mapa de vencimentos do CSV
  const caMap = await carregarCSV(csvPath);

  // Busca todos os produtos do portfólio que têm CA
  log.info('Buscando produtos com CA no portfólio...');
  const prodRes = await query(
    `SELECT id, ca FROM produtos WHERE portfolio_id = $1 AND ca IS NOT NULL AND ca != '' AND ca != 'N/A' AND ca != '0'`,
    [pf.id]
  );
  log.ok(`Encontrados ${prodRes.rows.length} produtos com CA.`);

  let atualizados = 0;
  let semMatch = 0;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    for (const prod of prodRes.rows) {
      const caNorm = normalizarCA(prod.ca);
      if (!caNorm) { semMatch++; continue; }

      const info = caMap.get(caNorm);
      if (!info) { semMatch++; continue; }

      await client.query(
        `UPDATE produtos SET validade_ca = $1, ca_status = $2, updated_at = NOW() WHERE id = $3`,
        [info.validade, info.status, prod.id]
      );
      atualizados++;
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    log.error(`Erro durante atualização: ${err.message}`);
    process.exit(1);
  } finally {
    client.release();
  }

  console.log('\n╔═════════════════════════════════════╗');
  console.log(`║  Portfólio: ${pf.nome.padEnd(23)}║`);
  console.log('╠═════════════════════════════════════╣');
  console.log(`║  CAs no CSV:     ${String(caMap.size).padEnd(18)}║`);
  console.log(`║  Produtos c/ CA: ${String(prodRes.rows.length).padEnd(18)}║`);
  console.log(`║  Atualizados:    ${String(atualizados).padEnd(18)}║`);
  console.log(`║  Sem match:      ${String(semMatch).padEnd(18)}║`);
  console.log('╚═════════════════════════════════════╝\n');

  if (semMatch > 0) {
    log.warn(`${semMatch} produtos não encontrados no CSV do MTE (CAs desconhecidos ou descontinuados).`);
  }

  await pool.end();
  process.exit(0);
}

main().catch(err => {
  log.error(`Falha crítica: ${err.message}`);
  console.error(err);
  process.exit(1);
});
