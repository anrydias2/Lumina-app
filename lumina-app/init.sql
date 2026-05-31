-- =============================================
-- LUMINA APP - Database Schema
-- =============================================

-- Tabela de usuários do sistema (admins e clientes)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE,
    password_hash VARCHAR(255),
    role VARCHAR(20) DEFAULT 'cliente' CHECK (role IN ('admin', 'cliente')),
    telefone VARCHAR(20),
    cpf VARCHAR(14) UNIQUE,
    cnh VARCHAR(20),
    cnh_validade DATE,
    endereco TEXT,
    estado VARCHAR(50),
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de veículos da frota
CREATE TABLE IF NOT EXISTS veiculos (
    id SERIAL PRIMARY KEY,
    modelo VARCHAR(100) NOT NULL,
    ano VARCHAR(10),
    placa VARCHAR(10) UNIQUE NOT NULL,
    cor VARCHAR(30),
    estado VARCHAR(50) DEFAULT 'disponivel' CHECK (estado IN ('disponivel', 'locado', 'manutencao', 'indisponivel')),
    renavam VARCHAR(20),
    seguradora VARCHAR(100),
    valor_seguro DECIMAL(10,2),
    status_seguro VARCHAR(20) DEFAULT 'pendente' CHECK (status_seguro IN ('pago', 'pendente', 'vencido')),
    km_rodado INTEGER DEFAULT 0,
    km_ultima_troca_oleo INTEGER DEFAULT 0,
    km_ultima_troca_pneus INTEGER DEFAULT 0,
    licenciamento VARCHAR(20),
    vencimento_licenciamento DATE,
    motorista_atual_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    documento_pdf VARCHAR(255),
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de locações (contratos ativos)
CREATE TABLE IF NOT EXISTS locacoes (
    id SERIAL PRIMARY KEY,
    cliente_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    veiculo_id INTEGER NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
    data_inicio DATE NOT NULL,
    data_fim_prevista DATE NOT NULL,
    data_fim_real DATE,
    valor_semanal DECIMAL(10,2) NOT NULL,
    caucao DECIMAL(10,2) DEFAULT 0,
    caucao_pago DECIMAL(10,2) DEFAULT 0,
    status VARCHAR(30) DEFAULT 'ativa' CHECK (status IN ('ativa', 'encerrada', 'cancelada', 'inadimplente')),
    km_inicial INTEGER DEFAULT 0,
    km_atual INTEGER DEFAULT 0,
    observacoes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de pagamentos semanais
CREATE TABLE IF NOT EXISTS pagamentos (
    id SERIAL PRIMARY KEY,
    locacao_id INTEGER NOT NULL REFERENCES locacoes(id) ON DELETE CASCADE,
    semana_numero INTEGER NOT NULL,
    data_inicio_semana DATE NOT NULL,
    data_fim_semana DATE NOT NULL,
    data_vencimento DATE NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    status VARCHAR(20) DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'atrasado', 'parcial')),
    data_pagamento DECIMAL(10,2) DEFAULT 0,
    valor_pago DECIMAL(10,2) DEFAULT 0,
    metodo_pagamento VARCHAR(30),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de multas (trânsito e atraso)
CREATE TABLE IF NOT EXISTS multas (
    id SERIAL PRIMARY KEY,
    locacao_id INTEGER NOT NULL REFERENCES locacoes(id) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('transito', 'atraso', 'avaria', 'outro')),
    descricao TEXT NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    data_ocorrencia DATE NOT NULL,
    data_vencimento DATE,
    status VARCHAR(20) DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'cancelado')),
    data_pagamento DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de sessões (connect-pg-simple)
CREATE TABLE IF NOT EXISTS user_sessions (
    sid VARCHAR NOT NULL COLLATE "default",
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL,
    PRIMARY KEY (sid)
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expire ON user_sessions(expire);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_veiculos_estado ON veiculos(estado);
CREATE INDEX IF NOT EXISTS idx_veiculos_motorista ON veiculos(motorista_atual_id);
CREATE INDEX IF NOT EXISTS idx_locacoes_cliente ON locacoes(cliente_id);
CREATE INDEX IF NOT EXISTS idx_locacoes_veiculo ON locacoes(veiculo_id);
CREATE INDEX IF NOT EXISTS idx_locacoes_status ON locacoes(status);
CREATE INDEX IF NOT EXISTS idx_pagamentos_locacao ON pagamentos(locacao_id);
CREATE INDEX IF NOT EXISTS idx_pagamentos_status ON pagamentos(status);
CREATE INDEX IF NOT EXISTS idx_multas_locacao ON multas(locacao_id);

-- Inserir admin padrão (senha: admin123 - ALTERAR APÓS INSTALAÇÃO)
-- Hash bcrypt para 'admin123'
INSERT INTO users (nome, email, password_hash, role, ativo)
VALUES ('Administrador', 'admin@lumina.com.br', '$2b$10$rQZ7X8vL9mN2pK5wR6tY3eU1iO4aS7dF0gH3jK6mN9pQ2rT5uV8wX', true)
ON CONFLICT (email) DO NOTHING;
