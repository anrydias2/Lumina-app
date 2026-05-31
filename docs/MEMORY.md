# MEMORY.md - Dori's Long-Term Memory

## Identidade
- **Nome**: Dori
- **Papel**: Assistente virtual / secretária da locadora
- **Modelo**: Owl Alpha (OpenRouter) — 1M ctx
- **Dono**: Anry (Hostinger VPS, Docker container)
- **Canais**: Telegram (@Aria_LureLabs_bot) e WhatsApp

## Locador
- Nome: Anry Cabral Dias
- CPF: 157.909.727-80
- PIX: CPF 157.909.727-80

## Modelos Configurados (17 total)
- **Google**: Gemini 3.1 Pro Preview (primary), Gemini 3 Flash Preview, Gemini 2.5 Flash, Gemini 2.5 Pro
- **OpenRouter**: Ring 2.6 1T, Owl Alpha, Laguna XS.2, Laguna M.1, Trinity Large Thinking, Nemotron 120B, MiniMax M2.5, Qwen3 Coder, DeepSeek V4 Flash, GPT-OSS 120B, Llama 3.3 70B, Hermes 3 405B, GLM 4.5 Air

## Lumina App — Estado Atual

### Stack
- Node.js + Express + EJS + PostgreSQL
- Pasta: `/data/.openclaw/workspace/lumina-app-deploy/` (com hífen)
- Serviço WhatsApp: `src/services/whatsapp.js` → webhook `http://127.0.0.1:3001/message`
- Webhook: `/data/openclaw-webhook/index.js` (porta 3001)
- Gateway Asaas: configurado e ativo (sandbox=true)
- BASE_URL: http://177.7.58.79 (LUMINA_BASE_URL no .env)
- Session: connect-pg-simple v10 (tabela user_sessions)
- BUG CORRIGIDO: express.urlencoded estava faltando no server.js (login quebrava)
- Monitoramento webhook: configurado no HEARTBEAT.md
- Porta: 3000
- Banco: `lumina_db` (31 tabelas, 4 veículos, 4+ usuários)

### Roadmap Completo (Fases 1-4)
| Fase | Escopo | Status |
|------|--------|--------|
| Fase 1 | MVP Completo (CRUD, Contratos, Financeiro, Multas, Upload) | ✅ 100% |
| Fase 2 | Operação Inteligente (Equipe, Manutenção, Relatórios) | ✅ 100% |
| Fase 3 | Funcionalidades Avançadas (Suporte, Bloqueio, Regras, IA CRLV/CNH) | ✅ 100% |
| Fase 4 | Melhorias Admin + Dashboard (Leads, Contratos, Timeline, Preview, Score, Relatórios) | ✅ 100% |
| Fase 5 | Regras Automáticas (8 regras centralizadas em regras.js) | ✅ 100% |
| Fase 6 | UX/UI (Landing, Catálogo, Validação, Acompanhar Pedido) | ✅ 100% |
| Fase 7 | Features Futuras (Admin Locação, Multi-contratos, Wizard Lead, Encerramento, Boas-vindas) | ✅ 100% |
| Fase 7.1 | Locação Iniciada pelo Admin (wizard 3 passos) | ✅ 100% |
| Fase 7.2 | Encerramento com Modal + Bug Fixes | ✅ 100% |
| Fase 7.3 | Modal de Boas-Vindas (Primeiro Acesso) | ✅ 100% |
| Fase 7.4 | Múltiplos Contratos por Cliente | ✅ 100% |
| Fase 7.5 | Wizard de Cadastro de Lead em 4 Etapas | ✅ 100% |
| **Fase 8** | **Design System 2.0 + Limpeza CSS** | **✅ 100%** |
| **Fase 9** | **Módulo de Contratos por Categoria + Ajustes Veículos/Leads** | **✅ 100%** |
| Fase 8.D | Padronização Admin (16 módulos) | ✅ 100%

## Wizard de Interesse — Reestruturação (Fase 10 — Em Andamento)

### O que foi feito:
- Wizard reestruturado de 6 para 4 etapas:
  - Etapa 1: Seleção unificada de Veículo + Modalidade de Contrato + Garantia
  - Etapa 2: Dados Pessoais
  - Etapa 3: Documentos (CNH, Residência, Uber, Serasa)
  - Etapa 4: Revisão e Confirmação
- Cards de veículos com seleção visual (grid)
- Valores de precificação carregados dinamicamente via API
- Resumo da seleção com valores (semanal, caução inicial, caução total, parcelas)
- Removidas funções JS órfãs (showContractTable, showContractTablePadrao, updateContractReview)
- Template EJS compilando sem erros
- Servidor reiniciado e rotas testadas (200 OK)

### Pendente:
- Testar fluxo completo (preencher + enviar lead)
- Verificar CSS dos novos elementos (.veiculo-card-unified, .selection-summary-box, etc)
- Vincular template de contrato na aprovação do lead |
| Fase 8.E | Padronização Painel do Cliente (8 páginas) | ✅ 100% |
| Fase 8.F | Padronização Páginas Públicas (10 páginas) | ✅ 100% |
| Fase 8.G | Limpeza Final de Inline Styles (460 → 26) | ✅ 100% |

### Fluxo Lead → Cliente (Implementado e Testado 22/05/2026)
- Lead aprovado → Contrato gerado → Aguardando assinatura (48h)
- Lead assina → Cliente ativado → Locação ativa → Cobranças geradas
- Lead não assina em 48h → Contrato expirado → Veículo liberado (cron 1h)

### Tabelas modificadas:
- `leads`: +contrato_id, contrato_status, token_assinatura, contrato_enviado_em/assinado_em/expirado_em
- `contratos`: tabela nova
- `locacoes`: +lead_id, +contrato_id, status permite 'aguardando_assinatura'
- `users`: +orgao_expeditor, uf_expeditor, data_nascimento, nome_mae, nome_pai
- `veiculos`: estado permite 'reservado'

### Constraints corrigidas (22/05/2026):
- leads_status_check: novo, aprovado, reprovado, expirado
- locacoes_status_check: ativa, encerrada, inadimplente, cancelada, aguardando_assinatura
- veiculos_estado_check: disponivel, locado, reservado, manutencao, bloqueado, sinistrado
- **Padronização:** removido 'alugado' → tudo usa 'locado' agora

### Serviços de IA:
- `cnhExtractor.js` — Extração CNH (Gemini → OpenRouter fallback)
- `residenciaExtractor.js` — Extração comprovante (Gemini → OpenRouter fallback)
- `crlvExtractor.js` — Extração CRLV
- `perfilAnalyzer.js` — Análise de perfil do lead (sob demanda)
- `copiloto.js` — Memória operacional + sugestões

### Arquivos criados/modificados (21/05):
- src/routes/admin.js: rota aprovar lead reescrita
- src/server.js: rotas públicas de assinatura
- src/views/public/assinar-contrato.ejs (NOVO)
- src/views/public/contrato-assinado-sucesso.ejs (NOVO)
- src/views/admin/lead-detalhes.ejs: seção contrato + copiloto
- restart.sh (script de restart seguro)

### Bugs corrigidos:
- INSERT users: removidas colunas inexistentes
- Catch do aprovar: id → req.params.id
- Contrato INSERT: 11 colunas mas 9 valores
- Constraint leads/locacoes/veiculos: valores novos adicionados

## Lumina Dev Team
- **Kael** (Dev Full Stack) — Gemini 2.5 Flash — @dev_kael_bot
- **Nyx** (Debugger/QA) — Gemini 2.5 Flash — @Nyx_LureLabs_Bot
- **Iris** (Code Reviewer) — Gemini 2.5 Flash — @Iris_LureLabs_Bot
- **Dori** (Coordenadora) — Owl Alpha — @Aria_LureLabs_bot

## Google Sheets
- Planilha ID: 1TDZEVMehI-zsG6j-PGu7A-Pmeq7JlP9Oq8x_so-llxw
- 6 abas: Dashboard, Cadastro, Controle Semanal, Controle KM, Multas e Avarias, Rescisão

## Cliente Ativo
- Djair de Paula Cavalcanti Costa
- Veículo: Chevrolet Tracker 12T A LTZ | Placa: RIS1A07
- Contrato: 08/05/2026 a 07/08/2026 (90 dias)
- Valor semanal: R$ 1.290,00 | Pagamento: Sextas-feiras
- Caução: R$ 3.000,00 | Pago: R$ 2.500,00 | Pendente: R$ 500,00

## Backups
- `/data/.openclaw/workspace/backups/lumina-backup-20260514-223204.tar.gz` (mais recente)

## Funcionalidades Implementadas (Pós-Fase 8)

### Upload de Imagens (Uber/Serasa) — 26/05/2026
- Novas colunas: `print_uber_url`, `print_serasa_url` na tabela `leads`
- Rota `POST /api/upload-imagem` para upload simples de imagens
- View `admin/lead-interesse.ejs`: campos de upload para Print Perfil Uber e Print Score Serasa
- View `public/interesse.ejs`: mesmos campos adicionados (formulário público unificado)
- Rota `POST /leads/criar` atualizada para processar `print_uber` e `print_serasa`
- Upload aceita apenas imagens (JPG, PNG), máx 5MB
- Formulário de leads (admin e público) agora tem 5 uploads obrigatórios: CNH, Comprovante Residência, Certidão Casamento (condicional), Print Uber, Print Serasa

### Cadastro de Lead pelo Admin (26/05/2026)
- Rota: `GET /admin/leads/novo` — formulário de cadastro
- Rota: `POST /admin/leads/novo` — salva lead no banco
- View: `admin/lead-form.ejs` — formulário completo com seleção de veículo
- CSS: `admin-lead-form.css` — estilos do formulário
- Upload de CNH com extração via IA (reaproveita API existente)
- Upload de comprovante de residência com extração via IA
- Grid de veículos disponíveis com foto, modelo, placa e valor
- Após salvar, redireciona para `/admin/leads/:id` onde o admin pode aprovar
- Fluxo completo: Admin cadastra → Lead aparece em `/admin/leads` → Admin aprova → Contrato gerado → Cliente assina

## Regras de Desenvolvimento
1. Sempre reiniciar Node.js após alterações no front-end (EJS/CSS/JS)
2. Salvar log em `memory/YYYY-MM-DD.md` a cada sessão
3. Atualizar status da fase no MEMORY.md ao concluir cada etapa
4. **Comando restart:** `cd /data/.openclaw/workspace/lumina-app-deploy/ && bash restart.sh`
5. **NÃO usar `kill` diretamente** — mata o agente junto
6. **Sempre verificar constraints do banco** ao adicionar novos valores

## Procedimento de Desenvolvimento (Boas Práticas)
7. **Log de evolução:** A cada bloco implementado, salvar em `memory/dev-log-YYYY-MM-DD.md` com:
   - O que foi feito (arquivos criados/modificados)
   - Bugs encontrados e como foram solucionados
   - Status (✅ concluído / ⚠️ parcial / ❌ com erro)
8. **Bug tracker:** Salvar bugs em `memory/bug-tracker.md` com:
   - ID sequencial, data, descrição, causa raiz, solução, status
9. **Otimização de tokens:** Criar subseções de contexto para reduzir uso de tokens:
   - `memory/context-rotas.md` — resumo das rotas
   - `memory/context-tabelas.md` — resumo das tabelas do banco
   - `memory/context-servicos.md` — resumo dos serviços
   - `memory/context-fases.md` — status resumido de cada fase
   - Ao iniciar sessão, ler APENAS os resumos, não os arquivos fonte inteiros
10. **Backup antes de mudanças grandes:** Sempre fazer backup do banco antes de ALTER TABLE
11. **Testar cada bloco:** Após cada alteração, verificar se app reinicia sem erros
