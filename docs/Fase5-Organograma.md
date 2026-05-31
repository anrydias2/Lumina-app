# 📋 ORGANOGRAMA — FASE 5: Upload de Fotos HEIC

## 🎯 OBJETIVO
Permitir upload de fotos de veículos, incluindo formato HEIC (iPhone).

---

## ✅ O QUE FOI FEITO (E FUNCIONA)

### 1. Infraestrutura de Upload
- **upload.js** — Middleware Multer configurado
  - FileFilter: aceita JPEG, PNG, WEBP, GIF, HEIC, HEIF, PDF
  - Limite: 10MB por arquivo
  - Destino: `public/uploads/`
  - Nome único: `fotos-{timestamp}-{random}.{ext}`

### 2. Banco de Dados
- **Tabela `veiculo_fotos`** criada com colunas:
  - id, veiculo_id, url, original_name, mime_type, size_bytes, is_principal, ordem, created_at
- **Tabela `uploads`** (genérica) também existe

### 3. Rotas de Fotos (admin.js)
- `POST /admin/veiculos/:id/fotos` — Upload de fotos (até 10)
- `POST /admin/veiculos/:id/fotos/principal` — Marcar foto como principal
- `POST /admin/veiculos/:id/fotos/:fotoId/excluir` — Excluir foto
- `GET /admin/veiculos/:id/fotos` — Listar fotos (JSON)

### 4. Views Adicionadas (Fase 5)
- `src/views/partials/head.ejs` — Head HTML separado
- `src/views/partials/public-layout-close.ejs` — Fechamento layout público
- `src/views/partials/public-layout.ejs` — Layout público
- `src/views/public/veiculo-detalhes.ejs` — Página detalhes do veículo

### 5. Melhorias no server.js
- Tratamento de erros não tratados (uncaughtException, unhandledRejection)
- Session store: MemoryStore → connect-pg-simple (PostgreSQL)
- Cache-Control headers para não-cache de páginas dinâmicas
- saveUninitialized: false → true (sessão criada sempre)
- Cookie settings: secure:false, sameSite:'lax'

### 6. Melhorias no admin.js
- requireAdmin: retorna 401 JSON para XHR em vez de redirect 302
- Cadastro de veículos expandido: 29 campos (marca, modelo, ano, placa, cor, chassi, estado, renavam, seguradora, valor_seguro, status_seguro, km_rodado, km_ultima_troca_oleo, km_ultima_troca_pneus, licenciamento, vencimento_licenciamento, motorista_atual_id, valor_fipe, ultima_revisao, observacoes_internas, categoria_veiculo, bateria, autonomia, motorizacao, cavalos, torque, porta_malas, cambio, categorias_uber)
- Foto principal nas queries de veículos (JOIN com veiculo_fotos)
- Página pública de detalhes do veículo com fotos

### 7. Correções de Bugs (Fase 5)
- **Bug 1**: Caminho errado do diretório de uploads → corrigido para `path.join(__dirname, '..', '..', 'public', 'uploads')`
- **Bug 2**: innerHTML com quebras de linha → corrigido com concatenação
- **Bug 3**: fetch sem credentials → adicionado `credentials: 'include'`
- **Bug 4**: fileFilter sem HEIC/HEIF → adicionados
- **Bug 5**: requireAdmin redirect 302 para XHR → retorna 401 JSON
- **Bug 6**: saveUninitialized false → true
- **Bug 7**: MemoryStore vazando → connect-pg-simple

---

## ❌ O QUE NÃO FOI FEITO / FALHOU

### 1. Conexão com PostgreSQL
- **Status**: Container PG caiu (Exited 255) e ficou offline
- **Impacto**: App inteiro parava — parecia que a Fase 5 tinha quebrado tudo
- **Causa**: Desconhecida (possível OOM, disco cheio, ou conflito de rede Docker)
- **Resolvido**: PG foi reiniciado manualmente

### 2. Teste de Upload HEIC em Produção
- **Status**: Código pronto, upload testado com JPEG ✅
- **HEIC**: Não foi possível testar upload real de HEIC (iPhone)
- **Motivo**: Sem PG online durante os testes

### 3. Grupo de Trabalho no Telegram
- **Status**: Parcialmente configurado
- **Problemas**:
  - Bots Kael, Nyx, Iris respondem no privado ✅
  - Grupo não funciona: chat_id do supergroup não foi descoberto
  - Bot da Dori (@Aria_LureLabs_bot) não foi adicionado ao grupo
  - Rate limit dos modelos gratuitos do OpenRouter → trocado para Gemini

### 4. Agentes Independentes
- **Status**: Configurados mas com problemas de rate limit
- **Modelos trocados**: OpenRouter free → Gemini 2.5 Flash
- **Funcionam no privado**: ✅
- **Funcionam no grupo**: ❌ (problema de chat_id)

---

## 📊 COMPARATIVO: FASE 4 vs FASE 5

| Item | Fase 4 (Backup) | Fase 5 (Atual) |
|------|-----------------|----------------|
| admin.js | 1.295 linhas | 1.417 linhas (+122) |
| server.js | 135 linhas | 169 linhas (+34) |
| Views admin | 28 arquivos | 28 arquivos (mesmos) |
| Views parciais | 3 arquivos | 6 arquivos (+3) |
| Views public | 4 arquivos | 5 arquivos (+1) |
| Services | 6 arquivos | 6 arquivos (mesmos) |
| Middleware | 1 arquivo | 2 arquivos (+1: upload.js) |
| Tabelas PG | ~28 | 31 (+3: veiculo_fotos, user_sessions, +1) |

---

## 🔄 PRÓXIMOS PASSOS

1. **Testar upload HEIC real** (foto de iPhone)
2. **Verificar página veiculo-detalhes.ejs** — se renderiza corretamente
3. **Testar fluxo completo**: cadastrar veículo → upload foto → marcar principal → exibir no catálogo
4. **Resolver grupo Telegram** — adicionar bots ao grupo e testar menções
5. **Investigar queda do PG** — verificar logs do container para evitar recorrência
