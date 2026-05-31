# 📋 LUMINA — Índice e Documentação do Sistema

> Documentação central do projeto. Atualizada sempre que novas features são implementadas.

---

## 1. Visão Geral

**Stack:** Node.js + Express + EJS + PostgreSQL  
**Porta:** 3000 (interno), 80 (externo via Nginx proxy reverso)  
**ERP:** Integração via WhatsApp (OpenClaw) + Webhook ASAAS  
**Dentro do container:** `/data/.openclaw/workspace/lumina-app-deploy/`  
**Restart:** `cd /data/.openclaw/workspace/lumina-app-deploy/ && bash restart.sh`

---

## 2. Estrutura do Projeto

```
src/
├── server.js              # Entry point + rotas públicas + webhook
├── models/
│   └── db.js             # Conexão PostgreSQL (carrega dotenv)
├── routes/
│   ├── auth.js           # Login/Logout
│   ├── admin.js          # CRUD Admin (frota, clientes, leads, contratos...)
│   ├── cliente.js        # Portal do cliente
│   └── api.js            # APIs de IA (extração CNH, residência, perfil)
├── services/
│   ├── gateway.js        # Gateway de pagamento (ASAAS) + webhook + processarWebhook()
│   ├── mensagens.js      # Envio de WhatsApp (templates)
│   ├── whatsapp.js       # Serviço WhatsApp (webhook local 127.0.0.1:3001)
│   ├── cronjobs.js       # Tarefas agendadas
│   ├── regras.js         # Motor de regras automáticas
│   ├── notificacoes.js   # Criação de notificações (DB)
│   ├── copiloto.js       # Memória operacional + sugestões IA
│   ├── cnhExtractor.js   # Extração CNH via IA
│   ├── residenciaExtractor.js  # Extração comprovante via IA
│   ├── crlvExtractor.js  # Extração CRLV via IA
│   ├── perfilAnalyzer.js # Análise de perfil do lead (score 0-100)
│   ├── rastreamento.js   # Rastreadores GPS
│   └── leadTimeline.js   # Timeline do lead
└── views/
    ├── admin/            # 38 views administrativas
    ├── cliente/          # 11 views do portal do cliente
    ├── public/           # 9 views públicas (landing, catálogo, interesse...)
    ├── partials/         # Layouts e componentes reutilizáveis
    ├── login.ejs
    └── error.ejs
```

---

## 3. Banco de Dados (40 tabelas)

### Tabelas Principais

| Tabela | Descrição | Status |
|--------|-----------|--------|
| `users` | Usuários (admin/cliente) | ✅ |
| `leads` | Leads/interessados | ✅ |
| `locacoes` | Locações/contratos ativos | ✅ |
| `veiculos` | Frota de veículos | ✅ |
| `pagamentos` | Pagamentos semanais e caução | ✅ |
| `cobrancas` | Cobranças no gateway | ✅ |
| `contratos` | Contratos gerados | ✅ |
| `devolucoes` | Devoluções de veículos | ✅ |
| `devolucao_inspecao` | Itens de inspeção na devolução | ✅ |
| `devolucao_fotos` | Fotos da devolução | ✅ |
| `mensagens_log` | Log de mensagens enviadas | ✅ |
| `notificacoes` | Notificações do sistema | ✅ |
| `gateway_config` | Configuração de gateways de pagamento | ✅ |
| `contrato_modelos` | Modelos de contrato | ✅ |
| `multas` | Multas e avarias | ✅ |
| `manutencao_historico` | Histórico de manutenção | ✅ |
| `manutencao_planos` | Planos de manutenção preventiva | ✅ |
| `seguros` | Seguros dos veículos | ✅ |
| `sinistros` | Sinistros/Acidentes | ✅ |
| `chamados` | Chamados de suporte | ✅ |
| `eventos` | Eventos do sistema | ✅ |
| `regras` | Regras automáticas | ✅ |
| `copiloto_sugestoes` | Sugestões do copiloto IA | ✅ |
| `memoria_operacional` | Memória operacional | ✅ |
| `lead_timeline` | Timeline do lead | ✅ |
| `rastreadores` | Rastreadores GPS | ✅ |
| `alertas_rastreamento` | Alertas de rastreamento | ✅ |
| `cercas_virtuais` | Cercas virtuais | ✅ |
| `localizacoes` | Localizações GPS | ✅ |
| `veiculo_fotos` | Fotos dos veículos | ✅ |
| `uploads` | Uploads genéricos | ✅ |
| `action_logs` | Log de ações | ✅ |
| `bloqueio_logs` | Log de bloqueios | ✅ |
| `renovacoes_solicitacoes` | Solicitações de renovação | ✅ |
| `sinistro_documentos` | Documentos de sinistro | ✅ |
| `depoimentos` | Depoimentos | ✅ |
| `sistema_config` | Configurações do sistema | ✅ |
| `roles` | Papéis/funções | ✅ |
| `user_roles` | Associação usuário-papel | ✅ |
| `user_sessions` | Sessões (connect-pg-simple) | ✅ |

### Constraints Importantes

| Tabela | Constraint | Valores permitidos |
|--------|------------|-------------------|
| `leads` | `leads_status_check` | novo, aprovado, reprovado, expirado |
| `locacoes` | `locacoes_status_check` | ativa, encerrada, inadimplente, cancelada, aguardando_assinatura, aguardando_pagamento |
| `veiculos` | `veiculos_estado_check` | disponivel, locado, reservado, manutencao, bloqueado |
| `pagamentos` | `pagamentos_status_check` | pendente, pago, atrasado, parcial |
| `contratos` | `contratos_status_check` | aguardando_assinatura, assinado, expirado, cancelado |
| `devolucoes` | `devolucoes_status_check` | pendente, inspecao, finalizada, cancelada |
| `users` | `users_role_check` | admin, cliente |
| `veiculos` | `veiculos_categoria_check` | hatch, sedan, suv, pickup, van, outro |

---

## 4. Rotas do Sistema

### Rotas Públicas (server.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/` | Landing page |
| GET | `/catalogo` | Catálogo de veículos |
| GET | `/veiculo/:id` | Detalhes do veículo |
| GET | `/interesse` | Formulário de interesse (lead) |
| GET | `/sobre` | Página sobre |
| GET | `/contato` | Página de contato |
| GET | `/apresentacao-investidor` | Apresentação para investidores |
| GET | `/acompanhar` | Acompanhar pedido |
| GET | `/contrato/assinar/:token` | Assinar contrato (público) |
| GET | `/debug/session` | Debug de sessão |
| POST | `/leads/criar` | Criar lead (com upload de documentos) |
| POST | `/contato` | Enviar mensagem de contato |
| POST | `/contrato/assinar/:token` | Confirmar assinatura do contrato |
| POST | `/webhook/:gateway` | **Webhook de pagamento (ASAAS)** — ROTA PRINCIPAL |

### Rotas de Autenticação (auth.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/login` | Tela de login |
| POST | `/login` | Processar login |
| GET | `/logout` | Logout |

### Rotas Admin (admin.js) — 56 rotas

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/admin/dashboard` | Dashboard administrativo |
| GET | `/admin/leads` | Listar leads |
| GET | `/admin/leads/:id` | Detalhes do lead |
| GET | `/admin/leads/:id/timeline` | Timeline do lead |
| POST | `/admin/leads/aprovar-lote` | Aprovar leads em lote |
| POST | `/admin/leads/reprovar-lote` | Reprovar leads em lote |
| POST | `/admin/leads/:id/aprovar` | Aprovar lead individual |
| POST | `/admin/leads/:id/reprovar` | Reprovar lead individual |
| GET | `/admin/veiculos` | Listar veículos |
| GET | `/admin/veiculos/novo` | Formulário novo veículo |
| POST | `/admin/veiculos/novo` | Criar veículo |
| GET | `/admin/veiculos/:id/editar` | Formulário editar veículo |
| POST | `/admin/veiculos/:id/editar` | Atualizar veículo |
| POST | `/admin/veiculos/:id/bloquear` | Bloquear veículo |
| POST | `/admin/veiculos/:id/desbloquear` | Desbloquear veículo |
| POST | `/admin/veiculos/:id/excluir` | Excluir veículo |
| POST | `/admin/veiculos/:id/fotos` | Upload de fotos |
| POST | `/admin/veiculos/:id/fotos/principal` | Definir foto principal |
| POST | `/admin/veiculos/:id/fotos/:fotoId/excluir` | Excluir foto |
| GET | `/admin/veiculos/:id/fotos` | Galeria de fotos |
| POST | `/admin/veiculos/extrair-crlv` | Extrair dados CRLV via IA |
| GET | `/admin/bloqueios` | Listar bloqueios |
| GET | `/admin/clientes` | Listar clientes |
| GET | `/admin/clientes/novo` | Formulário novo cliente |
| POST | `/admin/clientes/novo` | Criar cliente |
| GET | `/admin/clientes/:id/editar` | Formulário editar cliente |
| POST | `/admin/clientes/:id/editar` | Atualizar cliente |
| POST | `/admin/clientes/:id/excluir` | Excluir cliente |
| GET | `/admin/clientes/:id/historico` | Histórico do cliente |
| POST | `/admin/clientes/extrair-cnh` | Extrair dados CNH via IA |
| GET | `/admin/contratos` | Listar contratos |
| GET | `/admin/contratos/novo` | Formulário novo contrato |
| POST | `/admin/contratos/novo` | Criar contrato |
| GET | `/admin/contratos/:id/editar` | Formulário editar contrato |
| POST | `/admin/contratos/:id/editar` | Atualizar contrato |
| GET | `/admin/contratos/:id/encerrar` | Tela de encerramento |
| POST | `/admin/contratos/:id/encerrar` | Encerrar contrato (cria devolução) |
| GET | `/admin/contratos/:id/devolucao/:devId` | Detalhes da devolução |
| POST | `/admin/contratos/:id/devolucao/:devId/inspecao` | Atualizar inspeção |
| POST | `/admin/contratos/:id/devolucao/:devId/fotos` | Upload fotos devolução |
| POST | `/admin/contratos/:id/devolucao/:devId/finalizar` | Finalizar devolução |
| POST | `/admin/contratos/:id/renovar` | Renovar contrato |
| GET | `/admin/contratos/modelos` | Listar modelos de contrato |
| GET | `/admin/contratos/modelos/novo` | Formulário novo modelo |
| POST | `/admin/contratos/modelos/novo` | Criar modelo |
| GET | `/admin/contratos/modelos/:id/editar` | Editar modelo |
| POST | `/admin/contratos/modelos/:id/editar` | Atualizar modelo |
| GET | `/admin/contratos/modelos/:id/padrao` | Definir como padrão |
| GET | `/admin/contratos/modelos/:id/excluir` | Excluir modelo |
| GET | `/admin/contratos/modelos/:id/previsualizar` | Pré-visualizar modelo |
| GET | `/admin/financeiro` | Painel financeiro |
| GET | `/admin/financeiro/cobrancas` | Listar cobranças |
| POST | `/admin/financeiro/pagamentos/:id/pagar` | Marcar como pago |
| POST | `/admin/financeiro/pagamentos/:id/parcial` | Pagamento parcial |
| POST | `/admin/financeiro/atrasados` | Verificar atrasados |
| GET | `/admin/multas` | Listar multas |
| GET | `/admin/multas/nova` | Formulário nova multa |
| POST | `/admin/multas/nova` | Criar multa |
| POST | `/admin/multas/:id/pagar` | Marcar multa como paga |
| POST | `/admin/multas/:id/cancelar` | Cancelar multa |
| GET | `/admin/manutencao` | Listar manutenções |
| GET | `/admin/manutencao/nova` | Formulário nova manutenção |
| POST | `/admin/manutencao/nova` | Criar manutenção |
| POST | `/admin/manutencao/:id/concluir` | Concluir manutenção |
| GET | `/admin/manutencao/historico` | Histórico de manutenção |
| GET | `/admin/relatorios` | Relatórios |
| GET | `/admin/relatorios/exportar` | Exportar relatórios |
| GET | `/admin/equipe` | Listar equipe |
| POST | `/admin/equipe/nova` | Criar membro |
| POST | `/admin/equipe/:id/excluir` | Excluir membro |
| GET | `/admin/suporte` | Listar chamados |
| GET | `/admin/suporte/novo` | Formulário novo chamado |
| POST | `/admin/suporte/novo` | Criar chamado |
| GET | `/admin/suporte/:id` | Detalhes do chamado |
| POST | `/admin/suporte/:id/responder` | Responder chamado |
| POST | `/admin/suporte/:id/excluir` | Excluir chamado |
| GET | `/admin/eventos` | Listar eventos |
| POST | `/admin/eventos/:id/marcar-lido` | Marcar evento como lido |
| POST | `/admin/eventos/marcar-todos-lidos` | Marcar todos como lidos |
| GET | `/admin/regras` | Listar regras |
| POST | `/admin/regras/nova` | Criar regra |
| POST | `/admin/regras/:id/toggle` | Ativar/desativar regra |
| POST | `/admin/regras/:id/excluir` | Excluir regra |
| GET | `/admin/notificacoes` | Listar notificações |
| POST | `/admin/notificacoes/enviar-pendentes` | Enviar pendentes |
| POST | `/admin/notificacoes/:id/marcar-lida` | Marcar como lida |
| POST | `/admin/notificacoes/:id/excluir` | Excluir notificação |
| GET | `/admin/gateway` | Configuração do gateway |
| POST | `/admin/gateway/configurar` | Configurar gateway |
| POST | `/admin/gateway/:gateway/ativar` | Ativar gateway |
| POST | `/admin/gateway/cobranca/criar` | Criar cobrança |
| POST | `/admin/gateway/cobranca/:id/consultar` | Consultar cobrança |
| POST | `/admin/webhook/:gateway` | **Webhook DUPLICADO** (deveria ser removido) |
| POST | `/admin/upload` | Upload genérico |
| GET | `/admin/seguros` | Listar seguros |
| GET | `/admin/seguros/novo` | Formulário novo seguro |
| POST | `/admin/seguros/novo` | Criar seguro |
| POST | `/admin/seguros/:id/cancelar` | Cancelar seguro |
| GET | `/admin/sinistros` | Listar sinistros |
| GET | `/admin/sinistros/novo` | Formulário novo sinistro |
| POST | `/admin/sinistros/novo` | Criar sinistro |
| GET | `/admin/sinistros/:id` | Detalhes do sinistro |
| POST | `/admin/sinistros/:id/status` | Atualizar status |
| POST | `/admin/sinistros/:id/upload` | Upload documento |
| GET | `/admin/copiloto` | Copiloto IA |
| POST | `/admin/copiloto/analisar` | Análise do copiloto |
| POST | `/admin/copiloto/sugestao/:id/lida` | Marcar sugestão como lida |
| POST | `/admin/copiloto/sugestao/:id/aplicar` | Aplicar sugestão |
| POST | `/admin/copiloto/memoria/registrar` | Registrar memória |
| GET | `/admin/rastreio` | Rastreamento |
| GET | `/admin/rastreio/veiculo/:id` | Rastreamento por veículo |
| GET | `/admin/api/rastreamento/veiculo/:id` | API rastreamento |
| POST | `/admin/rastreio/rastreador/novo` | Novo rastreador |
| POST | `/admin/rastreio/cerca/nova` | Nova cerca virtual |
| POST | `/admin/rastreio/alerta/:id/lido` | Marcar alerta como lido |
| POST | `/admin/api/rastreamento/localizacao` | Receber localização |

### Rotas do Cliente (cliente.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/cliente/dashboard` | Dashboard do cliente |
| GET | `/cliente/pagamentos` | Listar pagamentos |
| POST | `/cliente/pagamentos/:id/gerar` | Gerar cobrança PIX |
| GET | `/cliente/veiculo` | Dados do veículo |
| GET | `/cliente/contrato` | Dados do contrato |
| GET | `/cliente/documentos` | Documentos |
| GET | `/cliente/suporte` | Listar chamados |
| GET | `/cliente/suporte/novo` | Formulário novo chamado |
| POST | `/cliente/suporte/novo` | Criar chamado |
| GET | `/cliente/suporte/:id` | Detalhes do chamado |
| GET | `/cliente/renovacao` | Tela de renovação |
| POST | `/cliente/renovacao/solicitar` | Solicitar renovação |
| GET | `/cliente/notificacoes` | Notificações |
| POST | `/cliente/notificacoes/:id/lida` | Marcar como lida |
| POST | `/cliente/notificacoes/marcar-todas-lidas` | Marcar todas como lidas |
| GET | `/cliente/meus-dados` | Dados pessoais |
| POST | `/cliente/meus-dados` | Atualizar dados |

### Rotas de API (api.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/analisar-cnh` | Extrair dados CNH via IA |
| POST | `/api/analisar-residencia` | Extrair dados comprovante via IA |
| POST | `/api/analisar-documento` | Extrair dados de documento genérico |
| POST | `/api/analisar-perfil/:leadId` | Analisar perfil do lead |

---

## 5. Fluxo de Locação (End-to-End)

### Etapa 1 — Lead (Interessado)
1. Acessa `/interesse` (público)
2. Preenche: nome, email, whatsapp, estado civil
3. Faz upload: CNH PDF, comprovante residência, certidão casamento (opcional)
4. IA extrai dados da CNH e comprovante (via `cnhExtractor.js` e `residenciaExtractor.js`)
5. Lead salvo com `status = 'novo'`
6. Notificação criada para admin

### Etapa 2 — Análise do Lead
1. Admin acessa `/admin/leads`
2. Visualiza detalhes em `/admin/leads/:id`
3. Copiloto IA analisa perfil (`perfilAnalyzer.js`) → score 0-100
4. Admin aprova ou reprova

### Etapa 3 — Aprovação e Contrato
1. Admin aprova lead → `status = 'aprovado'`
2. Sistema gera contrato (`contratos` tabela)
3. Token de assinatura gerado
4. Link enviado ao cliente via WhatsApp

### Etapa 4 — Assinatura
1. Cliente acessa `/contrato/assinar/:token`
2. Assina digitalmente
3. `contratos.status = 'assinado'`
4. Locação criada com `status = 'aguardando_pagamento'`
5. Veículo muda para `estado = 'reservado'`

### Etapa 5 — Pagamento da Caução
1. Sistema gera cobrança PIX via ASAAS (`semana_numero = 0`)
2. Cliente paga o PIX
3. **Webhook ASAAS** → `POST /webhook/asaas` com `PAYMENT_RECEIVED`
4. `processarWebhook()`:
   - Atualiza `pagamentos.status = 'pago'`
   - Atualiza `cobrancas.status = 'pago'`
   - **Se `semana_numero = 0` (caução):**
     - Atualiza `locacoes.status = 'ativa'`
     - Atualiza `veiculos.estado = 'locado'`
     - Envia mensagem de boas-vindas via WhatsApp
5. Pagamentos semanais gerados automaticamente

### Etapa 6 — Locação Ativa
1. Cliente acessa `/cliente/dashboard`
2. Visualiza pagamentos, veículo, contrato
3. Pagamentos semanais vencem toda sexta
4. Sistema envia lembretes automáticos

### Etapa 7 — Encerramento
1. Admin acessa `/admin/contratos/:id/encerrar`
2. Registra KM final
3. Sistema calcula KM excedido e valor extra
4. Cria devolução com status `inspecao`
5. Admin realiza inspeção dos itens
6. Admin finaliza devolução
7. `locacoes.status = 'encerrada'`
8. `veiculos.estado = 'disponivel'`

---

## 6. Serviços

### gateway.js — Gateway de Pagamento
- **Provedores:** ASAAS (sandbox=true), Mercado Pago, Inter, Efi
- **Funções:** `criarCobranca()`, `criarClienteAsaas()`, `consultarCobranca()`, `processarWebhook()`
- **Webhook:** `POST /webhook/:gateway` — recebe notificações de pagamento
- **Fluxo caução:** Quando `semana_numero = 0` e pagamento confirmado → ativa locação + envia WhatsApp

### mensagens.js — Envio de Mensagens
- **Canais:** WhatsApp (via webhook local)
- **Templates:**
  - `lead_criado_cliente` — Confirmação ao lead
  - `contrato_aprovado` — Link de assinatura
  - `contrato_assinado_admin` — Notificação ao admin
  - `contrato_assinado_cliente` — Dados de acesso
  - `pagamento_lembrete` — Lembrete de vencimento
  - `pagamento_atrasado` — Cobrança de atraso
  - `contrato_vencendo` — Aviso de vencimento
  - `devolucao_confirmada` — Confirmação de devolução
  - `caucao_pago_boas_vindas` — **NOVO** — Boas-vindas após pagamento caução

### whatsapp.js — Serviço WhatsApp
- Envia mensagens via webhook local (`127.0.0.1:3001/message`)
- Integração com OpenClaw

### cronjobs.js — Tarefas Agendadas
- `verificarPagamentosAtrasados()` — Marca pagamentos vencidos como atrasado
- `verificarContratosVencendo()` — Alerta contratos próximos do fim
- `verificarContratosAssinaturaExpirados()` — Expira contratos não assinados em 48h
- `verificarPagamentosParaVencer()` — Lembretes de pagamento

### regras.js — Motor de Regras
- Regras automáticas configuráveis pelo admin
- Eventos: atraso, vencimento, inadimplência
- Ações: alerta, bloqueio, notificação

### cnhExtractor.js — Extração CNH via IA
- Usa Gemini API com fallback para OpenRouter
- Extrai: nome, CPF, RG, data nascimento, filiação, endereço, categoria, validade, registro

### residenciaExtractor.js — Extração Comprovante via IA
- Extrai endereço completo do comprovante de residência

### crlvExtractor.js — Extração CRLV via IA
- Extrais dados do documento do veículo

### perfilAnalyzer.js — Análise de Perfil
- Score 0-100 baseado em: RF, consistência, idade, estado civil, docs, CNH

---

## 7. Integração WhatsApp

### Arquitetura
```
Cliente WhatsApp → OpenClaw Gateway → Webhook (127.0.0.1:3001) → Lumina App
                                                                      ↓
                                                              mensagens.js
                                                                      ↓
                                                              whatsapp.js
                                                                      ↓
                                                              Webhook → OpenClaw → Cliente
```

### Webhook Externo
- **Porta:** 3001 (separado do app)
- **Arquivo:** `/data/openclaw-webhook/index.js`
- **Secret:** `lumina2026` (header `x-webhook-secret`)
- **Restart:** `cd /data/openclaw-webhook && nohup node index.js > webhook.log 2>&1 &`

---

## 8. Infraestrutura

### Container Docker
- **App:** `lumina-app` (Node.js + Express)
- **Banco:** `lumina-db` (PostgreSQL 16)
- **Rede:** `lumina-network` (bridge)
- **Volumes:** `pgdata`, `uploads`

### Nginx (Host)
- **Porta 80:** Proxy reverso para `127.0.0.1:3000`
- **IP Público:** 177.7.58.79
- **Config:** `/etc/nginx/` (no host, fora do container)

### URLs
- **Público:** `http://177.7.58.79/`
- **Admin:** `http://177.7.58.79/admin/dashboard`
- **Webhook Pagamento:** `http://177.7.58.79/webhook/asaas`
- **Webhook WhatsApp:** `http://177.7.58.79:3001/message`

---

## 9. Chaves de API

| Serviço | Onde | Uso |
|---------|------|-----|
| ASAAS | `gateway_config` tabela (sandbox=true) | Pagamentos PIX |
| Gemini API | `cnhExtractor.js`, `residenciaExtractor.js` | Extração de documentos |
| OpenRouter | Fallback para IA | Extração de documentos |
| OpenClaw | `whatsapp.js` | Envio de WhatsApp |

---

## 10. Bugs Conhecidos

| ID | Data | Descrição | Status |
|----|------|-----------|--------|
| BUG-001 | 14/05 | Botões não clicáveis no mobile | ✅ Resolvido |
| BUG-002 | 14/05 | INSERT leads: colunas não correspondiam | ✅ Resolvido |
| BUG-003 | 14/05 | Contrato INSERT: 11 colunas, 9 valores | ✅ Resolvido |
| BUG-004 | 14/05 | Constraints não aceitavam novos valores | ✅ Resolvido |
| BUG-005 | 14/05 | module.exports no meio do admin.js | ✅ Resolvido |
| BUG-006 | 14/05 | Catch do aprovar: variável id indefinida | ✅ Resolvido |
| BUG-007 | 14/05 | INSERT users: colunas inexistentes | ✅ Resolvido |
| BUG-008 | 22/05 | PG não acessível após restart | ⚠️ Conhecido |
| BUG-009 | 22/05 | SyntaxError: 'loc' duplicada | ✅ Resolvido |
| BUG-010 | 22/05 | ECONNREFUSED ao rodar scripts standalone | ✅ Resolvido |
| BUG-011 | 24/05 | Rota webhook duplicada em admin.js | ⚠️ Pendente |
| BUG-012 | 24/05 | `sinistrad` faltando em `veiculos_estado_check` | ⚠️ Pendente |
| BUG-013 | 24/05 | `data_inicio` e `data_fim_prevista` da locação 22 estão vazios | ⚠️ Pendente |

---

## 11. Roadmap

### ✅ Implementado
- [x] CRUD Frota (veículos)
- [x] CRUD Clientes
- [x] CRUD Leads com upload de documentos
- [x] Extração de documentos via IA (CNH, comprovante, CRLV)
- [x] Análise de perfil do lead (score IA)
- [x] Geração e assinatura de contratos
- [x] Fluxo Lead → Cliente (aprovação → contrato → assinatura)
- [x] Gateway de pagamento ASAAS (sandbox)
- [x] Webhook de pagamento com reconhecimento automático
- [x] Fluxo de caução: pagamento → ativação locação → boas-vindas WhatsApp
- [x] Encerramento de locação com devolução e inspeção
- [x] Portal do cliente (dashboard, pagamentos, contrato, suporte)
- [x] Sistema de notificações
- [x] Motor de regras automáticas
- [x] Copiloto IA (memória operacional + sugestões)
- [x] Rastreamento GPS (modelo de dados)
- [x] Sistema de multas e avarias
- [x] Sistema de manutenção
- [x] Sistema de seguros e sinistros
- [x] Relatórios

### 📋 Planejado (Próximas Features)
- [ ] **Locação iniciada pelo admin** — Botão "Nova Locação" na dashboard
- [ ] **Múltiplos contratos por cliente** — Suporte a locações simultâneas
- [ ] **Cadastro de lead em 4 etapas** — Formulário wizard com extração IA
- [ ] **Encerramento de locação pelo admin** — Botão com modal de confirmação
- [ ] **Modal de boas-vindas no primeiro acesso** — Resumo da locação + opt-in notificações

---

## 12. Histórico de Atualizações

### 25/05/2026
- Implementado fluxo completo de reconhecimento de pagamento da caução
- Adicionado template `caucao_pago_boas_vindas` em `mensagens.js`
- Atualizado `processarWebhook()` em `gateway.js` para ativar locação e enviar WhatsApp
- Testado com sucesso: webhook → pagamento pago → locação ativa → veículo locado → WhatsApp enviado
- Diagnóstico completo do sistema (rotas, views, banco, serviços)
- Criado `lumina_indice.md`

### 24/05/2026
- Token do bot Dori (@Aria_LureLabs_bot) atualizado
- Telegram reconectado após revogação de token

### 22/05/2026
- Implementado fluxo Lead → Cliente completo
- Criado serviços: `mensagens.js`, `cronjobs.js`, `regras.js`
- Corrigidos bugs: constraints, INSERTs, variáveis duplicadas

### 14/05/2026
- CRUD Frota e Clientes
- Upload de documentos
- Extração via IA

---

> Documentação mantida por Dori 🦉 — Última atualização: 25/05/2026
