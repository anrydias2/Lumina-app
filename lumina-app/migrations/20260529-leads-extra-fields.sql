-- Migration: Campos adicionais para o wizard de interesse (Etapa 6)
-- Adiciona CPF, código de indicação e dados de garantia do lead

ALTER TABLE leads ADD COLUMN IF NOT EXISTS cpf VARCHAR(14);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS codigo_indicacao VARCHAR(50);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fiador_nome VARCHAR(200);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fiador_cpf VARCHAR(14);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fiador_rg VARCHAR(20);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fiador_documento_url TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fiador_documento_extra_url TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS avalista_nome VARCHAR(200);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS avalista_cpf VARCHAR(14);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS avalista_rg VARCHAR(20);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS avalista_documento_url TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS avalista_serasa_url TEXT;

-- Índice para busca por CPF
CREATE INDEX IF NOT EXISTS idx_leads_cpf ON leads(cpf);
