# Plano Futuro — Lumina App

> Mapeamento de features planejadas, diagnóstico de gaps e decisões pendentes.
> Criado: 25/05/2026

---

## Features Planejadas (Prioridade)

### Feature 1 — Locação Iniciada pelo Admin
**Status:** 📋 Planejado
**Complexidade:** 🟡 Média

**Fluxo:**
Admin Dashboard → "Nova Locação" → Buscar Cliente → Selecionar Veículo → Selecionar Contrato → Sistema gera proposta → Envia WhatsApp → Cliente assina → Paga caução → Ativa

**Reaproveitável:**
- Busca de clientes → endpoint AJAX `GET /admin/api/clientes/buscar?q=`
- Lista de veículos → endpoint `GET /admin/api/veiculos/disponiveis`
- Modelos de contrato → dropdown
- Geração de contrato → `POST /admin/contratos/novo`
- Envio WhatsApp → template `contrato_aprovado`

**Criar do zero:**
- View `admin/locacao-nova.ejs` (wizard 3 passos)
- Rota `GET /admin/locacao/nova`
- Rota `POST /admin/locacao/nova`
- 2 endpoints AJAX

**SQL:** Nenhum ALTER TABLE necessário.

---

### Feature 2 — Múltiplos Contratos por Cliente
**Status:** 📋 Planejado
**Complexidade:** 🟡 Média

**Banco:**
- ✅ Já suporta (FK simples)
- ❌ Falta: `CREATE INDEX idx_locacoes_cliente_status ON locacoes(cliente_id, status);`

**Rotas que assumem 1 locação (precisam mudar):**
- `GET /cliente/dashboard`
- `GET /cliente/pagamentos`
- `GET /cliente/contrato`
- `GET /cliente/veiculo`

**Views que assumem 1 locação:**
- `cliente/dashboard.ejs`, `pagamentos.ejs`, `contrato.ejs`, `veiculo.ejs`

**Decisão pendente:** Permitir ou bloquear múltiplas locações ativas?

---

### Feature 3 — Cadastro de Lead em 4 Etapas (Wizard)
**Status:** 📋 Planejado
**Complexidade:** 🔴 Alta

**Etapa 1 — Dados Pessoais:** nome, CPF, estado civil* (obrigatório), e-mail, WhatsApp
**Etapa 2 — Upload CNH:** PDF → IA extrai → campos preenchidos → revisão
**Etapa 3 — Upload Comprovante:** → IA extrai endereço → revisão
**Etapa 4 — Confirmação:** Resumo + "Confirmar" → lead criado + WhatsApp

**SQL necessário:**
```sql
ALTER TABLE leads ADD COLUMN estado_civil VARCHAR(20);
```

**Reaproveitável:**
- Upload (multer), Extração CNH (cnhExtractor.js), Extração residência (residenciaExtractor.js)
- Criação de lead (POST /leads/criar)

**Criar do zero:**
- View `public/interesse.ejs` reescrita como wizard
- JS de navegação (validar → avançar/voltar → salvar na sessão)
- Rota `POST /leads/salvar-etapa`
- Template `lead_cadastro_completo` em mensagens.js

**IA:** Gemini API (já funcional, fallback OpenRouter). PDF como base64.

---

### Feature 4 — Encerramento de Locação Completo
**Status:** 📋 Planejado
**Complexidade:** 🟡 Média

**Existe:** Rota POST `/admin/contratos/:id/encerrar`, view, cálculo KM, devolução + inspeção, template `devolucao_confirmada`

**Gaps (bugs):**
- ❌ Não verifica pagamentos pendentes
- ❌ Não atualiza `locacoes.status` → `encerrada`
- ❌ Não atualiza `veiculos.estado` → `disponivel`
- ❌ Não envia WhatsApp automaticamente
- ❌ Não registra em `lead_timeline`

**Fluxo proposto:**
1. Botão "Encerrar" → Modal confirmação
2. Verifica pagamentos pendentes → alerta
3. Formulário: KM final + observações
4. Transação: devolução + inspeção + UPDATE locação + UPDATE veículo + timeline + WhatsApp

**SQL:** Nenhum ALTER TABLE — tudo existe.

---

### Feature 5 — Modal de Boas-Vindas (Primeiro Acesso)
**Status:** 📋 Planejado
**Complexidade:** 🟢 Baixa

**Existe:** Nada. Zero implementação.

**SQL necessário:**
```sql
ALTER TABLE users ADD COLUMN primeiro_acesso_em TIMESTAMP NULL;
ALTER TABLE users ADD COLUMN notificacoes_opt_in BOOLEAN DEFAULT false;
```

**Fluxo:**
1. Login → `primeiro_acesso_em IS NULL`? → Modal boas-vindas
2. Modal: resumo da locação + "Entendido, vamos começar!"
3. Confirma → `primeiro_acesso_em=NOW(), notificacoes_opt_in=true`
4. Dispara cobranças pendentes via WhatsApp
5. Fecha modal → dashboard

**Atualização nos crons:** Filtrar `WHERE notificacoes_opt_in = true`

**Criar:**
- 2 colunas no banco
- View `partials/modal-boas-vindas.ejs`
- JS de exibição
- Rota `POST /cliente/boas-vindas/confirmar`

---

## Resumo de Prioridade

| # | Feature | Complexidade | Dependências |
|---|---------|-------------|--------------|
| 1 | Locação pelo admin | 🟡 Média | Nenhuma |
| 2 | Múltiplos contratos | 🟡 Média | Decisão de negócio |
| 3 | Lead wizard 4 etapas | 🔴 Alta | ALTER TABLE + JS wizard |
| 4 | Encerramento completo | 🟡 Média | Correção de bugs |
| 5 | Modal boas-vindas | 🟢 Baixa | ALTER TABLE + JS modal |

---

## Decisões Pendentes

1. **Múltiplas locações:** Permitir ou bloquear? Se bloquear, constraint UNIQUE.
2. **Prioridade:** Qual feature implementar primeiro?
3. **ASAAS:** Migrar de sandbox para produção quando estiver estável?

---

> Atualizado: 25/05/2026
