/**
 * Motor de Classificação Automática de Produtos EPI/SST
 * Classifica produtos por família de risco, NR principal, segmento e riscos
 */

const RULES = [
  // =============================================
  // PROTEÇÃO RESPIRATÓRIA - NR-6
  // =============================================
  {
    familia: 'respiratoria',
    nr_principal: 'NR-6',
    nrs: ['NR-6', 'NR-15', 'NR-9'],
    riscos: ['poeira', 'gases_vapores', 'quimica'],
    segmentos: ['industria', 'quimico', 'construcao', 'mineracao'],
    keywords: ['PFF', 'PFF1', 'PFF2', 'PFF3', 'RESPIRADOR', 'FILTRO RESPIRATÓRIO', 'MASCARA RESPIRATÓRIA',
      'SEMIMASCARA', 'MÁSCARA FACIAL', 'PEÇA FACIAL', 'CARTUCHO FILTRO', 'FILTRO P100',
      'FILTRO HEPA', 'PROTEÇÃO RESPIRATÓRIA', 'FILTRO QUÍMICO', 'FILTRO ORGÂNICO'],
    aplicacao: 'Proteção das vias aéreas contra poeiras, fumos, névoas, vapores e gases tóxicos.',
    argumento: 'Essencial para ambientes com presença de agentes químicos, poeiras e vapores. Conformidade com NR-6 e NR-15. Reduz riscos de doenças ocupacionais respiratórias.',
    confianca: 95
  },

  // =============================================
  // PROTEÇÃO ALTURA / QUEDAS - NR-35
  // =============================================
  {
    familia: 'altura',
    nr_principal: 'NR-35',
    nrs: ['NR-35', 'NR-6', 'NR-18'],
    riscos: ['queda_altura'],
    segmentos: ['construcao', 'industria', 'petroleo_gas', 'naval'],
    keywords: ['TALABARTE', 'TRAVA-QUEDAS', 'TRAVA QUEDAS', 'TRAVAQUEDAS', 'CINTURÃO', 'CINTURAO',
      'ABDOMINAL', 'PARAQUEDISTA', 'MOSQUETÃO', 'MOSQUETAO', 'LINHA DE VIDA', 'ANCORAGEM',
      'CORDA GUIA', 'DESCENSOR', 'ASCENSOR', 'BLOQUEADOR', 'CONECTOR', 'ABSORVEDOR ENERGIA',
      'PROTEÇÃO QUEDA', 'ANTICHEIDA', 'ANTICHEDA', 'PROTETOR COSTAS', 'ARGOLA'],
    aplicacao: 'Proteção contra quedas em trabalhos executados acima de 2 metros de altura.',
    argumento: 'Obrigatório por NR-35 para atividades em altura. Previne acidentes graves e fatais. Compatível com as normas ABNT NBR.',
    confianca: 95
  },

  // =============================================
  // LUVAS - PROTEÇÃO DE MÃOS - NR-6
  // =============================================
  {
    familia: 'maos',
    nr_principal: 'NR-6',
    nrs: ['NR-6'],
    riscos: ['corte', 'quimica', 'impacto'],
    segmentos: ['industria', 'construcao', 'metal_mecanico'],
    keywords: ['LUVA', 'LUVAS', 'MANGOTE', 'MANICOTE', 'CREME PROTETOR MAOS', 'PROTETOR MAO'],
    aplicacao: 'Proteção das mãos e braços contra cortes, abrasão, agentes químicos e impactos.',
    argumento: 'Proteção indispensável para manuseio de materiais cortantes, produtos químicos e operação de máquinas. Conformidade com NR-6.',
    confianca: 95
  },

  // =============================================
  // PROTEÇÃO VISUAL E FACIAL - NR-6
  // =============================================
  {
    familia: 'visual_facial',
    nr_principal: 'NR-6',
    nrs: ['NR-6'],
    riscos: ['projecao', 'quimica', 'radiacao'],
    segmentos: ['industria', 'construcao', 'soldagem'],
    keywords: ['ÓCULOS', 'OCULOS', 'FACE SHIELD', 'PROTETOR FACIAL', 'VISEIRA', 'ESCUDO FACIAL',
      'PROTEÇÃO OCULAR', 'PROTEÇÃO FACIAL', 'LENTE', 'VISOR'],
    aplicacao: 'Proteção dos olhos e face contra projeção de partículas, respingos químicos e radiações.',
    argumento: 'Proteção essencial para operações com risco de projeção, soldagem e manuseio de químicos. Conformidade com NR-6.',
    confianca: 90
  },

  // =============================================
  // PROTEÇÃO AUDITIVA - NR-6 / NR-15
  // =============================================
  {
    familia: 'auditiva',
    nr_principal: 'NR-6',
    nrs: ['NR-6', 'NR-15'],
    riscos: ['ruido'],
    segmentos: ['industria', 'construcao', 'metal_mecanico'],
    keywords: ['PROTETOR AUDITIVO', 'ABAFADOR', 'CONCHA AUDITIVA', 'PLUG AUDITIVO', 'PROTEÇÃO AUDITIVA',
      'AURICULAR', 'TAPÃO OUVIDO', 'EARPLUG', 'EARMUFF', 'FONE AUDITIVO'],
    aplicacao: 'Proteção da audição em ambientes com níveis de ruído acima dos limites de tolerância (85dB).',
    argumento: 'Obrigatório em ambientes com ruído acima de 85dB conforme NR-15. Previne perda auditiva induzida por ruído (PAIR).',
    confianca: 95
  },

  // =============================================
  // CAPACETE - PROTEÇÃO DA CABEÇA - NR-6
  // =============================================
  {
    familia: 'cabeca',
    nr_principal: 'NR-6',
    nrs: ['NR-6', 'NR-18'],
    riscos: ['impacto', 'eletricidade'],
    segmentos: ['construcao', 'industria', 'mineracao'],
    keywords: ['CAPACETE', 'CAPUZ', 'BALACLAVA', 'TOUCA', 'PROTEÇÃO CABEÇA', 'CABEÇA'],
    aplicacao: 'Proteção da cabeça contra impactos, perfurações e riscos elétricos.',
    argumento: 'Equipamento obrigatório em obras e indústrias. Diferentes classes para proteção elétrica. Conformidade com NR-6 e ABNT NBR 8221.',
    confianca: 90
  },

  // =============================================
  // CALÇADO DE SEGURANÇA - NR-6
  // =============================================
  {
    familia: 'pes_pernas',
    nr_principal: 'NR-6',
    nrs: ['NR-6'],
    riscos: ['impacto', 'corte', 'eletricidade'],
    segmentos: ['construcao', 'industria', 'metal_mecanico'],
    keywords: ['BOTINA', 'BOTA', 'SAPATO SEGURANÇA', 'CALÇADO SEGURANÇA', 'CALCADO SEGURANCA',
      'POLAINA', 'PERNEIRA', 'PROTETOR PERNA', 'CALÇADO EPI'],
    aplicacao: 'Proteção dos pés e pernas contra impactos, esmagamentos, perfurações e agentes químicos.',
    argumento: 'Indispensável em obras e indústrias. Biqueira em aço ou composite, solado antiderrapante e antiestático. Conformidade com NR-6.',
    confianca: 90
  },

  // =============================================
  // VESTIMENTA / CORPO - NR-6
  // =============================================
  {
    familia: 'corpo_tronco',
    nr_principal: 'NR-6',
    nrs: ['NR-6'],
    riscos: ['quimica', 'calor', 'corte'],
    segmentos: ['industria', 'quimico', 'construcao'],
    keywords: ['AVENTAL', 'MACACÃO', 'MACACAO', 'JALECO', 'CAMISA SEGURANÇA', 'VESTIMENTA',
      'ROUPA PROTEÇÃO', 'ROUPA PROTEÇÃO QUÍMICA', 'TERNO', 'CONJUNTO', 'CALÇA', 'BRIM',
      'PROTETOR TORAX', 'COLETE', 'CAPA', 'IMPERMEÁVEL', 'IMPERMEAVEL'],
    aplicacao: 'Proteção do corpo e tronco contra agentes químicos, mecânicos e térmicos.',
    argumento: 'Vestimentas de alta performance para proteção do trabalhador. Conformidade com NR-6.',
    confianca: 80
  },

  // =============================================
  // SOLDAGEM - NR-6
  // =============================================
  {
    familia: 'soldagem',
    nr_principal: 'NR-6',
    nrs: ['NR-6', 'NR-9'],
    riscos: ['solda', 'radiacao', 'queimadura'],
    segmentos: ['metal_mecanico', 'industria', 'construcao'],
    keywords: ['TOUCA SOLDADOR', 'ESCUDO SOLDADOR', 'MASCARA SOLDA', 'MÁSCARA SOLDA', 'AVENTAL SOLDADOR',
      'LUVA SOLDADOR', 'PROTEÇÃO SOLDAGEM', 'PERNEIRA SOLDADOR', 'MANGOTE SOLDADOR'],
    aplicacao: 'Proteção específica para soldadores contra respingos, radiação UV e calor.',
    argumento: 'Kit completo de proteção para soldagem. Proteção contra UV, IR e respingos metálicos. Conformidade NR-6.',
    confianca: 92
  },

  // =============================================
  // PROTEÇÃO QUÍMICA - NR-9 / NR-15
  // =============================================
  {
    familia: 'quimica',
    nr_principal: 'NR-9',
    nrs: ['NR-9', 'NR-15', 'NR-6'],
    riscos: ['quimica', 'gases_vapores'],
    segmentos: ['quimico', 'petroleo_gas', 'agricultura'],
    keywords: ['ROUPA QUIMICA', 'TRAJE QUÍMICO', 'PROTEÇÃO QUÍMICA', 'MACACÃO QUÍMICO',
      'IMPERMEÁVEL QUÍMICO', 'NBC', 'HAZMAT'],
    aplicacao: 'Proteção contra agentes químicos perigosos, ácidos, bases e solventes.',
    argumento: 'Proteção total contra agentes químicos agressivos. Essencial em indústrias químicas e de petróleo.',
    confianca: 88
  },

  // =============================================
  // ELÉTRICA - NR-10
  // =============================================
  {
    familia: 'eletrica',
    nr_principal: 'NR-10',
    nrs: ['NR-10', 'NR-6'],
    riscos: ['eletricidade'],
    segmentos: ['eletrico', 'construcao', 'industria'],
    keywords: ['LUVA BORRACHA', 'LUVA ELÉTRICA', 'LUVA ISOLANTE', 'PROTEÇÃO ELÉTRICA',
      'CALÇADO DIELÉTRICO', 'TAPETE DIELÉTRICO', 'BASTÃO', 'DETECTOR TENSÃO', 'ATERRAMENTO',
      'MANGA PROTETORA ELÉTRICA', 'ARCO ELÉTRICO'],
    aplicacao: 'Proteção contra choque elétrico, arco elétrico e indução eletromagnética.',
    argumento: 'Obrigatório para eletricistas conforme NR-10. Testados conforme ABNT NBR. Previne acidentes elétricos graves.',
    confianca: 92
  },

  // =============================================
  // SINALIZAÇÃO E VISIBILIDADE - NR-26
  // =============================================
  {
    familia: 'sinalizacao',
    nr_principal: 'NR-26',
    nrs: ['NR-26', 'NR-6'],
    riscos: ['geral'],
    segmentos: ['construcao', 'logistica', 'industria'],
    keywords: ['COLETE SINALIZADOR', 'COLETE REFLETIVO', 'REFLETIVO', 'COLETE ALTA VISIBILIDADE',
      'FITA SINALIZADORA', 'CONE', 'CAVALETE', 'PLACA SEGURANÇA', 'SINALIZAÇÃO'],
    aplicacao: 'Aumento da visibilidade e sinalização de segurança em áreas de risco.',
    argumento: 'Aumenta a segurança em ambientes com tráfego de veículos. Conformidade com NR-26.',
    confianca: 85
  }
];

/**
 * Normaliza texto para comparação
 */
function normalize(text) {
  if (!text) return '';
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classifica um produto baseado na descrição
 */
function classificarProduto(descricao, sku) {
  const desc = normalize(descricao);
  const skuNorm = normalize(sku || '');

  let melhorRegra = null;
  let melhorScore = 0;
  let matchedKeywords = [];

  for (const regra of RULES) {
    let score = 0;
    const matched = [];

    for (const kw of regra.keywords) {
      const kwNorm = normalize(kw);
      if (desc.includes(kwNorm)) {
        score += kwNorm.split(' ').length; // palavras compostas valem mais
        matched.push(kw);
      }
    }

    if (score > melhorScore) {
      melhorScore = score;
      melhorRegra = regra;
      matchedKeywords = matched;
    }
  }

  if (!melhorRegra || melhorScore === 0) {
    return {
      familia: 'geral',
      nr_principal: 'NR-6',
      nrs: ['NR-6'],
      riscos: ['geral'],
      segmentos: ['geral'],
      aplicacao: '',
      argumento: '',
      confianca: 0,
      classificado: false
    };
  }

  return {
    familia: melhorRegra.familia,
    nr_principal: melhorRegra.nr_principal,
    nrs: melhorRegra.nrs,
    riscos: melhorRegra.riscos,
    segmentos: melhorRegra.segmentos,
    aplicacao: melhorRegra.aplicacao,
    argumento: melhorRegra.argumento,
    confianca: Math.min(melhorRegra.confianca, 100),
    classificado: true,
    keywords_matched: matchedKeywords
  };
}

/**
 * Gera palavras-chave para busca a partir da descrição
 */
function gerarPalavrasChave(descricao, sku) {
  if (!descricao) return '';
  const words = normalize(descricao)
    .split(/\s+/)
    .filter(w => w.length > 2)
    .join(' ');
  return `${sku || ''} ${words}`.trim().toLowerCase();
}

/**
 * Calcula status do CA
 */
function calcularStatusCA(ca, validadeCA) {
  if (!ca || ca === 'N/A' || ca === 'NÃO PREENCHIDO' || ca === '' || ca === '0') {
    return 'sem_ca';
  }

  if (!validadeCA) return 'valido';

  const hoje = new Date();
  const validade = new Date(validadeCA);
  const diffDays = Math.floor((validade - hoje) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'vencido';
  if (diffDays <= 90) return 'vencendo';
  return 'valido';
}

/**
 * Normaliza data do formato DD/MM/YYYY para Date
 */
function parseDate(dateStr) {
  if (!dateStr || dateStr === 'NÃO PREENCHIDO' || dateStr === '' || dateStr === '0') return null;
  
  if (typeof dateStr === 'object' && dateStr instanceof Date) {
    return isNaN(dateStr.getTime()) ? null : dateStr;
  }

  const str = String(dateStr).trim();
  
  // DD/MM/YYYY
  const match = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) {
    const [, d, m, y] = match;
    const dt = new Date(`${y}-${m}-${d}`);
    return isNaN(dt.getTime()) ? null : dt;
  }

  // YYYY-MM-DD
  const match2 = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match2) {
    const dt = new Date(str);
    return isNaN(dt.getTime()) ? null : dt;
  }

  return null;
}

module.exports = { classificarProduto, gerarPalavrasChave, calcularStatusCA, parseDate, normalize };
