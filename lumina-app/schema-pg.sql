-- =============================================
-- LUMINA APP - Database Schema (PostgreSQL)
-- =============================================

-- Tabela de usuários do sistema (admins e clientes)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255),
    role VARCHAR(20) DEFAULT 'cliente' CHECK (role IN ('admin', 'cliente')),
    telefone VARCHAR(50),
    cpf VARCHAR(14) UNIQUE,
    cnh VARCHAR(20),
    cnh_validade VARCHAR(10),
    endereco TEXT,
    estado VARCHAR(100),
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de veículos da frota
CREATE TABLE IF NOT EXISTS veiculos (
    id SERIAL PRIMARY KEY,
    modelo VARCHAR(255) NOT NULL,
    ano VARCHAR(10),
    placa VARCHAR(10) UNIQUE NOT NULL,
    cor VARCHAR(50),
    estado VARCHAR(20) DEFAULT 'disponivel' CHECK (estado IN ('disponivel', 'locado', 'manutencao', 'indisponivel')),
    renavam VARCHAR(20),
    seguradora VARCHAR(255),
    valor_seguro NUMERIC(10,2) DEFAULT 0,
    status_seguro VARCHAR(20) DEFAULT 'pendente' CHECK (status_seguro IN ('pago', 'pendente', 'vencido')),
    km_rodado INTEGER DEFAULT 0,
    km_ultima_troca_oleo INTEGER DEFAULT 0,
    km_ultima_troca_pneus INTEGER DEFAULT 0,
    licenciamento VARCHAR(50),
    vencimento_licenciamento VARCHAR(10),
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
    data_inicio VARCHAR(10) NOT NULL,
    data_fim_prevista VARCHAR(10) NOT NULL,
    data_fim_real VARCHAR(10),
    valor_semanal NUMERIC(10,2) NOT NULL,
    caucao NUMERIC(10,2) DEFAULT 0,
    caucao_pago NUMERIC(10,2) DEFAULT 0,
    status VARCHAR(20) DEFAULT 'ativa' CHECK (status IN ('ativa', 'encerrada', 'cancelada', 'inadimplente')),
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
    data_inicio_semana VARCHAR(10) NOT NULL,
    data_fim_semana VARCHAR(10) NOT NULL,
    data_vencimento VARCHAR(10) NOT NULL,
    valor NUMERIC(10,2) NOT NULL,
    status VARCHAR(20) DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'atrasado', 'parcial')),
    valor_pago NUMERIC(10,2) DEFAULT 0,
    metodo_pagamento VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de multas (trânsito e atraso)
CREATE TABLE IF NOT EXISTS multas (
    id SERIAL PRIMARY KEY,
    locacao_id INTEGER NOT NULL REFERENCES locacoes(id) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('transito', 'atraso', 'avaria', 'outro')),
    descricao TEXT NOT NULL,
    valor NUMERIC(10,2) NOT NULL,
    data_ocorrencia VARCHAR(10) NOT NULL,
    data_vencimento VARCHAR(10),
    status VARCHAR(20) DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'cancelado')),
    data_pagamento VARCHAR(10),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
