-- ============================================
-- EPI System - Migration 006
-- Inteligência de Portfólio
-- ============================================

-- Equivalências SKU × SKU (pré-computadas)
CREATE TABLE IF NOT EXISTS sku_equivalencias (
  id SERIAL PRIMARY KEY,
  produto_a_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  produto_b_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  portfolio_a_id INTEGER REFERENCES portfolios(id) ON DELETE CASCADE,
  portfolio_b_id INTEGER REFERENCES portfolios(id) ON DELETE CASCADE,
  score_equivalencia INTEGER DEFAULT 0,  -- 0-100
  score_descricao INTEGER DEFAULT 0,
  score_nr INTEGER DEFAULT 0,
  score_familia INTEGER DEFAULT 0,
  status VARCHAR(30) DEFAULT 'relacionado', -- equivalente, similar, relacionado
  calculado_em TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(produto_a_id, produto_b_id)
);

-- Scores de maturidade por portfólio
CREATE TABLE IF NOT EXISTS portfolio_scores (
  id SERIAL PRIMARY KEY,
  portfolio_id INTEGER REFERENCES portfolios(id) ON DELETE CASCADE UNIQUE,
  score_total INTEGER DEFAULT 0,
  score_cobertura_nr INTEGER DEFAULT 0,
  score_volume_produtos INTEGER DEFAULT 0,
  score_regularidade_ca INTEGER DEFAULT 0,
  score_diversidade_marcas INTEGER DEFAULT 0,
  score_cobertura_categorias INTEGER DEFAULT 0,
  score_saude_regulatoria INTEGER DEFAULT 0,
  calculado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Insights executivos (gerados automaticamente)
CREATE TABLE IF NOT EXISTS insights_executivos (
  id SERIAL PRIMARY KEY,
  portfolio_id INTEGER REFERENCES portfolios(id) ON DELETE SET NULL,
  tipo VARCHAR(50) NOT NULL, -- gap, oportunidade, redundancia, dependencia, alerta, forca
  prioridade VARCHAR(20) DEFAULT 'media', -- critica, alta, media, baixa
  titulo VARCHAR(255) NOT NULL,
  descricao TEXT NOT NULL,
  valor_numerico NUMERIC,
  nr_codigo VARCHAR(20),
  categoria_nome VARCHAR(150),
  ativo BOOLEAN DEFAULT TRUE,
  gerado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Índices de performance
CREATE INDEX IF NOT EXISTS idx_sku_equiv_a ON sku_equivalencias(produto_a_id);
CREATE INDEX IF NOT EXISTS idx_sku_equiv_b ON sku_equivalencias(produto_b_id);
CREATE INDEX IF NOT EXISTS idx_sku_equiv_score ON sku_equivalencias(score_equivalencia DESC);
CREATE INDEX IF NOT EXISTS idx_sku_equiv_status ON sku_equivalencias(status);
CREATE INDEX IF NOT EXISTS idx_insights_portfolio ON insights_executivos(portfolio_id);
CREATE INDEX IF NOT EXISTS idx_insights_tipo ON insights_executivos(tipo);
CREATE INDEX IF NOT EXISTS idx_insights_prioridade ON insights_executivos(prioridade);
CREATE INDEX IF NOT EXISTS idx_portfolio_scores_portfolio ON portfolio_scores(portfolio_id);
