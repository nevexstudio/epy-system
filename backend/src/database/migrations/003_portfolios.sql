-- ============================================
-- EPI System - Migration 003
-- Multiportfólio / Multicenário
-- ============================================

-- Tabela de portfólios/cenários
CREATE TABLE IF NOT EXISTS portfolios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  slug VARCHAR(50) UNIQUE NOT NULL,
  descricao TEXT,
  empresa VARCHAR(150),
  ativo BOOLEAN DEFAULT TRUE,
  cor_tema VARCHAR(7) DEFAULT '#3B82F6',
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Seed portfólios
INSERT INTO portfolios (nome, slug, descricao, empresa, cor_tema) VALUES
  ('Bunzl EPI', 'bunzl', 'Portfólio de produtos EPI da Bunzl', 'Bunzl Brasil', '#3B82F6'),
  ('SP Equipamentos', 'sp', 'Portfólio de produtos da SP Equipamentos', 'SP Equipamentos', '#10B981')
ON CONFLICT (slug) DO NOTHING;

-- Adicionar portfolio_id em produtos
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS portfolio_id INTEGER REFERENCES portfolios(id);

-- Remover constraint sku única global e criar composta
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'produtos_sku_key' AND table_name = 'produtos'
  ) THEN
    ALTER TABLE produtos DROP CONSTRAINT produtos_sku_key;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'produtos_portfolio_sku_unique' AND table_name = 'produtos'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_portfolio_sku_unique UNIQUE (portfolio_id, sku);
  END IF;
END $$;

-- Adicionar portfolio_id em logs_importacao
ALTER TABLE logs_importacao ADD COLUMN IF NOT EXISTS portfolio_id INTEGER REFERENCES portfolios(id);

-- Adicionar campos de portfólio e role em usuarios
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS portfolio_id INTEGER REFERENCES portfolios(id);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS role VARCHAR(30) DEFAULT 'portfolio_user';

-- Índices de performance por portfólio
CREATE INDEX IF NOT EXISTS idx_produtos_portfolio ON produtos(portfolio_id);
CREATE INDEX IF NOT EXISTS idx_produtos_portfolio_familia ON produtos(portfolio_id, familia_risco_id);
CREATE INDEX IF NOT EXISTS idx_produtos_portfolio_nr ON produtos(portfolio_id, nr_principal_id);
CREATE INDEX IF NOT EXISTS idx_produtos_portfolio_categoria ON produtos(portfolio_id, categoria_id);
CREATE INDEX IF NOT EXISTS idx_produtos_portfolio_ca_status ON produtos(portfolio_id, ca_status);
CREATE INDEX IF NOT EXISTS idx_logs_portfolio ON logs_importacao(portfolio_id);
CREATE INDEX IF NOT EXISTS idx_usuarios_portfolio ON usuarios(portfolio_id);

-- Trigger atualizar portfolios.atualizado_em
CREATE OR REPLACE FUNCTION update_portfolios_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.atualizado_em = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_portfolios_updated_at ON portfolios;
CREATE TRIGGER trg_portfolios_updated_at
  BEFORE UPDATE ON portfolios
  FOR EACH ROW EXECUTE FUNCTION update_portfolios_updated_at();
