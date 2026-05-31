# Contexto: Status das Fases do Roadmap

> Resumo do progresso. Não reler PLANO_IMPLEMENTACAO.md inteiro.

## Fase 1: Notificações + Comunicação
- **Status:** ✅ Concluída
- **Passos:**
  - [ ] 1.1 — Criar serviço mensagens.js
  - [ ] 1.2 — Notificação na criação do lead
  - [ ] 1.3 — Notificação na aprovação do lead
  - [ ] 1.4 — Notificação na assinatura do contrato
  - [ ] 1.5 — Melhorar página de sucesso da assinatura
  - [ ] 1.6 — Criar cronjobs.js
  - [ ] 1.7 — Registrar cron jobs no server.js
- **Gaps resolvidos:** GAP 1 (lead→notificação), GAP 2 (assinatura→onboarding), GAP 4 (vencimento→alerta), GAP 5 (inadimplência→cobrança)

## Fase 2: Painel do Cliente Completo
- **Status:** ✅ Concluída
- **Passos:**
  - [ ] 2.1 — Criar rotas cliente.js (pagamentos, veiculo, contrato, suporte, documentos, renovacao, notificacoes, meus-dados)
  - [ ] 2.2 — Criar 10 views do painel do cliente
  - [ ] 2.3 — Atualizar sidebar do cliente
- **Gaps resolvidos:** GAP 7 (painel incompleto)

## Fase 3: Encerramento + Devolução
- **Status:** ⏳ Pendente
- **Passos:**
  - [ ] 3.1 — Criar tabelas devolucoes, devolucao_inspecao, devolucao_fotos, renovacoes_solicitacoes
  - [ ] 3.2 — Criar rotas de encerramento
  - [ ] 3.3 — Criar views de encerramento
- **Gaps resolvidos:** GAP 6 (encerramento não existe)

## Fase 4: Melhorias Admin + Dashboard
- **Status:** ⏳ Pendente
- **Passos:**
  - [ ] 4.1 — Melhorar Dashboard Admin
  - [ ] 4.2 — Melhorar listagem de Leads
  - [ ] 4.3 — Melhorar listagem de Contratos
  - [ ] 4.4 — Melhorar Detalhes do Lead
  - [ ] 4.5 — Criar página de histórico do cliente
  - [ ] 4.6 — Melhorar Relatórios
- **Gaps resolvidos:** GAP 8 (dashboard sem ações), GAP 9 (sem drill-down), GAP 10 (sem ROI)

## Fase 5: Regras Automáticas
- **Status:** ⏳ Pendente
- **Passos:**
  - [ ] 5.1 — Criar executor de regras
  - [ ] 5.2 — Integrar regras no cron
- **Gaps resolvidos:** GAP 5 (bloqueio automático)

## Fase 6: Melhorias UX/UI
- **Status:** ⏳ Pendente
- **Passos:**
  - [ ] 6.1 — Melhorar Landing Page
  - [ ] 6.2 — Melhorar Catálogo
  - [ ] 6.3 — Melhorar página de Interesse
  - [ ] 6.4 — Criar página "Acompanhar Pedido"

## Legenda
- ✅ Concluído
- ⏳ Em andamento / Pendente
- ❌ Com erro
- ⚠️ Parcial

## Fase 7: Features Futuras (Próximas)
- **Status:** 📋 Planejado
- **Passos:**
  - [ ] 7.1 — Locação iniciada pelo admin (wizard)
  - [ ] 7.2 — Múltiplos contratos por cliente
  - [ ] 7.3 — Cadastro de lead em 4 etapas (wizard + IA)
  - [ ] 7.4 — Encerramento de locação completo (correção de gaps)
  - [ ] 7.5 — Modal de boas-vindas no primeiro acesso
  - [ ] 7.6 — Webhook ASAAS em produção
  - [ ] 7.7 — Refatorar sidebar (partials únicos)
  - [ ] 7.8 — Corrigir bugs BUG-011 a BUG-015

> Atualizado: 25/05/2026
