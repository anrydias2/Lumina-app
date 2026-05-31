# FLUXO COMPLETO DE LOCAÇÃO — LUMINA APP (PARTE 2/4)

> Continuação da Parte 1

---

## 📋 ETAPA 3: APROVAÇÃO + CONTRATO

### 3.1 — Aprovação do Lead (`POST /admin/leads/:id/aprovar`)
**Rota:** `POST /admin/leads/:id/aprovar` (admin.js)

**Fluxo atual (10 passos):**
```
1. Busca lead + dados do veículo
2. Verifica se veículo está disponível
3. Verifica se cliente já existe (por email/CPF)
4. Cria usuário cliente (INATIVO) se não existir
5. Cria locação (status 'aguardando_assinatura')
6. Gera contrato com token de assinatura (48h)
7. Reserva veículo (estado 'reservado')
8. Atualiza lead (status 'aprovado')
9. Atualiza locacao com contrato_id
10. Registra ação no log
```

**O que funciona:**
- Fluxo completo e testado
- Veículo reservado por 48h
- Contrato gerado com token único

**O que precisa melhorar:**
- ⚠️ **NÃO envia email/WhatsApp para o lead** — contrato fica "perdido"
- ⚠️ **NÃO há notificação push no dashboard**
- ⚠️ **Prazo de 48h é fixo** — sem opção de estender
- ⚠️ **NÃO gera cobrança de caução automaticamente**
- ⚠️ **Contrato usa template fixo** — não permite escolher modelo

**Conexões necessárias:**
```
Aprovação
     ├──▶ Gera contrato (token 48h)
     ├──▶ Reserva veículo
     ├──▶ Envia link assinatura (email + WhatsApp)
     ├──▶ Cria notificação no dashboard
     ├──▶ Registra evento (copiloto)
     └──▶ Cron verifica expiração (1h)
```

### 3.2 — Modelos de Contrato (`/admin/contratos/modelos`)
**Arquivo:** `views/admin/contrato-modelos.ejs`
**Rota:** `GET /admin/contratos/modelos` (admin.js)

**O que funciona:**
- CRUD de modelos de contrato (HTML)
- Modelo padrão
- Preview com dados de exemplo
- Variáveis: `{{cliente.nome}}`, `{{veiculo.modelo}}`, etc.

**O que precisa melhorar:**
- ⚠️ **SEM editor visual** — HTML cru, sem WYSIWYG
- ⚠️ **SEM versionamento**
- ⚠️ **SEM variáveis dinâmicas** — faltam: km_inicial, km_final, valor_total, etc.
- ⚠️ **SEM template para renovação**

### 3.3 — Assinatura do Contrato (`/contrato/assinar/:token`)
**Arquivo:** `views/public/assinar-contrato.ejs`
**Rotas:** `GET/POST /contrato/assinar/:token` (server.js)

**O que funciona:**
- Página pública com token (sem login)
- Mostra conteúdo do contrato
- POST assina: ativa cliente, ativa locação, veículo → locado
- Gera cobrança de caução + primeira semana

**O que precisa melhorar:**
- ⚠️ **SEM captura de assinatura digital** — só um "botão assinar"
- ⚠️ **SEM aceite de termos** — checkbox "Li e aceito as cláusulas"
- ⚠️ **SEM envio de contrato assinado por email**
- ⚠️ **SEM notificação para admin**
- ⚠️ **Página de sucesso é básica**
- ⚠️ **SEM redirecionamento automático para login**

**Conexões necessárias:**
```
Assinatura
     ├──▶ Ativa cliente (users.ativo = true)
     ├──▶ Ativa locação (locacoes.status = 'ativa')
     ├──▶ Veículo → locado (veiculos.estado = 'locado')
     ├──▶ Gera cobrança caução (pagamentos semana 0)
     ├──▶ Gera cobrança semana 1
     ├──▶ Notifica admin (dashboard + WhatsApp)
     ├──▶ Envia contrato por email
     └──▶ Redireciona para /login com mensagem
```

---

## 📋 ETAPA 4: LOCAÇÃO ATIVA

### 4.1 — Painel do Cliente (`/cliente/dashboard`)
**Arquivo:** `views/cliente/dashboard.ejs`
**Rota:** `GET /cliente/dashboard` (cliente.js)

**O que funciona:**
- Mostra dados do cliente, locação ativa, pagamentos pendentes, multas, status

**O que precisa melhorar:**
- ⚠️ **SÓ mostra uma locação**
- ⚠️ **SEM histórico de pagamentos**
- ⚠️ **SEM botão "Pagar"**
- ⚠️ **SEM visualização do contrato**
- ⚠️ **SEM dados de km rodado**
- ⚠️ **SEM botão de suporte**
- ⚠️ **SEM notificações**
- ⚠️ **SEM renovação**
- ⚠️ **Sidebar tem só 1 link**

**Novas rotas necessárias:**
```
/cliente/pagamentos — Histórico + pagar
/cliente/veiculo — Dados do veículo + km
/cliente/contrato — Ver contrato ativo
/cliente/suporte — Abrir chamado
/cliente/documentos — Meus documentos
/cliente/renovacao — Solicitar renovação
/cliente/notificacoes — Central de notificações
```

### 4.2 — Painel Admin: Contratos (`/admin/contratos`)
**O que precisa melhorar:**
- ⚠️ SEM filtros visuais, indicação de atraso, ações rápidas, dias restantes, busca

### 4.3 — Painel Admin: Financeiro (`/admin/financeiro`)
**O que precisa melhorar:**
- ⚠️ SEM gráfico de receita, filtro por período, exportação, ação de cobrança, conciliação

### 4.4 — Cobranças (`/admin/financeiro/cobrancas`)
**O que precisa melhorar:**
- ⚠️ SEM geração de PIX, envio de lembrete, cálculo de juros, visão por contrato

---

> **Continua em:** FLUXO_LOCACAO_PARTE3.md (Etapa 5: Ciclo de Vida + Módulos Auxiliares)
