/**
 * Motor de Classificação Híbrida — EPI System v2
 * =================================================
 * CAMADA 1 — Estática (offline): regras em memória, sem acesso a banco.
 *   Usada no importador em batch.
 *
 * CAMADA 2 — Dinâmica (banco): enriquece individualmente no detalhe.
 *
 * Matching por PALAVRA INTEIRA — evita 'LUVA' casar 'MARLUVAS'.
 */

const { query } = require('../database/connection');

// ── Normalização de texto ──────────────────────────────────────
function normalize(text) {
  if (!text) return '';
  return text.toUpperCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9\s\-\/]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

// ── Match por palavra inteira (evita substring falso) ─────────
// ' LUVA ' não casa ' MARLUVAS ' — mas 'LUVA VAQUETA' (frase) casa corretamente.
function matchesWord(normalizedText, normalizedKeyword) {
  const t = ' ' + normalizedText + ' ';
  const k = ' ' + normalizedKeyword + ' ';
  return t.includes(k);
}

// ── Regras de prioridade absoluta ─────────────────────────────
// Se qualquer keyword desta lista casar como palavra inteira,
// a família é forçada e a pontuação das outras regras é ignorada.
// Ordem: mais específico primeiro.
const PRIORIDADE_ABSOLUTA = [
  // Proteção elétrica específica (antes de calçado genérico)
  { familia: 'eletrica',      keywords: ['LUVA BORRACHA','LUVA ISOLANTE','LUVA DIELETRICA','LUVA DIELECTRICA','TAPETE DIELETRICO','TAPETE DIELÉTRICO','BASTAO ATERRAMENTO','DETECTOR TENSAO','MANGA ISOLANTE','ARCO ELETRICO','ARCO ELÉTRICO'] },
  // Trabalho em altura — componentes específicos
  { familia: 'altura',        keywords: ['TALABARTE','TRAVA QUEDAS','TRAVAQUEDAS','TRAVA-QUEDAS','CINTURAO PARAQUEDISTA','CINTO PARAQUEDISTA','LINHA DE VIDA','TRAVA RETRATIL','SISTEMA RETRATIL','DESCENSOR','ASCENSOR','PONTO DE ANCORAGEM'] },
  // Respiração — antes de qualquer outra
  { familia: 'respiratoria',  keywords: ['PFF1','PFF2','PFF3','RESPIRADOR','SEMIMASCARA','FILTRO RESPIRATORIO','CARTUCHO FILTRO','FILTRO HEPA','FILTRO P100','FILTRO QUIMICO','FILTRO ORGANICO','PECA FACIAL','CAPUZ RESPIRATORIO'] },
  // Calçado — antes de `maos` (evita MARLUVAS → maos)
  { familia: 'pes_pernas',    keywords: ['BOTINA','BOTA','SAPATO','COTURNO','CALCADO DE SEGURANCA','CALÇADO DE SEGURANCA','SAPATO DE SEGURANCA','BOTA DE PVC','BOTA PVC','BOTA BORRACHA','BOTA DE BORRACHA','SANDALIA DE SEGURANCA','GALOCHA','SAPATO OCUPACIONAL'] },
];

// ── Tabelas de regras completas (hot path do importador) ──────
const STATIC_RULES = [
  // ─── RESPIRATÓRIA ─────────────────────────────────────────
  {
    familia: 'respiratoria', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-15','NR-9','NR-33'],
    riscos: ['poeira','gases_vapores','quimica','biologico'],
    segmentos: ['industria','quimico','construcao','mineracao','saude'],
    keywords: [
      'PFF','PFF1','PFF2','PFF3','N95','N 95',
      'RESPIRADOR','SEMIMASCARA','MASCARA RESPIRATORIA',
      'FILTRO RESPIRATORIO','CARTUCHO FILTRO','FILTRO HEPA','FILTRO P100',
      'FILTRO QUIMICO','FILTRO ORGANICO','FILTRO COMBINADO',
      'PECA FACIAL','CAPUZ DE PROTECAO','MASCARA SOLDA',
      'PROTECAO RESPIRATORIA','RESPIRACAO','AUTONOMO RESPIRATORIO',
      'APARELHO RESPIRATORIO','MANGUEIRA DE AR','ESCAFANDRO',
    ],
    aplicacao: 'Proteção das vias aéreas contra poeiras, fumos, névoas, vapores e gases tóxicos presentes no ambiente de trabalho.',
    argumento: 'Conformidade com NR-6, NR-9 e NR-15. Respiradores com CA válido previnem silicose, asbestose e intoxicações crônicas. Selecione o filtro correto: P1/P2/P3 para partículas, ABEK para gases orgânicos.',
    confianca: 95, peso_base: 22
  },

  // ─── ALTURA (NR-35) ───────────────────────────────────────
  {
    familia: 'altura', nr_principal: 'NR-35',
    nrs: ['NR-35','NR-6','NR-18','NR-29','NR-33'],
    riscos: ['queda_altura'],
    segmentos: ['construcao','industria','petroleo_gas','naval','metal_mecanico'],
    keywords: [
      'TALABARTE','TRAVA QUEDAS','TRAVAQUEDAS','TRAVA-QUEDAS',
      'CINTURAO','CINTO PARAQUEDISTA','CINTO PARAQ','CINTURAO PARAQUEDISTA',
      'PARAQUEDISTA','LINHA DE VIDA','ANCORAGEM','PONTO DE ANCORAGEM',
      'MOSQUETAO','ABSORVEDOR ENERGIA','DESCENSOR','ASCENSOR',
      'BLOQUEADOR DE QUEDA','PROTEÇÃO QUEDA','PROTECAO QUEDA',
      'SPIQ','ANTI QUEDA','ARGOLA','CINTO DE SEGURANCA',
      // Acessórios de acesso por corda (NR-35)
      'CORDA SEMI ESTATICA','CORDA ESTATICA','CORDA DINAMICA',
      'CABO ACO INOX','CABO DE ACO','CABO FLEXIVEL',
      'POLIA DUPLA','POLIA SIMPLES','POLIA RESGATE',
      'DESTORCEDOR','DISTORCEDOR',
      'ESTRIBO RESGATE','ESTRIBO DE RESGATE',
      'GUINCHO RESGATE','GUINCHO DE RESGATE',
      'LINHA VIDA HORIZONTAL','SISTEMA AVANCADO ELEVACAO',
      'DAVIT','MASTRO FIXO','MASTRO MOVEL',
      'BASE FIXA LINHA','BASE MOVEL LINHA',
      'KIT ALTURA','KIT TRABALHO EM ALTURA','TRABALHO EM ALTURA',
      'SISTEMA PROGRESSIVO','TRAVA RETRATIL','SISTEMA RETRATIL',
      'CORRIMAO HORIZONTAL','ELEVACAO VERTICAL',
    ],
    aplicacao: 'Proteção individual contra quedas em trabalhos executados a partir de 2 metros de altura, conforme NR-35.',
    argumento: 'Queda em altura é a principal causa de morte por acidente de trabalho no Brasil. O SPIQ completo — cinto paraquedista + talabarte Y + trava-quedas retrátil — é obrigatório pela NR-35. Todos os componentes com CA válido.',
    confianca: 95, peso_base: 25
  },

  // ─── MÃOS ─────────────────────────────────────────────────
  {
    familia: 'maos', nr_principal: 'NR-6',
    nrs: ['NR-6'],
    riscos: ['corte','quimica','impacto','calor','biologico'],
    segmentos: ['industria','construcao','metal_mecanico','alimentos','saude'],
    keywords: [
      'LUVA','LUVAS','MANGOTE','MANICOTE',
      'LUVA NITRILICA','LUVA LATEX','LUVA VINIL','LUVA NEOPRENE',
      'LUVA ANTI CORTE','LUVA ANTICORTE','LUVA MALHA ACO','LUVA MALHA DE ACO',
      'LUVA ANTI IMPACTO','LUVA ANTIIMPACTO',
      'LUVA SOLDADOR','LUVA VAQUETA','LUVA RASPA','LUVA RASPADA','LUVA CROMO',
      'LUVA PVC','LUVA BORRACHA NATURAL','LUVA PROCEDIMENTO',
      'LUVA DESCARTAVEL','LUVA CIRURGICA','LUVA QUIMICA',
      'LUVA TRICOTADA','LUVA COURO','LUVA CAPRINO',
      'LUVA ANTIVIBRACAO','LUVA ANTI VIBRACAO',
      'LUVA TERMICA','LUVA ALUMINIZADA','LUVA CRIOGENICA',
      'PAR DE LUVAS',
    ],
    aplicacao: 'Proteção das mãos e braços contra cortes, abrasão, agentes químicos, impactos e calor.',
    argumento: 'Lesões nas mãos representam mais de 30% dos acidentes com afastamento no Brasil. Seleção correta por risco: nitrílica para químicos, malha de aço para corte extremo, vaqueta para abrasão. Conformidade NR-6 com CA válido.',
    confianca: 95, peso_base: 16
  },

  // ─── VISUAL / FACIAL ──────────────────────────────────────
  {
    familia: 'visual_facial', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-10'],
    riscos: ['projecao','quimica','radiacao','solda'],
    segmentos: ['industria','construcao','metal_mecanico','quimico'],
    keywords: [
      'OCULOS','ÓCULOS','FACE SHIELD','PROTETOR FACIAL',
      'VISEIRA','ESCUDO FACIAL',
      'LENTE DE PROTECAO','AMPLA VISAO','SOBREPOSTO',
      'PROTECAO OCULAR','PROTEÇÃO OCULAR',
      'LENTE INCOLOR','LENTE FUMÊ','LENTE FUME','LENTE ESPELHADA',
      'OCULOS SOLAR TRABALHO','OCULOS DE SEGURANCA',
      'MASCARA FACIAL','VISOR FACIAL',
    ],
    aplicacao: 'Proteção dos olhos e da face contra projeção de partículas, respingos químicos, radiação UV e calor radiante.',
    argumento: 'A perda de visão por acidente é irreversível. Óculos e protetores faciais com CA NR-6 são essenciais em esmerilhamento, soldagem e manuseio de ácidos.',
    confianca: 90, peso_base: 15
  },

  // ─── AUDITIVA ─────────────────────────────────────────────
  {
    familia: 'auditiva', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-15','NR-9'],
    riscos: ['ruido'],
    segmentos: ['industria','construcao','metal_mecanico','mineracao'],
    keywords: [
      'PROTETOR AUDITIVO','ABAFADOR','CONCHA AUDITIVA',
      'PLUG AUDITIVO','EARPLUG','EARMUFF','ESPUMA AUDITIVA',
      'PROTECAO AUDITIVA','AURICULAR','ABAFADOR ELETRONICO',
      'SNR','NRR','ATENUACAO',
      'PROTETOR DE OUVIDO','TAMPAO',
    ],
    aplicacao: 'Redução da exposição ao ruído para prevenção da Perda Auditiva Induzida por Ruído (PAIR), conforme NR-15.',
    argumento: 'PAIR é a doença ocupacional mais prevalente no Brasil. Exposição acima de 85 dB(A) por 8h exige proteção auditiva (NR-15). SNR/NRR comprovados por laudo laboratorial.',
    confianca: 95, peso_base: 20
  },

  // ─── CABEÇA ───────────────────────────────────────────────
  {
    familia: 'cabeca', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-18','NR-35'],
    riscos: ['impacto','eletricidade','queda_altura'],
    segmentos: ['construcao','industria','mineracao','petroleo_gas'],
    keywords: [
      'CAPACETE','JUGULAR','CARNEIRA','SUSPENSAO CAPACETE',
      'SUPORTE CAPACETE','ABA CAPACETE',
      'TOUCA HIGIENICA','TOUCA FRIGORIFICO','TOUCA BALACLAVA',
      'BALACLAVA','CAPUZ PROTECAO','CAPUZ TERMICO','CAPUZ QUIMICO',
      'PROTECAO CABECA','PROTEÇÃO DA CABEÇA',
      'FORRO CAPACETE','ACOLCHOAMENTO',
    ],
    aplicacao: 'Proteção da cabeça contra impactos, penetrações, esmagamentos e riscos elétricos.',
    argumento: 'Capacetes são obrigatórios em obras e indústrias com risco de queda de objetos. Classe B para proteção elétrica adicional. Conformidade com NR-6 e ABNT NBR 8221.',
    confianca: 88, peso_base: 12
  },

  // ─── PÉS E PERNAS ─────────────────────────────────────────
  {
    familia: 'pes_pernas', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-18','NR-21','NR-31'],
    riscos: ['impacto','corte','eletricidade','quimica','perfuracao'],
    segmentos: ['construcao','industria','metal_mecanico','quimico','agronegocio'],
    keywords: [
      // Palavras-chave simples (uma palavra)
      'BOTINA','BOTA','SAPATO','COTURNO','SAPATENIS','TENIS',
      'GALOCHA','SANDALIA','CHINELO',
      // Botinas e sapatos de segurança
      'BOTA DE SEGURANCA','BOTA SEGURANCA','SAPATO SEGURANCA','CALCADO SEGURANCA',
      'SAPATO DE SEGURANCA','CALÇADO DE SEGURANCA',
      // Tipos específicos de calçado
      'BOTA PVC','BOTA BORRACHA','BOTA CANO LONGO','BOTA CANO CURTO',
      'BOTA IMPERMEAVEL','BOTA VAQUETA','BOTA COURO','BOTA NEOPRENE',
      'SAPATENIS SEGURANCA','TENIS SEGURANCA',
      'SANDALIA SEGURANCA','CHINELO SEGURANCA',
      'CALCADO VAQUETA','CALCADO COURO','CALCADO PU','CALCADO NEOPRENE',
      'SAPATO PU','SAPATO COURO','SAPATO VAQUETA','SAPATO EVA',
      'SAPATO OCUPACIONAL','SAPATO SOCIAL SEGURANCA',
      'COTURNO SEGURANCA','COTURNO VAQUETA',
      // Componentes e acessórios de calçado
      'PALMILHA','BIQUEIRA ACO','BIQUEIRA COMPOSITE','BIQUEIRA PLASTICA',
      'SOLADO ANTIDERRAPANTE','SOLADO ANTI DERRAPANTE',
      'CADARCO BOTINA','CADARCO SAPATO',
      // Proteção de pernas
      'POLAINA','PERNEIRA','CANELEIRA','PROTETOR PERNA',
      'PERNEIRA SOLDADOR','POLAINA SOLDADOR',
    ],
    aplicacao: 'Proteção dos pés e pernas contra impactos, esmagamentos, perfurações, agentes químicos e riscos elétricos.',
    argumento: 'Calçados de segurança com CA NR-6 reduzem lesões nos pés em até 70%. Biqueira de aço ou composite, solado antiderrapante, antiestático e antiperfurante conforme o risco da atividade.',
    confianca: 88, peso_base: 13
  },

  // ─── CORPO / TRONCO ───────────────────────────────────────
  {
    familia: 'corpo_tronco', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-21','NR-32','NR-38'],
    riscos: ['quimica','calor','corte','biologico','frio'],
    segmentos: ['industria','quimico','construcao','saude','alimentos','agronegocio'],
    keywords: [
      // Macacões e conjuntos
      'MACACAO','MACACÃO','JARDINEIRA','CONJUNTO IMPERM',
      // Aventais
      'AVENTAL','AVENTAL VAQUETA','AVENTAL RASPA','AVENTAL COURO',
      'AVENTAL PVC','AVENTAL BORRACHA','AVENTAL PLASTICO',
      // Jalecos e camisas de proteção (sem refletivo)
      'JALECO','GUARDA PO','GUARDA-PÓ',
      // Capas e impermeáveis
      'CAPA CHUVA','IMPERMEAVEL','TERNO CHUVA','CAPOTE',
      'CONJUNTO IMPERMEAVAVEL','CAPA IMPERM',
      // Coletes (não refletivos)
      'COLETE BALISTICO','COLETE ANTI PERFURANTE',
      // Proteção contra frio
      'BLUSAO TERMICO','JAQUETA TERMICA','CASACO TERMICO','CALCA TERMICA',
      'MOLETON','MOLETOM',
      // Roupas hospitalares / de proteção biológica
      'AVENTAL DESCARTAVEL','CAPOTE DESCARTAVEL','TOUCA DESCARTAVEL',
      'PRO SHIELD','TYVEK','VESTIMENTA DESCARTAVEL',
      // Roupas de proteção química
      'MACACÃO QUIMICO','MACACAO QUIMICO','TRAJE QUIMICO','ROUPA QUIMICA',
      // Proteção contra calor/fogo
      'ROUPA ALUMINIZADA','AVENTAL ALUMINIZADO','BLUSAO RASPA',
      'VESTIMENTA ANTI CHAMA','ROUPA ANTI CHAMA','FR ',
      // Fardamento de proteção (não refletivo)
      'CALCA BRIM','CAMISA BRIM','CONJUNTO BRIM',
      'CALCA NYLON','CALCA VAQUETA','CALCA TERMICA','CALCA JEANS TRABALHO',
      'CALCA PROFISSIONAL','CALCA CARGO',
      'FARDA','UNIFORME TRABALHO',
    ],
    aplicacao: 'Proteção do tronco e corpo contra agentes químicos, mecânicos, térmicos e biológicos.',
    argumento: 'Vestimentas de proteção com CA NR-6 criam barreira entre o trabalhador e agentes agressivos. Seleção por risco: brim para mecânico, PVC para químico, aluminizado para calor radiante, descartável para biológico.',
    confianca: 80, peso_base: 10
  },

  // ─── SOLDAGEM ─────────────────────────────────────────────
  {
    familia: 'soldagem', nr_principal: 'NR-6',
    nrs: ['NR-6','NR-9','NR-15','NR-34'],
    riscos: ['solda','radiacao','projecao','gases_vapores','calor'],
    segmentos: ['metal_mecanico','industria','construcao','naval'],
    keywords: [
      'TOUCA SOLDADOR','ESCUDO SOLDADOR','MASCARA SOLDA','MASCARA DE SOLDA',
      'AVENTAL SOLDADOR','LUVA SOLDADOR','LUVA DE SOLDADOR',
      'PERNEIRA SOLDADOR','MANGOTE SOLDADOR','BLUSAO SOLDADOR',
      'CAPUZ SOLDADOR','PROTETOR SOLDADOR',
      'SOLDAGEM','SOLDAR','ELETRODO','MACARICO',
      'TIG','MIG MAG','MIG/MAG','PLASMA CORTE',
      'LENTE SOLDA','VISOR SOLDA','LENTE ESCURA',
    ],
    aplicacao: 'Proteção especializada para soldadores contra radiação UV/IR, respingos metálicos, fumos e calor.',
    argumento: 'Conjunto de proteção para soldagem em conformidade com NR-6: máscara com lente adequada, avental de raspa, luva de vaqueta, perneira e mangote. Proteção completa contra UV, IR e respingos.',
    confianca: 92, peso_base: 18
  },

  // ─── QUÍMICA ──────────────────────────────────────────────
  {
    familia: 'quimica', nr_principal: 'NR-9',
    nrs: ['NR-9','NR-15','NR-6','NR-20','NR-31'],
    riscos: ['quimica','gases_vapores','biologico'],
    segmentos: ['quimico','petroleo_gas','agricultura','industria','saude'],
    keywords: [
      'ROUPA QUIMICA','TRAJE QUIMICO','PROTECAO QUIMICA',
      'MACACAO QUIMICO','NBC','HAZMAT','TYVEK QUIMICO',
      'NIVEL A','NIVEL B','NIVEL C',
      'IMPERMEAVEL QUIMICO','MACACAO IMPERMEAVEL QUIMICO',
      'TRAJE COMPLETO','ROUPAS NBC',
    ],
    aplicacao: 'Proteção total ou parcial contra agentes químicos perigosos: ácidos, bases, solventes, pesticidas e gases tóxicos.',
    argumento: 'Proteção química adequada ao nível de risco: Nível C (macacão + respirador) para vapores, Nível A (autônomo) para risco imediato. Conformidade NR-6, NR-9 e normas ABNT.',
    confianca: 88, peso_base: 16
  },

  // ─── ELÉTRICA (NR-10) ──────────────────────────────────────
  {
    familia: 'eletrica', nr_principal: 'NR-10',
    nrs: ['NR-10','NR-6'],
    riscos: ['eletricidade'],
    segmentos: ['eletrico','construcao','industria','petroleo_gas'],
    keywords: [
      'LUVA BORRACHA','LUVA ISOLANTE','LUVA DIELETRICA','LUVA DIELECTRICA',
      'BOTINA DIELETRICA','CALCADO DIELETRICO','SAPATO DIELETRICO',
      'TAPETE DIELETRICO','TAPETE ISOLANTE',
      'DETECTOR TENSAO','BASTAO ATERRAMENTO','ATERRAMENTO',
      'MANGA ISOLANTE','MANGA PROTETORA ELETRICA',
      'ARCO ELETRICO','ARCO ELÉTRICO','CAT 1','CAT 2','CAT 3','CAT 4',
      'NR-10','NR10',
      'CLASSE 00','CLASSE 0','CLASSE 1','CLASSE 2','CLASSE 3','CLASSE 4',
      'DIELETRICO','ISOLANTE ELETRICO','CAPUZ ARCO',
      'PROTECAO ELETRICA','PROTECAO ELÉTRICA',
    ],
    aplicacao: 'Proteção contra choque elétrico, arco elétrico e corrente de fuga em instalações elétricas energizadas.',
    argumento: 'NR-10 exige EPIs dielétricos com CA válido e teste semestral para luvas de borracha. Acidentes elétricos fatais superam 1.000 mortes/ano no Brasil. Kit NR-10: classe de tensão correta, CA rastreável.',
    confianca: 93, peso_base: 20
  },

  // ─── SINALIZAÇÃO (NR-26) ──────────────────────────────────
  {
    familia: 'sinalizacao', nr_principal: 'NR-26',
    nrs: ['NR-26','NR-6','NR-18'],
    riscos: ['impacto','geral'],
    segmentos: ['construcao','logistica','industria','petroleo_gas','agronegocio'],
    keywords: [
      // Coletes e vestuário refletivo
      'COLETE REFLETIVO','COLETE SINALIZADOR','COLETE ALTA VISIBILIDADE',
      'COLETE LARANJA','COLETE AMARELO','COLETE VERDE LIMAO',
      'CAMISA REFLETIVA','BLUSA REFLETIVA','MACACAO REFLETIVO',
      'CALCA REFLETIVA','CONJUNTO REFLETIVO','CAMISETA REFLETIVA',
      'JAQUETA REFLETIVA','BLUSAO REFLETIVO','FARDA REFLETIVA',
      'UNIFORME REFLETIVO',
      // Fitas e materiais refletivos
      'FITA REFLETIVA','FAIXA REFLETIVA','FITA ALTA VISIBILIDADE',
      'MATERIAL REFLETIVO',
      // Sinalização física
      'ALTA VISIBILIDADE','REFLETIVO','REFLETIVA','REFLET',
      'CONE DE SINALIZACAO','CONE SINALIZADOR',
      'PLACA DE SEGURANCA','PLACA SINALIZACAO',
      'BARREIRA','CANCELA','GRADE DE PROTECAO',
      'SINALIZACAO','SINALIZAÇÃO',
    ],
    aplicacao: 'Aumento da visibilidade do trabalhador em ambientes com tráfego de veículos e máquinas para prevenção de atropelamentos.',
    argumento: 'Coletes de alta visibilidade conformes à NR-26 e ABNT NBR 15292 reduzem acidentes com veículos em até 80%. Obrigatório em obras rodoviárias, logística, aeroportos e qualquer área com trânsito de veículos.',
    confianca: 85, peso_base: 12
  },
];

// ── Classificação estática (offline, para batch) ──────────────
function classificarEstatico(descricao, sku) {
  const desc = normalize(descricao);

  // Passo 1: checar prioridade absoluta (palavra inteira)
  for (const prio of PRIORIDADE_ABSOLUTA) {
    for (const kw of prio.keywords) {
      if (matchesWord(desc, normalize(kw))) {
        // Encontra a regra correspondente para retornar todos os campos
        const regra = STATIC_RULES.find(r => r.familia === prio.familia);
        if (regra) {
          return {
            familia: regra.familia,
            nr_principal: regra.nr_principal,
            nrs: regra.nrs,
            riscos: regra.riscos,
            segmentos: regra.segmentos,
            aplicacao: regra.aplicacao,
            argumento: regra.argumento,
            confianca: regra.confianca,
            classificado: true,
            keywords_matched: [kw],
          };
        }
      }
    }
  }

  // Passo 2: scoring por regra (palavra inteira)
  let melhorRegra = null;
  let melhorScore = 0;
  const matchesPorRegra = [];

  for (const regra of STATIC_RULES) {
    let score = 0;
    const matched = [];
    for (const kw of regra.keywords) {
      const kwn = normalize(kw);
      if (matchesWord(desc, kwn)) {
        const kwWords = kwn.split(' ').length;
        score += kwWords * regra.peso_base;
        matched.push(kw);
      }
    }
    if (score > 0) matchesPorRegra.push({ regra, score, matched });
    if (score > melhorScore) { melhorScore = score; melhorRegra = regra; }
  }

  if (!melhorRegra || melhorScore === 0) {
    return {
      familia: 'geral', nr_principal: 'NR-6', nrs: ['NR-6'],
      riscos: ['geral'], segmentos: ['geral'],
      aplicacao: '', argumento: '', confianca: 0, classificado: false
    };
  }

  // NRs secundárias: pega top 2 por score
  const nrsExtra = matchesPorRegra
    .filter(m => m.regra !== melhorRegra && m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .flatMap(m => m.regra.nrs);

  const todasNrs = [...new Set([...melhorRegra.nrs, ...nrsExtra])];

  return {
    familia: melhorRegra.familia,
    nr_principal: melhorRegra.nr_principal,
    nrs: todasNrs,
    riscos: melhorRegra.riscos,
    segmentos: melhorRegra.segmentos,
    aplicacao: melhorRegra.aplicacao,
    argumento: melhorRegra.argumento,
    confianca: melhorRegra.confianca,
    classificado: true,
    keywords_matched: matchesPorRegra.flatMap(m => m.matched)
  };
}

// ── Classificação dinâmica (com banco) ───────────────────────
async function classificarDinamico(descricao, sku) {
  const desc = normalize(descricao);
  const palavras = desc.split(/\s+/).filter(p => p.length > 2);

  try {
    const kwRes = await query(`
      SELECT
        nk.norma_id, nk.palavra, nk.peso, nk.tipo,
        nr.codigo AS nr_codigo,
        f.codigo AS familia_codigo,
        f.id AS familia_id,
        COALESCE(nf.forca, 70) AS forca_familia
      FROM nr_palavras_chave nk
      JOIN normas_nr nr ON nr.id = nk.norma_id
      LEFT JOIN nr_familias nf ON nf.norma_id = nk.norma_id
      LEFT JOIN familias_risco f ON f.id = nf.familia_id
      WHERE unaccent(upper($1)) LIKE '%' || unaccent(upper(nk.palavra)) || '%'
         OR unaccent(upper(nk.palavra)) = ANY($2::text[])
      ORDER BY nk.peso DESC
      LIMIT 50
    `, [desc, palavras.map(p => p.toUpperCase())]);

    if (kwRes.rows.length === 0) {
      return classificarEstatico(descricao, sku);
    }

    const nrScore = {};
    const familiaScore = {};
    const matchedKws = new Set();

    for (const row of kwRes.rows) {
      const nrCod = row.nr_codigo;
      nrScore[nrCod] = (nrScore[nrCod] || 0) + parseInt(row.peso);
      if (row.familia_codigo) {
        const fk = row.familia_codigo;
        familiaScore[fk] = (familiaScore[fk] || 0) + parseInt(row.peso) * (row.forca_familia / 100);
      }
      matchedKws.add(row.palavra);
    }

    const nrPrincipal = Object.entries(nrScore)
      .sort((a, b) => b[1] - a[1])[0]?.[0] || 'NR-6';
    const todasNrs = Object.entries(nrScore)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([nr]) => nr);
    const familiaPrincipal = Object.entries(familiaScore)
      .sort((a, b) => b[1] - a[1])[0]?.[0] || 'geral';
    const maxScore = Math.max(...Object.values(nrScore));
    const confianca = Math.min(98, Math.floor(40 + maxScore / 5));

    const [segRes, riscoRes, aplRes, argRes] = await Promise.all([
      query(`SELECT s.codigo FROM nr_segmentos ns JOIN segmentos s ON s.id = ns.segmento_id WHERE ns.norma_id IN (SELECT id FROM normas_nr WHERE codigo = ANY($1)) LIMIT 5`, [todasNrs]),
      query(`SELECT r.codigo FROM nr_riscos nr2 JOIN riscos r ON r.id = nr2.risco_id WHERE nr2.norma_id IN (SELECT id FROM normas_nr WHERE codigo = ANY($1)) LIMIT 5`, [todasNrs]),
      query(`SELECT descricao FROM nr_aplicacoes WHERE norma_id = (SELECT id FROM normas_nr WHERE codigo = $1) LIMIT 1`, [nrPrincipal]),
      query(`SELECT argumento FROM nr_argumentos WHERE norma_id = (SELECT id FROM normas_nr WHERE codigo = $1) LIMIT 1`, [nrPrincipal]),
    ]);

    const segmentos = segRes.rows.map(r => r.codigo);
    const riscos = riscoRes.rows.map(r => r.codigo);
    const aplicacao = aplRes.rows[0]?.descricao || '';
    const argumento = argRes.rows[0]?.argumento || '';

    // Fallback estático para segmentos/riscos vazios
    const estatico = classificarEstatico(descricao, sku);

    return {
      familia: familiaPrincipal,
      nr_principal: nrPrincipal,
      nrs: todasNrs,
      riscos: riscos.length > 0 ? riscos : estatico.riscos,
      segmentos: segmentos.length > 0 ? segmentos : estatico.segmentos,
      aplicacao: aplicacao || estatico.aplicacao,
      argumento: argumento || estatico.argumento,
      confianca,
      classificado: true,
      keywords_matched: [...matchedKws],
    };
  } catch {
    return classificarEstatico(descricao, sku);
  }
}

function classificarProduto(descricao, sku) {
  return classificarEstatico(descricao, sku);
}

async function classificarProdutoRico(descricao, sku) {
  return classificarDinamico(descricao, sku);
}

async function reClassificarProduto(produtoId) {
  const prodRes = await query('SELECT sku, descricao FROM produtos WHERE id = $1', [produtoId]);
  if (!prodRes.rows.length) throw new Error('Produto não encontrado');

  const { sku, descricao } = prodRes.rows[0];
  const classif = await classificarDinamico(descricao, sku);

  const [familiaRes, nrRes] = await Promise.all([
    query('SELECT id FROM familias_risco WHERE codigo = $1', [classif.familia]),
    query('SELECT id FROM normas_nr WHERE codigo = $1', [classif.nr_principal])
  ]);

  const familiaId = familiaRes.rows[0]?.id;
  const nrId = nrRes.rows[0]?.id;

  let segmentoId = null;
  if (classif.segmentos[0]) {
    const segRes = await query('SELECT id FROM segmentos WHERE codigo = $1', [classif.segmentos[0]]);
    segmentoId = segRes.rows[0]?.id;
  }

  let riscoId = null;
  if (classif.riscos[0]) {
    const rRes = await query('SELECT id FROM riscos WHERE codigo = $1', [classif.riscos[0]]);
    riscoId = rRes.rows[0]?.id;
  }

  const palavrasChave = gerarPalavrasChave(descricao, sku);

  await query(`
    UPDATE produtos SET
      familia_risco_id = $1, nr_principal_id = $2, segmento_id = $3,
      risco_principal_id = $4, aplicacao = $5, argumento_comercial = $6,
      palavras_chave = $7, classificado_auto = true,
      confianca_classificacao = $8, updated_at = NOW()
    WHERE id = $9
  `, [familiaId, nrId, segmentoId, riscoId,
      classif.aplicacao, classif.argumento,
      palavrasChave, classif.confianca, produtoId]);

  await query('DELETE FROM produtos_nr WHERE produto_id = $1', [produtoId]);
  for (let i = 0; i < classif.nrs.length; i++) {
    const nrRow = await query('SELECT id FROM normas_nr WHERE codigo = $1', [classif.nrs[i]]);
    if (nrRow.rows[0]) {
      await query(
        'INSERT INTO produtos_nr (produto_id, norma_id, is_principal) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [produtoId, nrRow.rows[0].id, i === 0]
      );
    }
  }

  await query('DELETE FROM produtos_riscos WHERE produto_id = $1', [produtoId]);
  for (let i = 0; i < classif.riscos.length; i++) {
    const rRow = await query('SELECT id FROM riscos WHERE codigo = $1', [classif.riscos[i]]);
    if (rRow.rows[0]) {
      await query(
        'INSERT INTO produtos_riscos (produto_id, risco_id, is_principal) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [produtoId, rRow.rows[0].id, i === 0]
      );
    }
  }

  await query('DELETE FROM produtos_segmentos WHERE produto_id = $1', [produtoId]);
  for (const segCod of classif.segmentos) {
    const sRow = await query('SELECT id FROM segmentos WHERE codigo = $1', [segCod]);
    if (sRow.rows[0]) {
      await query(
        'INSERT INTO produtos_segmentos (produto_id, segmento_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [produtoId, sRow.rows[0].id]
      );
    }
  }

  return { produtoId, classif };
}

// ── Utilitários ───────────────────────────────────────────────

function gerarPalavrasChave(descricao, sku) {
  if (!descricao) return '';
  const words = normalize(descricao)
    .split(/\s+/).filter(w => w.length > 2).join(' ');
  return `${sku || ''} ${words}`.trim().toLowerCase();
}

function calcularStatusCA(ca, validadeCA) {
  if (!ca || ca === 'N/A' || ca === 'NÃO PREENCHIDO' || ca === 'NAO PREENCHIDO' || ca === '' || ca === '0') return 'sem_ca';
  if (!validadeCA) return 'valido';
  const hoje = new Date();
  const validade = new Date(validadeCA);
  const diffDays = Math.floor((validade - hoje) / 86400000);
  if (diffDays < 0) return 'vencido';
  if (diffDays <= 90) return 'vencendo';
  return 'valido';
}

function parseDate(dateStr) {
  if (!dateStr || dateStr === 'NÃO PREENCHIDO' || dateStr === 'NAO PREENCHIDO' || dateStr === '' || dateStr === '0') return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
  const str = String(dateStr).trim();
  const m1 = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m1) { const dt = new Date(`${m1[3]}-${m1[2]}-${m1[1]}`); return isNaN(dt.getTime()) ? null : dt; }
  const m2 = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m2) { const dt = new Date(str); return isNaN(dt.getTime()) ? null : dt; }
  return null;
}

module.exports = {
  classificarProduto,
  classificarProdutoRico,
  reClassificarProduto,
  gerarPalavrasChave,
  calcularStatusCA,
  parseDate,
  normalize
};
