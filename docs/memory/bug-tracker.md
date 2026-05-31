# Bug Tracker — Lumina App

> Registro de bugs encontrados e soluções aplicadas.

## Formato
| ID | Data | Descrição | Causa Raiz | Solução | Status |
|----|------|-----------|------------|---------|--------|

## Bugs Resolvidos

| ID | Data | Descrição | Causa Raiz | Solução | Status |
|----|------|-----------|------------|---------|--------|
| BUG-001 | 14/05/2026 | Botões não clicáveis no mobile | `.sidebar-overlay` com `display: block` permanente no mobile | Alterado para `display: none` + `.sidebar-overlay.active` | ✅ Resolvido |
| BUG-002 | 14/05/2026 | INSERT leads: colunas não correspondiam ao banco | Nomes `cnh_extraida_rg` vs `rg`, etc. | Corrigidos nomes no INSERT + adicionado placeholder $29 | ✅ Resolvido |
| BUG-003 | 14/05/2026 | Contrato INSERT: 11 colunas mas 9 valores | Placeholders faltando | Corrigido para 11 valores | ✅ Resolvido |
| BUG-004 | 14/05/2026 | Constraints não aceitavam novos valores | leads_status_check, locacoes_status_check, veiculos_estado_check | ALTER TABLE para adicionar novos valores | ✅ Resolvido |
| BUG-005 | 14/05/2026 | `module.exports` no meio do admin.js | Código no local errado | Movido para o final do arquivo | ✅ Resolvido |
| BUG-006 | 14/05/2026 | Catch do aprovar: `id` → `req.params.id` | Variável `id` não definida no catch | Alterado para `req.params.id` | ✅ Resolvido |
| BUG-007 | 14/05/2026 | INSERT users: colunas inexistentes | Tentava inserir colunas que não existiam | Removidas colunas inexistentes | ✅ Resolvido |
| BUG-009 | 22/05/2026 | `SyntaxError: Identifier 'loc' has already been declared` | Variável `loc` duplicada na rota de assinatura | Renomeado para `locD` | ✅ Resolvido |
| BUG-010 | 22/05/2026 | `connect ECONNREFUSED 127.0.0.1:5432` ao rodar scripts standalone | `db.js` não carregava `dotenv` | Adicionado `require('dotenv').config()` no topo do `db.js` | ✅ Resolvido |

## Bugs Ativos

| ID | Data | Descrição | Causa Raiz | Solução | Status |
|----|------|-----------|------------|---------|--------|
| BUG-008 | 22/05/2026 | PostgreSQL não acessível após restart do container | Rede Docker interna não sobe; DNS `openclaw-postgres` não resolve | Aguardar ~30s após restart antes de executar scripts | ⚠️ Conhecido |
| BUG-011 | 25/05/2026 | Rota webhook duplicada em admin.js:2203 | Cópia duplicada da rota global | Remover a rota de admin.js (manter só a de server.js) | 🔴 Pendente |
| BUG-012 | 25/05/2026 | `sinistrado` faltando em `veiculos_estado_check` | Constraint não inclui valor 'sinistrado' | ALTER TABLE para recriar constraint | 🔴 Pendente |
| BUG-013 | 25/05/2026 | `data_inicio`/`data_fim_prevista` NULL na locação 22 | INSERT não preencheu as datas | UPDATE manual ou corrigir lógica de criação | 🔴 Pendente |

## Pontos de Atenção — Fase 7 (Implementados com ressalvas)

| ID | Data | Descrição | Observação | Status |
|----|------|-----------|------------|--------|
| F7-A01 | 25/05/2026 | Extração CNH server-side não implementada | Os dados extraídos via IA no wizard de leads são enviados via JS (hidden fields). Se o JS falhar, os dados da CNH não são salvos. Recomendado: implementar processamento server-side no POST /leads/criar como fallback. | ⚠️ Conhecido |
| F7-A02 | 25/05/2026 | Template lead_cadastro_completo duplica mensagem | O POST /leads/criar já enviava lead_criado_cliente (agora alterado para lead_cadastro_completo). Verificar se não há duplicação com alguma outra chamada de enviarMensagem no fluxo. | ⚠️ Verificar |
| F7-A03 | 25/05/2026 | Modal boas-vindas: primeiro_acesso_em só é checado no dashboard | Se o cliente acessar diretamente /cliente/pagamentos sem passar pelo dashboard, o modal não aparece. Comportamento esperado (floco), mas registrar. | ⚠️ Conhecido |
| F7-A04 | 25/05/2026 | Múltiplas locações: pendentes na sidebar conta só da locação ativa | O contador de pendentes na sidebar só reflete a locação atualmente selecionada, não o total de todas. | ⚠️ Conhecido |
| F7-A05 | 25/05/2026 | Encerramento: veículo vai para 'disponivel' | Alterado de 'manutencao' para 'disponivel'. Isso pode ser discutido: após encerramento, o veículo passa por inspeção. Decisão: disponibilizar imediatamente para nova locação (admin pode depois mover para manutencao se necessário). | ⚠️ Decisão registrada |
| F7-A06 | 25/05/2026 | Session cookie não configurado com domain/secure | Para produção com HTTPS, configurar cookie.secure=true e domain adequado. | ⚠️ Pendente prod |
| BUG-016 | 25/05/2026 | `caucao_pago` não é atualizado ao receber pagamento | Webhook e pagamento manual não atualizavam `locacoes.caucao_pago` quando semana_numero=0 | Corrigido gateway.js (webhook) e admin.js (pagamento manual). Dado da locação 22 corrigido manualmente. | ✅ Resolvido |
| F7-A07 | 25/05/2026 | Asaas em sandbox | Gateway Asaas configurado com sandbox=true. Migrar para produção quando estiver estável. | ⚠️ Pendente prod |

## Procedimento: Após restart do container
1. Aguardar 30 segundos para a rede Docker estabilizar
2. Testar conexão: `cd /data/.openclaw/workspace/lumina-app-deploy && node -e "const {pool}=require('./src/models/db'); pool.query('SELECT 1').then(r=>console.log('OK')).catch(e=>console.log('ERRO:',e.message));"`
3. Se ainda falhar, o banco pode precisar de restart separado
4. Só depois de confirmar PG OK, executar scripts de ALTER TABLE / INSERT

## Design System 2.0 — Fase 8 (26/05/2026)

### Resumo
Reestruturação completa do CSS do projeto: 460 → 26 inline styles (94,3% de redução). 9 arquivos CSS criados/atualizados com ~150 classes utilitárias.

### CSS Architecture Final
| Arquivo | Escopo |
|---------|--------|
| `admin-pages.css` | Utilitários admin (150+ classes) |
| `admin-vehicles.css` | Frota/veículos |
| `admin-contratos.css` | Contratos |
| `admin-clientes.css` | Clientes |
| `admin-lead-detalhes.css` | Lead detalhes |
| `admin-financeiro.css` | Financeiro/cobranças |
| `cliente-pages.css` | Painel do cliente |
| `public-pages.css` | Páginas públicas |
| `landing.css` | Landing page |

### Bugs encontrados durante Fase 8
| ID | Data | Descrição | Causa Raiz | Solução | Status |
|----|------|-----------|------------|---------|--------|
| BUG-017 | 26/05/2026 | `ERR_TOO_MANY_REDIRECTS` no login com role `funcionario` | `funcionario` não era redirecionado para `/admin/dashboard` | Corrigido auth.js, admin.js, cliente.js | ✅ Resolvido |

### Pontos de Atenção Pós-Fase 8

| ID | Data | Descrição | Observação | Status |
|----|------|-----------|------------|--------|
| F8-A01 | 26/05/2026 | 26 inline styles restantes são todos legítimos | JS dinâmico (botões html, innerHTML), server-side dinâmico (cores, barras de progresso). Não vale forçar para CSS estático. | ✅ Aceito |
| F8-A02 | 26/05/2026 | Upload component mantém `<style>` block inline | Partial reutilizável em múltiplas páginas. Mover para CSS externo seria uma refatoração maior. Aceitável por enquanto. | ⚠️ Conhecido |
| F8-A03 | 26/05/2026 | Modal boas-vindas mantém server-side inline style | `style="width:<%= pctCaucao %>%".` Barra de progresso dinâmica. Aceitável. | ⚠️ Conhecido |
| F8-A04 | 26/05/2026 | restart.sh usa `pkill -f` que pode matar o agente | O comando `pkill -f "node src/server.js"` pode atingir processos do OpenClaw. Refatorar para usar PID file. | 🔴 Pendente |
| F8-A05 | 26/05/2026 | Cache de CSS nos browsers | Após atualizar CSS, browsers podem servir versão cacheada. Solução: versionamento `?v=2` já implementado nos extra_css. | ⚠️ Conhecido |

> Atualizado: 26/05/2026 (Pós-Fase 8)
