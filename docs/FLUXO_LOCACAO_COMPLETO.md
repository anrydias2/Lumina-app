# FLUXO COMPLETO DE LOCAÇÃO — LUMINA APP

> Documento de referência para reconstrução fluida do fluxo de locação.
> Data: 21/05/2026
> Status: Análise completa — aguardando implementação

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
- ⚠️ **SEM validação de campos obrigatórios no frontend** — cliente pode enviar dados incompletos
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
- ⚠️ **SEM comparação entre veículos** — não pode comparar 2+ carros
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
- ⚠️ **SEM indicação de disponibilidade em tempo real** — pode estar reservado mas aparece como disponível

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
- ⚠️ **SEM ações em lote** — não pode aprovar/reprovar múltiplos
- ⚠️ **SEM ordenação por score/perfil** — leads bons se perdem na lista
- ⚠️ **SEM indicação visual de urgência** — lead com 47h de contrato não se destaca
- ⚠️ **SEM busca por nome/email/CPF**
- ⚠️ **SEM paginação** — lista cresce indefinidamente

**Conexões necessárias:**
```
/admin/leads ──▶ (filtros) ──▶ Lista segmentada
     │
     ├──▶ /admin/leads/:id (detalhes)
     ├──▶ Ações em lote (aprovar/reprovar)
     └──▶ Exportar lista (CSV)
```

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
- ⚠️ **SEM histórico de interações** — não sabe se admin já viu/contatou o lead
- ⚠️ **SEM notas internas** — admin não pode anotar observações
- ⚠️ **SEM integração com WhatsApp** — botão "Falar no WhatsApp" com mensagem pré-preenchida
- ⚠️ **Análise de perfil é manual** — deveria rodar automaticamente ao abrir o lead
- ⚠️ **SEM timeline visual** — não mostra o histórico cronológico do lead

**Conexões necessárias:**
```
/admin/leads/:id
     │
     ├──▶ POST /admin/leads/:id/aprovar ──▶ Gera contrato + reserva veículo
     ├──▶ POST /admin/leads/:id/reprovar ──▶ Notifica lead
     ├──▶ POST /api/analisar-perfil/:id ──▶ Score + recomendação
     ├──▶ GET /admin/contratos/:id ──▶ Ver contrato gerado
     ├──▶ POST /admin/leads/:id/nota ──▶ Nota interna
     └──▶ WhatsApp API ──▶ Contato direto
```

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
- ⚠️ **NÃO envia email/WhatsApp para o lead** — contrato fica "perdido" sem o link
- ⚠️ **NÃO há notificação push no dashboard** — admin precisa verificar manualmente
- ⚠️ **Prazo de 48h é fixo** — sem opção de estender
- ⚠️ **NÃO gera cobrança de caução automaticamente** — só gera após assinatura
- ⚠️ **Contrato usa template fixo** — não permite escolher modelo na aprovação

**Conexões necessárias:**
```
Aprovação
     │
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
- ⚠️ **SEM versionamento** — não guarda histórico de alterações
- ⚠️ **SEM variáveis dinâmicas** — só as básicas, faltam: km_inicial, km_final, valor_total, etc.
- ⚠️ **SEM template para renovação** — modelo separado para contratos renovados

### 3.3 — Assinatura do Contrato (`/contrato/assinar/:token`)
**Arquivo:** `views/public/assinar-contrato.ejs`
**Rotas:** `GET/POST /contrato/assinar/:token` (server.js)

**O que funciona:**
- Página pública com token (sem login)
- Mostra conteúdo do contrato
- POST assina: ativa cliente, ativa locação, veículo → locado
- Gera cobrança de caução + primeira semana

**O que precisa melhorar:**
- ⚠️ **SEM captura de assinatura digital** — só um "botão assinar" sem registro
- ⚠️ **SEM aceite de termos** — checkbox "Li e aceito as cláusulas"
- ⚠️ **SEM envio de contrato assinado por email** — cliente não recebe cópia
- ⚠️ **SEM notificação para admin** — admin não é avisado quando lead assina
- ⚠️ **Página de sucesso é básica** — sem próximos passos claros
- ⚠️ **SEM redirecionamento automático para login** — cliente precisa lembrar de ir em /login

**Conexões necessárias:**
```
Assinatura
     │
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
- Mostra dados do cliente
- Locação ativa com veículo
- Pagamentos pendentes
- Multas pendentes
- Status do aluguel (em dia/pendente)
- Localização do veículo (se disponível)

**O que precisa melhorar:**
- ⚠️ **SÓ mostra uma locação** — se cliente tiver 2+ contratos, só aparece 1
- ⚠️ **SEM histórico de pagamentos** — não pode ver pagamentos anteriores
- ⚠️ **SEM botão "Pagar"** — não há ação direta de pagamento no painel
- ⚠️ **SEM visualização do contrato** — não pode ver/consultar o contrato ativo
- ⚠️ **SEM dados de km rodado** — não sabe quanto km tem disponível
- ⚠️ **SEM botão de suporte** — não pode abrir chamado direto do painel
- ⚠️ **SEM notificações** — não há central de notificações para o cliente
- ⚠️ **SEM renovação** — não pode solicitar renovação pelo painel
- ⚠️ **Sidebar tem só 1 link** — faltam: Meus Pagamentos, Meu Veículo, Suporte, Documentos

**Conexões necessárias (NOVAS ROTAS):**
```
/cliente/dashboard
     │
     ├──▶ /cliente/pagamentos — Histórico + pagar
     ├──▶ /cliente/veiculo — Dados do veículo + km
     ├──▶ /cliente/contrato — Ver contrato ativo
     ├──▶ /cliente/suporte — Abrir chamado
     ├──▶ /cliente/documentos — Meus documentos
     ├──▶ /cliente/renovacao — Solicitar renovação
     └──▶ /cliente/notificacoes — Central de notificações
```

### 4.2 — Painel Admin: Contratos (`/admin/contratos`)
**Arquivo:** `views/admin/contratos.ejs`
**Rota:** `GET /admin/contratos` (admin.js)

**O que funciona:**
- Lista todas as locações (contratos)
- Filtros implícitos
- Link para editar
- Botão "Novo Contrato" (criação manual)

**O que precisa melhorar:**
- ⚠️ **SEM filtros visuais** — não pode filtrar por status, cliente, veículo
- ⚠️ **SEM indicação de atraso** — contrato com pagamentos atrasados não destaca
- ⚠️ **SEM ações rápidas** — não pode renovar/encerrar direto da listagem
- ⚠️ **SEM coluna de "dias restantes"** — não sabe quando vence
- ⚠️ **SEM busca**
- ⚠️ **Tabela não é responsiva** — difícil de ver no mobile

### 4.3 — Painel Admin: Financeiro (`/admin/financeiro`)
**Arquivo:** `views/admin/financeiro.ejs`
**Rota:** `GET /admin/financeiro` (admin.js)

**O que funciona:**
- Resumo: recebido, pendente, atrasado
- Lista de inadimplentes
- Pagamentos recentes

**O que precisa melhorar:**
- ⚠️ **SEM gráfico de receita** — só números, sem visualização temporal
- ⚠️ **SEM filtro por período** — não pode ver mês específico
- ⚠️ **SEM exportação** — não pode exportar relatório financeiro
- ⚠️ **SEM ação de cobrança** — não pode enviar cobrança WhatsApp direto
- ⚠️ **SEM conciliação** — não pode marcar pagamento como recebido em lote

### 4.4 — Cobranças (`/admin/financeiro/cobrancas`)
**Arquivo:** `views/admin/cobrancas.ejs`
**Rota:** `GET /admin/financeiro/cobrancas` (admin.js)

**O que funciona:**
- Lista completa de pagamentos
- Filtros por status e cliente
- Ações: pagar, parcial

**O que precisa melhorar:**
- ⚠️ **SEM geração de PIX** — não pode gerar cobrança PIX direto
- ⚠️ **SEM envio de lembrete** — não pode enviar "lembrete de pagamento" por WhatsApp
- ⚠️ **SEM cálculo de juros** — não aplica multa/atraso automaticamente
- ⚠️ **SEM visão por contrato** — difícil ver todas as cobranças de um contrato específico

---

## 📋 ETAPA 5: CICLO DE VIDA DA LOCAÇÃO

### 5.1 — Renovação (`POST /admin/contratos/:id/renovar`)
**Rota:** `POST /admin/contratos/:id/renovar` (admin.js)

**O que funciona:**
- Cria nova locação com base na anterior
- +90 dias automático
- Gera novos pagamentos semanais

**O que precisa melhorar:**
- ⚠️ **Só admin pode renovar** — cliente não pode solicitar
- ⚠️ **SEM notificação de vencimento** — ninguém avisa que contrato está acabando
- ⚠️ **SEM negociação de valor** — valor é copiado, sem opção de ajuste
- ⚠️ **SEM histórico de renovações** — não sabe quantas vezes renovou

**Conexões necessárias:**
```
Renovação
     │
     ├──▶ Notificação 30 dias antes (cron)
     ├──▶ Cliente pode solicitar pelo painel
     ├──▶ Admin aprova com possível ajuste de valor
     ├──▶ Nova locação gerada
     └──▶ Histórico preservado (locacao_origem_id)
```

### 5.2 — Encerramento (NÃO IMPLEMENTADO)
**Status:** ❌ Não existe rota de encerramento

**O que precisa ser criado:**
```
POST /admin/contratos/:id/encerrar
     │
     ├──▶ Solicita km_final
     ├──▶ Calcula km_excedido (se houver)
     ├──▶ Gera cobrança de km extra
     ├──▶ Solicita laudo de inspeção
     ├──▶ Status: locacoes.status = 'encerrada'
     ├──▶ Veículo: veiculos.estado = 'disponivel' (ou 'manutencao')
     ├──▶ Motorista: veiculos.motorista_atual_id = NULL
     ├──▶ Gera nota de encerramento
     └──▶ Devolve caução (ou desconta danos/multas)
```

### 5.3 — Devolução + Inspeção (NÃO IMPLEMENTADO)
**Status:** ❌ Não existe módulo de devolução

**O que precisa ser criado:**
```
/admin/contratos/:id/devolucao
     │
     ├──▶ Formulário de inspeção (checklist por item)
     ├──▶ Upload de fotos do veículo (antes/depois)
     ├──▶ Registro de avarias encontradas
     ├──▶ Cálculo de custos de reparo
     ├──▶ Aprovação do cliente (assinatura digital)
     ├──▶ Devolução de caução (total ou parcial)
     └──▶ Histórico de inspeção no perfil do cliente
```

---

## 📋 ETAPA 6: MÓDULOS AUXILIARES (Conexões necessárias)

### 6.1 — Multas (`/admin/multas`)
**Arquivo:** `views/admin/multas.ejs`
**Rotas:** CRUD completo (admin.js)

**O que funciona:**
- Registrar, pagar, cancelar multas
- Filtros por status e tipo

**Conexões necessárias:**
```
Multas
     │
     ├──▶ Notifica cliente automaticamente
     ├──▶ Aparece no painel do cliente
     ├──▶ Desconta da caução no encerramento
     └──▶ Histórico no perfil do cliente
```

### 6.2 — Manutenção (`/admin/manutencao`)
**Arquivo:** `views/admin/manutencao.ejs`
**Rotas:** CRUD completo (admin.js)

**O que funciona:**
- Planos de manutenção por veículo
- Alertas por KM
- Histórico de manutenções

**Conexões necessárias:**
```
Manutenção
     │
     ├──▶ Notifica cliente (veículo indisponível)
     ├──▶ Agenda veículo substituto (se disponível)
     ├──▶ Atualiza km_rodado do veículo
     └──▶ Registra custo no relatório financeiro
```

### 6.3 — Bloqueio/Desbloqueio (`/admin/veiculos/:id/bloquear`)
**Rotas:** POST bloquear/desbloquear (admin.js)

**O que funciona:**
- Bloqueia veículo com motivo
- Registra log de bloqueio
- Notifica cliente

**Conexões necessárias:**
```
Bloqueio
     │
     ├──▶ Automático por inadimplência (regra)
     ├──▶ Notifica cliente (motivo + como resolver)
     ├──▶ Impede renovação enquanto bloqueado
     └──▶ Dashboard destaca veículos bloqueados
```

### 6.4 — Sinistros (`/admin/sinistros`)
**Arquivo:** `views/admin/sinistros.ejs`
**Rotas:** CRUD completo (admin.js)

**O que funciona:**
- Registrar sinistro com dados completos
- Upload de documentos
- Atualização de status

**Conexões necessárias:**
```
Sinistro
     │
     ├──▶ Notifica seguradora
     ├──▶ Veículo → estado 'sinistrado'
     ├──▶ Cliente não pode usar o veículo
     ├──▶ Gera chamado de suporte automático
     └──▶ Relatório de sinistros por veículo/cliente
```

### 6.5 — Rastreamento (`/admin/rastreio`)
**Arquivo:** `views/admin/rastreio.ejs`
**Rotas:** CRUD completo (admin.js)

**O que funciona:**
- Registrar rastreadores
- Ver localização
- Cercas virtuais
- Alertas

**Conexões necessárias:**
```
Rastreamento
     │
     ├──▶ Cliente pode ver localização do seu veículo
     ├──▶ Alerta de cerca violada → notifica admin
     ├──▶ Alerta de ignição não autorizada
     └──▶ Histórico de rotas por veículo
```

---

## 📋 ETAPA 7: PÚBLICO — PÁGINAS INFORMATIVAS

### 7.1 — Landing Page (`/`)
**Arquivo:** `views/public/index.ejs`
**Rota:** `GET /` (server.js)

**O que funciona:**
- Hero section
- Veículos em destaque (6)
- Depoimentos
- Links para catálogo e interesse

**O que precisa melhorar:**
- ⚠️ **SEM seção "Como Funciona"** — cliente não entende o processo
- ⚠️ **SEM FAQ** — dúvidas comuns não respondidas
- ⚠️ **SEM calculadora de preço** — "Quanto custa alugar X?"
- ⚠️ **SEM chat/widget de WhatsApp** — não pode tirar dúvidas em tempo real
- ⚠️ **SEM SEO** — meta tags, Open Graph, structured data

### 7.2 — Sobre (`/sobre`)
**Arquivo:** `views/public/sobre.ejs`
**Rota:** `GET /sobre` (server.js)

**Status:** ✅ Básico, funcional

### 7.3 — Contato (`/contato`)
**Arquivo:** `views/public/contato.ejs`
**Rota:** `GET /contato` (server.js)

**O que funciona:**
- Formulário de contato
- Salva no copiloto (memória operacional)

**O que precisa melhorar:**
- ⚠️ **SEM envio de email** — mensagem só fica no copiloto
- ⚠️ **SEM confirmação visual** — feedback de envio é básico

---

## 🔴 GAPS CRÍTICOS (Desconexões entre módulos)

### GAP 1: Lead → Assinatura (SEM notificação)
**Problema:** Lead é aprovado, contrato gerado, mas NINGUÉM avisa o cliente.
**Impacto:** Cliente não sabe que tem contrato aguardando. Prazo de 48h expira.
**Solução:** Enviar link de assinatura por WhatsApp + email na aprovação.

### GAP 2: Assinatura → Painel do Cliente (SEM onboarding)
**Problema:** Cliente assina, vai para /login, mas não sabe o que fazer.
**Impacto:** Cliente confuso, não acessa o painel, não paga.
**Solução:** Página de sucesso com instruções + email com credenciais + WhatsApp de boas-vindas.

### GAP 3: Pagamento → Atualização (SEM gateway)
**Problema:** Pagamentos são manuais — admin precisa marcar como pago.
**Impacto:** Sem automação, sem PIX, sem conciliação.
**Solução:** Integrar gateway PIX (Asaas/Mercado Pago) para cobrança automática.

### GAP 4: Vencimento → Renovação (SEM alerta)
**Problema:** Contrato vence e ninguém avisa ninguém.
**Impacto:** Cliente continua usando o veículo sem contrato ativo.
**Solução:** Cron de notificação 30/15/7/3/1 dias antes do vencimento.

### GAP 5: Inadimplência → Bloqueio (SEM automação)
**Problema:** Cliente atrasa pagamento e nada acontece.
**Impacto:** Risco financeiro, cliente não tem consequência.
**Solução:** Regra automática: 7 dias atraso → notificação. 14 dias → bloqueio.

### GAP 6: Encerramento → Devolução (NÃO EXISTE)
**Problema:** Não há fluxo de encerramento/devolução.
**Impacto:** Locação nunca é formalmente encerrada. Caução nunca devolvida.
**Solução:** Criar módulo completo de devolução + inspeção.

### GAP 7: Cliente → Suporte (SEM canal)
**Problema:** Cliente não tem como abrir chamado pelo painel.
**Impacto:** Cliente liga/manda mensagem informal, nada fica registrado.
**Solução:** Área de suporte no painel do cliente.

### GAP 8: KM → Manutenção (SEM conexão)
**Problema:** KM rodado não atualiza alertas de manutenção automaticamente.
**Impacto:** Manutenção atrasada, veículo quebra.
**Solução:** Atualizar km_rodado a cada registro e verificar planos de manutenção.

### GAP 9: Dashboard Admin → Ações (SEM drill-down)
**Problema:** Dashboard mostra números mas não permite agir.
**Impacto:** Admin precisa navegar para páginas individuais para resolver problemas.
**Solução:** Dashboard com ações contextuais (aprovar lead, cobrar cliente, etc.)

### GAP 10: Relatórios → Decisão (SEM dados consolidados)
**Problema:** Relatórios existem mas não mostram ROI por veículo/cliente.
**Impacto:** Não sabe qual veículo dá mais lucro, qual cliente é melhor.
**Solução:** Relatório de ROI por veículo, score de cliente, lifetime value.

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
GET  /login               → Página de login
POST /login               → Processar login
GET  /logout              → Sair
```

### Rotas do Cliente (auth: cliente)
```
GET  /cliente/dashboard   → Painel do cliente
--- NOVAS ROTAS NECESSÁRIAS ---
GET  /cliente/pagamentos  → Histórico de pagamentos
GET  /cliente/veiculo     → Dados do veículo alugado
GET  /cliente/contrato    → Contrato ativo
GET  /cliente/suporte     → Abrir/ver chamados
GET  /cliente/documentos  → Meus documentos
GET  /cliente/renovacao   → Solicitar renovação
GET  /cliente/notificacoes → Central de notificações
```

### Rotas do Admin (auth: admin)
```
--- EXISTENTES ---
GET  /admin/dashboard              → Dashboard principal
GET  /admin/leads                  → Listar leads
GET  /admin/leads/:id              → Detalhes do lead
POST /admin/leads/:id/aprovar      → Aprovar lead + gerar contrato
POST /admin/leads/:id/reprovar     → Reprovar lead
GET  /admin/veiculos               → Listar veículos
GET  /admin/veiculos/novo          → Form novo veículo
POST /admin/veiculos/novo          → Criar veículo
GET  /admin/veiculos/:id/editar    → Form editar veículo
POST /admin/veiculos/:id/editar    → Salvar edição
POST /admin/veiculos/:id/bloquear  → Bloquear veículo
POST /admin/veiculos/:id/desbloquear → Desbloquear
POST /admin/veiculos/:id/excluir   → Excluir (soft)
GET  /admin/clientes               → Listar clientes
GET  /admin/clientes/novo          → Form novo cliente
POST /admin/clientes/novo          → Criar cliente
GET  /admin/clientes/:id/editar    → Form editar cliente
POST /admin/clientes/:id/editar    → Salvar edição
POST /admin/clientes/:id/excluir   → Excluir (soft)
GET  /admin/contratos              → Listar contratos
GET  /admin/contratos/novo         → Form novo contrato
POST /admin/contratos/novo         → Criar contrato
GET  /admin/contratos/:id/editar   → Form editar contrato
POST /admin/contratos/:id/editar   → Salvar edição
POST /admin/contratos/:id/renovar  → Renovar contrato
GET  /admin/contratos/modelos      → Modelos de contrato
GET  /admin/financeiro             → Dashboard financeiro
GET  /admin/financeiro/cobrancas   → Listar cobranças
POST /admin/financeiro/pagamentos/:id/pagar  → Marcar pago
POST /admin/financeiro/pagamentos/:id/parcial → Pagamento parcial
POST /admin/financeiro/atrasados   → Atualizar atrasados
GET  /admin/multas                 → Listar multas
GET  /admin/multas/nova            → Form nova multa
POST /admin/multas/nova            → Criar multa
POST /admin/multas/:id/pagar       → Marcar multa paga
POST /admin/multas/:id/cancelar    → Cancelar multa
GET  /admin/manutencao             → Listar planos de manutenção
GET  /admin/manutencao/nova        → Form novo plano
POST /admin/manutencao/nova        → Criar plano
POST /admin/manutencao/:id/concluir → Concluir manutenção
GET  /admin/manutencao/historico   → Histórico de manutenções
GET  /admin/relatorios             → Relatórios
GET  /admin/relatorios/exportar    → Exportar CSV
GET  /admin/equipe                 → Listar equipe
POST /admin/equipe/nova            → Criar membro
POST /admin/equipe/:id/excluir     → Excluir membro
GET  /admin/suporte                → Listar chamados
GET  /admin/suporte/novo           → Form novo chamado
POST /admin/suporte/novo           → Criar chamado
GET  /admin/suporte/:id            → Detalhes do chamado
POST /admin/suporte/:id/responder  → Responder chamado
POST /admin/suporte/:id/excluir    → Excluir chamado
GET  /admin/eventos                → Central de eventos
GET  /admin/regras                 → Motor de regras
GET  /admin/notificacoes           → Central de notificações
GET  /admin/seguros                → Listar seguros
GET  /admin/sinistros              → Listar sinistros
GET  /admin/rastreio               → Rastreamento geral
GET  /admin/rastreio/veiculo/:id   → Rastreio específico
GET  /admin/copiloto               → Copiloto IA
GET  /admin/gateway                → Gateway de pagamento
POST /webhook/:gateway             → Webhook (público)

--- NOVAS ROTAS NECESSÁRIAS ---
POST /admin/contratos/:id/encerrar      → Encerrar contrato
GET  /admin/contratos/:id/devolucao      → Form devolução
POST /admin/contratos/:id/devolucao      → Processar devolução
GET  /admin/contratos/:id/cobrancas     → Cobranças do contrato
POST /admin/cobrancas/:id/gerar-pix     → Gerar cobrança PIX
POST /admin/cobrancas/:id/enviar-lembrete → Enviar lembrete
GET  /admin/clientes/:id/historico      → Histórico completo do cliente
POST /admin/leads/:id/nota              → Adicionar nota interna
POST /admin/leads/:id/contato           → Registrar contato
GET  /admin/leads/exportar              → Exportar leads
POST /admin/notificacoes/enviar         → Enviar notificação manual
```

---

## 📱 ESTRUTURA DE NAVIGATION (Sidebar)

### Sidebar Admin (ATUAL vs NECESSÁRIO)
```
ATUAL (18 itens):
  Dashboard, Leads, Frota, Clientes, Contratos, Financeiro,
  Multas, Equipe, Manutenção, Relatórios, Suporte, Seguros,
  Sinistros, Rastreio, Copiloto IA, Gateway, Notificações, Eventos

NECESSÁRIO (reorganizado com seções):
  ┌─ VISÃO GERAL ──────────────────────┐
  │  Dashboard                          │
  │  Eventos (com badge de não lidos)   │
  │  Notificações (com badge)           │
  ├─ COMERCIAL ────────────────────────┤
  │  Leads (com badge de novos)         │
  │  Clientes                           │
  │  Contratos (com badge de pendentes) │
  │  Modelos de Contrato                │
  ├─ OPERAÇÕES ────────────────────────┤
  │  Frota                              │
  │  Manutenção                         │
  │  Rastreio                           │
  │  Seguros                            │
  │  Sinistros                          │
  ├─ FINANCEIRO ───────────────────────┤
  │  Financeiro                         │
  │  Cobranças                          │
  │  Multas                             │
  │  Gateway                            │
  ├─ SUPORTE ──────────────────────────┤
  │  Chamados                           │
  │  Copiloto IA                        │
  ├─ ADMINISTRAÇÃO ────────────────────┤
  │  Equipe                             │
  │  Relatórios                         │
  │  Regras e Automações                │
  └─────────────────────────────────────┘
```

### Sidebar Cliente (ATUAL vs NECESSÁRIO)
```
ATUAL (1 item):
  Meu Painel

NECESSÁRIO:
  ┌─ MINHA CONTA ──────────────────────┐
  │  Meu Painel                         │
  │  Meu Veículo                        │
  │  Meu Contrato                       │
  │  Pagamentos                         │
  │  Documentos                         │
  ├─ SUPORTE ──────────────────────────┤
  │  Abrir Chamado                      │
  │  Meus Chamados                      │
  ├─ CONTA ────────────────────────────┤
  │  Notificações                       │
  │  Meus Dados                         │
  │  Sair                               │
  └─────────────────────────────────────┘
```

---

## 🗄️ TABELAS DO BANCO (Envolvidas no fluxo)

```
users              → Clientes e admins (role: admin/cliente/funcionario)
veiculos           → Frota de veículos
leads              → Interessados (40+ colunas)
locacoes           → Contratos de locação (liga cliente + veículo)
contratos          → Contratos gerados (com token de assinatura)
contrato_modelos   → Templates de contrato
pagamentos         → Cobranças semanais
multas             → Multas e avarias
manutencao_planos  → Planos de manutenção preventiva
manutencao_historico → Histórico de manutenções
seguros            → Seguros dos veículos
sinistros          → Sinistros registrados
sinistro_documentos → Documentos de sinistros
chamados           → Chamados de suporte
eventos            → Central de eventos do sistema
regras             → Motor de regras e automações
notificacoes       → Central de notificações
bloqueio_logs      → Histórico de bloqueios
rastreadores       → Rastreadores GPS
localizacoes       → Localizações dos rastreadores
cercas_virtuais    → Cercas geográficas
alertas_rastreamento → Alertas de rastreamento
gateway_config     → Configuração de gateways de pagamento
cobrancas          → Cobranças geradas via gateway
uploads            → Arquivos uploadados
veiculo_fotos      → Fotos dos veículos
depoimentos        → Depoimentos de clientes
user_roles         → Papéis da equipe
roles              → Definição de papéis
user_sessions      → Sessões (connect-pg-simple)
```

---

## 🔄 CRONS NECESSÁRIOS

```
--- EXISTENTE ---
A cada 1h: Verificar contratos expirados (48h sem assinar)

--- NECESSÁRIOS ---
A cada 1h:  Atualizar status de pagamentos atrasados
A cada 6h:  Verificar vencimento de licenciamento (7 dias)
A cada 6h:  Verificar vencimento de seguro (7 dias)
A cada 6h:  Verificar vencimento de CNH (7 dias)
A cada 12h: Verificar contratos próximos do vencimento (30/15/7/3/1 dias)
Diário:     Enviar lembretes de pagamento (vencimento -1 dia)
Diário:     Enviar relatório diário para admin (resumo)
Semanal:    Enviar relatório semanal (financeiro + operação)
```

---

## 📐 PRIORIDADE DE IMPLEMENTAÇÃO

### 🔴 P0 — Crítico (Sem isso, o fluxo não funciona)
1. **Notificação de aprovação** — Enviar link de assinatura por WhatsApp/email
2. **Onboarding pós-assinatura** — Página de sucesso + email + WhatsApp
3. **Rotas do painel do cliente** — Pagamentos, veículo, contrato, suporte
4. **Fluxo de encerramento** — Rota + formulário de devolução
5. **Cron de vencimento** — Alertas de contrato acabando

### 🟡 P1 — Importante (Melhora significativamente a operação)
6. **Gateway PIX** — Geração automática de cobranças
7. **Regra de inadimplência** → Bloqueio automático
8. **Notas internas no lead** — Histórico de interações
9. **Filtros e busca** — Em todas as listagens
10. **Dashboard contextual** — Ações diretas nos cards

### 🟢 P2 — Desejável (Melhora experiência e profissionalismo)
11. **Calculadora de preço** — No catálogo
12. **Preview de documentos** — CNH inline no lead
13. **Relatório de ROI** — Por veículo/cliente
14. **PWA** — App mobile do cliente
15. **Landing page melhorada** — SEO, FAQ, como funciona

---

> **Documento criado:** 21/05/2026
> **Próximo passo:** Revisar com Anry e iniciar implementação por prioridade
