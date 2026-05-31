const { pool } = require('../models/db');

// ===================== TEMPLATES DE MENSAGENS =====================

const TEMPLATES = {
  lead_criado_cliente: {
    whatsapp: (dados) => `Olá ${dados.nome}! 👋\n\nRecebemos seu interesse no ${dados.veiculo_modelo || 'nosso veículo'}. Em breve nossa equipe entrará em contato para análise.\n\n_Lumina Mobilidade_ ⚡`,
  },
  contrato_aprovado: {
    whatsapp: (dados) => `🎉 ${dados.nome}, seu contrato está pronto!\n\nAssine agora (válido por 48h):\n${dados.link_assinatura}\n\nVeículo: ${dados.veiculo_modelo}\nPeríodo: ${dados.data_inicio} a ${dados.data_fim}\nValor semanal: R$ ${dados.valor_semanal}\n\n_Lumina Mobilidade_ ⚡`,
  },
  contrato_assinado_admin: {
    whatsapp: (dados) => `✅ Contrato assinado!\n\nCliente: ${dados.cliente_nome}\nVeículo: ${dados.veiculo_modelo} (${dados.veiculo_placa})\nPeríodo: ${dados.data_inicio} a ${dados.data_fim}\n\nAcesse: ${dados.link_admin}`,
  },
  contrato_assinado_cliente: {
    whatsapp: (dados) => `✅ Contrato confirmado!\n\nSeu veículo ${dados.veiculo_modelo} já está liberado.\n\nAcesse seu painel:\n${dados.link_login}\nLogin: ${dados.email}\nSenha: ${dados.senha}\n\n_Lumina Mobilidade_ ⚡`,
  },
  pagamento_lembrete: {
    whatsapp: (dados) => `💡 Lembrete: seu pagamento de R$ ${dados.valor} vence amanhã (${dados.data_vencimento}).\n\nChave PIX: ${dados.chave_pix}\n\nEvite juros! 🚗`,
  },
  pagamento_atrasado: {
    whatsapp: (dados) => `⚠️ ${dados.nome}, seu pagamento de R$ ${dados.valor} está em atraso desde ${dados.data_vencimento}.\n\nRegularize para evitar bloqueio do veículo.\nChave PIX: ${dados.chave_pix}\n\n_Lumina Mobilidade_ ⚡`,
  },
  contrato_vencendo: {
    whatsapp: (dados) => `📅 ${dados.nome}, seu contrato vence em ${dados.dias_restantes} dia(s) (${dados.data_fim}).\n\nDeseja renovar? Responda SIM ou acesse:\n${dados.link_renovacao || 'nossa central'}\n\n_Lumina Mobilidade_ ⚡`,
  },
  devolucao_confirmada: {
    whatsapp: (dados) => `✅ Devolução confirmada!\n\nVeículo: ${dados.veiculo_modelo}\nCaução: R$ ${dados.caucao_valor}\n${dados.observacoes || ''}\n\nObrigado por escolher a Lumina! ⚡`,
  },
  caucao_pago_boas_vindas: {
    whatsapp: (dados) => `✅ Olá ${dados.clienteNome}! Sua caução foi confirmada e sua locação está ativa.\n\nVeículo: ${dados.veiculoNome} (${dados.placa}). Boas viagens! 🚗⚡\nLumina Mobilidade`,
  },
  lead_cadastro_completo: {
    whatsapp: (dados) => `✅ Olá ${dados.nome}! Recebemos seu cadastro na Lumina com sucesso!\n\nVeículo de interesse: ${dados.veiculo_modelo || 'Não especificado'}\n\nNossa equipe irá analisar seus documentos e entrar em contato em breve. Fique de olho no seu WhatsApp! 🚗⚡\n\n_Lumina Mobilidade_ ⚡`,
  },
};

// ===================== FUNÇÃO PRINCIPAL =====================

async function enviarMensagem({ tipo, destino, canal, dados = {} }) {
  try {
    const template = TEMPLATES[tipo];
    if (!template) {
      console.error(`[Mensagem] Template não encontrado: ${tipo}`);
      return { success: false, error: 'Template não encontrado' };
    }

    const mensagem = template[canal]
      ? (typeof template[canal] === 'function' ? template[canal](dados) : template[canal])
      : null;

    if (!mensagem) {
      console.error(`[Mensagem] Canal não suportado: ${canal} para template ${tipo}`);
      return { success: false, error: 'Canal não suportado' };
    }

    // Registrar no banco
    const result = await pool.query(
      'INSERT INTO mensagens_log (tipo, destino, canal, mensagem, status) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [tipo, destino, canal, mensagem, 'registrado']
    );

    console.log(`[Mensagem] #${result.rows[0].id} registrada: ${tipo} → ${destino} via ${canal}`);

    // Enviar efetivamente via WhatsApp se o canal for whatsapp
    if (canal === 'whatsapp' && destino) {
      try {
        const { enviarWhatsApp } = require('../services/whatsapp');
        const destinoLimpo = destino.replace(/\D/g, '');
        const destinoFinal = destinoLimpo.length === 11 ? '55' + destinoLimpo : destinoLimpo;
        const resultado = await enviarWhatsApp(destinoFinal, mensagem);
        if (resultado && resultado.ok) {
          await pool.query('UPDATE mensagens_log SET status=$1, data_envio=CURRENT_TIMESTAMP WHERE id=$2', ['enviado', result.rows[0].id]);
          console.log(`[Mensagem] #${result.rows[0].id} enviada via WhatsApp para ${destino}`);
        } else {
          await pool.query('UPDATE mensagens_log SET status=$1, erro=$2 WHERE id=$3', ['falhou', 'Webhook não retornou ok', result.rows[0].id]);
          console.error(`[Mensagem] #${result.rows[0].id} falhou: webhook não retornou ok`);
        }
      } catch (err) {
        await pool.query('UPDATE mensagens_log SET status=$1, erro=$2 WHERE id=$3', ['falhou', err.message, result.rows[0].id]);
        console.error(`[Mensagem] #${result.rows[0].id} falhou:`, err.message);
      }
    }

    return { success: true, id: result.rows[0].id, mensagem };
  } catch (err) {
    console.error('[Mensagem] Erro ao registrar:', err.message);
    return { success: false, error: err.message };
  }
}

// ===================== CONSULTA =====================

async function listarMensagens({ limite = 50, tipo, canal, status } = {}) {
  try {
    let query = 'SELECT * FROM mensagens_log WHERE 1=1';
    const params = [];
    let i = 0;

    if (tipo) { i++; query += ` AND tipo = $${i}`; params.push(tipo); }
    if (canal) { i++; query += ` AND canal = $${i}`; params.push(canal); }
    if (status) { i++; query += ` AND status = $${i}`; params.push(status); }

    i++;
    query += ` ORDER BY created_at DESC LIMIT $${i}`;
    params.push(limite);

    const result = await pool.query(query, params);
    return result.rows;
  } catch (err) {
    console.error('[Mensagem] Erro ao listar:', err.message);
    return [];
  }
}

module.exports = { enviarMensagem, listarMensagens, TEMPLATES };
