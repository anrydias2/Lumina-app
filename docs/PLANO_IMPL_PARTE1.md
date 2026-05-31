# PLANO DE IMPLEMENTAÇÃO — Fluxo de Locação (PARTE 1/5)

> **Objetivo:** Resolver todos os gaps e conectar todos os módulos do fluxo de locação.
> **Abordagem:** Fases sequenciais. Cada fase é um bloco completo e testável.

---

## 📐 ARQUITETURA DO FLUXO (Target)

```
CLIENTE                          SISTEMA                           ADMIN
   │                                │                                 │
   │  1. Navega catálogo            │                                 │
   │───────────────────────────────▶│                                 │
   │  2. Preenche interesse         │                                 │
   │  + upload documentos           │                                 │
   │───────────────────────────────▶│  3. Salva lead (status=novo)    │
   │                                │  4. Notifica admin             │
   │                                │────────────────────────────────▶│
   │  5. Recebe confirmação         │  6. Admin analisa lead         │
   │◀───────────────────────────────│◀────────────────────────────────│
   │                                │  7. Admin aprova               │
   │                                │  8. Gera contrato + token      │
   │  9. Recebe link assinatura     │  (WhatsApp + email)            │
   │◀───────────────────────────────│                                 │
   │  10. Assina contrato           │                                 │
   │───────────────────────────────▶│  11. Ativa cliente             │
   │                                │  12. Ativa locação             │
   │                                │  13. Veículo → locado          │
   │                                │  14. Gera cobranças            │
   │                                │  15. Notifica admin            │
   │  16. Login → Painel            │                                 │
   │───────────────────────────────▶│                                 │
   │  17-20. Vê pagamentos, veículo │                                 │
   │                                │  21. Admin aprova renovação    │
   │                                │────────────────────────────────▶│
   │  22-29. Devolução + Inspeção   │                                 │
   │───────────────────────────────▶│  Encerra locação               │
   │                                │  Veículo → disponível          │
```

---

## FASE 1: NOTIFICAÇÕES + COMUNICAÇÃO (GAP 1, 2, 4, 5)

**Dependências:** Nenhuma | **Tempo:** 6-8h

### Passo 1.1: Serviço de mensagens — `src/services/mensagens.js` (NOVO)

Templates: `lead_criado_cliente`, `contrato_aprovado`, `contrato_assinado_admin`, `contrato_assinado_cliente`, `pagamento_lembrete`, `pagamento_atrasado`, `contrato_vencendo`, `devolucao_confirmada`

Função principal:
```javascript
async function enviarMensagem({ tipo, destino, canal, dados })
```

Tabela no banco:
```sql
CREATE TABLE IF NOT EXISTS mensagens_log (
  id SERIAL PRIMARY KEY, tipo VARCHAR(50), destino VARCHAR(100),
  canal VARCHAR(20), mensagem TEXT, status VARCHAR(20) DEFAULT 'pendente',
  erro TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Passo 1.2: Notificação na criação do lead
**Arquivo:** `src/server.js` — rota `POST /leads/criar`
- Após salvar lead → notifica admin + envia WhatsApp confirmação para cliente

### Passo 1.3: Notificações na aprovação do lead
**Arquivo:** `src/routes/admin.js` — rota `POST /admin/leads/:id/aprovar`
- Após gerar contrato → envia link de assinatura por WhatsApp para o lead

### Passo 1.4: Notificações na assinatura do contrato
**Arquivo:** `src/server.js` — rota `POST /contrato/assinar/:token`
- Notifica admin + envia boas-vindas ao cliente (WhatsApp com credenciais)

### Passo 1.5: Melhorar página de sucesso da assinatura
**Arquivo:** `src/views/public/contrato-assinado-sucesso.ejs` (MODIFICAR)
- Próximos passos claros + botão "Acessar Meu Painel" + mensagem WhatsApp enviado

### Passo 1.6: Sistema de cron jobs — `src/services/cronjobs.js` (NOVO)
- `verificarPagamentosAtrasados()` — Marca atrasados, notifica clientes, atualiza locações
- `verificarContratosVencendo()` — Alertas 30/15/7/3/1 dias
- `verificarContratosAssinaturaExpirados()` — Libera veículo, expira contrato
- `verificarPagamentosParaVencer()` — Lembrete dia anterior

### Passo 1.7: Registrar crons no server.js
```javascript
// A cada hora: contratos expirados
setInterval(verificarContratosAssinaturaExpirados, 60 * 60 * 1000);
// Diário: atrasos + vencimentos + lembretes
rodarDiario();
setInterval(rodarDiario, 24 * 60 * 60 * 1000);
```

### ✅ Checkpoint Fase 1
- [ ] Lead criado → admin notificado + cliente recebe WhatsApp
- [ ] Lead aprovado → cliente recebe link de assinatura
- [ ] Contrato assinado → admin notificado + cliente boas-vindas
- [ ] Pagamento atrasando → lembrete automático
- [ ] Pagamento atrasado → cobrança automática
- [ ] Contrato vencendo → alerta 30/15/7/3/1 dias
- [ ] Contrato expirado → veículo liberado

---

> **Continua em:** PLANO_IMPL_PARTE2.md (Fase 2: Painel do Cliente Completo)
