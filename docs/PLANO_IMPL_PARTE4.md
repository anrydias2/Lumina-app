# PLANO DE IMPLEMENTAÇÃO — Fluxo de Locação (PARTE 4/5)

> Continuação da Parte 3

---

## FASE 4: MELHORIAS ADMIN + DASHBOARD (GAP 8, 9, 10)

**Dependências:** Fase 1, 2, 3 | **Tempo:** 6-8h

### Passo 4.1: Dashboard Admin melhorado
**Arquivo:** `src/views/admin/dashboard.ejs` (MODIFICAR)

```
ATUAL: Cards estáticos
NECESSÁRIO:
├── Cards clicáveis → levam para listagens filtradas
├── Ações rápidas (aprovar leads, cobrar atrasados, ver vencimentos)
├── Alertas com ações contextuais
│   ├── "Contrato #X vence em 3d" → [Renovar] [Encerrar]
│   ├── "Pagamento atrasado — Cliente X" → [Cobrar] [Bloquear]
│   └── "Lead aguardando 47h" → [Aprovar] [Expirar]
└── Gráfico de receita (últimos 6 meses)
```

### Passo 4.2: Listagem de Leads melhorada
**Arquivo:** `src/views/admin/leads.ejs` (MODIFICAR)

```
├── Busca por nome/email/CPF/WhatsApp
├── Ordenação (data, score, nome)
├── Ações em lote (checkbox + aprovar/reprovar)
├── Indicadores visuais (🔴 expirando, 🟡 score baixo, 🟢 score alto)
├── Coluna Score + Coluna Contrato (status + tempo restante)
└── Paginação
```

### Passo 4.3: Listagem de Contratos melhorada
**Arquivo:** `src/views/admin/contratos.ejs` (MODIFICAR)

```
├── Filtros visuais (status, cliente, veículo)
├── Coluna "Dias restantes" (barra de progresso)
├── Coluna "Pagamentos" (X/Y pagos, atrasados)
├── Ações rápidas: [Renovar] [Encerrar] [Cobrar] [Bloquear]
├── Busca por cliente/veículo
└── Paginação
```

### Passo 4.4: Detalhes do Lead melhorado
**Arquivo:** `src/views/admin/lead-detalhes.ejs` (MODIFICAR)

```
├── Timeline visual (criado → analisado → aprovado → contrato → assinado)
├── Preview de documentos inline (CNH + comprovante)
├── Notas internas (campo + histórico)
├── Botão WhatsApp (wa.me com mensagem pré-preenchida)
├── Análise de perfil automática ao abrir
└── Histórico de contatos
```

### Passo 4.5: Histórico do cliente — `admin/cliente-historico.ejs` (NOVO)
**Rota:** `GET /admin/clientes/:id/historico`

```
├── Dados do cliente (resumo)
├── Score (pontualidade, multas, sinistros, renovações)
│   Classificação: 🟢 Bom | 🟡 Regular | 🔴 Ruim
├── Timeline completa (contratos, pagamentos, multas, chamados, notas)
├── Estatísticas (total gasto, média atraso, veículos, tempo como cliente)
└── Ações: [Novo Contrato] [Bloquear] [Exportar]
```

### Passo 4.6: Relatórios melhorados
**Arquivo:** `src/views/admin/relatorios.ejs` (MODIFICAR)

```
├── Filtro por período
├── Gráficos: receita mensal, ocupação frota, inadimplência, multas
├── ROI por veículo (receita, custos, lucro líquido, taxa ocupação)
├── Score de clientes (top 5 melhores + top 5 piores)
└── Exportação CSV/PDF
```

### ✅ Checkpoint Fase 4
- [ ] Dashboard com cards clicáveis e ações rápidas
- [ ] Leads com busca, ordenação, ações em lote
- [ ] Contratos com filtros, dias restantes, ações rápidas
- [ ] Lead com timeline, preview docs, notas internas
- [ ] Histórico completo do cliente com score
- [ ] Relatórios com gráficos e ROI

---

## FASE 5: REGRAS AUTOMÁTICAS (GAP 5)

**Dependências:** Fase 1 | **Tempo:** 4-5h

### Passo 5.1: Executor de regras — `src/services/regras.js` (NOVO)

Regras padrão:
| Regra | Trigger | Condição | Ação |
|-------|---------|----------|------|
| Alerta 7 dias atraso | pagamento_atrasado | dias_atraso: 7 | notificar_cliente (WhatsApp) |
| Bloqueio 14 dias | pagamento_atrasado | dias_atraso: 14 | bloquear_veiculo |
| Contrato 30d vencendo | contrato_vencendo | dias_restantes: 30 | notificar_ambos |
| CNH 30d vencendo | cnh_vencendo | dias_restantes: 30 | notificar_cliente |
| Licenciamento 15d | licenciamento_vencendo | dias_restantes: 15 | notificar_admin |
| Manutenção por KM | km_manutencao | proximo: 500 | criar_chamado |

### Passo 5.2: Integrar no cron
```javascript
// Em cronjobs.js → rodarDiario():
await executarRegras();
```

### ✅ Checkpoint Fase 5
- [ ] 7 dias atraso → WhatsApp automático
- [ ] 14 dias atraso → Bloqueio + notificação
- [ ] 30 dias vencimento → Alerta cliente + admin
- [ ] CNH 30d → Alerta cliente
- [ ] Licenciamento 15d → Alerta admin
- [ ] KM próximo manutenção → Chamado automático

---

> **Continua em:** PLANO_IMPL_PARTE5.md (Fase 6: UX/UI + Resumo do Plano)
