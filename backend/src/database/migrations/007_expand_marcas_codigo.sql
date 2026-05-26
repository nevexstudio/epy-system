-- Expand marcas.codigo to support longer supplier names used as brand codes
ALTER TABLE marcas ALTER COLUMN codigo TYPE VARCHAR(150);
