/**
 * =============================================
 * MOTOR DE REGRAS AUTOMÁTICAS — LUMINA
 * =============================================
 * 
 * Cada regra é uma função que verifica uma condição
 * e executa ações (notificações, alertas, bloqueios, etc.)
 * 
 * Regras são executadas pelo cronjobs.js em intervalos definidos.
 * Para adicionar uma nova regra, crie uma função e adicione ao
 * array `TodasRegras` no final do arquivo.
 */

const { pool } = require('../models/db');
const { criarNotificacao } = require('./notificacoes');
const { enviarMensagem } = require('./mensagens');
const { registrarEvento } = require('./leadTimeline');

// =============================================
// UTILITÁRIOS
// =============================================

async function notificarCliente({ cliente_id, tipo, dados, canais = ['sistema'] }) {
  const cliente = await pool.query('SELECT id, nome, email, whatsapp, telefone FROM users WHERE id = $1', [cliente_id]);
  if (cliente.rows.length === 0) return;
  const c = cliente.rows[0];

  // Notificação no sistema
  if (canais.includes('sistema')) {
    await criarNotificacao({
      tipo,
      destinatario_tipo: 'cliente',
      destinatario_id: cliente_id,
      canal: 'sistema',
      dados: { cliente_nome: c.nome, ...dados }
    });
  }

  // WhatsApp
  if (canais.includes('whatsapp') && c.whatsapp) {
    await enviarMensagem({
      tipo,
      destino: c.whatsapp,
      canal: 'whatsapp',
      dados: { nome: c.nome, ...dados }
    });
  }
}

async function notificarAdmin({ tipo, dados }) {
  await criarNotificacao({
    tipo,
    destinatario_tipo: 'admin',
    destinatario_id: null,
    canal: 'sistema',
    dados
  });
}

// =============================================
// REGRA 1: ALERTA DE CONTRATO VENCENDO (7 dias)
// =============================================

async function regraContratoVencendo7Dias() {
  const resultados = { regra: 'contrato_vencendo_7dias', alertas: 0 };

  try {
    const contratos = await pool.query(`
      SELECT l.id, l.cliente_id, l.data_fim_prevista,
             u.nome as cliente_nome, u.whatsapp,
             (l.data_fim_prevista - CURRENT_DATE) as dias_restantes
      FROM locacoes l
      JOIN users u ON l.cliente_id = u.id
      WHERE l.status = 'ativa'
      AND (l.data_fim_prevista - CURRENT_DATE) = 7
    `);

    for (const c of contratos.rows) {
      await notificarCliente({
        cliente_id: c.cliente_id,
        tipo: 'contrato_vencendo',
        dados: {
          dias_restantes: 7,
          data_fim: c.data_fim_prevista,
          cliente_nome: c.cliente_nome
        },
        canais: ['sistema', 'whatsapp']
      });
      resultados.alertas++;
    }

    if (resultados.alertas > 0) {
      await notificarAdmin({
        tipo: 'contrato_vencendo',
        dados: { total_alertas: resultados.alertas, dias_antes: 7 }
      });
    }

    console.log(`[Regra] Contrato vencendo 7 dias: ${resultados.alertas} alerta(s)`);
  } catch (err) {
    console.error('[Regra] Erro contrato_vencendo_7dias:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 2: ALERTA DE CONTRATO VENCENDO (3 dias)
// =============================================

async function regraContratoVencendo3Dias() {
  const resultados = { regra: 'contrato_vencendo_3dias', alertas: 0 };

  try {
    const contratos = await pool.query(`
      SELECT l.id, l.cliente_id, l.data_fim_prevista,
             u.nome as cliente_nome, u.whatsapp,
             (l.data_fim_prevista - CURRENT_DATE) as dias_restantes
      FROM locacoes l
      JOIN users u ON l.cliente_id = u.id
      WHERE l.status = 'ativa'
      AND (l.data_fim_prevista - CURRENT_DATE) = 3
    `);

    for (const c of contratos.rows) {
      await notificarCliente({
        cliente_id: c.cliente_id,
        tipo: 'contrato_vencendo',
        dados: {
          dias_restantes: 3,
          data_fim: c.data_fim_prevista,
          cliente_nome: c.cliente_nome
        },
        canais: ['sistema', 'whatsapp']
      });
      resultados.alertas++;
    }

    console.log(`[Regra] Contrato vencendo 3 dias: ${resultados.alertas} alerta(s)`);
  } catch (err) {
    console.error('[Regra] Erro contrato_vencendo_3dias:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 3: CNH VENCENDO (30 dias antes)
// =============================================

async function raVencendoCNH30Dias() {
  const resultados = { regra: 'cnh_vencendo_30dias', alertas: 0 };

  try {
    const clientes = await pool.query(`
      SELECT id, nome, whatsapp, cnh_validade
      FROM users
      WHERE role = 'cliente'
      AND ativo = true
      AND cnh_validade IS NOT NULL
      AND (cnh_validade - CURRENT_DATE) BETWEEN 0 AND 30
    `);

    for (const c of clientes.rows) {
      const dias = Math.floor((new Date(c.cnh_validade) - new Date()) / (1000 * 60 * 60 * 24));

      await notificarCliente({
        cliente_id: c.id,
        tipo: 'vencimento_cnh',
        dados: {
          cliente_nome: c.nome,
          data_validade: c.cnh_validade,
          dias_restantes: dias
        },
        canais: ['sistema', 'whatsapp']
      });
      resultados.alertas++;
    }

    if (resultados.alertas > 0) {
      console.log(`[Regra] CNH vencendo 30 dias: ${resultados.alertas} alerta(s)`);
    }
  } catch (err) {
    console.error('[Regra] Erro cnh_vencendo_30dias:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 4: CNH VENCENDO (7 dias antes)
// =============================================

async function regraVencendoCNH7Dias() {
  const resultados = { regra: 'cnh_vencendo_7dias', alertas: 0, criticos: 0 };

  try {
    const clientes = await pool.query(`
      SELECT id, nome, whatsapp, cnh_validade
      FROM users
      WHERE role = 'cliente'
      AND ativo = true
      AND cnh_validade IS NOT NULL
      AND (cnh_validade - CURRENT_DATE) BETWEEN 0 AND 7
    `);

    for (const c of clientes.rows) {
      const dias = Math.floor((new Date(c.cnh_validade) - new Date()) / (1000 * 60 * 60 * 24));

      await notificarCliente({
        cliente_id: c.id,
        tipo: 'vencimento_cnh',
        dados: {
          cliente_nome: c.nome,
          data_validade: c.cnh_validade,
          dias_restantes: dias,
          urgente: dias <= 3
        },
        canais: ['sistema', 'whatsapp']
      });

      // Se CNH venceu ou vence em até 3 dias, notificar admin para possível bloqueio
      if (dias <= 3) {
        resultados.criticos++;
        await notificarAdmin({
          tipo: 'vencimento_cnh',
          dados: {
            cliente_nome: c.nome,
            cnh_validade: c.cnh_validade,
            dias_restantes: dias,
            urgente: true
          }
        });
      }

      resultados.alertas++;
    }

    if (resultados.alertas > 0) {
      console.log(`[Regra] CNH vencendo 7 dias: ${resultados.alertas} alerta(s), ${resultados.criticos} crítico(s)`);
    }
  } catch (err) {
    console.error('[Regra] Erro cnh_vencendo_7dias:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 5: LICENCIAMENTO A VENCER (30 dias)
// =============================================

async function regraLicenciamentoAVencer() {
  const resultados = { regra: 'licenciamento_avencer', alertas: 0 };

  try {
    const veiculos = await pool.query(`
      SELECT id, modelo, placa, vencimento_licenciamento
      FROM veiculos
      WHERE ativo = true
      AND vencimento_licenciamento IS NOT NULL
      AND (vencimento_licenciamento - CURRENT_DATE) BETWEEN 0 AND 30
    `);

    for (const v of veiculos.rows) {
      const dias = Math.floor((new Date(v.vencimento_licenciamento) - new Date()) / (1000 * 60 * 60 * 24));

      await notificarAdmin({
        tipo: 'vencimento_licenciamento',
        dados: {
          veiculo_modelo: v.modelo,
          veiculo_placa: v.placa,
          data_vencimento: v.vencimento_licenciamento,
          dias_restantes: dias
        }
      });
      resultados.alertas++;
    }

    if (resultados.alertas > 0) {
      console.log(`[Regra] Licenciamento a vencer: ${resultados.alertas} alerta(s)`);
    }
  } catch (err) {
    console.error('[Regra] Erro licenciamento_avencer:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 6: MANUTENÇÃO POR KM
// =============================================

async function regraManutencaoPorKM() {
  const resultados = { regra: 'manutencao_por_km', alertas: 0 };

  try {
    // Buscar veículos que atingiram ou ultrapassaram o limite de KM para manutenção
    const veiculos = await pool.query(`
      SELECT v.id, v.modelo, v.placa, v.km_rodado, v.km_proxima_manutencao,
             l.cliente_id, u.nome as cliente_nome, u.whatsapp
      FROM veiculos v
      LEFT JOIN locacoes l ON l.veiculo_id = v.id AND l.status = 'ativa'
      LEFT JOIN users u ON l.cliente_id = u.id
      WHERE v.ativo = true
      AND v.km_proxima_manutencao IS NOT NULL
      AND v.km_rodado IS NOT NULL
      AND v.km_rodado >= v.km_proxima_manutencao - 500
      AND NOT EXISTS (
        SELECT 1 FROM manutencao_historico mh
        WHERE mh.veiculo_id = v.id
        AND mh.km_realizacao IS NOT NULL
        AND mh.km_realizacao >= v.km_rodado - 500
      )
    `);

    for (const v of veiculos.rows) {
      const kmRestante = v.km_proxima_manutencao - v.km_atual;

      // Notificar admin
      await notificarAdmin({
        tipo: 'manutencao_proxima',
        dados: {
          veiculo_modelo: v.modelo,
          veiculo_placa: v.placa,
          km_atual: v.km_rodado,
          km_proxima_manutencao: v.km_proxima_manutencao,
          km_restante: Math.max(0, kmRestante)
        }
      });

      // Notificar cliente se veículo está locado
      if (v.cliente_id) {
        await notificarCliente({
          cliente_id: v.cliente_id,
          tipo: 'manutencao_proxima',
          dados: {
            cliente_nome: v.cliente_nome,
            veiculo_modelo: v.modelo,
            veiculo_placa: v.placa,
            km_restante: Math.max(0, kmRestante)
          },
          canais: ['sistema', 'whatsapp']
        });
      }

      resultados.alertas++;
    }

    if (resultados.alertas > 0) {
      console.log(`[Regra] Manutenção por KM: ${resultados.alertas} alerta(s)`);
    }
  } catch (err) {
    console.error('[Regra] Erro manutencao_por_km:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 7: BLOQUEIO AUTOMÁTICO POR INADIMPLÊNCIA (14 dias)
// =============================================

async function regraBloqueioInadimplencia() {
  const resultados = { regra: 'bloqueio_inadimplencia', bloqueados: 0 };

  try {
    // Clientes com pagamentos atrasados há mais de 14 dias
    const inadimplentes = await pool.query(`
      SELECT DISTINCT l.cliente_id, u.nome as cliente_nome, u.whatsapp,
             MIN(p.data_vencimento) as primeiro_atraso,
             COUNT(*) as qtd_atrasados,
             SUM(p.valor - COALESCE(p.valor_pago, 0)) as total_devido
      FROM pagamentos p
      JOIN locacoes l ON p.locacao_id = l.id
      JOIN users u ON l.cliente_id = u.id
      WHERE p.status = 'atrasado'
      AND p.data_vencimento < CURRENT_DATE - INTERVAL '14 days'
      AND l.status = 'ativa'
      GROUP BY l.cliente_id, u.nome, u.whatsapp
    `);

    for (const inad of inadimplentes.rows) {
      // Notificar admin sobre bloqueio
      await notificarAdmin({
        tipo: 'bloqueio',
        dados: {
          cliente_nome: inad.cliente_nome,
          motivo: 'Inadimplência há mais de 14 dias',
          dias_atraso: Math.floor((new Date() - new Date(inad.primeiro_atraso)) / (1000 * 60 * 60 * 24)),
          total_devido: inad.total_devido,
          qtd_atrasados: inad.qtd_atrasados
        }
      });

      // Notificar cliente sobre possível bloqueio
      await notificarCliente({
        cliente_id: inad.cliente_id,
        tipo: 'bloqueio',
        dados: {
          cliente_nome: inad.cliente_nome,
          motivo: 'Inadimplência há mais de 14 dias. Regularize para evitar bloqueio do veículo.',
          total_devido: inad.total_devido
        },
        canais: ['sistema', 'whatsapp']
      });

      resultados.bloqueados++;
    }

    if (resultados.bloqueados > 0) {
      console.log(`[Regra] Bloqueio inadimplência: ${resultados.bloqueados} cliente(s) notificado(s)`);
    }
  } catch (err) {
    console.error('[Regra] Erro bloqueio_inadimplencia:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// REGRA 8: CONTRATO ASSINATURA EXPIRADO (48h)
// =============================================

async function regraContratoAssinaturaExpirado() {
  const resultados = { regra: 'contrato_assinatura_expirado', expirados: 0 };

  try {
    const expirados = await pool.query(`
      SELECT l.id as locacao_id, l.lead_id, l.veiculo_id,
             leads.nome as lead_nome, leads.email as lead_email
      FROM locacoes l
      JOIN leads ON l.lead_id = leads.id
      WHERE l.status = 'aguardando_assinatura'
      AND leads.contrato_enviado_em < CURRENT_TIMESTAMP - INTERVAL '48 hours'
      AND leads.contrato_status = 'aguardando_assinatura'
    `);

    for (const exp of expirados.rows) {
      // Atualizar lead para expirado
      await pool.query(
        "UPDATE leads SET status = 'expirado', contrato_status = 'expirado', contrato_expirado_em = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [exp.lead_id]
      );

      // Atualizar locação para cancelada
      await pool.query(
        "UPDATE locacoes SET status = 'cancelada', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [exp.locacao_id]
      );

      // Liberar veículo se estava reservado
      if (exp.veiculo_id) {
        const reservadoPorOutro = await pool.query(
          "SELECT COUNT(*) FROM leads WHERE veiculo_id = $1 AND status IN ('novo', 'aprovado') AND id != $2",
          [exp.veiculo_id, exp.lead_id]
        );
        if (parseInt(reservadoPorOutro.rows[0].count) === 0) {
          await pool.query(
            "UPDATE veiculos SET estado = 'disponivel', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND estado = 'reservado'",
            [exp.veiculo_id]
          );
        }
      }

      await notificarAdmin({
        tipo: 'contrato_criado',
        dados: {
          lead_nome: exp.lead_nome,
          mensagem: 'Contrato expirado (48h) — Lead: ' + exp.lead_nome + '. Veículo liberado.'
        }
      });

      resultados.expirados++;
    }

    if (resultados.expirados > 0) {
      console.log(`[Regra] Contrato assinatura expirado: ${resultados.expirados} expirado(s)`);
    }
  } catch (err) {
    console.error('[Regra] Erro contrato_assinatura_expirado:', err.message);
    resultados.erro = err.message;
  }

  return resultados;
}

// =============================================
// TODAS AS REGRAS
// =============================================

const TodasRegras = [
  { nome: 'cnh_vencendo_30dias', funcao: raVencendoCNH30Dias, descricao: 'Alerta CNH vencendo em até 30 dias' },
  { nome: 'cnh_vencendo_7dias', funcao: regraVencendoCNH7Dias, descricao: 'Alerta CNH vencendo em até 7 dias + admin crítico se ≤3 dias' },
  { nome: 'contrato_vencendo_7dias', funcao: regraContratoVencendo7Dias, descricao: 'Alerta contrato vencendo em 7 dias' },
  { nome: 'contrato_vencendo_3dias', funcao: regraContratoVencendo3Dias, descricao: 'Alerta contrato vencendo em 3 dias' },
  { nome: 'licenciamento_avencer', funcao: regraLicenciamentoAVencer, descricao: 'Alerta licenciamento vencendo em até 30 dias' },
  { nome: 'manutencao_por_km', funcao: regraManutencaoPorKM, descricao: 'Alerta manutenção por KM atingido' },
  { nome: 'bloqueio_inadimplencia', funcao: regraBloqueioInadimplencia, descricao: 'Alerta bloqueio por inadimplência >14 dias' },
  { nome: 'contrato_assinatura_expirado', funcao: regraContratoAssinaturaExpirado, descricao: 'Expirar contratos não assinados em 48h' }
];

// =============================================
// EXECUTAR TODAS AS REGRAS
// =============================================

async function executarTodasRegras() {
  const inicio = Date.now();
  const resultados = [];

  console.log('[Regras] Executando motor de regras automáticas...');

  for (const regra of TodasRegras) {
    try {
      const resultado = await regra.funcao();
      resultados.push({ nome: regra.nome, ...resultado });
    } catch (err) {
      console.error(`[Regra] Erro em ${regra.nome}:`, err.message);
      resultados.push({ nome: regra.nome, erro: err.message });
    }
  }

  const duracao = ((Date.now() - inicio) / 1000).toFixed(1);
  console.log(`[Regras] Motor concluído em ${duracao}s — ${resultados.length} regras executadas`);

  return { resultados, duracao: parseFloat(duracao) };
}

// =============================================
// EXECUTAR REGRA INDIVIDUAL (para debug/admin)
// =============================================

async function executarRegra(nome) {
  const regra = TodasRegras.find(r => r.nome === nome);
  if (!regra) {
    return { erro: `Regra "${nome}" não encontrada` };
  }
  return await regra.funcao();
}

module.exports = {
  executarTodasRegras,
  executarRegra,
  TodasRegras,
  // Exportar individuais para uso direto
  regraContratoVencendo7Dias,
  regraContratoVencendo3Dias,
  raVencendoCNH30Dias,
  regraVencendoCNH7Dias,
  regraLicenciamentoAVencer,
  regraManutencaoPorKM,
  regraBloqueioInadimplencia,
  regraContratoAssinaturaExpirado
};
