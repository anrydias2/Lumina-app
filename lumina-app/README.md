# ⚡ LUMINA — Sistema de Gestão para Locadora de Veículos Elétricos

Stack: Node.js + Express + EJS + PostgreSQL (Docker)

## Estrutura do Projeto

```
lumina-app/
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── init.sql              # Schema do banco de dados
├── package.json
├── public/
│   └── css/
│       └── style.css     # Estilos globais
└── src/
    ├── server.js         # Entry point
    ├── models/
    │   └── db.js         # Conexão PostgreSQL
    ├── routes/
    │   ├── auth.js       # Login/Logout
    │   ├── admin.js      # CRUD Frota + Clientes
    │   └── cliente.js    # Dashboard do cliente
    └── views/
        ├── login.ejs
        ├── error.ejs
        ├── admin/
        │   ├── dashboard.ejs
        │   ├── veiculos.ejs
        │   ├── veiculo-form.ejs
        │   ├── clientes.ejs
        │   └── cliente-form.ejs
        ├── cliente/
        │   └── dashboard.ejs
        └── partials/
            ├── admin-layout.ejs
            └── admin-layout-close.ejs
```

## Como Fazer o Deploy na VPS

### 1. Copiar arquivos para a VPS

```bash
# Da sua máquina local
scp -r lumina-app/ root@SEU_IP_VPS:/opt/
```

### 2. Acessar a VPS e configurar

```bash
ssh root@SEU_IP_VPS
cd /opt/lumina-app
```

### 3. Configurar variáveis de ambiente

```bash
cp .env.example .env
nano .env
```

Edite o `.env` com suas configurações:

```
DB_PASSWORD=EscolhaUmaSenhaForte123
SESSION_SECRET=OutraChaveSuperSecreta456
PORT=3000
NODE_ENV=production
```

### 4. Build e iniciar

```bash
docker compose up -d --build
```

### 5. Verificar se está rodando

```bash
docker compose logs -f app
docker compose ps
```

### 6. Acessar

Navegador: `http://SEU_IP_VPS:3000`

**Login admin padrão:**
- Email: `admin@lumina.com.br`
- Senha: `admin123`
- ⚠️ **ALTERE A SENHA IMEDIATAMENTE APÓS O PRIMEIRO LOGIN**

## Credenciais Padrão

| Campo | Valor |
|-------|-------|
| Email | admin@lumina.com.br |
| Senha | admin123 — **ALTERAR** |

## Comandos Úteis

```bash
# Ver logs
docker compose logs -f app

# Reiniciar
docker compose restart

# Parar tudo
docker compose down

# Acessar o banco de dados
docker compose exec db psql -U lumina -d lumina

# Instalar NPM dentro do container (se precisar)
docker compose exec app npm install <pacote>
```

## Próximos Passos (Etapas Futuras)

- [ ] Upload de PDF dos documentos dos veículos
- [ ] Módulo de locações (criar/encerrar contratos)
- [ ] Geração automática de pagamentos semanais
- [ ] Bloqueio/desbloqueio remoto dos veículos
- [ ] Nginx como proxy reverso com SSL (Let's Encrypt)
- [ ] Relatórios financeiros

## Suporte

Desenvolvido por Dori 🦉 — Assistente Virtual da Lumina.
