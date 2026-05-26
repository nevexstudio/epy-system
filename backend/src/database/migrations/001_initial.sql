-- ============================================
-- EPI System - Schema Completo
-- ============================================

-- Extensões
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- ============================================
-- TABELAS DE DOMÍNIO
-- ============================================

CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(20) UNIQUE NOT NULL,
  nome VARCHAR(150) NOT NULL,
  descricao TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS familias_risco (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(30) UNIQUE NOT NULL,
  nome VARCHAR(150) NOT NULL,
  descricao TEXT,
  cor_hex VARCHAR(7) DEFAULT '#6B7280',
  icone VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS riscos (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(30) UNIQUE NOT NULL,
  nome VARCHAR(150) NOT NULL,
  tipo VARCHAR(50), -- quimico, fisico, biologico, ergonomico, acidente
  descricao TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS normas_nr (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(20) UNIQUE NOT NULL, -- NR-6, NR-35
  nome VARCHAR(200) NOT NULL,
  descricao TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS segmentos (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(30) UNIQUE NOT NULL,
  nome VARCHAR(150) NOT NULL,
  descricao TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marcas (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(20) UNIQUE NOT NULL,
  nome VARCHAR(150),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- TABELA PRINCIPAL DE PRODUTOS
-- ============================================

CREATE TABLE IF NOT EXISTS produtos (
  id SERIAL PRIMARY KEY,

  -- Dados básicos do ERP
  sku VARCHAR(50) UNIQUE NOT NULL,
  descricao TEXT NOT NULL,
  tipo VARCHAR(10),
  compete VARCHAR(10),
  armazem_padrao VARCHAR(20),
  segunda_um VARCHAR(20),
  peso_liquido NUMERIC(12,4) DEFAULT 0,
  peso_bruto NUMERIC(12,4) DEFAULT 0,
  fator_conversao NUMERIC(12,4) DEFAULT 0,
  tipo_conversao VARCHAR(10),
  fornecedor_padrao VARCHAR(20),
  loja_canal VARCHAR(10),
  canal VARCHAR(10),
  cod_linha VARCHAR(20),
  origem VARCHAR(10),
  qtd_embalagem INTEGER DEFAULT 1,
  prazo_entrega INTEGER DEFAULT 0,
  observacao TEXT,
  observacao_interna TEXT,
  cod_comercial VARCHAR(100),
  bloq_compras VARCHAR(5) DEFAULT 'N',
  tipo_bloqueio VARCHAR(50),
  customizado VARCHAR(10),
  garantia VARCHAR(20),

  -- CA e conformidade
  ca VARCHAR(50),
  validade_ca DATE,
  ca_status VARCHAR(20), -- valido, vencido, vencendo, sem_ca

  -- Classificação inteligente (auto-classificado)
  familia_risco_id INTEGER REFERENCES familias_risco(id),
  risco_principal_id INTEGER REFERENCES riscos(id),
  nr_principal_id INTEGER REFERENCES normas_nr(id),
  segmento_id INTEGER REFERENCES segmentos(id),
  categoria_id INTEGER REFERENCES categorias(id),
  marca_id INTEGER REFERENCES marcas(id),

  -- Campos para busca e comercial
  aplicacao TEXT,
  argumento_comercial TEXT,
  palavras_chave TEXT,

  -- Status
  ativo BOOLEAN DEFAULT TRUE,
  prod_venda VARCHAR(5) DEFAULT 'S',

  -- Classificação da origem
  classificado_auto BOOLEAN DEFAULT FALSE,
  confianca_classificacao INTEGER DEFAULT 0, -- 0-100

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- TABELAS DE RELACIONAMENTO
-- ============================================

CREATE TABLE IF NOT EXISTS produtos_nr (
  produto_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  is_principal BOOLEAN DEFAULT FALSE,
  PRIMARY KEY (produto_id, norma_id)
);

CREATE TABLE IF NOT EXISTS produtos_riscos (
  produto_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  risco_id INTEGER REFERENCES riscos(id) ON DELETE CASCADE,
  is_principal BOOLEAN DEFAULT FALSE,
  PRIMARY KEY (produto_id, risco_id)
);

CREATE TABLE IF NOT EXISTS produtos_segmentos (
  produto_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  segmento_id INTEGER REFERENCES segmentos(id) ON DELETE CASCADE,
  PRIMARY KEY (produto_id, segmento_id)
);

CREATE TABLE IF NOT EXISTS produtos_similares (
  produto_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  similar_id INTEGER REFERENCES produtos(id) ON DELETE CASCADE,
  tipo VARCHAR(20) DEFAULT 'similar', -- similar, substituto
  PRIMARY KEY (produto_id, similar_id)
);

-- ============================================
-- USUÁRIOS
-- ============================================

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  senha_hash VARCHAR(255) NOT NULL,
  perfil VARCHAR(20) NOT NULL DEFAULT 'consulta', -- admin, comercial, consulta
  ativo BOOLEAN DEFAULT TRUE,
  ultimo_acesso TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- LOGS DE IMPORTAÇÃO
-- ============================================

CREATE TABLE IF NOT EXISTS logs_importacao (
  id SERIAL PRIMARY KEY,
  arquivo VARCHAR(255),
  total_linhas INTEGER DEFAULT 0,
  processados INTEGER DEFAULT 0,
  inseridos INTEGER DEFAULT 0,
  atualizados INTEGER DEFAULT 0,
  erros INTEGER DEFAULT 0,
  status VARCHAR(20) DEFAULT 'em_andamento', -- em_andamento, concluido, erro
  detalhes JSONB DEFAULT '[]',
  iniciado_em TIMESTAMPTZ DEFAULT NOW(),
  finalizado_em TIMESTAMPTZ,
  usuario_id INTEGER REFERENCES usuarios(id)
);

-- ============================================
-- ÍNDICES DE PERFORMANCE
-- ============================================

-- Índices de texto para busca rápida
CREATE INDEX IF NOT EXISTS idx_produtos_sku ON produtos(sku);
CREATE INDEX IF NOT EXISTS idx_produtos_descricao_trgm ON produtos USING gin(descricao gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_produtos_ca ON produtos(ca) WHERE ca IS NOT NULL AND ca != 'N/A';
CREATE INDEX IF NOT EXISTS idx_produtos_validade_ca ON produtos(validade_ca) WHERE validade_ca IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produtos_ca_status ON produtos(ca_status);
CREATE INDEX IF NOT EXISTS idx_produtos_ativo ON produtos(ativo);
CREATE INDEX IF NOT EXISTS idx_produtos_prod_venda ON produtos(prod_venda);
CREATE INDEX IF NOT EXISTS idx_produtos_familia ON produtos(familia_risco_id);
CREATE INDEX IF NOT EXISTS idx_produtos_nr_principal ON produtos(nr_principal_id);
CREATE INDEX IF NOT EXISTS idx_produtos_segmento ON produtos(segmento_id);
CREATE INDEX IF NOT EXISTS idx_produtos_categoria ON produtos(categoria_id);
CREATE INDEX IF NOT EXISTS idx_produtos_marca ON produtos(marca_id);
CREATE INDEX IF NOT EXISTS idx_produtos_cod_linha ON produtos(cod_linha);
CREATE INDEX IF NOT EXISTS idx_produtos_palavras_chave_trgm ON produtos USING gin(palavras_chave gin_trgm_ops);

-- Índices das tabelas de relacionamento
CREATE INDEX IF NOT EXISTS idx_produtos_nr_produto ON produtos_nr(produto_id);
CREATE INDEX IF NOT EXISTS idx_produtos_nr_norma ON produtos_nr(norma_id);
CREATE INDEX IF NOT EXISTS idx_produtos_riscos_produto ON produtos_riscos(produto_id);
CREATE INDEX IF NOT EXISTS idx_produtos_segmentos_produto ON produtos_segmentos(produto_id);

-- ============================================
-- FUNÇÃO: ATUALIZAR updated_at
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_produtos_updated_at
  BEFORE UPDATE ON produtos
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================
-- SEED: DADOS INICIAIS
-- ============================================

-- Famílias de Risco
INSERT INTO familias_risco (codigo, nome, descricao, cor_hex, icone) VALUES
  ('respiratoria', 'Proteção Respiratória', 'Equipamentos para proteção das vias aéreas', '#EF4444', 'wind'),
  ('altura', 'Proteção contra Quedas', 'Equipamentos para trabalho em altura', '#F97316', 'arrow-down'),
  ('maos', 'Proteção de Mãos', 'Luvas e proteções para mãos e braços', '#EAB308', 'hand'),
  ('visual_facial', 'Proteção Visual e Facial', 'Óculos, protetor facial e afins', '#3B82F6', 'eye'),
  ('auditiva', 'Proteção Auditiva', 'Protetores auriculares e abafadores', '#8B5CF6', 'ear'),
  ('cabeca', 'Proteção da Cabeça', 'Capacetes e proteção craniana', '#EC4899', 'hard-hat'),
  ('pes_pernas', 'Proteção de Pés e Pernas', 'Calçados de segurança e polainas', '#06B6D4', 'boot'),
  ('corpo_tronco', 'Proteção do Corpo/Tronco', 'Vestimentas, aventais e capas', '#10B981', 'shirt'),
  ('soldagem', 'Soldagem e Corte', 'Equipamentos para soldadores', '#F59E0B', 'zap'),
  ('quimica', 'Proteção Química', 'EPI para agentes químicos', '#6366F1', 'flask'),
  ('eletrica', 'Proteção Elétrica', 'EPI para riscos elétricos', '#FBBF24', 'bolt'),
  ('emergencia', 'Emergência e Resgate', 'Equipamentos de emergência', '#EF4444', 'alert-triangle'),
  ('sinalizacao', 'Sinalização e Visibilidade', 'Coletes e itens refletivos', '#F97316', 'flag'),
  ('geral', 'Geral / Não Classificado', 'Outros equipamentos', '#6B7280', 'package')
ON CONFLICT (codigo) DO NOTHING;

-- NRs
INSERT INTO normas_nr (codigo, nome, descricao) VALUES
  ('NR-1', 'NR-1', 'Disposições Gerais e Gerenciamento de Riscos Ocupacionais'),
  ('NR-5', 'NR-5', 'Comissão Interna de Prevenção de Acidentes (CIPA)'),
  ('NR-6', 'NR-6', 'Equipamentos de Proteção Individual (EPI)'),
  ('NR-7', 'NR-7', 'Programa de Controle Médico de Saúde Ocupacional (PCMSO)'),
  ('NR-9', 'NR-9', 'Avaliação e Controle das Exposições Ocupacionais a Agentes Físicos, Químicos e Biológicos'),
  ('NR-10', 'NR-10', 'Segurança em Instalações e Serviços em Eletricidade'),
  ('NR-11', 'NR-11', 'Transporte, Movimentação, Armazenagem e Manuseio de Materiais'),
  ('NR-12', 'NR-12', 'Segurança no Trabalho em Máquinas e Equipamentos'),
  ('NR-13', 'NR-13', 'Caldeiras, Vasos de Pressão e Tubulações'),
  ('NR-15', 'NR-15', 'Atividades e Operações Insalubres'),
  ('NR-17', 'NR-17', 'Ergonomia'),
  ('NR-18', 'NR-18', 'Segurança e Saúde no Trabalho na Construção Civil'),
  ('NR-20', 'NR-20', 'Segurança e Saúde no Trabalho com Inflamáveis e Combustíveis'),
  ('NR-21', 'NR-21', 'Trabalho a Céu Aberto'),
  ('NR-23', 'NR-23', 'Proteção Contra Incêndios'),
  ('NR-24', 'NR-24', 'Condições Sanitárias e de Conforto nos Locais de Trabalho'),
  ('NR-25', 'NR-25', 'Resíduos Industriais'),
  ('NR-26', 'NR-26', 'Sinalização de Segurança'),
  ('NR-29', 'NR-29', 'Segurança e Saúde no Trabalho Portuário'),
  ('NR-31', 'NR-31', 'Segurança e Saúde no Trabalho na Agricultura, Pecuária, Silvicultura, Exploração Florestal e Aquicultura'),
  ('NR-32', 'NR-32', 'Segurança e Saúde no Trabalho em Serviços de Saúde'),
  ('NR-33', 'NR-33', 'Segurança e Saúde nos Trabalhos em Espaços Confinados'),
  ('NR-34', 'NR-34', 'Condições e Meio Ambiente de Trabalho na Indústria da Construção, Reparação e Desmonte Naval'),
  ('NR-35', 'NR-35', 'Trabalho em Altura'),
  ('NR-36', 'NR-36', 'Segurança e Saúde no Trabalho em Empresas de Abate e Processamento de Carnes'),
  ('NR-37', 'NR-37', 'Segurança e Saúde em Plataformas de Petróleo'),
  ('NR-16', 'NR-16', 'Atividades e Operações Perigosas'),
  ('NR-22', 'NR-22', 'Segurança e Saúde Ocupacional na Mineração')
ON CONFLICT (codigo) DO NOTHING;

-- Riscos
INSERT INTO riscos (codigo, nome, tipo) VALUES
  ('quimica', 'Risco Químico', 'quimico'),
  ('poeira', 'Poeira e Particulados', 'quimico'),
  ('gases_vapores', 'Gases e Vapores', 'quimico'),
  ('ruido', 'Ruído', 'fisico'),
  ('calor', 'Calor', 'fisico'),
  ('frio', 'Frio', 'fisico'),
  ('vibracao', 'Vibração', 'fisico'),
  ('radiacao', 'Radiação', 'fisico'),
  ('queda_altura', 'Queda em Altura', 'acidente'),
  ('impacto', 'Impacto e Pancada', 'acidente'),
  ('corte', 'Corte e Perfuro-cortante', 'acidente'),
  ('eletricidade', 'Risco Elétrico', 'acidente'),
  ('projecao', 'Projeção de Partículas', 'acidente'),
  ('biologico', 'Risco Biológico', 'biologico'),
  ('ergonomico', 'Risco Ergonômico', 'ergonomico'),
  ('incendio', 'Incêndio e Explosão', 'acidente'),
  ('solda', 'Soldagem e Corte', 'acidente'),
  ('geral', 'Risco Geral', 'acidente')
ON CONFLICT (codigo) DO NOTHING;

-- Segmentos
INSERT INTO segmentos (codigo, nome) VALUES
  ('construcao', 'Construção Civil'),
  ('industria', 'Indústria Geral'),
  ('petroleo_gas', 'Petróleo e Gás'),
  ('mineracao', 'Mineração'),
  ('agricultura', 'Agricultura e Agronegócio'),
  ('saude', 'Saúde e Hospitalar'),
  ('alimentos', 'Alimentos e Bebidas'),
  ('quimico', 'Químico e Petroquímico'),
  ('eletrico', 'Elétrico e Eletroeletrônico'),
  ('metal_mecanico', 'Metal Mecânico'),
  ('logistica', 'Logística e Transporte'),
  ('automotivo', 'Automotivo'),
  ('naval', 'Naval e Offshore'),
  ('papel_celulose', 'Papel e Celulose'),
  ('geral', 'Geral / Múltiplos Segmentos')
ON CONFLICT (codigo) DO NOTHING;

-- Usuários padrão (senhas: Admin@123, Comercial@123, Consulta@123)
-- Senha padrão para todos: Admin@123
INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES
  ('Administrador', 'admin@epi.com', '$2b$10$URG7v6RgkGouyYy4Y0Tf1OY6gBiIhuHO8UPYisAzBJ1AGxkuIQSbe', 'admin'),
  ('Comercial Demo', 'comercial@epi.com', '$2b$10$URG7v6RgkGouyYy4Y0Tf1OY6gBiIhuHO8UPYisAzBJ1AGxkuIQSbe', 'comercial'),
  ('Consulta Demo', 'consulta@epi.com', '$2b$10$URG7v6RgkGouyYy4Y0Tf1OY6gBiIhuHO8UPYisAzBJ1AGxkuIQSbe', 'consulta')
ON CONFLICT (email) DO NOTHING;
