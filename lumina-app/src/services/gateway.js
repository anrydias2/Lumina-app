const { pool } = require('../models/db');
const https = require('https');
const http = require('http');

const GATEWAYS = {
  asaas: {
    name: 'Asaas',
    baseURL: 'https://api.asaas.com/v3',
    sandboxURL: 'https://api-sandbox.asaas.com/v3',
    auth: (config) => ({ 'access_token': config.api_key }),
    endpoints: {
      cobranca: '/payments',
      cobrancaById: (id) => '/payments/' + id,
      qrcode: (id) => '/payments/' + id + '/pixQrCode'
    }
  },
  mercadopago: {
    name: 'Mercado Pago',
    baseURL: 'https://api.mercadopago.com/v1',
    auth: (config) => ({ 'Authorization': 'Bearer ' + config.api_key }),
    endpoints: {
      cobranca: '/payments',
      cobrancaById: (id) => '/payments/' + id
    }
  },
  inter: {
    name: 'Banco Inter',
    baseURL: 'https://cdpj.partners.bancointer.com.br',
    auth: (config) => ({ 'Authorization': 'Bearer ' + config.api_key }),
    endpoints: {
      cobranca: '/cob/v2/cobrancas',
      cobrancaById: (id) => '/cob/v2/cobrancas/' + id,
      qrcode: (id) => '/cob/v2/cobrancas/' + id + '/qrcode'
    }
  },
  efi: {
    name: 'Efi (GerenciaNet)',
    baseURL: 'https://api.gerencianet.com/v1',
    auth: (config) => ({ 'Authorization': 'Bearer ' + config.api_key }),
    endpoints: {
      cobranca: '/v1/charge',
      cobrancaById: (id) => '/v1/charge/' + id,
      qrcode: (id) => '/v1/charge/' + id + '/qrcode'
    }
  }
};

function httpRequest(url, options, data) {
  return new Promise((resolve, reject) => {
    const body = data ? JSON.stringify(data) : null;
    const reqOptions = {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'LuminaApp/1.0',
        ...options.headers,
        ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
      }
    };
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.request(url, reqOptions, (res) => {
      let chunks = '';
      res.on('data', (d) => chunks += d);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(chunks) }); }
        catch (e) { resolve({ status: res.statusCode, data: chunks }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function getGatewayConfig(gateway) {
  const result = await pool.query('SELECT * FROM gateway_config WHERE gateway = $1 AND ativo = true', [gateway]);
  return result.rows[0] || null;
}

async function criarClienteAsaas(cliente) {
  try {
    const config = await getGatewayConfig('asaas');
    if (!config) throw new Error('Gateway asaas nao configurado');
    const gw = GATEWAYS.asaas;
    const baseURL = config.sandbox ? (gw.sandboxURL || gw.baseURL) : gw.baseURL;
    const auth = gw.auth(config);

    const clienteData = {
      name: cliente.nome,
      email: cliente.email,
      cpfCnpj: (cliente.cpf || '').replace(/[^0-9]/g, ''),
      externalReference: 'USER_' + cliente.id
    };

    const response = await httpRequest(baseURL + '/customers', { method: 'POST', headers: auth }, clienteData);
    console.log('[Gateway] Criar cliente response:', JSON.stringify(response.data).substring(0, 300));

    if ((response.status === 200 || response.status === 201) && response.data.id) {
      // Salvar gateway_id no usuario
      await pool.query('UPDATE users SET gateway_id = $1 WHERE id = $2', [response.data.id, cliente.id]);
      console.log('[Gateway] Cliente criado no Asaas:', response.data.id, 'para usuario', cliente.id);
      return { success: true, customer_id: response.data.id };
    }
    return { success: false, error: JSON.stringify(response.data) };
  } catch (err) {
    console.error('[Gateway] Erro ao criar cliente:', err.message);
    return { success: false, error: err.message };
  }
}

async function criarCobranca({ pagamentoId, gateway = 'asaas', tipo = 'pix', valor, descricao, cliente, vencimento }) {
  try {
    const config = await getGatewayConfig(gateway);
    if (!config) throw new Error('Gateway ' + gateway + ' nao configurado ou inativo');
    const gw = GATEWAYS[gateway];
    if (!gw) throw new Error('Gateway ' + gateway + ' nao suportado');
    const baseURL = config.sandbox ? (gw.sandboxURL || gw.baseURL) : gw.baseURL;
    const auth = gw.auth(config);

    let cobrancaData, response;
    if (gateway === 'asaas') {
      cobrancaData = {
        customer: cliente.gateway_id || cliente.id,
        billingType: tipo === 'pix' ? 'PIX' : (tipo === 'boleto' ? 'BOLETO' : 'CREDIT_CARD'),
        value: parseFloat(valor),
        dueDate: vencimento || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        description: descricao || 'Locacao de veiculo',
        externalReference: 'PAG_' + pagamentoId
      };
      response = await httpRequest(baseURL + gw.endpoints.cobranca, { method: 'POST', headers: auth }, cobrancaData);
      if (response.status === 200 && response.data.id) {
        const qrResponse = await httpRequest(baseURL + gw.endpoints.qrcode(response.data.id), { method: 'GET', headers: auth });
        const qrData = qrResponse.data || {};
        await pool.query('INSERT INTO cobrancas (pagamento_id, gateway, gateway_id, tipo, valor, status, qrcode, qrcode_base64, copia_e_cola, data_expiracao) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [pagamentoId, gateway, response.data.id, tipo, valor, 'pendente', qrData.encodedImage || null, qrData.encodedImage || null, qrData.payload || null, response.data.dueDate || null]);
        await pool.query('UPDATE pagamentos SET gateway=$1, gateway_id=$2, pix_qrcode=$3, pix_copia_e_cola=$4 WHERE id=$5', [gateway, response.data.id, qrData.encodedImage || null, qrData.payload || null, pagamentoId]);
        return { success: true, gateway_id: response.data.id, qrcode: qrData.encodedImage || null, copia_e_cola: qrData.payload || null };
      }
    } else if (gateway === 'mercadopago') {
      cobrancaData = {
        transaction_amount: parseFloat(valor),
        description: descricao || 'Locacao de veiculo',
        payment_method_id: 'pix',
        payer: { email: cliente.email || '', identification: { type: 'CPF', number: cliente.cpf || '' } },
        external_reference: 'PAG_' + pagamentoId,
        date_of_expiration: vencimento ? new Date(vencimento).toISOString() : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      };
      response = await httpRequest(baseURL + gw.endpoints.cobranca, { method: 'POST', headers: auth }, cobrancaData);
      if (response.status === 200 || response.status === 201) {
        const qrData = response.data.point_of_interaction?.transaction_data || {};
        await pool.query('INSERT INTO cobrancas (pagamento_id, gateway, gateway_id, tipo, valor, status, qrcode, qrcode_base64, copia_e_cola, data_expiracao) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [pagamentoId, gateway, response.data.id.toString(), tipo, valor, 'pendente', qrData.qr_code_base64 || null, qrData.qr_code_base64 || null, qrData.qr_code || null, response.data.date_of_expiration || null]);
        await pool.query('UPDATE pagamentos SET gateway=$1, gateway_id=$2, pix_qrcode=$3, pix_copia_e_cola=$4 WHERE id=$5', [gateway, response.data.id.toString(), qrData.qr_code_base64 || null, qrData.qr_code || null, pagamentoId]);
        return { success: true, gateway_id: response.data.id.toString(), qrcode: qrData.qr_code_base64 || null, copia_e_cola: qrData.qr_code || null };
      }
    } else {
      throw new Error('Gateway ' + gateway + ' ainda nao implementado');
    }
    throw new Error('Erro ao criar cobranca: ' + JSON.stringify(response.data).substring(0, 200));
  } catch (err) {
    console.error('[Gateway] Erro ao criar cobranca:', err.message);
    return { success: false, error: err.message };
  }
}

async function consultarCobranca(cobrancaId) {
  try {
    const cobranca = await pool.query('SELECT * FROM cobrancas WHERE id = $1', [cobrancaId]);
    if (cobranca.rows.length === 0) throw new Error('Cobranca nao encontrada');
    const c = cobranca.rows[0];
    const config = await getGatewayConfig(c.gateway);
    if (!config) throw new Error('Gateway nao configurado');
    const gw = GATEWAYS[c.gateway];
    const baseURL = config.sandbox ? (gw.sandboxURL || gw.baseURL) : gw.baseURL;
    const auth = gw.auth(config);
    const response = await httpRequest(baseURL + gw.endpoints.cobrancaById(c.gateway_id), { method: 'GET', headers: auth });
    if (response.status === 200) {
      const statusMap = { asaas: { 'RECEIVED': 'pago', 'CONFIRMED': 'pago', 'OVERDUE': 'expirado', 'CANCELLED': 'cancelado' }, mercadopago: { 'approved': 'pago', 'rejected': 'falhou', 'cancelled': 'cancelado' } };
      const gwStatus = statusMap[c.gateway] || {};
      const novoStatus = gwStatus[response.data.status] || response.data.status || 'pendente';
      await pool.query('UPDATE cobrancas SET status=$1, dados_gateway=$2, updated_at=CURRENT_TIMESTAMP WHERE id=$3', [novoStatus, JSON.stringify(response.data), cobrancaId]);
      if (novoStatus === 'pago') {
        await pool.query('UPDATE pagamentos SET status=$1, valor_pago=valor, data_pagamento=CURRENT_DATE, updated_at=CURRENT_TIMESTAMP WHERE id=$2', ['pago', c.pagamento_id]);
      }
      return { success: true, status: novoStatus, dados: response.data };
    }
    return { success: false, error: 'Erro na consulta' };
  } catch (err) {
    console.error('[Gateway] Erro ao consultar cobranca:', err.message);
    return { success: false, error: err.message };
  }
}

async function processarWebhook(gateway, payload) {
  try {
    console.log('[Webhook] Recebido de ' + gateway);
    let pagamentoId = null;
    let novoStatus = null;
    if (gateway === 'asaas') {
      if (payload.event === 'PAYMENT_RECEIVED' || payload.event === 'PAYMENT_CONFIRMED') {
        pagamentoId = payload.payment?.externalReference?.replace('PAG_', '');
        novoStatus = 'pago';
      }
    } else if (gateway === 'mercadopago') {
      if (payload.type === 'payment') {
        pagamentoId = payload.data?.external_reference?.replace('PAG_', '');
        novoStatus = 'pago';
      }
    }
    if (pagamentoId && novoStatus === 'pago') {
      await pool.query('UPDATE pagamentos SET status=$1, valor_pago=valor, data_pagamento=CURRENT_DATE, updated_at=CURRENT_TIMESTAMP WHERE id=$2', ['pago', pagamentoId]);
      await pool.query('UPDATE cobrancas SET status=$1, data_pagamento=CURRENT_DATE, updated_at=CURRENT_TIMESTAMP WHERE pagamento_id=$2', ['pago', pagamentoId]);

      // Se for caução (semana_numero = 0), ativar locação e enviar boas-vindas
      const pagamento = await pool.query(
        'SELECT p.semana_numero, p.locacao_id, l.cliente_id, c.nome AS cliente_nome, c.telefone, v.modelo AS veiculo_nome, v.placa FROM pagamentos p JOIN locacoes l ON l.id = p.locacao_id JOIN users c ON c.id = l.cliente_id JOIN veiculos v ON v.id = l.veiculo_id WHERE p.id = $1',
        [pagamentoId]
      );

      if (pagamento.rows[0]?.semana_numero === 0) {
        // Buscar valor da caução no pagamento
        const pagCaução = await pool.query('SELECT valor FROM pagamentos WHERE id=$1', [pagamentoId]);
        const valorCaucao = parseFloat(pagCaução.rows[0]?.valor) || 0;
        
        await pool.query('UPDATE locacoes SET status=$1, caucao_pago=caucao_pago+$2, updated_at=CURRENT_TIMESTAMP WHERE id=$3', ['ativa', valorCaucao, pagamento.rows[0].locacao_id]);
        await pool.query('UPDATE veiculos SET estado=$1, updated_at=CURRENT_TIMESTAMP WHERE id=(SELECT veiculo_id FROM locacoes WHERE id=$2)', ['locado', pagamento.rows[0].locacao_id]);

        const { enviarMensagem } = require('./mensagens');
        await enviarMensagem({
          tipo: 'caucao_pago_boas_vindas',
          canal: 'whatsapp',
          destino: pagamento.rows[0].telefone,
          dados: {
            clienteNome: pagamento.rows[0].cliente_nome,
            veiculoNome: pagamento.rows[0].veiculo_nome,
            placa: pagamento.rows[0].placa
          }
        });
      }

      return { success: true, pagamento_id: pagamentoId, status: novoStatus };
    }
    return { success: false, error: 'Evento nao processado' };
  } catch (err) {
    console.error('[Webhook] Erro:', err.message);
    return { success: false, error: err.message };
  }
}

module.exports = { criarCobranca, criarClienteAsaas, consultarCobranca, processarWebhook, GATEWAYS };
