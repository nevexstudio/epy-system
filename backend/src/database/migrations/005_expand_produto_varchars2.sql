-- Expande campos de texto adicionais para suportar fornecedores e linhas do formato BUNZL
-- Razão Social Forn. pode ter 60+ caracteres
ALTER TABLE produtos
  ALTER COLUMN fornecedor_padrao TYPE VARCHAR(150),
  ALTER COLUMN cod_linha         TYPE VARCHAR(100),
  ALTER COLUMN garantia          TYPE VARCHAR(50);
