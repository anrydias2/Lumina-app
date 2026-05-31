# FLUXO COMPLETO DE LOCAÇÃO — LUMINA APP (PARTE 1/4)

> Documento de referência para reconstrução fluida do fluxo de locação.
> Data: 21/05/2026 | Status: Análise completa — aguardando implementação

---

## 🎯 VISÃO GERAL DO FLUXO

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        FLUXO PRINCIPAL (Lead → Locação Ativa)              │
│                                                                             │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌───────┐ │
│  │ 1.INTERESSE│──▶│ 2.LEAD   │──▶│ 3.APROVAÇÃO│──▶│ 4.CONTRATO│──▶│5.ATIVA│ │
│  │ (Público) │    │ (Salvo)  │    │ (Admin)   │    │ (48h)    │    │(Pago) │ │
│  └──────────┘    └──────────┘    └──────────┘    └──────────┘    └───────┘ │
│       │               │               │               │              │      │
│       ▼               ▼               ▼               ▼              ▼      │
│  Formulário     Análise IA      Gera contrato    Assinatura      Gera      │
│  + Upload       + Score         + Reserva        + Ativa         cobranças │
│  documentos     perfil          veículo          cliente         semanais   │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                        FLUXO ALTERNATIVO (Admin direto)                     │
│                                                                             │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐                              │
│  │ Cadastro │──▶│ Contrato │──▶│  Locação │                              │
│  │ Cliente  │    │  Direto  │    │  Ativa   │                              │
│  └──────────┘    └──────────┘    └──────────┘                              │
│                                                                             │
│  (Admin cria cliente manualmente, gera contrato, veículo vai direto        │
│   para locado — sem necessidade de assinatura digital)                      │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                        FLUXO DE VIDA DA LOCAÇÃO                             │
│                                                                             │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐              │
│  │  ATIVA   │──▶│ RENOVAÇÃO│──▶│ENCERRAMENTO│──▶│ DEVOLUÇÃO │              │
│  │          │    │ (+90d)   │    │           │    │ + Inspeção │              │
│  └──────────┘    └──────────┘    └──────────┘    └──────────┘              │
│       │                                                      │              │
│       ▼                                                      ▼              │
│  Cobranças              Histórico completo              Veículo disponível  │
│  semanais               no perfil do cliente            ou manutenção       │
│  + Multas                                                     │              │
│  + Manutenção                                          Libera veículo       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 📋 ETAPA 1: INTERESSE (Público — sem login)

### 1.1 — Página de Interesse (`/interesse`)
**Arquivo:** `views/public/interesse.ejs`
**Rota:** `GET /interesse` (server.js)

**O que funciona:**
- Formulário com: nome, email, whatsapp, veículo_id, estado_civil
- Upload de CNH (PDF), comprovante residência, certidão de casamento
- Extração IA de dados da CNH e comprovante (sequencial, com fallback)
- Salva na tabela `leads` com status `novo`

**O que precisa melhorar:**
- ⚠️ **SEM validação de campos obrigatórios no frontend**
- ⚠️ **SEM verificação de duplicidade** — mesmo CPF/email pode criar leads duplicados
- ⚠️ **SEM feedback claro de progresso** — após envio, mostra success mas não explica próximos passos
- ⚠️ **NÃO envia WhatsApp/email de confirmação** — cliente fica sem retorno
- ⚠️ **NÃO há página "Acompanhar Meu Pedido"** — lead não sabe o status

**Conexões necessárias:**
```
/interesse ──▶ (POST /leads/criar) ──▶ leads.status = 'novo'
                                        │
                                        ├──▶ Notificação para admin (evento)
                                        ├──▶ Email/WhatsApp confirmação para lead
                                        └──▶ Página "Acompanhar" com token
```

### 1.2 — Catálogo de Veículos (`/catalogo`)
**Arquivo:** `views/public/catalogo.ejs`
**Rota:** `GET /catalogo` (server.js)

**O que funciona:**
- Lista veículos disponíveis com filtros (categoria, modelo, busca)
- Link para detalhes do veículo
- Botão "Tenho Interesse" que leva a `/interesse?veiculo_id=X`

**O que precisa melhorar:**
- ⚠️ **SEM indicação de preço visível** — cliente não sabe o valor antes de manifestar interesse
- ⚠️ **SEM comparação entre veículos**
- ⚠️ **SEM filtro por faixa de preço**
- ⚠️ **Fotos podem não existir** — fallback visual ruim

### 1.3 — Detalhes do Veículo (`/veiculo/:id`)
**Arquivo:** `views/public/veiculo-detalhes.ejs`
**Rota:** `GET /veiculo/:id` (server.js)

**O que funciona:**
- Mostra dados completos do veículo + fotos
- Botão "Tenho Interesse"

**O que precisa melhorar:**
- ⚠️ **SEM calculadora de preço** — "Quanto custa X semanas?"
- ⚠️ **SEM indicação de disponibilidade em tempo real**

---

## 📋 ETAPA 2: GESTÃO DE LEADS (Admin)

### 2.1 — Listagem de Leads (`/admin/leads`)
**Arquivo:** `views/admin/leads.ejs`
**Rota:** `GET /admin/leads` (admin.js)

**O que funciona:**
- Lista todos os leads com filtro por status (novo, aprovado, reprovado, expirado)
- Contadores por status
- Link para detalhes do lead

**O que precisa melhorar:**
- ⚠️ **SEM ações em lote**
- ⚠️ **SEM ordenação por score/perfil**
- ⚠️ **SEM indicação visual de urgência**
- ⚠️ **SEM busca por nome/email/CPF**
- ⚠️ **SEM paginação**

### 2.2 — Detalhes do Lead (`/admin/leads/:id`)
**Arquivo:** `views/admin/lead-detalhes.ejs`
**Rota:** `GET /admin/leads/:id` (admin.js)

**O que funciona:**
- Mostra todos os dados do lead (40+ campos)
- Dados extraídos da CNH e comprovante
- Botão "🔍 Executar Análise" (perfilAnalyzer.js — score 0-100)
- Seção de contrato (status, link para assinatura)
- Botões Aprovar/Reprovar

**O que precisa melhorar:**
- ⚠️ **SEM preview dos documentos** — CNH e comprovante são PDFs sem visualização inline
- ⚠️ **SEM histórico de interações**
- ⚠️ **SEM notas internas**
- ⚠️ **SEM integração com WhatsApp**
- ⚠️ **Análise de perfil é manual** — deveria rodar automaticamente
- ⚠️ **SEM timeline visual**

---

> **Continua em:** FLUXO_LOCACAO_PARTE2.md (Etapa 3: Aprovação + Contrato)
