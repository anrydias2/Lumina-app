const express = require('express');
const { pool } = require('../models/db');
const { criarNotificacao } = require('../services/notificacoes');
const router = express.Router();

// Middleware: apenas cliente
function requireCliente(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  if (req.session.user.role !== 'cliente') return res.redirect('/admin/dashboard');
  next();
}

// ===================== DASHBOARD =====================
router.get('/dashboard', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;
    const clienteResult = await pool.query('SELECT * FROM users WHERE id = $1', [clienteId]);
    const cliente = clienteResult.rows[0];

    // Buscar TODAS as locações ativas do cliente
    const locacoesResult = await pool.query(`
      SELECT l.*, v.modelo, v.marca, v.ano, v.placa, v.cor, v.km_rodado,
             v.categoria_veiculo, v.motorizacao, v.cavalos, v.torque, v.cambio,
             v.bateria, v.autonomia, v.porta_malas, vf.url as foto_principal_url
      FROM locacoes l
      JOIN veiculos v ON l.veiculo_id = v.id
      LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true
      WHERE l.cliente_id = $1 AND l.status IN ('ativa', 'inadimplente', 'aguardando_pagamento')
      ORDER BY l.created_at DESC
    `, [clienteId]);

    const locacoes = locacoesResult.rows;

    // Determinar locação selecionada: via ?locacao_id= ou a primeira (mais recente)
    let locacaoIdSelecionado = null;
    if (req.query.locacao_id) {
      const found = locacoes.find(l => l.id === parseInt(req.query.locacao_id));
      if (found) locacaoIdSelecionado = found.id;
    }
    if (!locacaoIdSelecionado && locacoes.length > 0) {
      locacaoIdSelecionado = locacoes[0].id;
    }

    const locacao = locacoes.find(l => l.id === locacaoIdSelecionado) || null;

    let pagamentos = [];
    let multas = [];
    let localizacao = null;
    let diasRestantes = null;

    if (locacao) {
      const pagResult = await pool.query(
        "SELECT * FROM pagamentos WHERE locacao_id = $1 AND status IN ('pendente', 'atrasado') ORDER BY data_vencimento ASC",
        [locacao.id]
      );
      pagamentos = pagResult.rows;

      const multasResult = await pool.query(
        "SELECT * FROM multas WHERE locacao_id = $1 AND status = 'pendente' ORDER BY data_ocorrencia DESC",
        [locacao.id]
      );
      multas = multasResult.rows;

      const locResult = await pool.query(
        'SELECT * FROM localizacoes WHERE veiculo_id = $1 ORDER BY data_hora DESC LIMIT 1',
        [locacao.veiculo_id]
      );
      if (locResult.rows.length > 0) localizacao = locResult.rows[0];

      if (locacao.data_fim_prevista) {
        const fim = new Date(locacao.data_fim_prevista);
        const hoje = new Date();
        diasRestantes = Math.ceil((fim - hoje) / (1000 * 60 * 60 * 24));
      }
    }

    let statusAluguel = 'em_dia';
    if (pagamentos.length > 0) statusAluguel = 'pendente';

    // Contadores para sidebar (total de todas as locações)
    const pendentes = pagamentos.length;
    const naoLidas = await pool.query(
      "SELECT COUNT(*) FROM notificacoes WHERE destinatario_tipo = 'cliente' AND destinatario_id = $1 AND status != 'lido'",
      [clienteId]
    );

    // Verificar se é primeiro acesso (primeira locação)
    const primeiroAcesso = !cliente.primeiro_acesso_em && locacao;

    res.render('cliente/dashboard', {
      cliente, locacao, locacoes, pagamentos, multas, statusAluguel, localizacao,
      diasRestantes, pendentes,
      naoLidas: parseInt(naoLidas.rows[0].count) || 0,
      primeiroAcesso,
      extra_css: '/css/cliente-dashboard.css?v=1',
      path: '/cliente/dashboard',
      user: req.session.user
    });
  } catch (err) {
    console.error('[Cliente Dashboard]', err);
    res.render('error', { message: 'Erro ao carregar dashboard' });
  }
});

// ===================== BOAS-VINDAS =====================
router.post('/boas-vindas/confirmar', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;
    await pool.query(
      'UPDATE users SET primeiro_acesso_em = CURRENT_TIMESTAMP, notificacoes_opt_in = true, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [clienteId]
    );
    console.log('[BOAS-VINDAS] Cliente #' + clienteId + ' confirmou primeiro acesso');
    res.json({ success: true });
  } catch (err) {
    console.error('[BOAS-VINDAS] Erro:', err.message);
    res.status(500).json({ success: false, error: 'Erro ao confirmar' });
  }
});

// ===================== PAGAMENTOS =====================
router.get('/pagamentos', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;
    const { status } = req.query;

    // Buscar todas as locações do cliente com dados do veículo
    const locacoesResult = await pool.query(
      "SELECT l.id, l.veiculo_id, v.modelo as veiculo_modelo, v.placa as veiculo_placa, l.status FROM locacoes l JOIN veiculos v ON l.veiculo_id = v.id WHERE l.cliente_id = $1 AND l.status IN ('ativa', 'inadimplente', 'aguardando_pagamento') ORDER BY l.created_at DESC",
      [clienteId]
    );
    const locacoes = locacoesResult.rows;

    // Determinar locação selecionada
    let locacaoIdSelecionado = null;
    if (req.query.locacao_id) {
      const found = locacoes.find(l => l.id === parseInt(req.query.locacao_id));
      if (found) locacaoIdSelecionado = found.id;
    }
    if (!locacaoIdSelecionado && locacoes.length > 0) {
      locacaoIdSelecionado = locacoes[0].id;
    }

    let pagamentos = [];
    if (locacaoIdSelecionado) {
      let query = 'SELECT * FROM pagamentos WHERE locacao_id = $1';
      const params = [locacaoIdSelecionado];
      if (status && status !== 'todos') {
        query += ' AND status = $2';
        params.push(status);
      }
      query += ' ORDER BY data_vencimento ASC';
      const result = await pool.query(query, params);
      pagamentos = result.rows;
    }

    const totalPendente = pagamentos.filter(p => p.status !== 'pago').reduce((s, p) => s + parseFloat(p.valor - (p.valor_pago || 0)), 0);
    const totalPago = pagamentos.filter(p => p.status === 'pago').reduce((s, p) => s + parseFloat(p.valor_pago || 0), 0);

    console.log('[PAGAMENTOS] qtd:', pagamentos.length, 'pendente:', totalPendente, 'pags:', pagamentos.map(p => p.id + '/' + p.status));
    res.render('cliente/pagamentos', {
      pagamentos, totalPendente, totalPago,
      filtro: status || 'todos',
      pendentes: pagamentos.filter(p => p.status !== 'pago').length,
      locacoes, locacaoIdSelecionado
    });
  } catch (err) {
    console.error('[Cliente Pagamentos]', err);
    res.render('error', { message: 'Erro ao carregar pagamentos' });
  }
});

// Gerar pagamento PIX para um pagamento específico
router.post('/pagamentos/:id/gerar', requireCliente, async (req, res) => {
  try {
    const pagamentoId = req.params.id;
    const clienteId = req.session.user.id;

    // Verificar se o pagamento pertence ao cliente
    const pagResult = await pool.query(
      'SELECT p.*, l.cliente_id FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id WHERE p.id = $1 AND l.cliente_id = $2',
      [pagamentoId, clienteId]
    );
    if (pagResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Pagamento não encontrado' });
    }
    const pagamento = pagResult.rows[0];

    // Verificar se já existe cobrança gerada
    const cobResult = await pool.query('SELECT * FROM cobrancas WHERE pagamento_id = $1 ORDER BY created_at DESC LIMIT 1', [pagamentoId]);
    if (cobResult.rows.length > 0) {
      const cob = cobResult.rows[0];
      if (cob.status === 'pendente') {
        // Retornar cobrança existente
        return res.json({
          success: true,
          valor: parseFloat(pagamento.valor),
          qrcode_base64: cob.qrcode_base64,
          pix_copia_e_cola: cob.copia_e_cola,
          gateway: cob.gateway
        });
      }
    }

    // Tentar gerar via gateway configurado
    const { criarCobranca } = require('../services/gateway');
    const cliente = await pool.query('SELECT * FROM users WHERE id = $1', [clienteId]);
    const gwResult = await criarCobranca({
      pagamentoId,
      gateway: 'asaas',
      tipo: 'pix',
      valor: pagamento.valor,
      descricao: 'Locacao de veiculo - ' + (pagamento.semana_numero ? 'Semana ' + pagamento.semana_numero : 'Caução'),
      cliente: cliente.rows[0],
      vencimento: pagamento.data_vencimento
    });

    if (gwResult.success) {
      return res.json({
        success: true,
        valor: parseFloat(pagamento.valor),
        qrcode_base64: gwResult.qrcode,
        pix_copia_e_cola: gwResult.copia_e_cola,
        gateway: 'asaas'
      });
    }

    // Se nenhum gateway configurado, retornar instruções PIX manual
    console.log('[Pagamento] Gateway não configurado. Retornando instruções PIX manual.');
    res.json({
      success: true,
      valor: parseFloat(pagamento.valor),
      pix_manual: true,
      chave_pix: '157.909.727-80',
      mensagem: 'Gateway de pagamento não configurado. Realize o PIX manualmente para a chave 157.909.727-80 e envie o comprovante pelo WhatsApp.'
    });
  } catch (err) {
    console.error('[Pagamento Gerar]', err);
    res.status(500).json({ success: false, error: 'Erro ao gerar pagamento' });
  }
});

// ===================== MEU VEÍCULO =====================
router.get('/veiculo', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;

    // Buscar todas as locações ativas com dados do veículo
    const locacoesResult = await pool.query(
      "SELECT l.id, l.veiculo_id, v.modelo as veiculo_modelo, v.placa as veiculo_placa, l.status FROM locacoes l JOIN veiculos v ON l.veiculo_id = v.id WHERE l.cliente_id = $1 AND l.status IN ('ativa', 'inadimplente', 'aguardando_pagamento') ORDER BY l.created_at DESC",
      [clienteId]
    );
    const locacoes = locacoesResult.rows;

    // Determinar locação selecionada
    let locacaoIdSelecionado = null;
    if (req.query.locacao_id) {
      const found = locacoes.find(l => l.id === parseInt(req.query.locacao_id));
      if (found) locacaoIdSelecionado = found.id;
    }
    if (!locacaoIdSelecionado && locacoes.length > 0) {
      locacaoIdSelecionado = locacoes[0].id;
    }

    let locacao = null;
    let veiculo = null;
    let manutencoes = [];
    let localizacao = null;

    if (locacaoIdSelecionado) {
      const locacaoResult = await pool.query(`
        SELECT l.*, v.*, vf.url as foto_principal_url
        FROM locacoes l
        JOIN veiculos v ON l.veiculo_id = v.id
        LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true
        WHERE l.id = $1 AND l.cliente_id = $2
      `, [locacaoIdSelecionado, clienteId]);

      locacao = locacaoResult.rows[0] || null;
      veiculo = locacao || null;

      if (veiculo) {
        const manResult = await pool.query(
          "SELECT * FROM manutencao_planos WHERE veiculo_id = $1 AND status = 'ativo' ORDER BY km_proxima ASC LIMIT 5",
          [veiculo.veiculo_id]
        );
        manutencoes = manResult.rows;

        const locResult = await pool.query(
          'SELECT * FROM localizacoes WHERE veiculo_id = $1 ORDER BY data_hora DESC LIMIT 1',
          [veiculo.veiculo_id]
        );
        if (locResult.rows.length > 0) localizacao = locResult.rows[0];
      }
    }

    res.render('cliente/veiculo', {
      veiculo, locacao, manutencoes, localizacao,
      pendentes: 0,
      locacoes, locacaoIdSelecionado
    });
  } catch (err) {
    console.error('[Cliente Veiculo]', err);
    res.render('error', { message: 'Erro ao carregar veículo' });
  }
});

// ===================== MEU CONTRATO =====================
router.get('/contrato', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;

    // Buscar todas as locações com dados do veículo
    const locacoesResult = await pool.query(
      "SELECT l.id, v.modelo as veiculo_modelo, v.placa as veiculo_placa, l.status FROM locacoes l JOIN veiculos v ON l.veiculo_id = v.id WHERE l.cliente_id = $1 AND l.status IN ('ativa', 'inadimplente', 'aguardando_pagamento') ORDER BY l.created_at DESC",
      [clienteId]
    );
    const locacoes = locacoesResult.rows;

    // Determinar locação selecionada
    let locacaoIdSelecionado = null;
    if (req.query.locacao_id) {
      const found = locacoes.find(l => l.id === parseInt(req.query.locacao_id));
      if (found) locacaoIdSelecionado = found.id;
    }
    if (!locacaoIdSelecionado && locacoes.length > 0) {
      locacaoIdSelecionado = locacoes[0].id;
    }

    let contrato = null;
    let diasRestantes = null;

    if (locacaoIdSelecionado) {
      const result = await pool.query(`
        SELECT l.*, c.token_assinatura, c.data_assinatura,
               v.modelo as veiculo_modelo, v.placa as veiculo_placa
        FROM locacoes l
        LEFT JOIN contratos c ON l.contrato_id = c.id
        JOIN veiculos v ON l.veiculo_id = v.id
        WHERE l.id = $1 AND l.cliente_id = $2
      `, [locacaoIdSelecionado, clienteId]);

      contrato = result.rows[0] || null;
      if (contrato && contrato.data_fim_prevista) {
        const fim = new Date(contrato.data_fim_prevista);
        const hoje = new Date();
        diasRestantes = Math.ceil((fim - hoje) / (1000 * 60 * 60 * 24));
      }
    }

    res.render('cliente/contrato', {
      contrato, diasRestantes,
      pendentes: 0,
      locacoes, locacaoIdSelecionado
    });
  } catch (err) {
    console.error('[Cliente Contrato]', err);
    res.render('error', { message: 'Erro ao carregar contrato' });
  }
});

// ===================== DOCUMENTOS =====================
router.get('/documentos', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;
    const cliente = await pool.query('SELECT * FROM users WHERE id = $1', [clienteId]);
    const docs = cliente.rows[0] || {};

    res.render('cliente/documentos', {
      docs,
      pendentes: 0
    });
  } catch (err) {
    console.error('[Cliente Documentos]', err);
    res.render('error', { message: 'Erro ao carregar documentos' });
  }
});

// ===================== SUPORTE =====================
router.get('/suporte', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;
    const result = await pool.query(
      "SELECT c.*, u.nome as responsavel_nome FROM chamados c LEFT JOIN users u ON c.responsavel_id = u.id WHERE c.cliente_id = $1 ORDER BY c.created_at DESC LIMIT 50",
      [clienteId]
    );

    res.render('cliente/suporte', {
      chamados: result.rows,
      pendentes: 0
    });
  } catch (err) {
    console.error('[Cliente Suporte]', err);
    res.render('error', { message: 'Erro ao carregar suporte' });
  }
});

router.get('/suporte/novo', requireCliente, async (req, res) => {
  res.render('cliente/suporte-form', { error: null });
});

router.post('/suporte/novo', requireCliente, async (req, res) => {
  try {
    const { tipo, assunto, descricao, prioridade } = req.body;
    await pool.query(
      "INSERT INTO chamados (cliente_id, tipo, assunto, descricao, prioridade, status) VALUES ($1,$2,$3,$4,$5,'aberto')",
      [req.session.user.id, tipo, assunto, descricao, prioridade || 'media']
    );
    await criarNotificacao({
      tipo: 'chamado_novo',
      destinatario_tipo: 'admin',
      destinatario_id: 1,
      canal: 'sistema',
      dados: { assunto, cliente_nome: req.session.user.nome }
    });
    res.redirect('/cliente/suporte?enviado=true');
  } catch (err) {
    console.error('[Cliente Suporte Novo]', err);
    res.render('cliente/suporte-form', { error: 'Erro ao abrir chamado. Tente novamente.' });
  }
});

router.get('/suporte/:id', requireCliente, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT c.*, u.nome as responsavel_nome FROM chamados c LEFT JOIN users u ON c.responsavel_id = u.id WHERE c.id = $1 AND c.cliente_id = $2",
      [req.params.id, req.session.user.id]
    );
    if (result.rows.length === 0) return res.redirect('/cliente/suporte');
    res.render('cliente/suporte-detalhe', { chamado: result.rows[0] });
  } catch (err) {
    console.error('[Cliente Suporte Detalhe]', err);
    res.redirect('/cliente/suporte');
  }
});

// ===================== RENOVAÇÃO =====================
router.get('/renovacao', requireCliente, async (req, res) => {
  try {
    const clienteId = req.session.user.id;
    const { solicitado } = req.query;

    const locacaoResult = await pool.query(`
      SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa
      FROM locacoes l
      JOIN veiculos v ON l.veiculo_id = v.id
      WHERE l.cliente_id = $1 AND l.status = 'ativa'
      ORDER BY l.created_at DESC LIMIT 1
    `, [clienteId]);

    const renovacoes = await pool.query(
      "SELECT * FROM renovacoes_solicitacoes WHERE cliente_id = $1 ORDER BY created_at DESC LIMIT 10",
      [clienteId]
    );

    res.render('cliente/renovacao', {
      contrato: locacaoResult.rows[0] || null,
      renovacoes: renovacoes.rows,
      solicitado: solicitado === 'true',
      pendentes: 0
    });
  } catch (err) {
    console.error('[Cliente Renovacao]', err);
    res.render('error', { message: 'Erro ao carregar renovação' });
  }
});

router.post('/renovacao/solicitar', requireCliente, async (req, res) => {
  try {
    const { nova_data_fim, observacoes } = req.body;
    const locacao = await pool.query(
      "SELECT id FROM locacoes WHERE cliente_id = $1 AND status = 'ativa' ORDER BY created_at DESC LIMIT 1",
      [req.session.user.id]
    );
    if (locacao.rows.length > 0) {
      await pool.query(
        "INSERT INTO renovacoes_solicitacoes (locacao_id, cliente_id, nova_data_fim, observacoes, status) VALUES ($1,$2,$3,$4,'pendente')",
        [locacao.rows[0].id, req.session.user.id, nova_data_fim, observacoes]
      );
      await criarNotificacao({
        tipo: 'renovacao_solicitada',
        destinatario_tipo: 'admin',
        destinatario_id: 1,
        canal: 'sistema',
        dados: { cliente_nome: req.session.user.nome, locacao_id: locacao.rows[0].id }
      });
    }
    res.redirect('/cliente/renovacao?solicitado=true');
  } catch (err) {
    console.error('[Cliente Renovacao Solicitar]', err);
    res.redirect('/cliente/renovacao?erro=true');
  }
});

// ===================== NOTIFICAÇÕES =====================
router.get('/notificacoes', requireCliente, async (req, res) => {
  try {
    const notificacoes = await pool.query(
      "SELECT * FROM notificacoes WHERE destinatario_tipo = 'cliente' AND destinatario_id = $1 ORDER BY created_at DESC LIMIT 50",
      [req.session.user.id]
    );
    res.render('cliente/notificacoes', {
      notificacoes: notificacoes.rows,
      pendentes: 0
    });
  } catch (err) {
    console.error('[Cliente Notificacoes]', err);
    res.render('error', { message: 'Erro ao carregar notificações' });
  }
});

router.post('/notificacoes/:id/lida', requireCliente, async (req, res) => {
  try {
    await pool.query(
      "UPDATE notificacoes SET status='lido', data_leitura=CURRENT_TIMESTAMP WHERE id=$1 AND destinatario_id=$2",
      [req.params.id, req.session.user.id]
    );
    res.redirect('/cliente/notificacoes');
  } catch (err) {
    res.redirect('/cliente/notificacoes');
  }
});

router.post('/notificacoes/marcar-todas-lidas', requireCliente, async (req, res) => {
  try {
    await pool.query(
      "UPDATE notificacoes SET status='lido', data_leitura=CURRENT_TIMESTAMP WHERE destinatario_tipo='cliente' AND destinatario_id=$1 AND status != 'lido'",
      [req.session.user.id]
    );
    res.redirect('/cliente/notificacoes');
  } catch (err) {
    res.redirect('/cliente/notificacoes');
  }
});

// ===================== MEUS DADOS =====================
router.get('/meus-dados', requireCliente, async (req, res) => {
  try {
    const cliente = await pool.query('SELECT * FROM users WHERE id = $1', [req.session.user.id]);
    res.render('cliente/meus-dados', {
      cliente: cliente.rows[0],
      pendentes: 0
    });
  } catch (err) {
    console.error('[Cliente MeusDados]', err);
    res.render('error', { message: 'Erro ao carregar dados' });
  }
});

router.post('/meus-dados', requireCliente, async (req, res) => {
  try {
    const { nome, telefone, whatsapp, email, endereco, numero, bairro, cidade, estado } = req.body;
    await pool.query(
      'UPDATE users SET nome=$1, telefone=$2, whatsapp=$3, email=$4, endereco=$5, numero=$6, bairro=$7, cidade=$8, estado=$9 WHERE id=$10',
      [nome, telefone, whatsapp, email, endereco, numero, bairro, cidade, estado, req.session.user.id]
    );
    res.redirect('/cliente/meus-dados?salvo=true');
  } catch (err) {
    console.error('[Cliente MeusDados Save]', err);
    res.redirect('/cliente/meus-dados?erro=true');
  }
});

module.exports = router;
