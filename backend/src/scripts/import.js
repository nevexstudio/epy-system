#!/usr/bin/env node
/**
 * Importador de Produtos — EPI System Multiportfólio
 * Uso: npm run import:produtos -- --portfolio=bunzl --file=/import/arquivo.xlsx
 */

require('dotenv').config();
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');
const { query, pool } = require('../database/connection');
const { classificarProduto, gerarPalavrasChave, calcularStatusCA, parseDate } = require('../utils/classifier_v2');

const IMPORT_DIR = path.resolve(process.env.IMPORT_DIR || '/app/import');
const BATCH_SIZE = 500;

const log = {
  info: (msg) => console.log(`\x1b[36m[INFO]\x1b[0m ${msg}`),
  ok: (msg) => console.log(`\x1b[32m[OK]\x1b[0m ${msg}`),
  warn: (msg) => console.log(`\x1b[33m[WARN]\x1b[0m ${msg}`),
  error: (msg) => console.log(`\x1b[31m[ERROR]\x1b[0m ${msg}`),
  progress: (current, total) => {
    const pct = Math.floor((current / total) * 100);
    const bar = '█'.repeat(Math.floor(pct / 5)) + '░'.repeat(20 - Math.floor(pct / 5));
    process.stdout.write(`\r\x1b[36m[PROGRESS]\x1b[0m [${bar}] ${pct}% (${current}/${total})`);
  }
};

function parseArgs() {
  const args = process.argv.slice(2);
  const result = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    if (eqIdx < 0) { result[arg.slice(2)] = true; continue; }
    const key = arg.slice(2, eqIdx);
    let val = arg.slice(eqIdx + 1);
    // Concatena tokens seguintes que não são flags (suporta caminhos com espaço)
    while (i + 1 < args.length && !args[i + 1].startsWith('--')) {
      i++;
      val += ' ' + args[i];
    }
    result[key] = val;
  }
  return result;
}

async function resolvePortfolio(slug) {
  const res = await query('SELECT id, slug, nome FROM portfolios WHERE slug = $1 AND ativo = true', [slug]);
  if (res.rows.length === 0) {
    log.error(`Portfólio '${slug}' não encontrado ou inativo.`);
    log.info('Portfólios disponíveis:');
    const all = await query('SELECT slug, nome FROM portfolios ORDER BY id');
    all.rows.forEach(p => log.info(`  --portfolio=${p.slug}  →  ${p.nome}`));
    return null;
  }
  return res.rows[0];
}

async function findExcelFile(filePath) {
  if (filePath) {
    let abs;
    if (path.isAbsolute(filePath)) {
      // /import/foo.xlsx → /app/import/foo.xlsx (alias Docker)
      abs = filePath.startsWith('/import/') ? path.join('/app/import', filePath.slice(8)) : filePath;
    } else {
      abs = path.join(IMPORT_DIR, filePath);
    }
    if (!fs.existsSync(abs)) { log.error(`Arquivo não encontrado: ${abs}`); return null; }
    return abs;
  }

  if (!fs.existsSync(IMPORT_DIR)) { fs.mkdirSync(IMPORT_DIR, { recursive: true }); log.warn(`Pasta /import criada. Coloque o arquivo Excel e execute novamente.`); return null; }

  const files = fs.readdirSync(IMPORT_DIR)
    .filter(f => f.match(/\.(xlsx|xls|xlsm)$/i))
    .map(f => path.join(IMPORT_DIR, f));

  if (files.length === 0) { log.warn(`Nenhum arquivo Excel em ${IMPORT_DIR}`); return null; }
  if (files.length > 1) log.warn('Múltiplos arquivos encontrados. Usando o mais recente.');
  return files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
}

async function loadDomainData() {
  log.info('Carregando dados de domínio...');
  const [familias, normas, riscos, segmentos, marcas] = await Promise.all([
    query('SELECT id, codigo FROM familias_risco'),
    query('SELECT id, codigo FROM normas_nr'),
    query('SELECT id, codigo FROM riscos'),
    query('SELECT id, codigo FROM segmentos'),
    query('SELECT id, codigo FROM marcas')
  ]);
  return {
    familias: Object.fromEntries(familias.rows.map(r => [r.codigo, r.id])),
    normas:   Object.fromEntries(normas.rows.map(r => [r.codigo, r.id])),
    riscos:   Object.fromEntries(riscos.rows.map(r => [r.codigo, r.id])),
    segmentos:Object.fromEntries(segmentos.rows.map(r => [r.codigo, r.id])),
    marcas:   Object.fromEntries(marcas.rows.map(r => [r.codigo, r.id]))
  };
}

// Carrega mapeamento NUMERO→NOME e SIGLA→NOME a partir de marca.xlsx
async function loadMarcaMapping() {
  const mapFile = path.join(IMPORT_DIR, 'marca.xlsx');
  if (!fs.existsSync(mapFile)) {
    log.warn('marca.xlsx não encontrado em /import — números de fornecedor SP não serão convertidos');
    return {};
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(mapFile);
  const sheet = wb.worksheets[0];
  const map = {};
  sheet.eachRow(row => {
    const colA = String(row.getCell(1).value || '').trim(); // "SIGLA": "NUMERO"
    const colB = String(row.getCell(2).value || '').trim(); // "SIGLA": "NOME"
    const mA = colA.match(/"([^"]+)":\s*"([^"]+)"/);
    const mB = colB.match(/"([^"]+)":\s*"([^"]+)"/);
    if (mA && mB && mA[1] === mB[1]) {
      const numero = mA[2].replace(/^0+/, '') || mA[2]; // sem zeros à esquerda
      const numeroZero = mA[2];                          // com zeros originais
      const nome = mB[2];
      map[numero]     = nome;
      map[numeroZero] = nome;
      map[mA[1]]      = nome; // sigla também resolve
    }
  });
  log.ok(`Mapa de marcas: ${Object.keys(map).length} entradas (marca.xlsx)`);
  return map;
}

// Palavras de ruído que aparecem APÓS o nome da marca em razões sociais brasileiras.
// Stripped do final da string iterativamente até restar só o nome da marca.
const MARCA_NOISE = new Set([
  // Tipos jurídicos (todas as variações)
  'LTDA','LTD','LIMITADA','LIMITADO','SA','EIRELI','ME','EPP','SS','JUDICIAL','REC',
  'SDN','BHD', // sufixos malaios
  'ADMINISTRADORA','ADMINISTRADOR',
  // Atividade empresarial
  'IND','INDUSTRIA','INDUSTRIAS','INDUSTRIAL',
  'COM','COMERC','COMERCIO','COMERCIAL',
  'IMP','IMPORTADORA','IMPORTACAO','IMPORTACOES',
  'EXP','EXPORTACAO','EXPORTACOES','EXPORTADORA',
  'DIST','DISTRIBUIDORA','DISTRIBUIDORAS','DISTRIBUICAO',
  'REP','REPR','REPRES','REPRESENTACAO','REPRESENTACOES',
  'SERV','SERVICO','SERVICOS',
  'TECNOLOGIA','TEC','TECN','INFORMATICA','INF',
  'SISTEMAS','SOLUCOES','SOLUCAO',
  // Produtos/setor EPI
  'EQUIP','EQUIPE','EQUIPAMENTO','EQUIPAMENTOS',
  'PROT','PROTECAO','PROTECOES','PROTETOR','PROTETORES',
  'SEGUR','SEGURANCA',
  'INDIV','INDIVID','INDIVIDUAL',
  'EPI','EPIS','EPC',
  'TRABALHO','TRAB',
  'ARTIGOS','PRODUTOS','PRODUTO',
  'ACESSORIOS','ACESSO','ACESS','COMPONENTES',
  'EMBALAGEM','EMBALAGENS','EMBALAG',
  'PLASTICAS','PLASTICO','PLASTICOS',
  'PAPEIS','PAPEL','TECIDOS','TECIDO',
  'CALCADOS','VESTUARIO','UNIFORMES','UNIFORME','TEXTEIS',
  'ESPORTIVOS','ESPORTIVO','PREDIAIS',
  'ARMAZENAGEM','MEDICAMENTOS','MEDICAMENTO',
  'FILMES','OPTIC','OPTICA','GRAFICAS','GRAFICA','ARTES',
  'ETIQUETAS','ETIQUETA','IMPRESSAO',
  'INSTR','INSTRUMENTO','INSTRUMENTOS',
  'ELET','ELETRICO','ELETRICA','ELETRONICOS',
  'QUIMICA','QUIMICO',
  'IMPREGNADORA','IMPREGNACAO',
  'CAL','CALCADOS',
  // Materiais/produtos descartáveis e outras categorias
  'DESCARTAVEIS','DESCARTAVEL','IMPERMEAVEL','IMPERMEAVEIS','IMPER',
  'SUPRIMENTOS','SUPRIMENTO','SUPRIMENT',
  'ESTOPAS','ESTOPA','CONFECCAO','CONFECCOES',
  'TINTA','TINTAS','REPRES','COMERCIAIS',
  'SINAL','SINALIZACAO','SINAIS',
  'FITA','FITAS','PLAST',
  'ACABAMENTO','ACABAMENTOS',
  'MATERIAIS','MATERIAL',
  'CAIXAS','CAIXA',
  'ROUPAS','ROUPA','ACESSORIO','ACESSORIOS',
  'AGUA','MINERAL',
  'BENS','ATIVOS',
  'RESGATE',
  'SERIGRAFICAS','SERIGRAFICA','SERIGRAFICO',
  'PROF', // profissional (abrev)
  'INDL', // industrial/individual (abrev)
  'ATAC', // atacado (abrev)
  'DISTRIBUID', // distribuidora truncada
  'SEGU', // segurança truncada
  // Ergonomia / outros setores
  'ERGONOMICO','ERGONOMICA','ERGO',
  'MEDICO','MEDICOS','MEDICA','MEDICAS',
  'PLACAS','PLACA',
  // Sufixos de empresas estrangeiras
  'TECHNOLOGY','TECHNOLOGIES','TECH',
  'MATERIAL','MATERIALS',
  'PRODUCTS','PRODUCT',
  'GARMENTS','GARMENT',
  'REFLECTING',
  'PROTECTION','PROTECTIONS',
  'SAFETY',
  'CO',
  // Preposições/conjunções no final
  'DO','DA','DE','DOS','DAS','E','PARA','A','C','I','P','S','L','T',
  'EM','AO','AOS',
  // Abreviações de 2 letras comuns em razões sociais
  'EQ','EP','EC','IC','CI','IN',
  // Truncações comuns (VARCHAR antigo cortava em 40 chars)
  'INDIVI','INDIVID','EIRELE','ERIELI','EIREL','TECNO','RECJUDICIAL',
  // Localização
  'BRASIL','BRASILEIRA','BRASILEIRO','NACIONAL',
  // Siglas de estado que aparecem como sufixo
  'BA','SP','RJ','MG','RS','PR','SC','GO','PE',
  // Outras abreviações comuns
  'INST','CAP','REPR','ART','COMER','COND','AR',
  'FAB','FABRIC','FABRICANTE','FABRICACAO','ARMAZ',
]);

function normalizeMarcaCodigo(nome) {
  if (!nome) return '';
  let s = nome
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // remove acentos
    .toUpperCase()
    .replace(/[.,\-\/&()']/g, ' ')                    // pontuação → espaço
    .replace(/\b\d{5,}\b/g, ' ')                      // remove CPF/CNPJ/números longos
    .replace(/\s+/g, ' ')
    .trim();

  // Passo 1: Strip palavras de ruído do FINAL, iterativamente
  let changed = true;
  while (changed && s.includes(' ')) {
    changed = false;
    const words = s.split(' ');
    const last = words[words.length - 1];
    if (MARCA_NOISE.has(last) || /^\d+$/.test(last)) {
      words.pop();
      s = words.join(' ').trim();
      changed = true;
    }
  }

  // Passo 2: Se ainda > 2 palavras, corta na primeira palavra de ruído encontrada da esquerda
  const words = s.split(' ');
  if (words.length > 2) {
    const cutIdx = words.findIndex(w => MARCA_NOISE.has(w) || /^\d+$/.test(w));
    if (cutIdx > 0) {
      s = words.slice(0, cutIdx).join(' ');
    } else if (cutIdx === -1) {
      // Nenhuma palavra de ruído → pega só a primeira (nome raiz da marca)
      s = words[0];
    }
  }

  return s || nome.toUpperCase().trim();
}

async function ensureMarca(codigoMarca, domain) {
  if (!codigoMarca) return null;
  const raw = String(codigoMarca).trim();
  if (!raw || raw === '0') return null;
  const cod = normalizeMarcaCodigo(raw).substring(0, 150);
  if (domain.marcas[cod]) return domain.marcas[cod];
  try {
    const res = await query('INSERT INTO marcas (codigo, nome) VALUES ($1, $2) ON CONFLICT (codigo) DO UPDATE SET codigo=EXCLUDED.codigo RETURNING id', [cod, cod]);
    domain.marcas[cod] = res.rows[0].id;
    return res.rows[0].id;
  } catch { return null; }
}

async function processRow(row, headers, domain, errors, portfolioId) {
  try {
    const get = (name) => { const idx = headers.indexOf(name); return idx >= 0 ? row[idx] : undefined; };

    const sku = String(get('Código') || '').trim();
    const descricao = String(get('Descrição') || '').trim();
    if (!sku || !descricao || sku === 'Código' || descricao === 'Descrição' || sku.length < 2) return null;

    const tipo = String(get('Tipo') || '').trim();
    const compete = String(get('Compete') || '').trim();
    const armazem = String(get('Armazem Padrão') || '').trim();
    const bloqueado = String(get('Blqueado') || '2').trim();
    const segundaUm = String(get('Segunda UM') || '').trim();
    const pesoLiq = parseFloat(get('Peso Liquido')) || 0;
    const pesoBru = parseFloat(get('Peso Bruto')) || 0;
    const fatorConv = parseFloat(get('Fator de Conversão')) || 0;
    const tipoConv = String(get('Tipo de Conversão') || '').trim();
    const fornecedor = String(get('Fornecedor padrão') || '').trim();
    const lojaCanal = String(get('Loja Canal') || '').trim();
    const canal = String(get('Canal') || '').trim();
    const codLinha = String(get('Cod. Linha') || '').trim();
    const marcaRaw = String(get('Marca Produto') || '').trim();
    // Converte número Protheus para nome via marca.xlsx (ex: "001" → "3M")
    const marcaCod = domain.marcaNumToNome[marcaRaw] || domain.marcaNumToNome[marcaRaw.replace(/^0+/, '')] || marcaRaw;
    const prodVenda = String(get('Prod Venda') || 'S').trim();
    const origem = String(get('Origem') || '').trim();
    const qtdEmb = parseInt(get('Qtd Embalagem')) || 1;
    const prazoEntrega = parseInt(get('Prazo Entrega')) || 0;
    const obs = String(get('Observação') || '').trim() || null;
    const obsInt = String(get('Observação Interna') || '').trim() || null;
    const caRaw = String(get('CA') || '').trim();
    const validadeRaw = get('Venc.Certificado');
    const codComercial = String(get('Cod Comercial') || '').trim() || null;
    const bloqCompras = String(get('Bloq Compras') || 'N').trim();
    const tipoBloq = String(get('Tipo Bloqueio') || '').trim() || null;
    const customizado = String(get('Customizado') || '').trim() || null;
    const garantia = String(get('Garantia') || '').trim() || null;

    const ca = (caRaw && caRaw !== 'N/A' && caRaw !== 'NÃO PREENCHIDO' && caRaw !== '0') ? caRaw : null;
    const validadeCA = parseDate(validadeRaw);
    const caStatus = calcularStatusCA(caRaw, validadeCA);
    const ativo = bloqueado !== '1';

    const classif = classificarProduto(descricao, sku);
    const palavrasChave = gerarPalavrasChave(descricao, sku);

    const familiaId  = domain.familias[classif.familia] || domain.familias['geral'];
    const nrId       = domain.normas[classif.nr_principal] || domain.normas['NR-6'];
    const marcaId    = await ensureMarca(marcaCod, domain);
    const segmentoId = domain.segmentos[classif.segmentos[0] || 'geral'] || domain.segmentos['geral'];
    const riscoId    = domain.riscos[classif.riscos[0] || 'geral'] || domain.riscos['geral'];

    return {
      portfolio_id: portfolioId,
      sku, descricao, tipo, compete,
      armazem_padrao: armazem, segunda_um: segundaUm,
      peso_liquido: pesoLiq, peso_bruto: pesoBru,
      fator_conversao: fatorConv, tipo_conversao: tipoConv,
      fornecedor_padrao: fornecedor || null, loja_canal: lojaCanal || null,
      canal: canal || null, cod_linha: codLinha || null, origem: origem || null,
      qtd_embalagem: qtdEmb, prazo_entrega: prazoEntrega,
      observacao: obs, observacao_interna: obsInt,
      ca, validade_ca: validadeCA, ca_status: caStatus,
      cod_comercial: codComercial, bloq_compras: bloqCompras,
      tipo_bloqueio: tipoBloq, customizado, garantia,
      ativo, prod_venda: prodVenda,
      familia_risco_id: familiaId, risco_principal_id: riscoId,
      nr_principal_id: nrId, segmento_id: segmentoId, marca_id: marcaId,
      aplicacao: classif.aplicacao || null,
      argumento_comercial: classif.argumento || null,
      palavras_chave: palavrasChave,
      classificado_auto: classif.classificado,
      confianca_classificacao: classif.confianca,
      _nrs: classif.nrs, _riscos: classif.riscos, _segmentos: classif.segmentos
    };
  } catch (err) {
    errors.push({ sku: row[0], error: err.message });
    return null;
  }
}

// Detecta formato pelo nome das colunas do cabeçalho
function detectFormat(headers) {
  if (headers.includes('SKU') && headers.includes('Descrição SKU')) return 'bunzl';
  return 'sp';
}

// Processa uma linha no formato BUNZL (Export sheet)
async function processRowBunzl(row, headers, domain, errors, portfolioId) {
  try {
    const get = (name) => { const idx = headers.indexOf(name); return idx >= 0 ? row[idx] : undefined; };

    const sku = String(get('SKU') || '').trim();
    const descricao = String(get('Descrição SKU') || '').trim();
    if (!sku || !descricao || sku.length < 2) return null;

    // Status SKU: Normal = ativo; Descontinuado / Suspenso = inativo
    const statusSku = String(get('Status SKU') || 'Normal').trim();
    const ativo = statusSku === 'Normal';

    const caRaw = String(get('CA') || '').trim();
    const ca = (caRaw && caRaw !== 'N/A' && caRaw !== 'NÃO PREENCHIDO' && caRaw !== '0') ? caRaw : null;
    // BUNZL não tem coluna de validade do CA → status fica 'valido' se CA existir
    const caStatus = calcularStatusCA(caRaw, null);

    const fornecedor   = String(get('Razão Social Forn.') || '').trim();
    const codLinha     = String(get('Linha Tecnica')       || '').trim();
    const tipoMarca    = String(get('Tipo de Marca')       || '').trim();
    const marcaExcl    = String(get('Marcas Exclusivas')   || '').trim();

    // Enriquece o texto de classificação com as categorias comerciais BUNZL
    const categoria    = String(get('Categoria')           || '').trim();
    const subcategoria = String(get('Subcategoria')        || '').trim();
    const familiaGrp   = String(get('Família')             || '').trim();
    const descClassif  = [descricao, familiaGrp, categoria, subcategoria].filter(Boolean).join(' ');

    const classif      = classificarProduto(descClassif, sku);
    const palavrasChave = gerarPalavrasChave(descricao, sku);

    const familiaId   = domain.familias[classif.familia]              || domain.familias['geral'];
    const nrId        = domain.normas[classif.nr_principal]           || domain.normas['NR-6'];
    const marcaId     = await ensureMarca(fornecedor || marcaExcl || tipoMarca, domain);
    const segmentoId  = domain.segmentos[classif.segmentos[0] || 'geral'] || domain.segmentos['geral'];
    const riscoId     = domain.riscos[classif.riscos[0] || 'geral']   || domain.riscos['geral'];

    return {
      portfolio_id: portfolioId,
      sku, descricao,
      tipo: tipoMarca || null,          // tipo de marca como campo tipo
      compete: null, armazem_padrao: null, segunda_um: null,
      peso_liquido: 0, peso_bruto: 0,
      fator_conversao: 0, tipo_conversao: null,
      fornecedor_padrao: fornecedor || null, loja_canal: null,
      canal: null, cod_linha: codLinha || null, origem: null,
      qtd_embalagem: 1, prazo_entrega: 0,
      observacao: null, observacao_interna: null,
      ca, validade_ca: null, ca_status: caStatus,
      cod_comercial: null, bloq_compras: 'N',
      tipo_bloqueio: null, customizado: null, garantia: null,
      ativo, prod_venda: ativo ? 'S' : 'N',
      familia_risco_id: familiaId, risco_principal_id: riscoId,
      nr_principal_id: nrId, segmento_id: segmentoId, marca_id: marcaId,
      aplicacao: classif.aplicacao || null,
      argumento_comercial: classif.argumento || null,
      palavras_chave: palavrasChave,
      classificado_auto: classif.classificado,
      confianca_classificacao: classif.confianca,
      _nrs: classif.nrs, _riscos: classif.riscos, _segmentos: classif.segmentos
    };
  } catch (err) {
    const skuIdx = headers.indexOf('SKU');
    errors.push({ sku: String(skuIdx >= 0 ? row[skuIdx] : row[0] || ''), error: err.message });
    return null;
  }
}

async function insertBatch(produtos, domain, stats) {
  if (produtos.length === 0) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const p of produtos) {
      const { _nrs, _riscos, _segmentos, ...data } = p;
      const keys = Object.keys(data);
      const values = Object.values(data);
      const setCols = keys.filter(k => !['portfolio_id', 'sku'].includes(k)).map((k, i) => `${k} = EXCLUDED.${k}`).join(', ');
      const insertCols = keys.join(', ');
      const insertVals = keys.map((_, i) => `$${i + 1}`).join(', ');

      const res = await client.query(
        `INSERT INTO produtos (${insertCols}) VALUES (${insertVals})
         ON CONFLICT (portfolio_id, sku) DO UPDATE SET ${setCols}, updated_at = NOW()
         RETURNING id, (xmax = 0) AS inserted`,
        values
      );
      const prodId = res.rows[0].id;
      if (res.rows[0].inserted) stats.inseridos++; else stats.atualizados++;

      await client.query('DELETE FROM produtos_nr WHERE produto_id = $1', [prodId]);
      await client.query('DELETE FROM produtos_riscos WHERE produto_id = $1', [prodId]);
      await client.query('DELETE FROM produtos_segmentos WHERE produto_id = $1', [prodId]);

      for (let i = 0; i < _nrs.length; i++) {
        const nrId = domain.normas[_nrs[i]];
        if (nrId) await client.query('INSERT INTO produtos_nr (produto_id, norma_id, is_principal) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [prodId, nrId, i === 0]);
      }
      for (let i = 0; i < _riscos.length; i++) {
        const riscoId = domain.riscos[_riscos[i]];
        if (riscoId) await client.query('INSERT INTO produtos_riscos (produto_id, risco_id, is_principal) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [prodId, riscoId, i === 0]);
      }
      for (const seg of _segmentos) {
        const segId = domain.segmentos[seg];
        if (segId) await client.query('INSERT INTO produtos_segmentos (produto_id, segmento_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [prodId, segId]);
      }
      stats.processados++;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    stats.erros += produtos.length;
    log.error(`Batch rollback: ${err.message}`);
  } finally {
    client.release();
  }
}

async function main() {
  console.log('\n╔═══════════════════════════════════════════════╗');
  console.log('║   EPI System — Importador Multiportfólio      ║');
  console.log('╚═══════════════════════════════════════════════╝\n');

  const args = parseArgs();

  // Portfólio obrigatório
  if (!args.portfolio) {
    log.error('Portfólio obrigatório. Use: --portfolio=bunzl ou --portfolio=sp');
    log.info('Exemplo: npm run import:produtos -- --portfolio=bunzl --file=/import/bunzl.xlsx');
    process.exit(1);
  }

  const portfolio = await resolvePortfolio(args.portfolio);
  if (!portfolio) process.exit(1);

  log.ok(`Portfólio: ${portfolio.nome} (id=${portfolio.id})`);

  const filePath = await findExcelFile(args.file);
  if (!filePath) process.exit(1);

  log.info(`Arquivo: ${path.basename(filePath)}`);

  const domain = await loadDomainData();
  domain.marcaNumToNome = await loadMarcaMapping();
  log.ok(`Domínios: ${Object.keys(domain.familias).length} famílias, ${Object.keys(domain.normas).length} NRs`);

  const logRes = await query(
    `INSERT INTO logs_importacao (arquivo, status, portfolio_id) VALUES ($1, 'em_andamento', $2) RETURNING id`,
    [path.basename(filePath), portfolio.id]
  );
  const logId = logRes.rows[0].id;

  log.info('Lendo arquivo Excel...');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const worksheet = workbook.worksheets[0];
  const totalRows = worksheet.rowCount;
  log.info(`Total de linhas: ${totalRows}`);

  let headers = [];
  let dataStartRow = 2;
  const row1 = worksheet.getRow(1);
  const row2 = worksheet.getRow(2);
  const row2Val = row2.getCell(1).value;
  if (row2Val === 'Código' || row2Val === 'codigo' || row2Val === 'SKU') {
    headers = row2.values.slice(1).map(v => String(v || '').trim());
    dataStartRow = 3;
  } else {
    headers = row1.values.slice(1).map(v => String(v || '').trim());
    dataStartRow = 2;
  }

  const formato = detectFormat(headers);
  log.info(`Cabeçalho na linha ${dataStartRow - 1}: ${headers.slice(0, 5).join(', ')}...`);
  log.ok(`Formato detectado: ${formato.toUpperCase()}`);

  const rowProcessor = formato === 'bunzl' ? processRowBunzl : processRow;

  const stats = { processados: 0, inseridos: 0, atualizados: 0, erros: 0, linhas_skip: 0 };
  const errors = [];
  let batch = [];
  let totalData = 0;

  for (let rowNum = dataStartRow; rowNum <= totalRows; rowNum++) {
    const row = worksheet.getRow(rowNum);
    const values = row.values.slice(1);
    const firstCell = String(values[0] || '').trim();
    if (!firstCell || firstCell.length < 2) { stats.linhas_skip++; continue; }

    totalData++;
    const produto = await rowProcessor(values, headers, domain, errors, portfolio.id);
    if (produto) batch.push(produto);

    if (batch.length >= BATCH_SIZE) {
      await insertBatch(batch, domain, stats);
      log.progress(stats.processados, Math.max(totalData, 1));
      batch = [];
    }
  }

  if (batch.length > 0) await insertBatch(batch, domain, stats);

  console.log('\n');

  await query(
    `UPDATE logs_importacao SET total_linhas=$1, processados=$2, inseridos=$3, atualizados=$4, erros=$5, status='concluido', finalizado_em=NOW(), detalhes=$6 WHERE id=$7`,
    [totalData, stats.processados, stats.inseridos, stats.atualizados, stats.erros, JSON.stringify(errors.slice(0, 100)), logId]
  );

  console.log('\n╔══════════════════════════════════════╗');
  console.log(`║  Portfólio: ${portfolio.nome.padEnd(24)}║`);
  console.log(`║  Formato:   ${formato.toUpperCase().padEnd(24)}║`);
  console.log('╠══════════════════════════════════════╣');
  console.log(`║  Processados: ${String(stats.processados).padEnd(22)}║`);
  console.log(`║  Inseridos:   ${String(stats.inseridos).padEnd(22)}║`);
  console.log(`║  Atualizados: ${String(stats.atualizados).padEnd(22)}║`);
  console.log(`║  Erros:       ${String(stats.erros).padEnd(22)}║`);
  console.log('╚══════════════════════════════════════╝\n');

  if (errors.length > 0) log.warn(`Erros: ${JSON.stringify(errors.slice(0, 5))}`);

  await pool.end();
  process.exit(0);
}

main().catch(err => {
  log.error(`Falha crítica: ${err.message}`);
  console.error(err);
  process.exit(1);
});
