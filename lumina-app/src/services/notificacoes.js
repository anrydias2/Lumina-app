const { pool } = require('../models/db');

// Templates de mensagens
const TEMPLATES = {
  pagamento_pendente: {
    titulo: '💳 Pagamento Pendente',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Seu pagamento de R$ ${parseFloat(dados.valor || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})} vence em ${dados.data_vencimento || 'em breve'}. Evite juros e mantenha seu veículo desbloqueado. Chave PIX: ${dados.chave_pix || '157.909.727-80'}`
  },
  pagamento_atrasado: {
    titulo: '🔴 Pagamento em Atraso',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Seu pagamento de R$ ${parseFloat(dados.valor || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})} está em atraso desde ${dados.data_vencimento || ''}. Regularize para evitar bloqueio do veículo. Chave PIX: ${dados.chave_pix || '157.909.727-80'}`
  },
  vencimento_cnh: {
    titulo: '🪪 CNH Próxima do Vencimento',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Sua CNH vence em ${dados.data_validade || 'breve'}. Renove para manter seu contrato ativo.`
  },
  vencimento_licenciamento: {
    titulo: '📋 Licenciamento a Vencer',
    mensagem: (dados) => `Atenção! O licenciamento do veículo ${dados.veiculo_modelo || ''} (${dados.veiculo_placa || ''}) vence em ${dados.data_vencimento || 'breve'}.`
  },
  manutencao_proxima: {
    titulo: '🔧 Manutenção Programada',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Seu veículo ${dados.veiculo_modelo || ''} (${dados.veiculo_placa || ''}) está próximo da manutenção prevista (${dados.km_restante || 'em breve'} km restantes).`
  },
  chamado_novo: {
    titulo: '🎧 Novo Chamado',
    mensagem: (dados) => `Novo chamado #${dados.chamado_id || ''}: ${dados.assunto || ''} - Cliente: ${dados.cliente_nome || ''}`
  },
  contrato_vencendo: {
    titulo: '📅 Contrato Próximo do Vencimento',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Seu contrato de locação vence em ${dados.dias_restantes || 'poucos dias'} dia(s) (${dados.data_fim || ''}). Entre em contato para renovar ou devolver o veículo.`
  },
  contrato_criado: {
    titulo: '📄 Novo Contrato',
    mensagem: (dados) => `Novo contrato criado para ${dados.cliente_nome || ''} - Veículo: ${dados.veiculo_modelo || ''} (${dados.veiculo_placa || ''})`
  },
  bloqueio: {
    titulo: '🔒 Veículo Bloqueado',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Seu veículo ${dados.veiculo_modelo || ''} (${dados.veiculo_placa || ''}) foi bloqueado. Motivo: ${dados.motivo || 'Entre em contato para mais informações.'}`
  },
  desbloqueio: {
    titulo: '🔓 Veículo Desbloqueado',
    mensagem: (dados) => `Olá ${dados.cliente_nome || ''}! Seu veículo ${dados.veiculo_modelo || ''} (${dados.veiculo_placa || ''}) foi desbloqueado. Boa viagem!`
  },
  contrato_encerrado: {
    titulo: '🔒 Contrato Encerrado',
    mensagem: (dados) => `Contrato encerrado: ${dados.cliente_nome || ''}. Devolução #${dados.devolucao_id || ''} iniciada — aguardando inspeção.`
  },
  devolucao_finalizada: {
    titulo: '✅ Devolução Finalizada',
    mensagem: (dados) => `Devolução #${dados.devolucao_id || ''} finalizada. Caução devolvida: R$ ${parseFloat(dados.caucao_devolvida||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}. Desconto: R$ ${parseFloat(dados.desconto||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}.`
  },
  lead_novo: {
    titulo: '📩 Novo Lead',
    mensagem: (dados) => `Novo lead: ${dados.lead_nome || ''} interessado em ${dados.veiculo_modelo || 'veículo'}. Acesse o painel para análise.`
  }
};

async function criarNotificacao({ tipo, destinatario_tipo, destinatario_id, canal, dados = {} }) {
  try {
    const template = TEMPLATES[tipo];
    if (!template) {
      console.error(`[Notificacao] Template nao encontrado: ${tipo}`);
      return null;
    }

    const titulo = template.titulo;
    const mensagem = typeof template.mensagem === 'function' ? template.mensagem(dados) : template.mensagem;

    const result = await pool.query(
      'INSERT INTO notificacoes (tipo, destinatario_tipo, destinatario_id, canal, titulo, mensagem, dados, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
      [tipo, destinatario_tipo, destinatario_id, canal, titulo, mensagem, JSON.stringify(dados), 'pendente']
    );

    console.log(`[Notificacao] Criada #${result.rows[0].id}: ${titulo} para ${destinatario_tipo} via ${canal}`);
    return result.rows[0].id;
  } catch (err) {
    console.error('[Notificacao] Erro ao criar:', err.message);
    return null;
  }
}

async function enviarNotificacoesPendentes() {
  try {
    const pendentes = await pool.query(
      'SELECT * FROM notificacoes WHERE status = $1 ORDER BY created_at ASC LIMIT 50',
      ['pendente']
    );

    for (const notif of pendentes.rows) {
      try {
        // Marcar como enviado (simulado - integracao real com WhatsApp/Telegram vira depois)
        await pool.query(
          'UPDATE notificacoes SET status=$1, data_envio=CURRENT_TIMESTAMP WHERE id=$2',
          ['enviado', notif.id]
        );
        console.log(`[Notificacao] Enviada #${notif.id}: ${notif.titulo}`);
      } catch (err) {
        await pool.query(
          'UPDATE notificacoes SET status=$1, erro=$2 WHERE id=$3',
          ['falhou', err.message, notif.id]
        );
        console.error(`[Notificacao] Falha #${notif.id}: ${err.message}`);
      }
    }

    return pendentes.rows.length;
  } catch (err) {
    console.error('[Notificacao] Erro ao processar pendentes:', err.message);
    return 0;
  }
}

module.exports = { criarNotificacao, enviarNotificacoesPendentes, TEMPLATES };