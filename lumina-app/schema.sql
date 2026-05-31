-- =============================================
-- LUMINA APP - Database Schema (SQLite)
-- =============================================

-- Tabela de usuários do sistema (admins e clientes)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    email TEXT UNIQUE,
    password_hash TEXT,
    role TEXT DEFAULT 'cliente' CHECK (role IN ('admin', 'cliente')),
    telefone TEXT,
    cpf TEXT UNIQUE,
    cnh TEXT,
    cnh_validade TEXT,
    endereco TEXT,
    estado TEXT,
    ativo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Tabela de veículos da frota
CREATE TABLE IF NOT EXISTS veiculos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    modelo TEXT NOT NULL,
    ano TEXT,
    placa TEXT UNIQUE NOT NULL,
    cor TEXT,
    estado TEXT DEFAULT 'disponivel' CHECK (estado IN ('disponivel', 'locado', 'manutencao', 'indisponivel')),
    renavam TEXT,
    seguradora TEXT,
    valor_seguro REAL DEFAULT 0,
    status_seguro TEXT DEFAULT 'pendente' CHECK (status_seguro IN ('pago', 'pendente', 'vencido')),
    km_rodado INTEGER DEFAULT 0,
    km_ultima_troca_oleo INTEGER DEFAULT 0,
    km_ultima_troca_pneus INTEGER DEFAULT 0,
    licenciamento TEXT,
    vencimento_licenciamento TEXT,
    motorista_atual_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    documento_pdf TEXT,
    ativo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Tabela de locações (contratos ativos)
CREATE TABLE IF NOT EXISTS locacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    veiculo_id INTEGER NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
    data_inicio TEXT NOT NULL,
    data_fim_prevista TEXT NOT NULL,
    data_fim_real TEXT,
    valor_semanal REAL NOT NULL,
    caucao REAL DEFAULT 0,
    caucao_pago REAL DEFAULT 0,
    status TEXT DEFAULT 'ativa' CHECK (status IN ('ativa', 'encerrada', 'cancelada', 'inadimplente')),
    km_inicial INTEGER DEFAULT 0,
    km_atual INTEGER DEFAULT 0,
    observacoes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Tabela de pagamentos semanais
CREATE TABLE IF NOT EXISTS pagamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    locacao_id INTEGER NOT NULL REFERENCES locacoes(id) ON DELETE CASCADE,
    semana_numero INTEGER NOT NULL,
    data_inicio_semana TEXT NOT NULL,
    data_fim_semana TEXT NOT NULL,
    data_vencimento TEXT NOT NULL,
    valor REAL NOT NULL,
    status TEXT DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'atrasado', 'parcial')),
    valor_pago REAL DEFAULT 0,
    metodo_pagamento TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Tabela de multas (trânsito e atraso)
CREATE TABLE IF NOT EXISTS multas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    locacao_id INTEGER NOT NULL REFERENCES locacoes(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('transito', 'atraso', 'avaria', 'outro')),
    descricao TEXT NOT NULL,
    valor REAL NOT NULL,
    data_ocorrencia TEXT NOT NULL,
    data_vencimento TEXT,
    status TEXT DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'cancelado')),
    data_pagamento TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_veiculos_estado ON veiculos(estado);
CREATE INDEX IF NOT EXISTS idx_veiculos_motorista ON veiculos(motorista_atual_id);
CREATE INDEX IF NOT EXISTS idx_locacoes_cliente ON locacoes(cliente_id);
CREATE INDEX IF NOT EXISTS idx_locacoes_veiculo ON locacoes(veiculo_id);
CREATE INDEX IF NOT EXISTS idx_locacoes_status ON locacoes(status);
CREATE INDEX IF NOT EXISTS idx_pagamentos_locacao ON pagamentos(locacao_id);
CREATE INDEX IF NOT EXISTS idx_pagamentos_status ON pagamentos(status);
CREATE INDEX IF NOT EXISTS idx_multas_locacao ON multas(locacao_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_cpf ON users(cpf);
