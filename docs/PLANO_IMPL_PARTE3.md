# PLANO DE IMPLEMENTAÇÃO — Fluxo de Locação (PARTE 3/5)

> Continuação da Parte 2

---

## FASE 3: FLUXO DE ENCERRAMENTO + DEVOLUÇÃO (GAP 6)

**Dependências:** Fase 1, 2 | **Tempo:** 6-8h

### Passo 3.1: Criar tabelas de devolução

```sql
CREATE TABLE devolucoes (
  id SERIAL PRIMARY KEY, locacao_id INT, cliente_id INT, veiculo_id INT,
  km_final INT, km_excedido INT DEFAULT 0, valor_km_excedido DECIMAL(10,2),
  caucao_valor DECIMAL(10,2), caucao_devolvida DECIMAL(10,2),
  caucao_descontada DECIMAL(10,2), motivo_desconto TEXT,
  status VARCHAR(20) DEFAULT 'pendente', data_devolucao TIMESTAMP,
  data_inspecao TIMESTAMP, admin_id INT, observacoes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE devolucao_inspecao (
  id SERIAL PRIMARY KEY, devolucao_id INT, item VARCHAR(100),
  estado VARCHAR(20), observacoes TEXT, foto_url VARCHAR(255)
);

CREATE TABLE devolucao_fotos (
  id SERIAL PRIMARY KEY, devolucao_id INT, tipo VARCHAR(20),
  url VARCHAR(255), descricao TEXT
);

CREATE TABLE renovacoes_solicitacoes (
  id SERIAL PRIMARY KEY, locacao_id INT, cliente_id INT,
  nova_data_fim DATE, observacoes TEXT, status VARCHAR(20) DEFAULT 'pendente',
  admin_resposta TEXT, created_at TIMESTAMP, responded_at TIMESTAMP
);
```

### Passo 3.2: Rotas de encerramento — `src/routes/admin.js`

```
GET  /admin/contratos/:id/encerrar              → Form encerramento
POST /admin/contratos/:id/encerrar              → Processar (km_final, observacoes)
GET  /admin/contratos/:id/devolucao/:devId      → Form inspeção
POST /admin/contratos/:id/devolucao/:devId/inspecao → Salvar checklist
POST /admin/contratos/:id/devolucao/:devId/fotos    → Upload fotos
POST /admin/contratos/:id/devolucao/:devId/finalizar → Finalizar + devolver caução
```

**Fluxo do encerramento:**
1. Admin informa km_final → cria devolução (status: inspecao)
2. Locação → encerrada, Veículo → manutencao
3. Admin faz inspeção (checklist: Pneus, Motor, Carroceria, Interior, Vidros, Faróis, Documentos, Acessórios, Combustível)
4. Admin upload fotos (antes/depois/danos)
5. Admin finaliza → calcula caução → veículo disponível

### Passo 3.3: Views de encerramento

| Arquivo | Conteúdo |
|---------|----------|
| `admin/contrato-encerrar.ejs` | Resumo contrato + financeiro, form km_final, alerta irreversível |
| `admin/devolucao-inspecao.ejs` | Checklist inspeção, upload fotos, resumo financeiro, botão finalizar |

### ✅ Checkpoint Fase 3
- [ ] Admin encerra contrato com KM final
- [ ] Inspeção de devolução (checklist)
- [ ] Upload de fotos da devolução
- [ ] Cálculo automático de devolução de caução
- [ ] Cliente notificado do encerramento
- [ ] Veículo disponível após devolução

---

> **Continua em:** PLANO_IMPL_PARTE4.md (Fase 4: Admin + Dashboard, Fase 5: Regras)
