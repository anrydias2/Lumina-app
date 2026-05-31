# PLANO DE IMPLEMENTAÇÃO — Fluxo de Locação (PARTE 2/5)

> Continuação da Parte 1

---

## FASE 2: PAINEL DO CLIENTE COMPLETO (GAP 7)

**Dependências:** Fase 1 | **Tempo:** 8-10h

### Passo 2.1: Rotas do painel — `src/routes/cliente.js` (REESCREVER)

Rotas necessárias:
```
GET  /cliente/dashboard          → Painel principal
GET  /cliente/pagamentos         → Histórico completo de pagamentos
GET  /cliente/pagamentos/:id     → Detalhes de um pagamento
GET  /cliente/veiculo            → Dados do veículo + km + documentação
GET  /cliente/contrato           → Contrato ativo + solicitar renovação
GET  /cliente/suporte            → Listar chamados
GET  /cliente/suporte/novo       → Form novo chamado
POST /cliente/suporte/novo       → Criar chamado + notificar admin
GET  /cliente/suporte/:id        → Detalhes + respostas
GET  /cliente/documentos         → CNH, comprovante, contrato
GET  /cliente/renovacao          → Solicitar renovação
POST /cliente/renovacao/solicitar → Criar solicitação + notificar admin
GET  /cliente/notificacoes       → Central de notificações
POST /cliente/notificacoes/:id/lida → Marcar como lida
GET  /cliente/meus-dados         → Form editável
POST /cliente/meus-dados         → Salvar alterações
```

### Passo 2.2: Views do painel do cliente (10 arquivos)

| # | Arquivo | Conteúdo |
|---|---------|----------|
| 1 | `cliente/pagamentos.ejs` | Filtros, resumo, tabela semanal, botão PIX |
| 2 | `cliente/veiculo.ejs` | Card veículo, km, documentação, manutenções |
| 3 | `cliente/contrato.ejs` | Período, valor, caução, dias restantes, renovar |
| 4 | `cliente/suporte.ejs` | Botão novo, lista de chamados, filtros |
| 5 | `cliente/suporte-form.ejs` | Tipo, assunto, descrição, prioridade |
| 6 | `cliente/suporte-detalhe.ejs` | Dados, timeline, campo comentário |
| 7 | `cliente/documentos.ejs` | CNH, comprovante, contrato, upload |
| 8 | `cliente/renovacao.ejs` | Contrato atual, form solicitação, histórico |
| 9 | `cliente/notificacoes.ejs` | Filtro, lista, marcar lida |
| 10 | `cliente/meus-dados.ejs` | Form editável (nome, telefone, endereço) |

### Passo 2.3: Atualizar sidebar do cliente

Nova sidebar com seções:
```
MINHA CONTA:  Meu Painel, Meu Veículo, Meu Contrato, Pagamentos, Documentos
SUPORTE:      Abrir Chamado, Meus Chamados
CONTA:        Notificações, Meus Dados, Sair
```

Badges: pendentes em Pagamentos, não lidas em Notificações.

### ✅ Checkpoint Fase 2
- [ ] Histórico completo de pagamentos
- [ ] Dados do veículo + km
- [ ] Contrato ativo visível
- [ ] Chamados de suporte
- [ ] Gestão de documentos
- [ ] Solicitação de renovação
- [ ] Central de notificações
- [ ] Sidebar completa

---

> **Continua em:** PLANO_IMPL_PARTE3.md (Fase 3: Encerramento + Devolução)
