# FLUXO COMPLETO DE LOCAÇÃO — LUMINA APP (PARTE 4/4)

> Continuação da Parte 3

---

## 🔴 GAPS CRÍTICOS (Desconexões entre módulos)

| # | Gap | Problema | Impacto | Solução |
|---|-----|----------|---------|---------|
| 1 | Lead → Assinatura | NINGUÉM avisa o cliente que contrato foi gerado | Prazo de 48h expira | Enviar link por WhatsApp + email |
| 2 | Assinatura → Painel | Cliente não sabe o que fazer após assinar | Cliente confuso, não paga | Página de sucesso + email + WhatsApp boas-vindas |
| 3 | Pagamento → Atualização | Pagamentos são manuais | Sem automação, sem PIX | Integrar gateway PIX (Asaas/Mercado Pago) |
| 4 | Vencimento → Renovação | Ninguém avisa que contrato está acabando | Cliente usa veículo sem contrato | Cron 30/15/7/3/1 dias antes |
| 5 | Inadimplência → Bloqueio | Cliente atrasa e nada acontece | Risco financeiro | Regra: 7 dias → notificação, 14 dias → bloqueio |
| 6 | Encerramento → Devolução | Não existe fluxo de devolução | Locação nunca formalmente encerrada | Criar módulo completo |
| 7 | Cliente → Suporte | Sem canal de chamado no painel | Mensagens informais, nada registrado | Área de suporte no painel |
| 8 | KM → Manutenção | KM não atualiza alertas automaticamente | Manutenção atrasada | Atualizar km e verificar planos |
| 9 | Dashboard Admin | Mostra números mas não permite agir | Admin navega páginas individuais | Dashboard com ações contextuais |
| 10 | Relatórios | Não mostra ROI por veículo/cliente | Não sabe qual dá mais lucro | Relatório ROI + lifetime value |

---

## 📊 MAPA DE ROTAS COMPLETO

### Rotas Públicas (sem auth)
```
GET  /                    → Landing page
GET  /catalogo            → Catálogo de veículos
GET  /veiculo/:id         → Detalhes do veículo
GET  /sobre               → Sobre a empresa
GET  /contato             → Formulário de contato
GET  /interesse           → Formulário de interesse (lead)
POST /leads/criar         → Salvar lead + upload documentos
POST /contato             → Enviar mensagem de contato
GET  /contrato/assinar/:token  → Assinar contrato (público)
POST /contrato/assinar/:token  → Confirmar assinatura
```

### Rotas de Autenticação
```
GET/POST /login           → Login
GET  /logout              → Sair
```

### Rotas do Cliente (auth: cliente)
```
GET  /cliente/dashboard   → Painel do cliente
GET  /cliente/pagamentos  → Histórico de pagamentos
GET  /cliente/veiculo     → Dados do veículo alugado
GET  /cliente/contrato    → Contrato ativo
GET  /cliente/suporte     → Abrir/ver chamados
GET  /cliente/documentos  → Meus documentos
GET  /cliente/renovacao   → Solicitar renovação
GET  /cliente/notificacoes → Central de notificações
```

### Rotas do Admin (auth: admin) — Novas necessárias
```
POST /admin/contratos/:id/encerrar           → Encerrar contrato
GET  /admin/contratos/:id/devolucao           → Form devolução
POST /admin/contratos/:id/devolucao           → Processar devolução
GET  /admin/contratos/:id/cobrancas           → Cobranças do contrato
POST /admin/cobrancas/:id/gerar-pix           → Gerar cobrança PIX
POST /admin/cobrancas/:id/enviar-lembrete     → Enviar lembrete
GET  /admin/clientes/:id/historico            → Histórico completo
POST /admin/leads/:id/nota                    → Nota interna
POST /admin/leads/:id/contato                 → Registrar contato
GET  /admin/leads/exportar                    → Exportar leads
POST /admin/notificacoes/enviar               → Notificação manual
```

### Sidebar Admin (reorganizado)
```
VISÃO GERAL:     Dashboard, Eventos, Notificações
COMERCIAL:       Leads, Clientes, Contratos, Modelos de Contrato
OPERAÇÕES:       Frota, Manutenção, Rastreio, Seguros, Sinistros
FINANCEIRO:      Financeiro, Cobranças, Multas, Gateway
SUPORTE:         Chamados, Copiloto IA
ADMINISTRAÇÃO:   Equipe, Relatórios, Regras e Automações
```

### Sidebar Cliente
```
MINHA CONTA:     Meu Painel, Meu Veículo, Meu Contrato, Pagamentos, Documentos
SUPORTE:         Abrir Chamado, Meus Chamados
CONTA:           Notificações, Meus Dados, Sair
```

---

## 🗄️ TABELAS DO BANCO (Envolvidas no fluxo)

```
users, veiculos, leads, locacoes, contratos, contrato_modelos,
pagamentos, multas, manutencao_planos, manutencao_historico,
seguros, sinistros, sinistro_documentos, chamados, eventos,
regras, notificacoes, bloqueio_logs, rastreadores, localizacoes,
cercas_virtuais, alertas_rastreamento, gateway_config, cobrancas,
uploads, veiculo_fotos, depoimentos, user_roles, roles, user_sessions
```

---

## 🔄 CRONS NECESSÁRIOS

```
EXISTENTE:
  A cada 1h:  Verificar contratos expirados (48h sem assinar)

NECESSÁRIOS:
  A cada 1h:  Atualizar status de pagamentos atrasados
  A cada 6h:  Vencimento licenciamento (7 dias)
  A cada 6h:  Vencimento seguro (7 dias)
  A cada 6h:  Vencimento CNH (7 dias)
  A cada 12h: Contratos próximos vencimento (30/15/7/3/1 dias)
  Diário:     Lembretes de pagamento (vencimento -1 dia)
  Diário:     Relatório diário para admin
  Semanal:    Relatório semanal (financeiro + operação)
```

---

## 📐 PRIORIDADE DE IMPLEMENTAÇÃO

### 🔴 P0 — Crítico
1. Notificação de aprovação (WhatsApp/email)
2. Onboarding pós-assinatura
3. Rotas do painel do cliente
4. Fluxo de encerramento
5. Cron de vencimento

### 🟡 P1 — Importante
6. Gateway PIX
7. Regra de inadimplência → Bloqueio
8. Notas internas no lead
9. Filtros e busca em listagens
10. Dashboard contextual

### 🟢 P2 — Desejável
11. Calculadora de preço
12. Preview de documentos
13. Relatório de ROI
14. PWA
15. Landing page melhorada

---

> **Documento criado:** 21/05/2026
> **Próximo passo:** Revisar com Anry e iniciar implementação por prioridade
