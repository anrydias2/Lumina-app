# MAPA — Lumina Mobilidade

> **Última atualização:** 21/05/2026 20:51 EDT
> **Versão do App:** Fase 1-3 ✅ | Fase 4 ⏳
> **App rodando na porta:** 3000
> **Banco:** PostgreSQL — `lumina_db` (33 tabelas)

---

## 1. VISÃO GERAL

**Lumina Mobilidade** é uma plataforma de locação de veículos elétricos BYD para motoristas de aplicativo no Rio de Janeiro. O sistema foi desenvolvido pela empresa **ZOO** com assistente virtual **Dori**.

### Stack Tecnológico
- **Backend:** Node.js + Express
- **Frontend:** EJS (templates server-side) + CSS v8
- **Banco:** PostgreSQL (Linux host 172.16.1.3)
- **Autenticação:** Express-session + bcrypt
- **Upload:** Multer
- **IA:** Gemini (primary) → OpenRouter (fallback)
- **Gateway de Pagamento:** Asaas, Mercado Pago, Banco Inter (configurável)

### Estrutura de Pastas
```
/data/.openclaw/workspace/lumina-app-deploy/
├── src/
│   ├── server.js           # Entry point + rotas públicas
│   ├── routes/
│   │   ├── admin.js        # Rotas administrativas (~1750 linhas)
│   │   ├── auth.js         # Login/Logout
│   │   ├── api.js          # API de extração IA + análise
│   │   └── cliente.js      # Dashboard do cliente
│   ├── views/
│   │   ├── admin/          # 21 views do painel admin
│   │   ├── cliente/        # Dashboard do cliente
│   │   ├── public/         # 8 views públicas (landing, catálogo, etc)
│   │   ├── partials/       # Layouts reutilizáveis (5 arquivos)
│   │   ├── error.ejs       # Página de erro
│   │   └── login.ejs       # Página de login
│   └── services/
│       ├── cnhExtractor.js     # Extração CNH (Gemini → OpenRouter)
│       ├── residenciaExtractor.js  # Extração comprovante
│       ├── crlvExtractor.js    # Extração CRLV
│       ├── perfilAnalyzer.js   # Análise de perfil do lead
│       ├── copiloto.js         # IA assistente (memória + sugestões)
│       ├── gateway.js          # Gateway de pagamento (Asaas, MP, Inter)
│       ├── notificacoes.js     # Sistema de notificações
│       └── rastreamento.js     # Rastreador + geolocalização
├── public/
│   ├── css/style.css       # CSS v8 (global)
│   └── img/                # Imagens estáticas
├── memory/                 # Logs de operação diários
├── MEMORY.md               # Memória de longo prazo (Dori)
└── MAPA.md                 # Este documento
```

---

## 2. BANCO DE DADOS

### 2.1 Tabelas (33 total)

#### NÚCLEO DO NEGÓCIO
| Tabela | Colunas | Descrição |
|--------|---------|-----------|
| `veiculos` | 39 | Frota de veículos BYD |
| `users` | 27 | Usuários (admin + clientes) |
| `locacoes` | 17 | Contratos de locação ativos |
| `pagamentos` | 19 | Cobranças semanais |
| `leads` | 51 | Interessados/fila de espera |
| `contratos` | 14 | Contratos gerados |
| `contrato_modelos` | 6 | Templates de contrato HTML |
| `cobrancas` | 16 | Cobranças via gateway (PIX/boleto) |

#### MANUTENÇÃO E OPERAÇÕES
| Tabela | Colunas | Descrição |
|--------|---------|-----------|
| `manutencao_planos` | 12 | Planos de manutenção preventiva |
| `manutencao_historico` | 11 | Histórico de manutenções realizadas |
| `multas` | 11 | Multas e infrações |
| `sinistros` | 21 | Sinistros (colisão, roubo, etc.) |
| `sinistro_documentos` | 9 | Documentos anexos a sinistros |
| `seguros` | 15 | Apólices de seguro |

#### RASTREAMENTO VEICULAR
| Tabela | Colunas | Descrição |
|--------|---------|-----------|
| `rastreadores` | 11 | Dispositivos rastreadores (IMEI) |
| `localizacoes` | 13 | Posições GPS registradas |
| `cercas_virtuais` | 8 | Geofences configuradas |
| `alertas_rastreamento` | 9 | Alertas de rastreamento |

#### SISTEMA E AUXILIARES
| Tabela | Colunas | Descrição |
|--------|---------|-----------|
| `chamados` | 13 | Chamados de suporte |
| `roles` | 5 | Papéis de usuário |
| `user_roles` | 4 | Associação usuário-papel |
| `user_sessions` | 3 | Sessões ativas |
| `action_logs` | 8 | Log de ações administrativas |
| `eventos` | 8 | Eventos do sistema |
| `notificacoes` | 13 | Notificações (WhatsApp, Telegram, email) |
| `regras` | 9 | Regras de automação |
| `bloqueio_logs` | 7 | Log de bloqueios/desbloqueios |
| `depoimentos` | 11 | Depoimentos de clientes |
| `veiculo_fotos` | 9 | Fotos dos veículos |
| `uploads` | 9 | Uploads genéricos |
| `copiloto_sugestoes` | 9 | Sugestões da IA |
| `memoria_operacional` | 10 | Memória da IA |
| `gateway_config` | 10 | Configuração dos gateways |

### 2.2 Dados Atuais (21/05/2026)

| Tabela | Total |
|--------|-------|
| users | 6 (1 admin, 5 clientes) |
| veiculos | 4 |
| leads | 4 |
| contratos | 3 |
| locacoes | 3 |
| pagamentos | 2 |
| multas | 0 |

### 2.3 Status/Constraints Padronizados

**veiculos.estado** (padronizado em 22/05):
```sql
CHECK (estado IN ('disponivel', 'locado', 'reservado', 'manutencao', 'bloqueado'))
```
> ⚠️ `alugado` foi removido. Tudo usa `locado`.

**leads.status**:
```
novo, aprovado, reprovado, expirado
```

**leads.contrato_status**:
```
pendente, aguardando_assinatura, assinado, expirado
```

**locacoes.status**:
```
ativa, encerrada, inadimplente, cancelada, aguardando_assinatura
```

**pagamentos.status**:
```
pendente, pago, atrasado, parcial
```

**contratos.status**:
```
aguardando_assinatura, assinado, expirado, cancelado
```

---

## 3. ROTAS DO SISTEMA

### 3.1 Rotas Públicas (server.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/` | Landing page (index) |
| GET | `/catalogo` | Catálogo de veículos com filtros |
| GET | `/veiculo/:id` | Detalhes de um veículo |
| GET | `/sobre` | Página sobre a empresa |
| GET | `/contato` | Formulário de contato |
| GET | `/interesse` | Formulário de interesse/fila de espera |
| POST | `/leads/criar` | Cria novo lead + upload documentos (CNH, residência) |
| POST | `/contato` | Envia mensagem de contato |
| GET | `/contrato/assinar/:token` | Página de assinatura do contrato |
| POST | `/contrato/assinar/:token` | Assina contrato (ativa cliente + gera cobranças) |
| POST | `/webhook/:gateway` | Webhook de pagamento |

### 3.2 Rotas de Autenticação (auth.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/login` | Página de login |
| POST | `/login` | Processa login |
| GET | `/logout` | Efetua logout |

### 3.3 API (api.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/analisar-cnh` | Extrai dados da CNH (IA) |
| POST | `/api/analisar-residencia` | Extrai dados do comprovante (IA) |
| POST | `/api/analisar-documento` | Extrai dados de documento genérico (IA) |
| POST | `/api/analisar-perfil/:leadId` | Análise de perfil do lead + score |

### 3.4 Rotas Administrativas (admin.js)

#### Dashboard e Leads
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/admin/dashboard` | Dashboard principal com cards |
| GET | `/admin/leads` | Lista de leads |
| GET | `/admin/leads/:id` | Detalhes do lead |
| POST | `/admin/leads/:id/aprovar` | Aprova lead → cria contrato + locação + cliente |
| POST | `/admin/leads/:id/reprovar` | Reprova lead |

#### Veículos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/admin/veiculos` | Lista de veículos |
| GET | `/admin/veiculos/novo` | Formulário de cadastro |
| POST | `/admin/veiculos/novo` | Cria veículo |
| GET | `/admin/veiculos/:id/editar` | Formulário de edição |
| POST | `/admin/veiculos/:id/editar` | Atualiza veículo |
| POST | `/admin/veiculos/:id/bloquear` | Bloqueia veículo |
| POST | `/admin/veiculos/:id/desbloquear` | Desbloqueia veículo |
| POST | `/admin/veiculos/:id/excluir` | Exclui veículo |
| POST | `/admin/veiculos/:id/fotos` | Upload de fotos |
| POST | `/admin/veiculos/:id/fotos/principal` | Define foto principal |
| POST | `/admin/veiculos/:id/fotos/:fotoId/excluir` | Exclui foto |
| POST | `/admin/veiculos/extrair-crlv` | Extração CRLV (IA) |

#### Clientes
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/admin/clientes` | Lista de clientes |
| GET | `/admin/clientes/novo` | Formulário de cadastro |
| POST | `/admin/clientes/novo` | Cria cliente |
| GET | `/admin/clientes/:id/editar` | Formulário de edição |
| POST | `/admin/clientes/:id/editar` | Atualiza cliente |
| POST | `/admin/clientes/:id/excluir` | Exclui cliente |
| POST | `/admin/clientes/extrair-cnh` | Extração CNH (IA) |

#### Contratos e Modelos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/admin/contratos` | Lista de contratos/locações |
| GET | `/admin/contratos/novo` | Formulário novo contrato |
| POST | `/admin/contratos/novo` | Cria contrato |
| GET | `/admin/contratos/:id/editar` | Editar contrato |
| POST | `/admin/contratos/:id/editar` | Atualiza contrato |
| POST | `/admin/contratos/:id/encerrar` | Encerra contrato |
| POST | `/admin/contratos/:id/renovar` | Renova contrato |
| GET | `/admin/contratos/modelos` | Lista modelos de contrato |
| GET | `/admin/contratos/modelos/novo` | Formulário novo modelo |
| POST | `/admin/contratos/modelos/novo` | Cria modelo |
| GET | `/admin/contratos/modelos/:id/editar` | Editar modelo |
| POST | `/admin/contratos/modelos/:id/editar` | Atualiza modelo |
| GET | `/admin/contratos/modelos/:id/padrao` | Define como padrão |
| GET | `/admin/contratos/modelos/:id/excluir` | Exclui modelo |
| GET | `/admin/contratos/modelos/:id/previsualizar` | Pré-visualiza modelo |

#### Financeiro
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/admin/financeiro` | Painel financeiro |
| GET | `/admin/financeiro/cobrancas` | Lista de cobranças PIX |
| POST | `/admin/financeiro/pagamentos/:id/pagar` | Marca como pago |
| POST | `/admin/financeiro/pagamentos/:id/parcial` | Pagamento parcial |
| POST | `/admin/financeiro/atrasados` | Lista atrasados |

#### Outros Módulos
| Rota | Descrição |
|------|-----------|
| `/admin/bloqueios` | Log de bloqueios |
| `/admin/manutencao` | Manutenção preventiva |
| `/admin/manutencao/nova` | Nova manutenção |
| `/admin/manutencao/:id/concluir` | Concluir manutenção |
| `/admin/manutencao/historico` | Histórico |
| `/admin/multas` | Multas e infrações |
| `/admin/multas/nova` | Nova multa |
| `/admin/relatorios` | Relatórios |
| `/admin/relatorios/exportar` | Exportar CSV |
| `/admin/equipe` | Equipe |
| `/admin/suporte` | Chamados de suporte |
| `/admin/seguros` | Seguros |
| `/admin/sinistros` | Sinistros |
| `/admin/copiloto` | Copiloto IA |
| `/admin/rastreio` | Rastreamento GPS |
| `/admin/gateway` | Gateway de pagamento |
| `/admin/notificacoes` | Notificações |
| `/admin/eventos` | Eventos |
| `/admin/regras` | Regras de automação |

### 3.5 Rotas do Cliente (cliente.js)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/cliente/dashboard` | Dashboard do cliente logado |

---

## 4. SERVIÇOS

### 4.1 Extração de Documentos (IA)

Todos seguem o mesmo padrão: **Gemini (primary) → OpenRouter (fallback)**

| Serviço | Extrai | Campos |
|---------|--------|--------|
| `cnhExtractor.js` | CNH-e (PDF/imagem) | nome, CPF, RG, órgão expedidor, UF, nascimento, mãe, pai, categoria, 1ª habilitação, emissão, registro, validade (13 campos) |
| `residenciaExtractor.js` | Comprovante de residência | logradouro, número, complemento, bairro, cidade, estado, CEP, endereço completo (12 campos) |
| `crlvExtractor.js` | CRLV | placa, chassi, RENAVAM, marca, modelo, ano, cor, combustível, categoria (10 campos) |
| `perfilAnalyzer.js` | Perfil do lead (score) | Consulta RF + cruza dados CNH → score 0-100 + recomendação (aprovar/atenção/reprovar) |

### 4.2 Copiloto IA (`copiloto.js`)

- **Memória Operacional**: Registra decisões, contexto e eventos
- **Sugestões**: Alertas, automações e relatórios gerados pela IA
- **Análise de Perfil**: Score de leads + recomendações
- **Tabelas**: `memoria_operacional`, `copiloto_sugestoes`

### 4.3 Gateway de Pagamento (`gateway.js`)

Suporte a:
- **Asaas** (PIX, boleto, cartão)
- **Mercado Pago**
- **Banco Inter**

Funcionalidades: criar cobrança, consultar status, gerar QR Code PIX.

### 4.4 Notificações (`notificas.js`)

Canais: WhatsApp, Telegram, Email, Sistema

Templates: pagamento pendente/atrasado, vencimento CNH/licenciamento, manutenção próxima, novo contrato, bloqueio/desbloqueio.

---

## 5. FLUXO LEAD → CLIENTE

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         FLUXO COMPLETO DO LEAD                             │
└─────────────────────────────────────────────────────────────────────────────┘

1. CLIENTE ACESSA /interesse
   │
   ├── Preenche: nome, email, telefone, veículo de interesse
   ├── Envia: CNH (PDF) + Comprovante de residência
   │   │
   │   ├── IA extrai dados da CNH (cnhExtractor.js)
   │   │   └── 13 campos → salvos na tabela leads.*
   │   │
   │   └── IA extrai dados do comprovante (residenciaExtractor.js)
   │       └── 12 campos → salvos na tabela leads.*
   │
   └── Lead criado com status = 'novo'

2. ADMIN VISUALIZA O LEAD
   │
   ├── GET /admin/leads → Lista de leads
   ├── GET /admin/leads/:id → Detalhes do lead
   │   ├── Vê dados extraídos da CNH e comprovante
   │   ├── Opcional: Executa análise de perfil (perfilAnalyzer.js)
   │   │   └── Score 0-100 + recomendação
   │   └── Decide: aprovar ou reprovar

3. ADMIN APROVA O LEAD
   │
   ├── POST /admin/leads/:id/aprovar
   │   ├── Verifica se veículo está disponível
   │   ├── Busca ou cria cliente na tabela users
   │   ├── Cria locação (locacoes) com status 'aguardando_assinatura'
   │   ├── Gera contrato (contratos) com token de assinatura
   │   ├── Atualiza veículo para 'reservado'
   │   ├── Atualiza lead: status='aprovado', contrato_status='aguardando_assinatura'
   │   └── (Opcional) Admin aciona análise de perfil
   │
   └── Lead.status = 'aprovado'
       contrato_status = 'aguardando_assinatura'
       veiculo.estado = 'reservado'

4. CLIENTE ASSINA O CONTRATO
   │
   ├── Acessa /contrato/assinar/:token
   │   ├── Revisa dados: locatário, veículo, período, valores
   │   ├── Marca "Li e aceito os termos"
   │   └── POST /contrato/assinar/:token
   │       ├── Ativa cliente (users.ativo = true)
   │       ├── Ativa locação (locacoes.status = 'ativa')
   │       ├── Atualiza veículo para 'locado'
   │       ├── Atualiza contrato para 'assinado'
   │       ├── Gera cobranças:
   │       │   ├── Pagamento semana_numero=0 (caução)
   │       │   └── Pagamento semana_numero=1 (1ª semana)
   │       └── Atualiza lead: contrato_status='assinado'
   │
   └── CLIENTE ATIVO!
       locacao.status = 'ativa'
       veiculo.estado = 'locado'
       pagamentos gerados

5. [ALTERNATIVA] CONTRATO EXPIRA (48h)
   │
   ├── Lead não assina em 48h
   ├── Contrato expira: status = 'expirado'
   ├── Veículo é liberado: 'reservado' → 'disponivel'
   └── Lead: contrato_status = 'expirado'
```

---

## 6. BUGS CORRIGIDOS (Histórico)

### 5.1 — Extração IA de Documentos
- **Problema:** Fluxo de leads não extraía informações internas dos PDFs
- **Correção:** Criados `residenciaExtractor.js` e `cnhExtractor.js` com fallback Gemini → OpenRouter

### 5.2 — Colunas do INSERT incompatíveis
- **Problema:** `column "cnh_extraida_rg" of relation "leads" does not exist`
- **Correção:** Mapeamento correto das colunas (cnh_extraida_rg → rg, etc.)

### 5.3 — Uploads simultâneos → Rate Limit
- **Problema:** Múltiplos uploads causavam 429 na API de IA
- **Correção:** Processamento sequencial com estados visuais claros

### 5.4 — Constraint de status do veículo
- **Problema:** `'alugado'` e `'locado'` coexistiam como valores separados
- **Correção:** Padronização para `'locado'` apenas
- **Correção:** Removido 'reserva' (dashboard) → 'reservado' (constraint)

### 5.5 — Veículos não apareciam nos cards do Dashboard
- **Problema:** Dashboard buscava `estado = 'reserva'` mas o banco usava `reservado`
- **Correção:** Dashboard atualizado para usar `reservado`

### 5.6 — INSERT pagamentos NOT NULL violation
- **Problema:** Coluna `data_inicio_semana` era NOT NULL mas o INSERT da caução não a incluía
- **Correção:** Adicionado `CURRENT_DATE` para `data_inicio_semana` e `data_fim_semana` no INSERT da caução

### 5.7 — EJS `req is not defined`
- **Problema:** `<%= req.get('host') %>` na view EJS
- **Correção:** Passado `host` na renderização da view

### 5.8 — Contrato INSERT com valores errados
- **Problema:** 11 colunas mas 9 valores
- **Correção:** Ajustado número de placeholders

### 5.9 — Landing page: botões e selects invisíveis
- **Problema:** `overflow: hidden` no header e selects não clicáveis
- **Correção:** Removido overflow, simplificado layout, adicionado z-index

---

## 7. ROADMAP

### ✅ Fase 1 — MVP Completo (100%)
- CRUD Veículos, Clientes, Contratos
- Locações e Pagamentos semanais
- Upload de documentos
- Login/Autenticação

### ✅ Fase 2 — Operação Inteligente (100%)
- Equipe (gestão de funcionários)
- Manutenção preventiva
- Relatórios financeiros
- Multas e avarias

### ✅ Fase 3 — Funcionalidades Avançadas (100%)
- Suporte (chamados)
- Bloqueio/Desbloqueio de veículos
- Regras de automação
- IA: Extração CNH, CRLV, Comprovante

### ⏳ Fase 4 — Notificações e Expansão (Em andamento)
- PWA (App mobile do cliente)
- Gateway de pagamento (cobrança PIX)
- Sinistros (análise + documentos)
- Copiloto IA (memória + sugestões)
- Notificações automáticas
- Rastreamento veicular

### 🔲 Futuro
- Integração com apps (Uber, 99)
- Sistema de indicação
- Dashboard financeiro avançado
- API pública

---

## 8. INFRAESTRUTURA

### Servidor
- **Host:** Hostinger VPS (Docker container)
- **OS:** Linux 6.8.0-111-generic (x64)
- **Node:** v24.15.0
- **Porta:** 3000

### Banco de Dados
- **Host:** 172.16.1.3
- **Porta:** 5432
- **Nome:** `lumina_db`
- **Usuário:** `meu_usuario`

### Agentes (Telegram)
| Agente | Papel | Chat ID |
|--------|-------|---------|
| Dori | Coordenadora / Secretária | @Aria_LureLabs_bot |
| Kael | Dev Full Stack | @dev_kael_bot |
| Nyx | Debugger/QA | @Nyx_LureLabs_Bot |
| Iris | Code Reviewer | @Iris_LureLabs_Bot |

### Chaves de API
- `GEMINI_API_KEY` — Google Gemini (extração de documentos)
- `OPENROUTER_API_KEY` — OpenRouter (fallback IA)
- Credenciais de gateway: `gateway_config` (sandbox por padrão)

---

## 9. REGRA DE OURO PARA DESENVOLVIMENTO

1. **Sempre verificar constraints do banco** antes de novos valores de status
2. **Sempre reiniciar Node.js** após alterações no front-end (EJS/CSS)
3. **NÃO usar `kill` diretamente** — usar `bash restart.sh`
4. **Salvar log em `memory/YYYY-MM-DD.md`** a cada sessão
5. **Atualizar MEMORY.md** ao concluir cada fase
6. **Processar documentos sequencialmente** (evitar rate limit IA)
7. **Gemini primary, OpenRouter fallback** em todos os serviços de IA

---

*Documento mantido por Dori 🦉 — Assistente Virtual da Lumina Mobilidade*
