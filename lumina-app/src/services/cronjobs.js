const { pool } = require('../models/db');
const { enviarMensagem } = require('./mensagens');
const { criarNotificacao } = require('./notificacoes');

// ===================== VERIFICAR PAGAMENTOS ATRASADOS =====================

async function verificarPagamentosAtrasados() {
  try {
    // Marcar pagamentos vencidos como atrasados
    const result = await pool.query(
      "UPDATE pagamentos SET status='atrasado', updated_at=CURRENT_TIMESTAMP WHERE status='pendente' AND data_vencimento < CURRENT_DATE RETURNING id, locacao_id, valor, data_vencimento"
    );

    if (result.rows.length > 0) {
      console.log(`[Cron] ${result.rows.length} pagamentos marcados como atrasados`);

      // Notificar cada cliente
      for (const pag of result.rows) {
        const loc = await pool.query(
          'SELECT l.cliente_id, u.nome, u.telefone, u.whatsapp FROM locacoes l JOIN users u ON l.cliente_id = u.id WHERE l.id = $1',
          [pag.locacao_id]
        );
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

    return result.rows.length;
  } catch (err) {
    console.error('[Cron] Erro ao verificar atrasados:', err.message);
    return 0;
  }
}

// ===================== VERIFICAR CONTRATOS VENCENDO =====================

async function verificarContratosVencendo() {
  try {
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

    return alertas.rows.length;
  } catch (err) {
    console.error('[Cron] Erro ao verificar vencimentos:', err.message);
    return 0;
  }
}

// ===================== VERIFICAR CONTRATOS DE ASSINATURA EXPIRADOS =====================

async function verificarContratosAssinaturaExpirados() {
  try {
    const expirados = await pool.query(`
      SELECT c.id, c.lead_id, c.locacao_id, c.veiculo_id, l.nome, l.whatsapp
      FROM contratos c
      JOIN leads l ON c.lead_id = l.id
      WHERE c.status = 'aguardando_assinatura'
      AND c.data_expiracao < NOW()
    `);

    for (const ct of expirados.rows) {
      await pool.query("UPDATE contratos SET status='expirado', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [ct.id]);
      await pool.query("UPDATE leads SET status='expirado', contrato_status='expirado', contrato_expirado_em=CURRENT_TIMESTAMP WHERE id=$1", [ct.lead_id]);
      await pool.query("UPDATE locacoes SET status='cancelada' WHERE id=$1", [ct.locacao_id]);

      if (ct.veiculo_id) {
        await pool.query("UPDATE veiculos SET estado='disponivel', motorista_atual_id=NULL WHERE id=$1", [ct.veiculo_id]);
      }

      console.log(`[Cron] Contrato #${ct.id} expirado — veículo liberado`);
    }

    return expirados.rows.length;
  } catch (err) {
    console.error('[Cron] Erro ao verificar expirados:', err.message);
    return 0;
  }
}

// ===================== VERIFICAR PAGAMENTOS PARA VENCER (AMANHÃ) =====================

async function verificarPagamentosParaVencer() {
  try {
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

    if (amanha.rows.length > 0) {
      console.log(`[Cron] ${amanha.rows.length} lembretes de pagamento enviados`);
    }

    return amanha.rows.length;
  } catch (err) {
    console.error('[Cron] Erro ao verificar lembretes:', err.message);
    return 0;
  }
}

// ===================== EXECUTAR TODAS AS REGRAS =====================

async function executarRegras() {
  console.log('[Regras] Executando regras automáticas...');

  try {
    // Regra: Bloqueio automático 14 dias de atraso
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
      await pool.query("UPDATE veiculos SET estado='bloqueado', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [loc.veiculo_id]);
      await pool.query(
        "INSERT INTO bloqueio_logs (veiculo_id, cliente_id, acao, motivo, admin_id) VALUES ($1,$2,'bloquear','Inadimplência: 14 dias de atraso',1)",
        [loc.veiculo_id, loc.cliente_id]
      );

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

      console.log(`[Regras] Veículo #${loc.veiculo_id} bloqueado — cliente ${loc.nome}`);
    }

    console.log(`[Regras] ${atraso14.rows.length} bloqueios aplicados`);
  } catch (err) {
    console.error('[Regras] Erro:', err.message);
  }
}

// ===================== ROTINA DIÁRIA =====================

async function rotinaDiaria() {
  console.log('[Cron] Iniciando rotina diária...');
  const inicio = Date.now();

  const atrasados = await verificarPagamentosAtrasados();
  const vencendo = await verificarContratosVencendo();
  const lembretes = await verificarPagamentosParaVencer();
  await executarRegras();

  const tempo = ((Date.now() - inicio) / 1000).toFixed(1);
  console.log(`[Cron] Rotina diária concluída em ${tempo}s — atrasados: ${atrasados}, vencendo: ${vencendo}, lembretes: ${lembretes}`);
}

module.exports = {
  verificarPagamentosAtrasados,
  verificarContratosVencendo,
  verificarContratosAssinaturaExpirados,
  verificarPagamentosParaVencer,
  executarRegras,
  rotinaDiaria,
  regras: require('./regras')
};
