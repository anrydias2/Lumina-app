# PLANO DE IMPLEMENTAÇÃO — Fluxo de Locação (PARTE 5/5)

> Continuação da Parte 4

---

## FASE 6: MELHORIAS DE UX/UI

**Dependências:** Todas as anteriores | **Tempo:** 4-6h

### Passo 6.1: Landing Page melhorada
**Arquivo:** `src/views/public/index.ejs` (MODIFICAR)

```
├── Seção "Como Funciona" (3 passos: Escolha → Documentos → Assine)
├── Seção "Vantagens" (Sem burocracia, Aprovação rápida, Veículo garantido)
├── Calculadora de preço interativa (veículo + semanas = valor estimado)
├── FAQ (accordion): caução, prazo mínimo, renovação, atraso
└── Widget de WhatsApp flutuante
```

### Passo 6.2: Catálogo melhorado
**Arquivo:** `src/views/public/catalogo.ejs` (MODIFICAR)

```
├── Filtro por faixa de preço
├── Preço por semana visível
├── Badge "Disponível" / "Reservado"
├── Comparação (checkbox 2+ veículos)
└── Ordenação (preço, popularidade, nome)
```

### Passo 6.3: Formulário de Interesse melhorado
**Arquivo:** `src/views/public/interesse.ejs` (MODIFICAR)

```
├── Validação frontend (campos obrigatórios)
├── Verificação duplicidade (AJAX)
├── Barra de progresso upload + extração IA
├── Confirmação visual clara após envio
└── Link "Acompanhar Meu Pedido"
```

### Passo 6.4: Página "Acompanhar Pedido" (NOVO)
**Arquivo:** `src/views/public/acompanhar-pedido.ejs`
**Rota:** `GET /pedido/acompanhar/:token` (server.js)

```
├── Busca por token/email
├── Status do pedido (timeline visual)
│   ├── ✅ Pedido recebido
│   ├── ⏳ Em análise
│   ├── 📄 Contrato gerado (com link)
│   ├── ✅ Contrato assinado
│   └── 🚗 Veículo liberado
├── Dados do veículo (se aprovado)
└── Contato WhatsApp da locadora
```

### ✅ Checkpoint Fase 6
- [ ] Landing page com "Como Funciona" + FAQ + calculadora
- [ ] Catálogo com filtro de preço + comparação
- [ ] Formulário de interesse com validação + feedback
- [ ] Página "Acompanhar Pedido" para leads

---

## 📊 RESUMO DO PLANO

| Fase | Objetivo | Tempo | Gaps |
|------|----------|-------|------|
| **1** | Notificações + Comunicação | 6-8h | GAP 1, 2, 4, 5 |
| **2** | Painel do Cliente Completo | 8-10h | GAP 7 |
| **3** | Encerramento + Devolução | 6-8h | GAP 6 |
| **4** | Melhorias Admin + Dashboard | 6-8h | GAP 8, 9, 10 |
| **5** | Regras Automáticas | 4-5h | GAP 5 |
| **6** | Melhorias UX/UI | 4-6h | Experiência |
| **TOTAL** | | **34-45h** | **Todos os 10 gaps** |

---

## 🚀 ORDEM DE EXECUÇÃO RECOMENDADA

```
Semana 1: Fase 1 (Notificações) + Fase 5 (Regras)
          → Fluxo de comunicação funcional + Automação básica

Semana 2: Fase 2 (Painel do Cliente)
          → Cliente tem autonomia completa + Suporte via chamados

Semana 3: Fase 3 (Encerramento) + Fase 4 (Admin)
          → Ciclo de vida completo + Dashboard acionável

Semana 4: Fase 6 (UX/UI) + Testes + Ajustes
          → Polimento final + Testes end-to-end
```

---

> **Documento criado:** 21/05/2026
> **Próximo passo:** Iniciar Fase 1 — Notificações + Comunicação
