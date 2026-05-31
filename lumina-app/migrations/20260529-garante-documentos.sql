-- Migration: Tabela garante_documentos + colunas na tabela leads
-- Data: 2026-05-29
-- Etapa 1 + 2 do plano de implementação do Wizard de Interesse Unificado

-- 1. Criar tabela garante_documentos
CREATE TABLE IF NOT EXISTS garante_documentos (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('fiador', 'avalista')),
  url TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Adicionar colunas na tabela leads
ALTER TABLE leads ADD COLUMN IF NOT EXISTS garantia_tipo VARCHAR(20);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS garantia_nome VARCHAR(200);

-- 3. Criar índice
CREATE INDEX IF NOT EXISTS idx_garante_documentos_lead_id ON garante_documentos(lead_id);

-- 4. Rota POST /upload-garante (server.js) - /
--    Upload PDF/imagem para /uploads/garante/
--    INSERT em garante_documentos (lead_id, tipo, url)
--    Retorna { ok: true, url: "..." }

-- 5. Atualização /leads/criar (server.js)
--    + garantia_tipo e garantia_nome no body
--    + colunas $35 e $36 no INSERT
