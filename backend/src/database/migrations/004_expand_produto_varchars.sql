-- Expande colunas VARCHAR(10) da tabela produtos para suportar formatos externos
-- O formato BUNZL tem valores mais longos em campos como tipo (ex: 'OUTRAS MARCAS')
ALTER TABLE produtos
  ALTER COLUMN tipo          TYPE VARCHAR(50),
  ALTER COLUMN compete       TYPE VARCHAR(50),
  ALTER COLUMN tipo_conversao TYPE VARCHAR(50),
  ALTER COLUMN loja_canal    TYPE VARCHAR(50),
  ALTER COLUMN canal         TYPE VARCHAR(50),
  ALTER COLUMN origem        TYPE VARCHAR(50),
  ALTER COLUMN customizado   TYPE VARCHAR(50);
