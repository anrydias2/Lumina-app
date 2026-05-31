# PLANO DE IMPLEMENTAÇÃO — Fluxo de Locação 100% Funcional

> **Objetivo:** Resolver todos os gaps e conectar todos os módulos do fluxo de locação.
> **Abordagem:** Fases sequenciais. Cada fase é um bloco completo e testável.
> **Regra:** Nunca quebrar o que já funciona. Cada fase é incremental.

---

## 📐 ARQUITETURA DO FLUXO (Target)

```
CLIENTE                          SISTEMA                           ADMIN
   │                                │                                 │
   │  1. Navega catálogo            │                                 │
   │───────────────────────────────▶│                                 │
   │                                │                                 │
   │  2. Preenche interesse         │                                 │
   │  + upload documentos           │                                 │
   │───────────────────────────────▶│                                 │
   │                                │  3. Salva lead (status=novo)    │
   │                                │  4. Notifica admin             │
   │                                │────────────────────────────────▶│
   │                                │                                 │
   │  5. Recebe confirmação         │  6. Admin analisa lead         │
   │◀───────────────────────────────│◀────────────────────────────────│
   │                                │                                 │
   │                                │  7. Admin aprova               │
   │                                │  8. Gera contrato + token      │
   │                                │  9. Envia link assinatura      │
   │◀───────────────────────────────│  (WhatsApp + email)            │
   │                                │                                 │
   │  10. Assina contrato           │                                 │
   │───────────────────────────────▶│                                 │
   │                                │  11. Ativa cliente             │
   │                                │  12. Ativa locação             │
   │                                │  13. Veículo → locado          │
   │                                │  14. Gera cobranças            │
   │                                │  15. Notifica admin            │
   │                                │────────────────────────────────▶│
   │                                │                                 │
   │  16. Login → Painel            │                                 │
   │───────────────────────────────▶│                                 │
   │                                │                                 │
   │  17. Vê pagamentos, paga       │                                 │
   │  18. Vê veículo, km            │                                 │
   │  19. Abre chamados             │                                 │
   │  20. Solicita renovação        │                                 │
   │───────────────────────────────▶│                                 │
   │                                │  21. Admin aprova renovação    │
   │                                │────────────────────────────────▶│
   │                                │                                 │
   │                                │  22. Contrato vence            │
   │                                │  23. Alerta cliente + admin    │
   │◀───────────────────────────────│────────────────────────────────▶│
   │                                │                                 │
   │  24. Devolve veículo           │                                 │
   │───────────────────────────────▶│                                 │
   │                                │  25. Admin faz inspeção        │
   │                                │  26. Calcula custos            │
   │                                │  27. Devolve caução            │
   │                                │  28. Encerra locação           │
   │                                │  29. Veículo → disponível      │
```

---

## FASE 1: NOTIFICAÇÕES + COMUNICAÇÃO (GAP 1, 2, 4, 5)

### Objetivo: Sistema de notificação que conecta eventos → ações
**Dependências:** Nenhuma
**Tempo estimado:** 6-8h

---

### Passo 1.1: Criar serviço de envio de mensagens

**Arquivo:** `src/services/mensagens.js` (NOVO)

**O que faz:**
- Envia mensagem via WhatsApp (usando API do OpenClaw/Twilio)
- Envia email (usando SMTP/Nodemailer)
- Registra todas as mensagens enviadas
- Templates de mensagens pré-definidos

**Estrutura:**
```javascript
// src/services/mensagens.js
const { pool } = require('../models/db');

const TEMPLATES = {
  lead_criado_cliente: {
    whatsapp: (dados) => `Olá ${dados.nome}! 👋\n\nRecebemos seu interesse no ${dados.veiculo_modelo || 'nosso veículo'}. Em breve nossa equipe entrará em contato para análise.\n\nAcompanhe seu pedido: ${dados.link_acompanhar || ''}\n\n_Lumina Mobilidade_ ⚡`,
    email: { subject: 'Recebemos seu interesse!', body: '...' }
  },
  contrato_aprovado: {
    whatsapp: (dados) => `🎉 ${dados.nome}, seu contrato está pronto!\n\nAssine agora (válido por 48h):\n${dados.link_assinatura}\n\nVeículo: ${dados.veiculo_modelo}\nPeríodo: ${dados.data_inicio} a ${dados.data_fim}\nValor semanal: R$ ${dados.valor_semanal}\n\n_Lumina Mobilidade_ ⚡`,
  },
  contrato_assinado_admin: {
    whatsapp: (dados) => `✅ Contrato assinado!\n\nCliente: ${dados.cliente_nome}\nVeículo: ${dados.veiculo_modelo} (${dados.veiculo_placa})\nPeríodo: ${dados.data_inicio} a ${dados.data_fim}\n\nAcesse: ${dados.link_admin}`,
  },
  contrato_assinado_cliente: {
    whatsapp: (dados) => `✅ Contrato confirmado!\n\nSeu veículo ${dados.veiculo_modelo} já está liberado.\n\nAcesse seu painel: ${dados.link_login}\nLogin: ${dados.email}\nSenha: ${dados.senha}\n\n_Lumina Mobilidade_ ⚡`,
  },
  pagamento_lembrete: {
    whatsapp: (dados) => `💡 Lembrete: seu pagamento de R$ ${dados.valor} vence amanhã (${dados.data_vencimento}).\n\nChave PIX: ${dados.chave_pix}\n\nEvite juros! 🚗`,
  },
  pagamento_atrasado: {
    whatsapp: (dados) => `⚠️ ${dados.nome}, seu pagamento de R$ ${dados.valor} está em atraso desde ${dados.data_vencimento}.\n\nRegularize para evitar bloqueio do veículo.\nChave PIX: ${dados.chave_pix}\n\n_Lumina Mobilidade_ ⚡`,
  },
  contrato_vencendo: {
    whatsapp: (dados) => `📅 ${dados.nome}, seu contrato vence em ${dados.dias_restantes} dia(s) (${dados.data_fim}).\n\nDeseja renovar? Responda SIM ou acesse:\n${dados.link_renovacao}\n\n_Lumina Mobilidade_ ⚡`,
  },
  devolucao_confirmada: {
    whatsapp: (dados) => `✅ Devolução confirmada!\n\nVeículo: ${dados.veiculo_modelo}\nCaução: R$ ${dados.caucao_valor}\n${dados.observacoes || ''}\n\nObrigado por escolher a Lumina! ⚡`,
  }
};

async function enviarMensagem({ tipo, destino, canal, dados }) {
  const template = TEMPLATES[tipo];
  if (!template) return { success: false, error: 'Template não encontrado' };

  const mensagem = template[canal] ? (typeof template[canal] === 'function' ? template[canal](dados) : template[canal]) : null;
  if (!mensagem) return { success: false, error: 'Canal não suportado' };

  // Registrar no banco
  await pool.query(
    'INSERT INTO mensagens_log (tipo, destino, canal, mensagem, status) VALUES ($1,$2,$3,$4,$5)',
    [tipo, destino, canal, mensagem, 'enviado']
  );

  // Enviar via WhatsApp (usando API configurada)
  if (canal === 'whatsapp') {
    // Integração com WhatsApp API
    // Por enquanto, logar e marcar como pendente de envio
    console.log(`[Mensagem] WhatsApp para ${destino}: ${mensagem.substring(0, 50)}...`);
  }

  return { success: true, mensagem };
}

module.exports = { enviarMensagem, TEMPLATES };
```

**Tabela no banco:**
```sql
CREATE TABLE IF NOT EXISTS mensagens_log (
  id SERIAL PRIMARY KEY,
  tipo VARCHAR(50) NOT NULL,
  destino VARCHAR(100) NOT NULL,
  canal VARCHAR(20) NOT NULL,
  mensagem TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'pendente',
  erro TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

### Passo 1.2: Adicionar notificação na criação do lead

**Arquivo:** `src/server.js` — rota `POST /leads/criar`

**Alteração:** Após salvar o lead, adicionar:
```javascript
// Após INSERT INTO leads ...
const { enviarMensagem } = require('./services/mensagens');
const { criarNotificacao } = require('./services/notificacoes');

// Notificar admin
await criarNotificacao({
  tipo: 'lead_novo',
  destinatario_tipo: 'admin',
  destinatario_id: 1, // admin principal
  canal: 'sistema',
  dados: { lead_id: result.rows[0].id, lead_nome: nome, veiculo_modelo: lead.veiculo_modelo }
});

// Enviar confirmação para o cliente (se tiver WhatsApp)
if (whatsapp) {
  await enviarMensagem({
    tipo: 'lead_criado_cliente',
    destino: whatsapp,
    canal: 'whatsapp',
    dados: { nome, veiculo_modelo: lead.veiculo_modelo }
  });
}
```

---

### Passo 1.3: Adicionar notificações na aprovação do lead

**Arquivo:** `src/routes/admin.js` — rota `POST /admin/leads/:id/aprovar`

**Alteração:** Após o passo 10 (registrar ação), adicionar:
```javascript
const { enviarMensagem } = require('./services/mensagens');

// Enviar link de assinatura para o cliente
const linkAssinatura = `${req.protocol}://${req.get('host')}/contrato/assinar/${tokenAssinatura}`;

if (lead.whatsapp) {
  await enviarMensagem({
    tipo: 'contrato_aprovado',
    destino: lead.whatsapp,
    canal: 'whatsapp',
    dados: {
      nome: lead.nome,
      link_assinatura: linkAssinatura,
      veiculo_modelo: lead.veiculo_modelo,
      data_inicio: new Date(dataInicio).toLocaleDateString('pt-BR'),
      data_fim: new Date(dataFim).toLocaleDateString('pt-BR'),
      valor_semanal: parseFloat(valorSemanal).toLocaleString('pt-BR', {minimumFractionDigits:2, style:'currency', currency:'BRL'})
    }
  });
}
```

---

### Passo 1.4: Adicionar notificações na assinatura do contrato

**Arquivo:** `src/server.js` — rota `POST /contrato/assinar/:token`

**Alteração:** Após ativar tudo, adicionar:
```javascript
const { enviarMensagem } = require('./services/mensagens');

// Notificar admin
const admin = await pool.query("SELECT id FROM users WHERE role = 'admin' AND ativo = true LIMIT 1");
if (admin.rows.length > 0) {
  await enviarMensagem({
    tipo: 'contrato_assinado_admin',
    destino: 'admin',
    canal: 'sistema',
    dados: {
      cliente_nome: ct.lead_nome,
      veiculo_modelo: ct.veiculo_modelo,
      veiculo_placa: ct.veiculo_placa,
      data_inicio: ct.data_inicio,
      data_fim: ct.data_fim_prevista,
      link_admin: `${req.protocol}://${req.get('host')}/admin/contratos`
    }
  });
}

// Enviar boas-vindas ao cliente
const cliente = await pool.query('SELECT * FROM users WHERE id = $1', [ct.cliente_id]);
if (cliente.rows.length > 0 && cliente.rows[0].telefone) {
  await enviarMensagem({
    tipo: 'contrato_assinado_cliente',
    destino: cliente.rows[0].telefone,
    canal: 'whatsapp',
    dados: {
      veiculo_modelo: ct.veiculo_modelo,
      email: cliente.rows[0].email,
      senha: '123456',
      link_login: `${req.protocol}://${req.get('host')}/login`
    }
  });
}
```

---

### Passo 1.5: Melhorar página de sucesso da assinatura

**Arquivo:** `src/views/public/contrato-assinado-sucesso.ejs` (MODIFICAR)

**Conteúdo:**
```html
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Contrato Assinado — Lumina</title>
  <link rel="stylesheet" href="/css/style.css">
</head>
<body style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px;">
  <div style="background: white; border-radius: 16px; padding: 48px; max-width: 500px; width: 100%; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.3);">
    <div style="font-size: 64px; margin-bottom: 16px;">🎉</div>
    <h1 style="color: #1a1a2e; margin-bottom: 8px;">Contrato Assinado!</h1>
    <p style="color: #666; margin-bottom: 24px;">Sua locação foi confirmada com sucesso. Seu veículo já está liberado.</p>
    
    <div style="background: #f8f9fa; border-radius: 12px; padding: 20px; margin-bottom: 24px; text-align: left;">
      <h3 style="margin-bottom: 12px; color: #1a1a2e;">📋 Próximos passos:</h3>
      <ol style="color: #555; padding-left: 20px; line-height: 1.8;">
        <li>Acesse seu painel com o e-mail e senha enviados</li>
        <li>Confira seus pagamentos semanais</li>
        <li>Retire o veículo na data de início</li>
      </ol>
    </div>
    
    <a href="/login" class="btn btn-primary" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #667eea, #764ba2); color: white; border-radius: 8px; text-decoration: none; font-weight: 600; margin-bottom: 12px;">
      Acessar Meu Painel →
    </a>
    
    <p style="color: #999; font-size: 0.85rem;">Enviamos um WhatsApp com seus dados de acesso.</p>
  </div>
</body>
</html>
```

---

### Passo 1.6: Criar sistema de cron jobs

**Arquivo:** `src/services/cronjobs.js` (NOVO)

**O que faz:**
- Verifica pagamentos atrasados (diário)
- Verifica contratos próximos do vencimento (diário)
- Verifica contratos de assinatura expirados (a cada hora)
- Envia lembretes de pagamento (diário)
- Atualiza status de inadimplência (diário)

**Estrutura:**
```javascript
// src/services/cronjobs.js
const { pool } = require('../models/db');
const { enviarMensagem } = require('./mensagens');
const { criarNotificacao } = require('./notificacoes');

async function verificarPagamentosAtrasados() {
  // Marcar pagamentos vencidos como atrasados
  const result = await pool.query(
    "UPDATE pagamentos SET status='atrasado', updated_at=CURRENT_TIMESTAMP WHERE status='pendente' AND data_vencimento < CURRENT_DATE RETURNING id, locacao_id, valor, data_vencimento"
  );
  
  if (result.rows.length > 0) {
    console.log(`[Cron] ${result.rows.length} pagamentos marcados como atrasados`);
    
    // Notificar cada cliente
    for (const pag of result.rows) {
      const loc = await pool.query('SELECT l.cliente_id, u.nome, u.telefone, u.whatsapp FROM locacoes l JOIN users u ON l.cliente_id = u.id WHERE l.id = $1', [pag.locacao_id]);
      if (loc.rows.length > 0) {
        const cliente = loc.rows[0];
        await criarNotificacao({
          tipo: 'pagamento_atrasado',
          destinatario_tipo: 'cliente',
          destinatario_id: cliente.cliente_id,
          canal: 'sistema',
          dados: { valor: pag.valor, data_vencimento: pag.data_vencimento, cliente_nome: cliente.nome }
        });
        
        if (cliente.whatsapp) {
          await enviarMensagem({
            tipo: 'pagamento_atrasado',
            destino: cliente.whatsapp,
            canal: 'whatsapp',
            dados: { nome: cliente.nome, valor: pag.valor, data_vencimento: pag.data_vencimento, chave_pix: '157.909.727-80' }
          });
        }
      }
    }
  }
  
  // Atualizar status de locações inadimplentes
  await pool.query(
    "UPDATE locacoes SET status='inadimplente' WHERE id IN (SELECT DISTINCT locacao_id FROM pagamentos WHERE status='atrasado') AND status = 'ativa'"
  );
}

async function verificarContratosVencendo() {
  const alertas = await pool.query(`
    SELECT l.id, l.cliente_id, l.data_fim_prevista, u.nome, u.telefone, u.whatsapp,
           (l.data_fim_prevista - CURRENT_DATE) as dias_restantes
    FROM locacoes l
    JOIN users u ON l.cliente_id = u.id
    WHERE l.status = 'ativa'
    AND (l.data_fim_prevista - CURRENT_DATE) IN (30, 15, 7, 3, 1)
  `);
  
  for (const contrato of alertas.rows) {
    await criarNotificacao({
      tipo: 'contrato_vencendo',
      destinatario_tipo: 'cliente',
      destinatario_id: contrato.cliente_id,
      canal: 'sistema',
      dados: { dias_restantes: contrato.dias_restantes, data_fim: contrato.data_fim_prevista }
    });
    
    if (contrato.whatsapp) {
      await enviarMensagem({
        tipo: 'contrato_vencendo',
        destino: contrato.whatsapp,
        canal: 'whatsapp',
        dados: { nome: contrato.nome, dias_restantes: contrato.dias_restantes, data_fim: contrato.data_fim_prevista }
      });
    }
    
    console.log(`[Cron] Contrato #${contrato.id} vence em ${contrato.dias_restantes} dias`);
  }
}

async function verificarContratosAssinaturaExpirados() {
  const expirados = await pool.query(`
    SELECT c.id, c.lead_id, c.locacao_id, c.veiculo_id, l.nome, l.whatsapp
    FROM contratos c
    JOIN leads l ON c.lead_id = l.id
    WHERE c.status = 'aguardando_assinatura'
    AND c.data_expiracao < NOW()
  `);
  
  for (const ct of expirados.rows) {
    // Expirar contrato
    await pool.query("UPDATE contratos SET status='expirado', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [ct.id]);
    await pool.query("UPDATE leads SET status='expirado', contrato_status='expirado', contrato_expirado_em=CURRENT_TIMESTAMP WHERE id=$1", [ct.lead_id]);
    await pool.query("UPDATE locacoes SET status='cancelada' WHERE id=$1", [ct.locacao_id]);
    
    // Liberar veículo
    if (ct.veiculo_id) {
      await pool.query("UPDATE veiculos SET estado='disponivel', motorista_atual_id=NULL WHERE id=$1", [ct.veiculo_id]);
    }
    
    console.log(`[Cron] Contrato #${ct.id} expirado — veículo liberado`);
  }
}

async function verificarPagamentosParaVencer() {
  const amanha = await pool.query(`
    SELECT p.id, p.valor, p.data_vencimento, u.nome, u.telefone, u.whatsapp
    FROM pagamentos p
    JOIN locacoes l ON p.locacao_id = l.id
    JOIN users u ON l.cliente_id = u.id
    WHERE p.status = 'pendente'
    AND p.data_vencimento = CURRENT_DATE + INTERVAL '1 day'
  `);
  
  for (const pag of amanha.rows) {
    if (pag.whatsapp) {
      await enviarMensagem({
        tipo: 'pagamento_lembrete',
        destino: pag.whatsapp,
        canal: 'whatsapp',
        dados: { nome: pag.nome, valor: pag.valor, data_vencimento: pag.data_vencimento, chave_pix: '157.909.727-80' }
      });
    }
  }
}

module.exports = {
  verificarPagamentosAtrasados,
  verificarContratosVencendo,
  verificarContratosAssinaturaExpirados,
  verificarPagamentosParaVencer
};
```

---

### Passo 1.7: Registrar cron jobs no server.js

**Arquivo:** `src/server.js` — adicionar no final, antes do `app.listen`

```javascript
// Cron jobs automáticos
const { verificarPagamentosAtrasados, verificarContratosVencendo, verificarContratosAssinaturaExpirados, verificarPagamentosParaVencer } = require('./src/services/cronjobs');

// A cada hora: contratos de assinatura expirados
setInterval(() => {
  verificarContratosAssinaturaExpirados().catch(e => console.error('[Cron] Erro:', e.message));
}, 60 * 60 * 1000);

// Diário: pagamentos atrasados (rodar uma vez por dia)
const rodarDiario = () => {
  verificarPagamentosAtrasados().catch(e => console.error('[Cron] Erro:', e.message));
  verificarContratosVencendo().catch(e => console.error('[Cron] Erro:', e.message));
  verificarPagamentosParaVencer().catch(e => console.error('[Cron] Erro:', e.message));
};

// Rodar imediatamente e depois a cada 24h
rodarDiario();
setInterval(rodarDiario, 24 * 60 * 60 * 1000);
```

---

### ✅ Checkpoint Fase 1
- [ ] Lead criado → admin notificado + cliente recebe WhatsApp
- [ ] Lead aprovado → cliente recebe link de assinatura por WhatsApp
- [ ] Contrato assinado → admin notificado + cliente recebe boas-vindas
- [ ] Pagamento atrasando → cliente recebe lembrete automático
- [ ] Pagamento atrasado → cliente recebe cobrança automática
- [ ] Contrato vencendo → alerta 30/15/7/3/1 dias antes
- [ ] Contrato de assinatura expirado → veículo liberado automaticamente

---

## FASE 2: PAINEL DO CLIENTE COMPLETO (GAP 7)

### Objetivo: Área do cliente com todas as funcionalidades necessárias
**Dependências:** Fase 1
**Tempo estimado:** 8-10h

---

### Passo 2.1: Criar rotas do painel do cliente

**Arquivo:** `src/routes/cliente.js` (REESCREVER COMPLETO)

**Rotas necessárias:**
```javascript
// ===================== DASHBOARD =====================
router.get('/dashboard', requireCliente, async (req, res) => { ... });

// ===================== PAGAMENTOS =====================
router.get('/pagamentos', requireCliente, async (req, res) => {
  // Histórico completo de pagamentos da locação ativa
  // Filtros: status (pendente, pago, atrasado), período
  // Ação: ver detalhes, copiar PIX
});

router.get('/pagamentos/:id', requireCliente, async (req, res) => {
  // Detalhes de um pagamento específico
  // Mostra: valor, vencimento, status, método, comprovante
});

// ===================== MEU VEÍCULO =====================
router.get('/veiculo', requireCliente, async (req, res) => {
  // Dados do veículo alugado
  // Mostra: modelo, placa, km rodado, km disponível, fotos
  // Alertas: manutenção próxima, documentação vencendo
});

// ===================== MEU CONTRATO =====================
router.get('/contrato', requireCliente, async (req, res) => {
  // Contrato ativo
  // Mostra: período, valor semanal, caução, status
  // Ação: solicitar renovação, baixar contrato
});

// ===================== SUPORTE =====================
router.get('/suporte', requireCliente, async (req, res) => {
  // Listar chamados do cliente
});

router.get('/suporte/novo', requireCliente, async (req, res) => {
  // Formulário de novo chamado
});

router.post('/suporte/novo', requireCliente, async (req, res) => {
  // Criar chamado
  const { tipo, assunto, descricao, prioridade } = req.body;
  await pool.query(
    "INSERT INTO chamados (cliente_id, tipo, assunto, descricao, prioridade, status) VALUES ($1,$2,$3,$4,$5,'aberto')",
    [req.session.user.id, tipo, assunto, descricao, prioridade || 'media']
  );
  // Notificar admin
  await criarNotificacao({
    tipo: 'chamado_novo',
    destinatario_tipo: 'admin',
    destinatario_id: 1,
    canal: 'sistema',
    dados: { assunto, cliente_nome: req.session.user.nome }
  });
  res.redirect('/cliente/suporte');
});

router.get('/suporte/:id', requireCliente, async (req, res) => {
  // Detalhes do chamado + respostas
});

// ===================== DOCUMENTOS =====================
router.get('/documentos', requireCliente, async (req, res) => {
  // Documentos do cliente: CNH, comprovante, contrato
  // Mostra: status, validade, opção de atualizar
});

// ===================== RENOVAÇÃO =====================
router.get('/renovacao', requireCliente, async (req, res) => {
  // Mostra contrato atual + opção de solicitar renovação
});

router.post('/renovacao/solicitar', requireCliente, async (req, res) => {
  // Criar solicitação de renovação
  const { nova_data_fim, observacoes } = req.body;
  const locacao = await pool.query('SELECT * FROM locacoes WHERE cliente_id = $1 AND status = \'ativa\' ORDER BY created_at DESC LIMIT 1', [req.session.user.id]);
  if (locacao.rows.length > 0) {
    await pool.query(
      "INSERT INTO renovacoes_solicitacoes (locacao_id, cliente_id, nova_data_fim, observacoes, status) VALUES ($1,$2,$3,$4,'pendente')",
      [locacao.rows[0].id, req.session.user.id, nova_data_fim, observacoes]
    );
    // Notificar admin
    await criarNotificacao({
      tipo: 'renovacao_solicitada',
      destinatario_tipo: 'admin',
      destinatario_id: 1,
      canal: 'sistema',
      dados: { cliente_nome: req.session.user.nome, locacao_id: locacao.rows[0].id }
    });
  }
  res.redirect('/cliente/renovacao?solicitado=true');
});

// ===================== NOTIFICAÇÕES =====================
router.get('/notificacoes', requireCliente, async (req, res) => {
  // Central de notificações do cliente
  const notificacoes = await pool.query(
    "SELECT * FROM notificacoes WHERE destinatario_tipo = 'cliente' AND destinatario_id = $1 ORDER BY created_at DESC LIMIT 50",
    [req.session.user.id]
  );
  res.render('cliente/notificacoes', { notificacoes: notificacoes.rows });
});

router.post('/notificacoes/:id/lida', requireCliente, async (req, res) => {
  await pool.query("UPDATE notificacoes SET status='lido', data_leitura=CURRENT_TIMESTAMP WHERE id=$1 AND destinatario_id=$2", [req.params.id, req.session.user.id]);
  res.redirect('/cliente/notificacoes');
});

// ===================== MEUS DADOS =====================
router.get('/meus-dados', requireCliente, async (req, res) => {
  const cliente = await pool.query('SELECT * FROM users WHERE id = $1', [req.session.user.id]);
  res.render('cliente/meus-dados', { cliente: cliente.rows[0] });
});

router.post('/meus-dados', requireCliente, async (req, res) => {
  const { nome, telefone, whatsapp, email, endereco, numero, bairro, cidade, estado } = req.body;
  await pool.query(
    'UPDATE users SET nome=$1, telefone=$2, whatsapp=$3, email=$4, endereco=$5, numero=$6, bairro=$7, cidade=$8, estado=$9 WHERE id=$10',
    [nome, telefone, whatsapp, email, endereco, numero, bairro, cidade, estado, req.session.user.id]
  );
  res.redirect('/cliente/meus-dados?salvo=true');
});
```

---

### Passo 2.2: Criar views do painel do cliente

**Arquivos a criar:**

#### 2.2.1 — `src/views/cliente/pagamentos.ejs`
```
Seções:
├── Filtros (status: todos/pendente/pago/atrasado)
├── Resumo (total pendente, total pago, próximo vencimento)
├── Tabela de pagamentos
│   ├── Semana | Vencimento | Valor | Status | Ação
│   ├── Pendentes: botão "Copiar PIX" / "Enviar comprovante"
│   ├── Pagos: badge verde + data pagamento
│   └── Atrasados: badge vermelho + juros
└── Paginação
```

#### 2.2.2 — `src/views/cliente/veiculo.ejs`
```
Seções:
├── Card do veículo (foto, modelo, placa, cor)
├── Informações técnicas (motor, câmbio, autonomia)
├── KM (rodado, disponível, próxima revisão)
├── Documentação (licenciamento, seguro — status)
└── Histórico de manutenções
```

#### 2.2.3 — `src/views/cliente/contrato.ejs`
```
Seções:
├── Dados do contrato (período, valor semanal, caução)
├── Status (dias restantes, status)
├── Cláusulas resumidas
├── Botão "Solicitar Renovação"
└── Botão "Baixar Contrato" (PDF)
```

#### 2.2.4 — `src/views/cliente/suporte.ejs`
```
Seções:
├── Botão "Novo Chamado"
├── Lista de chamados
│   ├── #ID | Assunto | Tipo | Status | Data
│   └── Link para detalhes
└── Filtros (status, tipo)
```

#### 2.2.5 — `src/views/cliente/suporte-form.ejs`
```
Seções:
├── Tipo (suporte, manutenção, reclamação, sugestão)
├── Assunto
├── Descrição (textarea)
├── Prioridade (baixa, média, alta, urgente)
└── Botão "Enviar"
```

#### 2.2.6 — `src/views/cliente/suporte-detalhe.ejs`
```
Seções:
├── Dados do chamado (assunto, tipo, status, prioridade)
├── Descrição original
├── Respostas (timeline)
└── Campo para adicionar comentário
```

#### 2.2.7 — `src/views/cliente/documentos.ejs`
```
Seções:
├── CNH (status, validade, opção de atualizar)
├── Comprovante de residência (status)
├── Contrato ativo (link para download)
└── Upload de novos documentos
```

#### 2.2.8 — `src/views/cliente/renovacao.ejs`
```
Seções:
├── Contrato atual (resumo)
├── Formulário de solicitação
│   ├── Nova data de término desejada
│   ├── Observações
│   └── Botão "Solicitar Renovação"
└── Histórico de renovações anteriores
```

#### 2.2.9 — `src/views/cliente/notificacoes.ejs`
```
Seções:
├── Filtro (todas/não lidas)
├── Lista de notificações
│   ├── Ícone por tipo
│   ├── Título + mensagem
│   ├── Data
│   └── Botão "Marcar como lida"
└── Botão "Marcar todas como lidas"
```

#### 2.2.10 — `src/views/cliente/meus-dados.ejs`
```
Seções:
├── Formulário editável
│   ├── Nome, Email, Telefone, WhatsApp
│   ├── Endereço completo
│   └── Botão "Salvar"
└── Dados não editáveis (CPF, CNH)
```

---

### Passo 2.3: Atualizar sidebar do cliente

**Arquivo:** `src/views/cliente/dashboard.ejs` (MODIFICAR sidebar)

**Nova sidebar:**
```html
<nav class="sidebar-nav">
  <a href="/cliente/dashboard" class="<%= path === '/cliente/dashboard' ? 'active' : '' %>">
    <svg>...</svg> Meu Painel
  </a>
  <a href="/cliente/pagamentos" class="<%= path.startsWith('/cliente/pagamentos') ? 'active' : '' %>">
    <svg>...</svg> Pagamentos
    <% if (typeof pendentes !== 'undefined' && pendentes > 0) { %>
      <span class="badge badge-danger"><%= pendentes %></span>
    <% } %>
  </a>
  <a href="/cliente/veiculo" class="<%= path === '/cliente/veiculo' ? 'active' : '' %>">
    <svg>...</svg> Meu Veículo
  </a>
  <a href="/cliente/contrato" class="<%= path === '/cliente/contrato' ? 'active' : '' %>">
    <svg>...</svg> Meu Contrato
  </a>
  <a href="/cliente/documentos" class="<%= path === '/cliente/documentos' ? 'active' : '' %>">
    <svg>...</svg> Documentos
  </a>
  <a href="/cliente/suporte" class="<%= path.startsWith('/cliente/suporte') ? 'active' : '' %>">
    <svg>...</svg> Suporte
  </a>
  <a href="/cliente/renovacao" class="<%= path === '/cliente/renovacao' ? 'active' : '' %>">
    <svg>...</svg> Renovação
  </a>
  <a href="/cliente/notificacoes" class="<%= path === '/cliente/notificacoes' ? 'active' : '' %>">
    <svg>...</svg> Notificações
    <% if (typeof naoLidas !== 'undefined' && naoLidas > 0) { %>
      <span class="badge badge-danger"><%= naoLidas %></span>
    <% } %>
  </a>
  <a href="/cliente/meus-dados" class="<%= path === '/cliente/meus-dados' ? 'active' : '' %>">
    <svg>...</svg> Meus Dados
  </a>
</nav>
```

---

### ✅ Checkpoint Fase 2
- [ ] Cliente pode ver todos os pagamentos (histórico completo)
- [ ] Cliente pode ver dados do veículo + km
- [ ] Cliente pode ver contrato ativo
- [ ] Cliente pode abrir chamados de suporte
- [ ] Cliente pode ver/gerenciar documentos
- [ ] Cliente pode solicitar renovação
- [ ] Cliente recebe notificações no painel
- [ ] Sidebar com todas as opções

---

## FASE 3: FLUXO DE ENCERRAMENTO + DEVOLUÇÃO (GAP 6)

### Objetivo: Módulo completo de encerramento de contrato e devolução de veículo
**Dependências:** Fase 1, 2
**Tempo estimado:** 6-8h

---

### Passo 3.1: Criar tabela de devoluções

```sql
CREATE TABLE IF NOT EXISTS devolucoes (
  id SERIAL PRIMARY KEY,
  locacao_id INTEGER REFERENCES locacoes(id),
  cliente_id INTEGER REFERENCES users(id),
  veiculo_id INTEGER REFERENCES veiculos(id),
  km_final INTEGER,
  km_excedido INTEGER DEFAULT 0,
  valor_km_excedido DECIMAL(10,2) DEFAULT 0,
  caucao_valor DECIMAL(10,2) DEFAULT 0,
  caucao_devolvida DECIMAL(10,2) DEFAULT 0,
  caucao_descontada DECIMAL(10,2) DEFAULT 0,
  motivo_desconto TEXT,
  status VARCHAR(20) DEFAULT 'pendente',
  data_devolucao TIMESTAMP,
  data_inspecao TIMESTAMP,
  admin_id INTEGER REFERENCES users(id),
  observacoes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS devolucao_inspecao (
  id SERIAL PRIMARY KEY,
  devolucao_id INTEGER REFERENCES devolucoes(id),
  item VARCHAR(100) NOT NULL,
  estado VARCHAR(20) NOT NULL, -- ok, danificado, ausente
  observacoes TEXT,
  foto_url VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS devolucao_fotos (
  id SERIAL PRIMARY KEY,
  devolucao_id INTEGER REFERENCES devolucoes(id),
  tipo VARCHAR(20) NOT NULL, -- antes, depois, dano
  url VARCHAR(255) NOT NULL,
  descricao TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS renovacoes_solicitacoes (
  id SERIAL PRIMARY KEY,
  locacao_id INTEGER REFERENCES locacoes(id),
  cliente_id INTEGER REFERENCES users(id),
  nova_data_fim DATE,
  observacoes TEXT,
  status VARCHAR(20) DEFAULT 'pendente',
  admin_resposta TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  responded_at TIMESTAMP
);
```

---

### Passo 3.2: Criar rotas de encerramento

**Arquivo:** `src/routes/admin.js` — adicionar novas rotas

```javascript
// ===================== ENCERRAMENTO DE CONTRATO =====================

// Formulário de encerramento
router.get('/contratos/:id/encerrar', requireAdmin, async (req, res) => {
  try {
    const contrato = await pool.query(`
      SELECT l.*, u.nome as cliente_nome, u.telefone, u.whatsapp,
             v.modelo as veiculo_modelo, v.placa as veiculo_placa, v.km_rodado
      FROM locacoes l
      JOIN users u ON l.cliente_id = u.id
      JOIN veiculos v ON l.veiculo_id = v.id
      WHERE l.id = $1
    `, [req.params.id]);
    
    if (contrato.rows.length === 0) return res.redirect('/admin/contratos');
    
    // Buscar multas pendentes
    const multas = await pool.query(
      "SELECT COALESCE(SUM(valor), 0) as total FROM multas WHERE locacao_id = $1 AND status = 'pendente'",
      [req.params.id]
    );
    
    // Buscar pagamentos pendentes
    const pendentes = await pool.query(
      "SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE locacao_id = $1 AND status IN ('pendente', 'atrasado')",
      [req.params.id]
    );
    
    res.render('admin/contrato-encerrar', {
      contrato: contrato.rows[0],
      multasPendentes: parseFloat(multas.rows[0].total) || 0,
      pagamentosPendentes: parseFloat(pendentes.rows[0].total) || 0
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

// Processar encerramento
router.post('/contratos/:id/encerrar', requireAdmin, async (req, res) => {
  try {
    const { km_final, observacoes } = req.body;
    const contrato = await pool.query('SELECT * FROM locacoes WHERE id = $1', [req.params.id]);
    if (contrato.rows.length === 0) return res.redirect('/admin/contratos');
    
    const c = contrato.rows[0];
    const kmFinal = parseInt(km_final) || 0;
    const kmInicial = c.km_inicial || 0;
    const kmRodado = kmFinal - kmInicial;
    
    // Calcular km excedido (se houver limite)
    // Por enquanto, sem limite — mas a estrutura está pronta
    
    // Criar registro de devolução
    const devolucao = await pool.query(
      "INSERT INTO devolucoes (locacao_id, cliente_id, veiculo_id, km_final, status, data_devolucao, admin_id, observacoes) VALUES ($1,$2,$3,$4,'inspecao',CURRENT_TIMESTAMP,$5,$6) RETURNING id",
      [c.id, c.cliente_id, c.veiculo_id, kmFinal, req.session.user.id, observacoes]
    );
    
    // Atualizar contrato
    await pool.query("UPDATE locacoes SET status='encerrada', km_atual=$1, data_fim_real=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=$2", [kmFinal, c.id]);
    
    // Atualizar veículo
    await pool.query("UPDATE veiculos SET estado='manutencao', km_rodado=$1, motorista_atual_id=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=$2", [kmFinal, c.veiculo_id]);
    
    // Notificar cliente
    await criarNotificacao({
      tipo: 'contrato_encerrado',
      destinatario_tipo: 'cliente',
      destinatario_id: c.cliente_id,
      canal: 'sistema',
      dados: { veiculo_modelo: c.veiculo_modelo, devolucao_id: devolucao.rows[0].id }
    });
    
    await logAction(req, 'close', 'contrato', c.id, 'Contrato encerrado. KM final: ' + kmFinal);
    
    res.redirect('/admin/contratos/' + req.params.id + '/devolucao/' + devolucao.rows[0].id);
  } catch (err) {
    console.error('[ENCERRAR]', err);
    res.redirect('/admin/contratos');
  }
});

// ===================== INSPEÇÃO DE DEVOLUÇÃO =====================

// Formulário de inspeção
router.get('/contratos/:id/devolucao/:devId', requireAdmin, async (req, res) => {
  try {
    const devolucao = await pool.query(`
      SELECT d.*, l.valor_semanal, l.caucao, l.caucao_pago,
             u.nome as cliente_nome, u.telefone,
             v.modelo as veiculo_modelo, v.placa as veiculo_placa
      FROM devolucoes d
      JOIN locacoes l ON d.locacao_id = l.id
      JOIN users u ON d.cliente_id = u.id
      JOIN veiculos v ON d.veiculo_id = v.id
      WHERE d.id = $1 AND d.locacao_id = $2
    `, [req.params.devId, req.params.id]);
    
    if (devolucao.rows.length === 0) return res.redirect('/admin/contratos');
    
    const inspecao = await pool.query('SELECT * FROM devolucao_inspecao WHERE devolucao_id = $1 ORDER BY id', [req.params.devId]);
    const fotos = await pool.query('SELECT * FROM devolucao_fotos WHERE devolucao_id = $1 ORDER BY tipo, created_at', [req.params.devId]);
    
    res.render('admin/devolucao-inspecao', {
      devolucao: devolucao.rows[0],
      inspecao: inspecao.rows,
      fotos: fotos.rows
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

// Salvar inspeção
router.post('/contratos/:id/devolucao/:devId/inspecao', requireAdmin, async (req, res) => {
  try {
    const { itens } = req.body; // Array de {item, estado, observacoes}
    
    if (itens) {
      for (const item of itens) {
        await pool.query(
          'INSERT INTO devolucao_inspecao (devolucao_id, item, estado, observacoes) VALUES ($1,$2,$3,$4)',
          [req.params.devId, item.nome, item.estado, item.observacoes || null]
        );
      }
    }
    
    await pool.query("UPDATE devolucoes SET status='avaliacao', data_inspecao=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=$1", [req.params.devId]);
    
    res.redirect('/admin/contratos/' + req.params.id + '/devolucao/' + req.params.devId);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

// Upload de fotos da devolução
router.post('/contratos/:id/devolucao/:devId/fotos', requireAdmin, upload.array('fotos', 10), async (req, res) => {
  try {
    if (req.files) {
      for (const file of req.files) {
        const { tipo, descricao } = req.body;
        await pool.query(
          'INSERT INTO devolucao_fotos (devolucao_id, tipo, url, descricao) VALUES ($1,$2,$3,$4)',
          [req.params.devId, tipo || 'depois', '/uploads/' + file.filename, descricao || null]
        );
      }
    }
    res.redirect('/admin/contratos/' + req.params.id + '/devolucao/' + req.params.devId);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

// Finalizar devolução (calcular custos, devolver caução)
router.post('/contratos/:id/devolucao/:devId/finalizar', requireAdmin, async (req, res) => {
  try {
    const { caucao_descontada, motivo_desconto } = req.body;
    
    const devolucao = await pool.query('SELECT * FROM devolucoes WHERE id = $1', [req.params.devId]);
    const d = devolucao.rows[0];
    
    const caucaoDevolvida = parseFloat(d.caucao_valor) - parseFloat(caucao_descontada || 0);
    
    await pool.query(
      "UPDATE devolucoes SET status='finalizada', caucao_descontada=$1, caucao_devolvida=$2, motivo_desconto=$3, updated_at=CURRENT_TIMESTAMP WHERE id=$4",
      [caucao_descontada || 0, caucaoDevolvida, motivo_desconto || null, req.params.devId]
    );
    
    // Veículo volta a ficar disponível (após inspeção/manutenção)
    await pool.query("UPDATE veiculos SET estado='disponivel', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [d.veiculo_id]);
    
    // Notificar cliente
    await criarNotificacao({
      tipo: 'devolucao_finalizada',
      destinatario_tipo: 'cliente',
      destinatario_id: d.cliente_id,
      canal: 'sistema',
      dados: { veiculo_modelo: d.veiculo_modelo, caucao_devolvida: caucaoDevolvida }
    });
    
    await logAction(req, 'finish_return', 'devolucao', req.params.devId, 'Devolução finalizada. Caução devolvida: R$ ' + caucaoDevolvida);
    
    res.redirect('/admin/contratos');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});
```

---

### Passo 3.3: Criar views de encerramento

#### 3.3.1 — `src/views/admin/contrato-encerrar.ejs`
```
Seções:
├── Resumo do contrato (cliente, veículo, período)
├── Resumo financeiro (caução, multas pendentes, pagamentos pendentes)
├── Formulário
│   ├── KM Final (input number)
│   ├── Observações (textarea)
│   └── Botão "Confirmar Encerramento"
└── Alerta: "Esta ação é irreversível"
```

#### 3.3.2 — `src/views/admin/devolucao-inspecao.ejs`
```
Seções:
├── Dados da devolução (cliente, veículo, km)
├── Checklist de inspeção
│   ├── Para cada item: [OK] [Danificado] [Ausente]
│   ├── Itens: Pneus, Motor, Carroceria, Interior, Vidros, 
│   │          Faróis, Documentos, Acessórios, Combustível
│   └── Campo de observações por item
├── Upload de fotos (antes/depois/danos)
├── Resumo financeiro
│   ├── Caução paga
│   ├── Multas pendentes
│   ├── Danos encontrados (estimativa)
│   ├── Valor a devolver
│   └── Campo "Desconto da caução" + motivo
└── Botão "Finalizar Devolução"
```

---

### ✅ Checkpoint Fase 3
- [ ] Admin pode encerrar contrato (com KM final)
- [ ] Admin pode fazer inspeção de devolução (checklist)
- [ ] Admin pode upload de fotos da devolução
- [ ] Sistema calcula automaticamente valor a devolver
- [ ] Cliente é notificado do encerramento
- [ ] Veículo volta a ficar disponível após devolução

---

## FASE 4: MELHORIAS ADMIN + DASHBOARD (GAP 8, 9, 10)

### Objetivo: Dashboard e listagens com ações contextuais e drill-down
**Dependências:** Fase 1, 2, 3
**Tempo estimado:** 6-8h

---

### Passo 4.1: Melhorar Dashboard Admin

**Arquivo:** `src/views/admin/dashboard.ejs` (MODIFICAR)

**Melhorias:**
```
ATUAL: Cards estáticos com números
NECESSÁRIO:
├── Cards clicáveis (cada card leva para a listagem filtrada)
│   ├── "X Leads novos" → /admin/leads?status=novo
│   ├── "X Locações ativas" → /admin/contratos?status=ativa
│   ├── "R$ X pendente" → /admin/financeiro/cobrancas?status=pendente
│   └── "X Multas pendentes" → /admin/multas?status=pendente
├── Ações rápidas
│   ├── "Aprovar leads" (se houver leads novos)
│   ├── "Cobrar atrasados" (se houver atrasos)
│   └── "Ver contratos vencendo" (se houver vencimentos)
├── Alertas com ações
│   ├── "Contrato #X vence em 3 dias" → [Renovar] [Encerrar]
│   ├── "Pagamento atrasado — Cliente X" → [Cobrar] [Bloquear]
│   └── "Lead aguardando há 47h" → [Aprovar] [Expirar]
└── Gráfico de receita (últimos 6 meses)
```

---

### Passo 4.2: Melhorar listagem de Leads

**Arquivo:** `src/views/admin/leads.ejs` (MODIFICAR)

**Melhorias:**
```
ATUAL: Tabela simples com filtro por status
NECESSÁRIO:
├── Busca por nome/email/CPF/WhatsApp
├── Ordenação (data, score, nome)
├── Ações em lote (checkbox + aprovar/reprovar múltiplos)
├── Indicadores visuais
│   ├── 🔴 Lead com contrato expirando (< 12h)
│   ├── 🟡 Lead com análise de perfil baixa
│   └── 🟢 Lead com análise de perfil alta
├── Coluna "Score" (do perfilAnalyzer)
├── Coluna "Contrato" (status + tempo restante)
└── Paginação
```

---

### Passo 4.3: Melhorar listagem de Contratos

**Arquivo:** `src/views/admin/contratos.ejs` (MODIFICAR)

**Melhorias:**
```
ATUAL: Tabela com dados básicos
NECESSÁRIO:
├── Filtros visuais (status, cliente, veículo)
├── Coluna "Dias restantes" (com barra de progresso)
├── Coluna "Pagamentos" (X/Y pagos, ou "2 atrasados")
├── Coluna "KM" (rodado / disponível)
├── Ações rápidas por linha
│   ├── [Renovar] — se faltam < 30 dias
│   ├── [Encerrar] — sempre disponível
│   ├── [Cobrar] — se há pagamentos pendentes
│   └── [Bloquear] — se inadimplente
├── Busca por cliente/veículo
└── Paginação
```

---

### Passo 4.4: Melhorar Detalhes do Lead

**Arquivo:** `src/views/admin/lead-detalhes.ejs` (MODIFICAR)

**Melhorias:**
```
ATUAL: Dados + análise + contrato
NECESSÁRIO:
├── Timeline visual do lead
│   ├── 📅 Criado em XX/XX
│   ├── 🔍 Analisado em XX/XX (score: 85)
│   ├── ✅ Aprovado em XX/XX
│   ├── 📄 Contrato enviado em XX/XX
│   └── ✍️ Assinado em XX/XX (ou ❌ Expirado)
├── Preview de documentos (inline, não só link)
│   ├── CNH: miniatura + dados extraídos
│   └── Comprovante: miniatura + endereço
├── Notas internas
│   ├── Campo para adicionar nota
│   ├── Histórico de notas (data, admin, texto)
│   └── Notas aparecem no perfil do cliente
├── Botão WhatsApp (abre wa.me com mensagem pré-preenchida)
├── Análise de perfil: rodar automaticamente ao abrir
└── Histórico de contatos (ligações, mensagens)
```

---

### Passo 4.5: Criar página de histórico do cliente

**Arquivo:** `src/views/admin/cliente-historico.ejs` (NOVO)

**Rota:** `GET /admin/clientes/:id/historico`

**Seções:**
```
├── Dados do cliente (card resumo)
├── Score do cliente (baseado em histórico)
│   ├── Pontualidade de pagamentos
│   ├── Multas recebidas
│   ├── Sinistros
│   ├── Renovações
│   └── Classificação: 🟢 Bom | 🟡 Regular | 🔴 Ruim
├── Timeline completa
│   ├── Contratos (todos, com status)
│   ├── Pagamentos (histórico completo)
│   ├── Multas (histórico)
│   ├── Chamados (histórico)
│   ├── Notas internas
│   └── Contatos registrados
├── Estatísticas
│   ├── Total gasto
│   ├── Média de atraso (dias)
│   ├── Veículos já alugados
│   └── Tempo como cliente
└── Ações
    ├── [Novo Contrato]
    ├── [Bloquear Cliente]
    └── [Exportar Histórico]
```

---

### Passo 4.6: Melhorar Relatórios

**Arquivo:** `src/views/admin/relatorios.ejs` (MODIFICAR)

**Melhorias:**
```
ATUAL: Tabelas de dados
NECESSÁRIO:
├── Filtro por período (data início/fim)
├── Gráficos
│   ├── Receita mensal (barras)
│   ├── Ocupação da frota (pizza)
│   ├── Inadimplência (linha temporal)
│   └── Multas por tipo (barras horizontais)
├── ROI por veículo
│   ├── Receita total do veículo
│   ├── Custos (manutenção + multas + seguro)
│   ├── Lucro líquido
│   └── Taxa de ocupação
├── Score de clientes
│   ├── Top 5 melhores (sempre pagam, sem multas)
│   └── Top 5 piores (atrasos, multas, sinistros)
└── Exportação (CSV, PDF)
```

---

### ✅ Checkpoint Fase 4
- [ ] Dashboard com cards clicáveis e ações rápidas
- [ ] Listagem de Leads com busca, ordenação, ações em lote
- [ ] Listagem de Contratos com filtros, dias restantes, ações rápidas
- [ ] Detalhes do Lead com timeline, preview de documentos, notas internas
- [ ] Histórico completo do cliente com score
- [ ] Relatórios com gráficos e ROI por veículo

---

## FASE 5: REGRAS AUTOMÁTICAS (GAP 5)

### Objetivo: Motor de regras para automação de operações
**Dependências:** Fase 1
**Tempo estimado:** 4-5h

---

### Passo 5.1: Criar executor de regras

**Arquivo:** `src/services/regras.js` (NOVO)

```javascript
// src/services/regras.js
const { pool } = require('../models/db');
const { enviarMensagem } = require('./mensagens');
const { criarNotificacao } = require('./notificacoes');

const REGRAS_PADRAO = [
  {
    nome: 'Alerta pagamento 7 dias atrasado',
    trigger: 'pagamento_atrasado',
    condicao: { dias_atraso: 7 },
    acao: 'notificar_cliente',
    params: { template: 'pagamento_atrasado', canal: 'whatsapp' }
  },
  {
    nome: 'Bloqueio 14 dias atrasado',
    trigger: 'pagamento_atrasado',
    condicao: { dias_atraso: 14 },
    acao: 'bloquear_veiculo',
    params: { motivo: 'Inadimplência: 14 dias de atraso' }
  },
  {
    nome: 'Alerta contrato 30 dias vencimento',
    trigger: 'contrato_vencendo',
    condicao: { dias_restantes: 30 },
    acao: 'notificar_ambos',
    params: { template: 'contrato_vencendo' }
  },
  {
    nome: 'Alerta CNH vencendo',
    trigger: 'cnh_vencendo',
    condicao: { dias_restantes: 30 },
    acao: 'notificar_cliente',
    params: { template: 'vencimento_cnh' }
  },
  {
    nome: 'Alerta licenciamento vencendo',
    trigger: 'licenciamento_vencendo',
    condicao: { dias_restantes: 15 },
    acao: 'notificar_admin',
    params: { template: 'vencimento_licenciamento' }
  },
  {
    nome: 'Manutenção por KM',
    trigger: 'km_manutencao',
    condicao: { proximo: 500 },
    acao: 'criar_chamado',
    params: { tipo: 'manutencao', prioridade: 'media' }
  }
];

async function executarRegras() {
  console.log('[Regras] Executando regras automáticas...');
  
  // Regra 1: Pagamentos 7 dias atrasados
  const atraso7 = await pool.query(`
    SELECT p.id, p.valor, p.data_vencimento, u.nome, u.telefone, u.whatsapp, l.veiculo_id
    FROM pagamentos p
    JOIN locacoes l ON p.locacao_id = l.id
    JOIN users u ON l.cliente_id = u.id
    WHERE p.status = 'atrasado'
    AND p.data_vencimento = CURRENT_DATE - INTERVAL '7 days'
  `);
  
  for (const pag of atraso7.rows) {
    if (pag.whatsapp) {
      await enviarMensagem({
        tipo: 'pagamento_atrasado',
        destino: pag.whatsapp,
        canal: 'whatsapp',
        dados: { nome: pag.nome, valor: pag.valor, data_vencimento: pag.data_vencimento, chave_pix: '157.909.727-80' }
      });
    }
  }
  
  // Regra 2: Bloqueio 14 dias
  const atraso14 = await pool.query(`
    SELECT DISTINCT l.id as locacao_id, l.cliente_id, l.veiculo_id, u.nome, u.whatsapp
    FROM pagamentos p
    JOIN locacoes l ON p.locacao_id = l.id
    JOIN users u ON l.cliente_id = u.id
    WHERE p.status = 'atrasado'
    AND p.data_vencimento <= CURRENT_DATE - INTERVAL '14 days'
    AND l.status = 'ativa'
  `);
  
  for (const loc of atraso14.rows) {
    // Bloquear veículo
    await pool.query("UPDATE veiculos SET estado='bloqueado', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [loc.veiculo_id]);
    await pool.query("INSERT INTO bloqueio_logs (veiculo_id, cliente_id, acao, motivo, admin_id) VALUES ($1,$2,'bloquear','Inadimplência: 14 dias de atraso',1)", [loc.veiculo_id, loc.cliente_id]);
    
    // Notificar cliente
    if (loc.whatsapp) {
      await enviarMensagem({
        tipo: 'pagamento_atrasado',
        destino: loc.whatsapp,
        canal: 'whatsapp',
        dados: { nome: loc.nome, motivo: 'Veículo bloqueado por inadimplência (14 dias)', chave_pix: '157.909.727-80' }
      });
    }
    
    await criarNotificacao({
      tipo: 'bloqueio',
      destinatario_tipo: 'admin',
      destinatario_id: 1,
      canal: 'sistema',
      dados: { cliente_nome: loc.nome, motivo: 'Bloqueio automático: 14 dias inadimplência' }
    });
  }
  
  console.log(`[Regras] ${atraso7.rows.length} alertas enviados, ${atraso14.rows.length} bloqueios aplicados`);
}

module.exports = { executarRegras, REGRAS_PADRAO };
```

---

### Passo 5.2: Integrar regras no cron

**Arquivo:** `src/services/cronjobs.js` — adicionar:
```javascript
const { executarRegras } = require('./regras');

// No rodarDiario():
await executarRegras().catch(e => console.error('[Regras] Erro:', e.message));
```

---

### ✅ Checkpoint Fase 5
- [ ] Pagamento 7 dias atraso → WhatsApp automático
- [ ] Pagamento 14 dias atraso → Bloqueio automático + notificação
- [ ] Contrato 30 dias vencimento → Alerta para cliente e admin
- [ ] CNH 30 dias vencimento → Alerta para cliente
- [ ] Licenciamento 15 dias → Alerta para admin
- [ ] KM próximo da manutenção → Chamado automático

---

## FASE 6: MELHORIAS DE UX/UI

### Objetivo: Polir a experiência do usuário
**Dependências:** Todas as anteriores
**Tempo estimado:** 4-6h

---

### Passo 6.1: Melhorar Landing Page

**Arquivo:** `src/views/public/index.ejs` (MODIFICAR)

**Adicionar:**
```
├── Seção "Como Funciona" (3 passos)
│   ├── 1. Escolha seu veículo
│   ├── 2. Envie seus documentos
│   └── 3. Assine e retire
├── Seção "Vantagens"
│   ├── Sem burocracia
│   ├── Aprovação rápida
│   └── Veículo garantido
├── Calculadora de preço (interativa)
│   ├── Selecione o veículo
│   ├── Quantas semanas?
│   └── "A partir de R$ X/semana"
├── FAQ (accordion)
│   ├── "Preciso de caução?"
│   ├── "Qual o prazo mínimo?"
│   ├── "Posso renovar?"
│   └── "E se eu atrasar?"
└── Widget de WhatsApp flutuante
```

---

### Passo 6.2: Melhorar Catálogo

**Arquivo:** `src/views/public/catalogo.ejs` (MODIFICAR)

**Adicionar:**
```
├── Filtro por faixa de preço
├── Indicação de preço por semana
├── Badge "Disponível" / "Reservado"
├── Comparação (checkbox para comparar 2+ veículos)
└── Ordenação (preço, popularidade, nome)
```

---

### Passo 6.3: Melhorar página de Interesse

**Arquivo:** `src/views/public/interesse.ejs` (MODIFICAR)

**Adicionar:**
```
├── Validação frontend (campos obrigatórios)
├── Verificação de duplicidade (AJAX: "Já existe um pedido com este email")
├── Barra de progresso do upload + extração IA
├── Confirmação visual clara após envio
│   ├── "Recebido com sucesso!"
│   ├── "Em breve entraremos em contato"
│   └── "Acompanhe seu pedido" (com token)
└── Link para "Acompanhar Meu Pedido"
```

---

### Passo 6.4: Criar página "Acompanhar Pedido"

**Arquivo:** `src/views/public/acompanhar-pedido.ejs` (NOVO)
**Rota:** `GET /pedido/acompanhar/:token` (server.js)

**Seções:**
```
├── Busca por token/email
├── Status do pedido (timeline visual)
│   ├── ✅ Pedido recebido
│   ├── ⏳ Em análise
│   ├── 📄 Contrato gerado (com link para assinar)
│   ├── ✅ Contrato assinado
│   └── 🚗 Veículo liberado
├── Dados do veículo (se aprovado)
└── Contato (WhatsApp da locadora)
```

---

### ✅ Checkpoint Fase 6
- [ ] Landing page com "Como Funciona" + FAQ + calculadora
- [ ] Catálogo com filtro de preço + comparação
- [ ] Formulário de interesse com validação + feedback
- [ ] Página "Acompanhar Pedido" para leads

---

## 📊 RESUMO DO PLANO

| Fase | Objetivo | Tempo | Gaps Resolvidos |
|------|----------|-------|-----------------|
| **1** | Notificações + Comunicação | 6-8h | GAP 1, 2, 4, 5 |
| **2** | Painel do Cliente Completo | 8-10h | GAP 7 |
| **3** | Encerramento + Devolução | 6-8h | GAP 6 |
| **4** | Melhorias Admin + Dashboard | 6-8h | GAP 8, 9, 10 |
| **5** | Regras Automáticas | 4-5h | GAP 5 |
| **6** | Melhorias UX/UI | 4-6h | Experiência |
| **TOTAL** | | **34-45h** | **Todos os 10 gaps** |

---

## 🚀 ORDEM DE EXECUÇÃO RECOMENDADA

```
Semana 1: Fase 1 (Notificações) + Fase 5 (Regras)
          → Fluxo de comunicação funcional
          → Automação básica rodando

Semana 2: Fase 2 (Painel do Cliente)
          → Cliente tem autonomia completa
          → Suporte via chamados

Semana 3: Fase 3 (Encerramento) + Fase 4 (Admin)
          → Ciclo de vida completo
          → Dashboard acionável

Semana 4: Fase 6 (UX/UI) + Testes + Ajustes
          → Polimento final
          → Testes end-to-end
```

---

> **Documento criado:** 21/05/2026
> **Próximo passo:** Iniciar Fase 1 — Notificações + Comunicação
