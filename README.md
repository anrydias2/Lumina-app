# 🚗 Lumina Mobilidade

Plataforma completa de gestão para locadora de veículos elétricos. Sistema web com painel administrativo, painel do cliente, captura de leads com extração via IA, geração de contratos, cobranças automáticas e rastreamento de frota.

## 🛠️ Stack

| Camada | Tecnologia |
|--------|------------|
| Backend | Node.js + Express |
| Frontend | EJS (Embedded JavaScript Templates) |
| Banco de Dados | PostgreSQL |
| Sessão | connect-pg-simple |
| Autenticação | bcrypt + cookie session |
| Upload | Multer |
| IA | Google Gemini + OpenRouter (fallback) |
| Pagamentos | Asaas (sandbox) |
| WhatsApp | Venom-Bot via webhook |

## 📁 Estrutura

```
lumina-mobilidade/
├── lumina-app/          # Código fonte da aplicação
│   ├── src/
│   │   ├── server.js    # Entry point + rotas públicas
│   │   ├── routes/      # admin.js, auth.js, api.js, cliente.js
│   │   ├── views/       # EJS templates (admin, cliente, public, partials)
│   │   ├── services/    # IA, gateway, notificações, cron, etc.
│   │   ├── middleware/  # Auth middlewares
│   │   └── public/      # CSS, JS, imagens
│   ├── package.json
│   └── README.md
└── docs/                # Documentação do projeto
    ├── MEMORY.md        # Estado completo do projeto
    ├── MAPA.md          # Mapa técnico (rotas, serviços, banco)
    ├── LUMINA_INDICE.md # Índice mestre
    └── memory/          # Logs diários + contexto
```

## 🚀 Instalação

```bash
cd lumina-app
npm install
cp .env.example .env   # Configurar variáveis de ambiente
npm start
```

## 📊 Roadmap

| Fase | Escopo | Status |
|------|--------|--------|
| Fase 1-6 | MVP + Operação + Avançado + Admin + Regras + UX | ✅ 100% |
| Fase 7 | Features Futuras (Wizard Lead, Multi-contratos, etc.) | ✅ 100% |
| Fase 8 | Design System 2.0 (460→26 inline styles) | ✅ 100% |
| Fase 9 | Contratos por Categoria | ✅ 100% |
| Fase 10 | Reestruturação Wizard de Interesse | ⏳ Em Andamento |

## 👥 Dev Team

- **Dori** (Coordenadora) — Owl Alpha
- **Kael** (Dev Full Stack) — Gemini 2.5 Flash
- **Nyx** (Debugger/QA) — Gemini 2.5 Flash
- **Iris** (Code Reviewer) — Gemini 2.5 Flash

## 📄 Licença

MIT
