const router = require('express').Router();
const { query } = require('../database/connection');
const auth = require('../middleware/auth');
const portfolio = require('../middleware/portfolio');

function pFilter(portfolioId, alias = 'p') {
  return portfolioId ? `AND ${alias}.portfolio_id = ${portfolioId}` : '';
}

// GET /api/dashboard
router.get('/', auth(), (req, res) => {
  res.json({ routes: ['/api/dashboard/stats', '/api/dashboard/oportunidades'] });
});

// GET /api/dashboard/stats
router.get('/stats', auth(), portfolio, async (req, res) => {
  try {
    const pf = pFilter(req.portfolioId, 'p');
    const pfLi = pFilter(req.portfolioId, 'li');

    const [totais, caStatus, porFamilia, porNR, porSegmento, vencendo30, ultimosImports] = await Promise.all([
      query(`
        SELECT
          COUNT(*) AS total_produtos,
          COUNT(*) FILTER (WHERE p.ativo = true)      AS ativos,
          COUNT(*) FILTER (WHERE p.ativo = false)     AS inativos,
          COUNT(*) FILTER (WHERE p.prod_venda = 'S')  AS produtos_venda,
          COUNT(*) FILTER (WHERE p.ca IS NOT NULL AND p.ca != 'N/A') AS com_ca,
          COUNT(*) FILTER (WHERE p.ca IS NULL OR p.ca = 'N/A')       AS sem_ca,
          COUNT(*) FILTER (WHERE p.classificado_auto = true)         AS auto_classificados
        FROM produtos p WHERE 1=1 ${pf}
      `),
      query(`SELECT p.ca_status, COUNT(*) AS total FROM produtos p WHERE 1=1 ${pf} GROUP BY p.ca_status ORDER BY total DESC`),
      query(`
        SELECT fr.nome, fr.cor_hex, COUNT(p.id) AS total
        FROM familias_risco fr
        LEFT JOIN produtos p ON p.familia_risco_id = fr.id AND 1=1 ${pf}
        GROUP BY fr.id, fr.nome, fr.cor_hex
        HAVING COUNT(p.id) > 0
        ORDER BY total DESC LIMIT 14
      `),
      query(`
        SELECT nr.codigo, nr.nome, COUNT(p.id) AS total
        FROM normas_nr nr
        LEFT JOIN produtos_nr pn ON pn.norma_id = nr.id AND pn.is_principal = true
        LEFT JOIN produtos p ON p.id = pn.produto_id AND 1=1 ${pf}
        GROUP BY nr.id, nr.codigo, nr.nome
        HAVING COUNT(p.id) > 0
        ORDER BY total DESC LIMIT 10
      `),
      query(`
        SELECT s.nome, COUNT(p.id) AS total
        FROM segmentos s
        LEFT JOIN produtos p ON p.segmento_id = s.id AND 1=1 ${pf}
        GROUP BY s.id, s.nome
        HAVING COUNT(p.id) > 0
        ORDER BY total DESC LIMIT 10
      `),
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE p.validade_ca IS NOT NULL AND p.validade_ca BETWEEN NOW() AND NOW() + INTERVAL '30 days' ${pf}`),
      query(`
        SELECT li.arquivo, li.processados, li.inseridos, li.atualizados, li.erros, li.status, li.iniciado_em,
               pf2.nome AS portfolio_nome
        FROM logs_importacao li
        LEFT JOIN portfolios pf2 ON pf2.id = li.portfolio_id
        WHERE 1=1 ${pfLi}
        ORDER BY li.iniciado_em DESC LIMIT 5
      `)
    ]);

    const t = totais.rows[0];
    res.json({
      kpis: {
        total_produtos:   parseInt(t.total_produtos),
        ativos:           parseInt(t.ativos),
        inativos:         parseInt(t.inativos),
        produtos_venda:   parseInt(t.produtos_venda),
        com_ca:           parseInt(t.com_ca),
        sem_ca:           parseInt(t.sem_ca),
        auto_classificados: parseInt(t.auto_classificados),
        vencendo_30_dias: parseInt(vencendo30.rows[0]?.total || 0)
      },
      ca_status:    Object.fromEntries(caStatus.rows.map(r => [r.ca_status, parseInt(r.total)])),
      por_familia:  porFamilia.rows.map(r => ({ nome: r.nome, total: parseInt(r.total), cor: r.cor_hex })),
      por_nr:       porNR.rows.map(r => ({ codigo: r.codigo, nome: r.nome, total: parseInt(r.total) })),
      por_segmento: porSegmento.rows.map(r => ({ nome: r.nome, total: parseInt(r.total) })),
      ultimos_imports: ultimosImports.rows
    });
  } catch (err) {
    console.error('Erro dashboard stats:', err);
    res.status(500).json({ error: 'Erro ao buscar dados do dashboard' });
  }
});

// GET /api/dashboard/oportunidades
router.get('/oportunidades', auth(), portfolio, async (req, res) => {
  try {
    const pf = pFilter(req.portfolioId, 'p');

    const [semCA, caVencido, caVencendo, semNR, semSegmento, baixaConfianca] = await Promise.all([
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE (p.ca IS NULL OR p.ca = 'N/A') AND p.ativo = true ${pf}`),
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE p.ca_status = 'vencido' AND p.ativo = true ${pf}`),
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE p.ca_status = 'vencendo' AND p.ativo = true ${pf}`),
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE p.nr_principal_id IS NULL AND p.ativo = true ${pf}`),
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE p.segmento_id IS NULL AND p.ativo = true ${pf}`),
      query(`SELECT COUNT(*) AS total FROM produtos p WHERE p.confianca_classificacao < 50 AND p.ativo = true ${pf}`)
    ]);

    res.json([
      { tipo: 'sem_ca',         titulo: 'Produtos sem CA',               descricao: 'Produtos ativos sem Certificado de Aprovação',           total: parseInt(semCA.rows[0].total),         severidade: 'alta',    acao: '/produtos?ca_status=sem_ca' },
      { tipo: 'ca_vencido',     titulo: 'CA Vencido',                    descricao: 'Produtos com Certificado de Aprovação expirado',          total: parseInt(caVencido.rows[0].total),     severidade: 'critica', acao: '/produtos?ca_status=vencido' },
      { tipo: 'ca_vencendo',    titulo: 'CA Vencendo (90 dias)',         descricao: 'Produtos com CA próximo do vencimento',                   total: parseInt(caVencendo.rows[0].total),    severidade: 'media',   acao: '/produtos?ca_status=vencendo' },
      { tipo: 'sem_nr',         titulo: 'Sem NR Principal',              descricao: 'Produtos sem classificação de Norma Regulamentadora',      total: parseInt(semNR.rows[0].total),         severidade: 'media',   acao: '/produtos' },
      { tipo: 'sem_segmento',   titulo: 'Sem Segmento',                  descricao: 'Produtos sem segmento de mercado definido',                total: parseInt(semSegmento.rows[0].total),   severidade: 'baixa',   acao: '/produtos' },
      { tipo: 'baixa_confianca',titulo: 'Baixa Confiança Classificação', descricao: 'Produtos com classificação automática de baixa confiança', total: parseInt(baixaConfianca.rows[0].total),severidade: 'baixa',   acao: '/produtos' }
    ]);
  } catch (err) {
    console.error('Erro oportunidades:', err);
    res.status(500).json({ error: 'Erro ao buscar oportunidades' });
  }
});

module.exports = router;
