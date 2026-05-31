# LUMINA MOBILIDADE ELÉTRICA — Roadmap de Desenvolvimento

## Estado Atual do Banco de Dados

### Tabelas Existentes (5)
| Tabela | Colunas | Registros | Status |
|--------|---------|-----------|--------|
| users | 14 | 2 | ✅ Existe, campos incompletos |
| veiculos | 20 | 0 | ✅ Existe, campos incompletos |
| locacoes | 14 | 0 | ✅ Existe, campos OK |
| pagamentos | 12 | 0 | ✅ Existe, campos OK |
| multas | 10 | 0 | ✅ Existe, campos OK |

### Arquivos Existentes (14)
- **Rotas:** server.js, auth.js, admin.js, cliente.js, db.js
- **Views Admin:** dashboard.ejs, veiculos.ejs, veiculo-form.ejs, clientes.ejs, cliente-form.ejs
- **Views Cliente:** dashboard.ejs
- **Views Parciais:** admin-layout.ejs, admin-layout-close.ejs
- **Outras:** login.ejs, error.ejs
- **CSS:** style.css (v2.0 mobile-first)

---

## GAP ANALYSIS — O que falta vs. o documento pede

### Painel Admin

| Módulo | Estado | Gaps |
|--------|--------|------|
| 1. Dashboard Geral | ⚠️ Básico | Faltam: veículos bloqueados, inadimplentes, receita mensal, alertas licenciamento/seguro, alertas manutenção |
| 2. Gestão de Frota | ⚠️ Parcial | Faltam campos: marca, chassi, valor FIPE, status (só tem estado), última revisão, observações internas. Faltam ações: bloquear/liberar, vincular cliente, upload docs, histórico |
| 3. Gestão de Clientes | ⚠️ Parcial | Faltam campos: RG, categoria CNH, WhatsApp, CEP, foto doc, comprovante residência. Faltam ações: bloquear, histórico financeiro/multas/contratos/suporte |
| 4. Gestão de Contratos | ❌ Não existe | Módulo completo: criar/encerrar/renovar contrato, alterar veículo, registrar caução, upload PDF |
| 5. Financeiro | ❌ Não existe | Módulo completo: receitas/despesas, fluxo de caixa, cobranças, integração Pix, QR Code, alertas |
| 6. Gestão de Multas | ⚠️ Tabela existe | Faltam: views, rotas de registro, upload de infração |
| 7. Manutenção | ❌ Não existe | Controle preventivo, alertas automáticos por KM |
| 8. Gestão de Equipe | ⚠️ Parcial | Existe role em users, mas faltas: tipos de cargo, permissões, logs |
| 9. Central de Suporte | ❌ Não existe | Tickets, chat, histórico |
| 10. Relatórios | ❌ Não existe | Faturamento, lucro por veículo, ROI, etc. |

### Painel Cliente

| Módulo | Estado | Gaps |
|--------|--------|------|
| 1. Dashboard | ⚠️ Básico | Faltam: próximo vencimento, valor pendente, situação contrato |
| 2. Meu Veículo | ⚠️ Parcial | Faltam: status bloqueio, KM atual, botões de ação |
| 3. Financeiro | ⚠️ Parcial | Faltam: upload de comprovante, métodos de pagamento |
| 4. Multas | ⚠️ Exibe | OK básico |
| 5. Suporte | ❌ Não existe | Abrir chamado, solicitar manutenção |
| 6. Perfil | ❌ Não existe | Atualizar dados, foto, senha |

---

## ROADMAP — FASE 1 (MVP Completo)

Objetivo: Sistema funcional básico com todos os módulos principais operacionais.

### Fase 1.1 — Completar Cadastro de Veículos
**Prioridade: ALTA** — Base para todo o resto

**Banco de dados:**
```sql
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS marca VARCHAR(100);
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS chassi VARCHAR(50);
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS valor_fipe NUMERIC(12,2);
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS ultima_revisao DATE;
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS observacoes_internas TEXT;
-- Renomear 'estado' para 'status_veiculo' para evitar confusão
-- Novos status: disponivel, alugado, manutencao, bloqueado, sinistrado, reserva
```

**Arquivos a modificar:**
- `src/views/admin/veiculo-form.ejs` — adicionar campos novos
- `src/views/admin/veiculos.ejs` — adicionar colunas na tabela, badges de status
- `src/routes/admin.js` — atualizar INSERT/UPDATE com novos campos

**Arquivos novos:** nenhum

---

### Fase 1.2 — Completar Cadastro de Clientes
**Prioridade: ALTA** — Necessário para contratos

**Banco de dados:**
```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS rg VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS categoria_cnh VARCHAR(5);
ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS cep VARCHAR(10);
ALTER TABLE users ADD COLUMN IF NOT EXISTS foto_documento VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS comprovante_residencia VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS data_nascimento DATE;
```

**Arquivos a modificar:**
- `src/views/admin/cliente-form.ejs` — adicionar campos novos
- `src/views/admin/clientes.ejs` — adicionar colunas, foto thumbnail
- `src/routes/admin.js` — atualizar INSERT/UPDATE

**Arquivos novos:** nenhum

---

### Fase 1.3 — Módulo de Contratos
**Prioridade: ALTA** — Core do negócio

**Banco de dados:** tabela `locacoes` já existe com campos adequados

**Arquivos a modificar:**
- `src/routes/admin.js` — adicionar rotas de contrato

**Arquivos novos:**
- `src/views/admin/contratos.ejs` — listagem de contratos
- `src/views/admin/contrato-form.ejs` — criar/editar contrato
- `src/views/admin/contrato-detalhes.ejs` — visualizar contrato completo

**Funcionalidades:**
- Criar contrato (vincular cliente + veículo, definir valores, datas)
- Encerrar contrato (com data fim real)
- Renovar contrato (estender data fim)
- Alterar veículo do cliente
- Registrar caução (valor total + valor pago)
- Upload de contrato PDF
- Listagem com filtros (status, cliente, veículo)

---

### Fase 1.4 — Financeiro Básico
**Prioridade: ALTA** — Controle de recebimentos

**Banco de dados:**
```sql
ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS comprovante VARCHAR(255);
ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS data_pagamento DATE;
ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS juros NUMERIC(10,2) DEFAULT 0;
ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS desconto NUMERIC(10,2) DEFAULT 0;
```

**Arquivos novos:**
- `src/views/admin/financeiro.ejs` — painel financeiro geral
- `src/views/admin/cobrancas.ejs` — listagem de cobranças
- `src/routes/financeiro.js` — rotas do módulo financeiro

**Funcionalidades:**
- Dashboard financeiro (receita mensal, pendente, inadimplência)
- Listar pagamentos por status (pendente, pago, atrasado)
- Registrar pagamento manual
- Gerar QR Code Pix (estático por enquanto)
- Alertas de atraso
- Histórico de transações

---

### Fase 1.5 — Gestão de Multas (Views + Rotas)
**Prioridade: MÉDIA** — Tabela existe, falta interface

**Arquivos novos:**
- `src/views/admin/multas.ejs` — listagem de multas
- `src/views/admin/multa-form.ejs` — registrar multa

**Arquivos a modificar:**
- `src/routes/admin.js` — adicionar rotas de multas

**Funcionalidades:**
- Registrar multa (vincular a locação, tipo, valor, data)
- Listar multas por status
- Upload de documento da infração
- Marcar como paga

---

### Fase 1.6 — Dashboard Admin Aprimorado
**Prioridade: MÉDIA** — Depende de contratos e financeiro

**Arquivos a modificar:**
- `src/views/admin/dashboard.ejs` — adicionar seções de alertas
- `src/routes/admin.js` — atualizar query do dashboard

**Funcionalidades adicionais:**
- Veículos bloqueados
- Clientes inadimplentes
- Receita mensal (real vs. prevista)
- Alertas: licenciamento vencendo (30 dias)
- Alertas: seguros vencendo (30 dias)
- Alertas: revisões por KM

---

### Fase 1.7 — Painel do Cliente Aprimorado
**Prioridade: MÉDIA** — Depende de contratos e financeiro

**Arquivos a modificar:**
- `src/views/cliente/dashboard.ejs` — melhorar com dados reais

**Arquivos novos:**
- `src/views/cliente/meu-veiculo.ejs` — página detalhada do veículo
- `src/views/cliente/financeiro.ejs` — financeiro detalhado
- `src/views/cliente/multas.ejs` — listagem de multas
- `src/views/cliente/suporte.ejs` — abrir chamado
- `src/views/cliente/perfil.ejs` — editar dados
- `src/routes/cliente.js` — adicionar rotas

**Funcionalidades:**
- Dashboard com próximo vencimento e valor pendente
- Detalhes do veículo com status de bloqueio
- Financeiro com upload de comprovante
- Abertura de chamados de suporte
- Edição de perfil

---

### Fase 1.8 — Upload de Arquivos
**Prioridade: MÉDIA** — Necessário para vários módulos

**Banco de dados:**
```sql
CREATE TABLE IF NOT EXISTS uploads (
  id SERIAL PRIMARY KEY,
  entidade_tipo VARCHAR(50) NOT NULL, -- 'veiculo', 'cliente', 'contrato', 'multa'
  entidade_id INTEGER NOT NULL,
  nome_arquivo VARCHAR(255) NOT NULL,
  caminho VARCHAR(500) NOT NULL,
  tipo VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Arquivos a modificar:**
- `src/server.js` — configurar multer para uploads
- Formulários de veículo, cliente, contrato — adicionar input file

---

## ROADMAP — FASE 2 (Operação Inteligente)

### Fase 2.1 — Gestão de Equipe e Permissões
**Banco de dados:**
```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS cargo VARCHAR(50) DEFAULT 'operacional';
-- Tipos: administrador, operacional, financeiro, suporte, mecanico

CREATE TABLE IF NOT EXISTS permissoes (
  id SERIAL PRIMARY KEY,
  cargo VARCHAR(50) NOT NULL,
  modulo VARCHAR(100) NOT NULL,
  pode_ver BOOLEAN DEFAULT false,
  pode_criar BOOLEAN DEFAULT false,
  pode_editar BOOLEAN DEFAULT false,
  pode_excluir BOOLEAN DEFAULT false
);

CREATE TABLE IF NOT EXISTS logs_acoes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  acao VARCHAR(255) NOT NULL,
  detalhes JSONB,
  ip_address VARCHAR(45),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Fase 2.2 — Manutenção Preventiva
**Banco de dados:**
```sql
CREATE TABLE IF NOT EXISTS manutencoes (
  id SERIAL PRIMARY KEY,
  veiculo_id INTEGER REFERENCES veiculos(id),
  tipo VARCHAR(100) NOT NULL, -- troca_pneus, revisao, freios, bateria, etc
  descricao TEXT,
  km_ocorrido INTEGER,
  data_ocorrencia DATE NOT NULL,
  data_proxima DATE,
  km_proxima INTEGER,
  custo NUMERIC(10,2),
  status VARCHAR(50) DEFAULT 'agendada',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Fase 2.3 — Relatórios Estratégicos
**Arquivos novos:**
- `src/views/admin/relatorios.ejs`
- `src/routes/relatorios.js`

**Relatórios:**
- Faturamento por período
- Lucro por veículo
- Taxa de inadimplência
- ROI da frota
- Veículos mais lucrativos
- Tempo médio de locação
- Custos de manutenção por veículo

### Fase 2.4 — Central de Suporte (Tickets)
**Banco de dados:**
```sql
CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  cliente_id INTEGER REFERENCES users(id),
  veiculo_id INTEGER REFERENCES veiculos(id),
  tipo VARCHAR(50) NOT NULL, -- suporte, manutencao, segunda_via, problema
  assunto VARCHAR(255) NOT NULL,
  descricao TEXT,
  status VARCHAR(50) DEFAULT 'aberto',
  prioridade VARCHAR(20) DEFAULT 'normal',
  responsavel_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tickets_respostas (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER REFERENCES tickets(id),
  user_id INTEGER REFERENCES users(id),
  mensagem TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## ORDEM DE EXECUÇÃO RECOMENDADA

```
FASE 1 — MVP
│
├── 1.1 Completar Cadastro de Veículos (2-3h)
│   └── Sem dependências
│
├── 1.2 Completar Cadastro de Clientes (2-3h)
│   └── Sem dependências
│
├── 1.3 Módulo de Contratos (4-5h)
│   └── Depende de: veículos e clientes completos
│
├── 1.4 Financeiro Básico (4-5h)
│   └── Depende de: contratos (locacoes + pagamentos)
│
├── 1.5 Gestão de Multas (2-3h)
│   └── Depende de: contratos
│
├── 1.6 Dashboard Admin Aprimorado (2h)
│   └── Depende de: contratos + financeiro
│
├── 1.7 Painel do Cliente Aprimorado (4-5h)
│   └── Depende de: contratos + financeiro + multas
│
└── 1.8 Upload de Arquivos (2-3h)
    └── Pode ser feito em paralelo, integrado aos módulos

FASE 2 — Operação Inteligente
│
├── 2.1 Gestão de Equipe e Permissões (3-4h)
├── 2.2 Manutenção Preventiva (3-4h)
├── 2.3 Relatórios Estratégicos (4-5h)
└── 2.4 Central de Suporte (4-5h)
```

**Tempo total estimado Fase 1:** ~20-26 horas de desenvolvimento
**Tempo total estimado Fase 2:** ~14-18 horas de desenvolvimento

---

## NOTAS TÉCNICAS

### Convenções
- Todas as tabelas usam soft delete (`ativo = false`) exceto logs
- Timestamps: `created_at` e `updated_at` em todas as tabelas
- Status sempre como VARCHAR para flexibilidade
- Uploads salvos em `/data/.openclaw/workspace/lumina-app-deploy/public/uploads/`

### Segurança
- Middleware `requireAdmin` já existe em admin.js
- Adicionar middleware `requireRole(roles)` para permissões granulares
- Logs de ações sensíveis (exclusão, alteração de contrato)
- Validação de inputs em todos os formulário

### Performance
- Índices em: `users(email)`, `veiculos(placa)`, `locacoes(cliente_id, veiculo_id)`, `pagamentos(locacao_id, status)`
- Paginação em listagens com mais de 50 registros
- Cache de queries do dashboard (atualizar a cada 5 min)
