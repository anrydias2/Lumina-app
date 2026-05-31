const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { pool } = require('../models/db');
const upload = require('../middleware/upload');
const { requirePermission, logAction } = require('../middleware/permissions');
const { criarNotificacao, enviarNotificacoesPendentes } = require('../services/notificacoes');
const { extrairDadosCRLV } = require('../services/crlvExtractor');
const { extrairDadosCNH } = require('../services/cnhExtractor');
const { registrarEvento, buscarTimeline } = require('../services/leadTimeline');
const { getPreco, getMatriz, setPreco, setMatriz, popularMatriz } = require('../services/precificacao.service');
const router = express.Router();

// Middleware: apenas admin
function requireAdmin(req, res, next) {
  if (!req.session.user || (req.session.user.role !== 'admin' && req.session.user.role !== 'funcionario')) {
    // Se for fetch/XHR, retornar 401 JSON em vez de redirect
    if (req.headers['x-requested-with'] === 'XMLHttpRequest' || (req.headers['accept'] && req.headers['accept'].indexOf('application/json') !== -1)) {
      return res.status(401).json({ error: 'Sessao expirada. Faca login novamente.' });
    }
    return res.redirect('/login');
  }
  next();
}



// =============================================
// FUNÇÕES AUXILIARES — CONTRATO
// =============================================

function gerarConteudoContrato(lead, locacaoId, userId, valorSemanal, caucao, dataInicio, dataFim) {
  const fmt = (d) => new Date(d).toLocaleDateString('pt-BR');
  const fmtValor = (v) => parseFloat(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, style: 'currency', currency: 'BRL' });
  
  return `CONTRATO DE LOCAÇÃO DE VEÍCULO

LOCADORA: LUMINA MOBILIDADE LTDA
LOCATÁRIO(A): ${lead.nome || '___'}
CPF: ${lead.cnh_extraida_cpf || '___'}
RG: ${lead.rg || '___'} ${lead.orgao_expeditor || ''}/${lead.uf_expeditor || ''}
CNH: ${lead.cnh_extraida_registro || '___'} Categoria: ${lead.categoria_cnh || '___'}
ENDEREÇO: ${lead.endereco_logradouro || '___'} ${lead.endereco_numero || ''} ${lead.endereco_complemento || ''}
${lead.endereco_bairro || '___'} - ${lead.endereco_cidade || '___'}/${lead.endereco_estado || '___'} CEP: ${lead.endereco_cep || '___'}

VEÍCULO: ${lead.veiculo_modelo || '___'}
PLACA: ${lead.veiculo_placa || '___'}

PERÍODO: ${fmt(dataInicio)} a ${fmt(dataFim)}
VALOR SEMANAL: ${fmtValor(valorSemanal)}
CAUÇÃO: ${fmtValor(caucao)}

CLÁUSULAS:
1. O locatário se compromete a devolver o veículo nas mesmas condições de entrega.
2. O pagamento é semanal, com vencimento às sextas-feiras.
3. A caução será devolvida na devolução do veículo, deduzidos eventuais danos.
4. O locatário é responsável por multas e infrações durante o período de locação.
5. O contrato pode ser rescindido com 7 dias de aviso prévio.

Data: ${fmt(new Date())}

___________________________          ___________________________
    Locadora                          Locatário
`;
}

async function enviarContratoParaAssinatura(lead, tokenAssinatura, contratoId) {
  const { registrarMemoria } = require('../services/copiloto');
  await registrarMemoria({
    tipo: 'contrato_enviado',
    titulo: 'Contrato enviado para assinatura',
    descricao: 'Contrato #' + contratoId + ' enviado para ' + lead.nome + ' (' + lead.email + '). Token: ' + tokenAssinatura.substring(0, 12) + '...',
    dados: { lead_id: lead.id, contrato_id: contratoId, token: tokenAssinatura },
    prioridade: 'alta',
    origem: 'sistema'
  });
  console.log('[CONTRATO] Contrato #' + contratoId + ' gerado para ' + lead.nome + ' | Token: ' + tokenAssinatura);
}

// ===================== DASHBOARD =====================
router.get('/dashboard', requireAdmin, async (req, res) => {
  try {
    const veiculos = await pool.query('SELECT COUNT(*) FROM veiculos WHERE ativo = true');
    const clientes = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'cliente' AND ativo = true");
    const locacoes = await pool.query("SELECT COUNT(*) FROM locacoes WHERE status = 'ativa'");
    const pagamentos = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status IN ('pendente', 'atrasado')");
    const multas = await pool.query("SELECT COUNT(*) FROM multas WHERE status = 'pendente'");
    const frotaDisponivel = await pool.query("SELECT COUNT(*) FROM veiculos WHERE estado = 'disponivel' AND ativo = true");
    const frotaLocado = await pool.query("SELECT COUNT(*) FROM veiculos WHERE estado = 'locado' AND ativo = true");
    const frotaManutencao = await pool.query("SELECT COUNT(*) FROM veiculos WHERE estado = 'manutencao' AND ativo = true");
    const frotaBloqueado = await pool.query("SELECT COUNT(*) FROM veiculos WHERE estado = 'bloqueado' AND ativo = true");
    const frotaSinistrado = await pool.query("SELECT COUNT(*) FROM veiculos WHERE estado = 'sinistrado' AND ativo = true");
    const frotaReserva = await pool.query("SELECT COUNT(*) FROM veiculos WHERE estado = 'reservado' AND ativo = true");
    const totalFrota = parseInt(veiculos.rows[0].count) || 0;
    const taxaOcupacao = totalFrota > 0 ? Math.round((parseInt(frotaLocado.rows[0].count) / totalFrota) * 100) : 0;

    const receitaMes = await pool.query("SELECT COALESCE(SUM(valor_pago), 0) as total FROM pagamentos WHERE status = 'pago' AND data_vencimento >= DATE_TRUNC('month', CURRENT_DATE) AND data_vencimento < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'");
    const previsaoMes = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status IN ('pendente', 'atrasado') AND data_vencimento >= CURRENT_DATE AND data_vencimento < CURRENT_DATE + INTERVAL '30 days'");
    const emAtraso = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status = 'atrasado' AND data_vencimento < CURRENT_DATE");

    const licenciamentoVencendo = await pool.query("SELECT v.modelo, v.placa, v.vencimento_licenciamento FROM veiculos v WHERE v.ativo = true AND v.vencimento_licenciamento IS NOT NULL AND v.vencimento_licenciamento >= CURRENT_DATE AND v.vencimento_licenciamento <= CURRENT_DATE + INTERVAL '7 days' ORDER BY v.vencimento_licenciamento ASC");
    const seguroVencendo = await pool.query("SELECT v.modelo, v.placa, v.vencimento_licenciamento, v.status_seguro FROM veiculos v WHERE v.ativo = true AND v.status_seguro IN ('pendente', 'vencido') ORDER BY v.modelo");
    const cnhVencendo = await pool.query("SELECT u.nome, u.cpf, u.cnh_validade FROM users u WHERE u.role = 'cliente' AND u.ativo = true AND u.cnh_validade IS NOT NULL AND u.cnh_validade >= CURRENT_DATE AND u.cnh_validade <= CURRENT_DATE + INTERVAL '7 days' ORDER BY u.cnh_validade ASC");
    const pagamentosVencendo = await pool.query("SELECT p.valor, p.data_vencimento, u.nome as cliente_nome, p.status FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.status IN ('pendente', 'atrasado') AND p.data_vencimento >= CURRENT_DATE AND p.data_vencimento <= CURRENT_DATE + INTERVAL '7 days' ORDER BY p.data_vencimento ASC");
    const contratosVencendo = await pool.query("SELECT l.id, l.data_fim_prevista, u.nome as cliente_nome, v.modelo, v.placa, (l.data_fim_prevista - CURRENT_DATE) as dias_restantes FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE l.status = 'ativa' AND l.data_fim_prevista >= CURRENT_DATE AND l.data_fim_prevista <= CURRENT_DATE + INTERVAL '30 days' ORDER BY l.data_fim_prevista ASC");

    const ultimosContratos = await pool.query("SELECT l.id, l.created_at, u.nome as cliente_nome, v.modelo, v.placa FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id ORDER BY l.created_at DESC LIMIT 5");
    const ultimosPagamentos = await pool.query("SELECT p.id, p.valor, p.updated_at, u.nome as cliente_nome FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.status = 'pago' ORDER BY p.updated_at DESC LIMIT 5");
    const ultimasMultas = await pool.query("SELECT m.id, m.valor, m.tipo, m.created_at, u.nome as cliente_nome FROM multas m JOIN locacoes l ON m.locacao_id = l.id JOIN users u ON l.cliente_id = u.id ORDER BY m.created_at DESC LIMIT 5");

    const leadCount = await pool.query("SELECT COUNT(*) FROM leads WHERE status = 'novo'");
    const leadsNovos = await pool.query("SELECT l.id, l.nome, l.created_at, l.veiculo_id, v.modelo as veiculo_modelo FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.status = 'novo' ORDER BY l.created_at DESC LIMIT 5");
    
    res.render('admin/dashboard', {
      extra_css: '/css/admin-dashboard.css?v=1',
      leadCount: parseInt(leadCount.rows[0].count),
      leadsNovos: leadsNovos.rows,
      stats: {
        totalVeiculos: totalFrota,
        totalClientes: parseInt(clientes.rows[0].count),
        locacoesAtivas: parseInt(locacoes.rows[0].count),
        pagamentosPendentes: parseFloat(pagamentos.rows[0].total) || 0,
        totalMultas: parseInt(multas.rows[0].count) || 0,
        frotaDisponivel: parseInt(frotaDisponivel.rows[0].count),
        frotaLocado: parseInt(frotaLocado.rows[0].count),
        frotaManutencao: parseInt(frotaManutencao.rows[0].count),
        frotaBloqueado: parseInt(frotaBloqueado.rows[0].count),
        frotaSinistrado: parseInt(frotaSinistrado.rows[0].count),
        frotaReserva: parseInt(frotaReserva.rows[0].count),
        taxaOcupacao,
        receitaMes: parseFloat(receitaMes.rows[0].total) || 0,
        previsaoMes: parseFloat(previsaoMes.rows[0].total) || 0,
        emAtraso: parseFloat(emAtraso.rows[0].total) || 0
      },
      alertas: {
        licenciamento: licenciamentoVencendo.rows,
        seguro: seguroVencendo.rows,
        cnh: cnhVencendo.rows,
        pagamentos: pagamentosVencendo.rows,
        contratosVencendo: contratosVencendo.rows
      },
      atividades: {
        contratos: ultimosContratos.rows,
        pagamentos: ultimosPagamentos.rows,
        multas: ultimasMultas.rows
      }
    });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar dashboard' });
  }
});

// ===================== LEADS =====================
const LEADS_POR_PAGINA = 15;

router.get('/leads', requireAdmin, async (req, res) => {
  try {
    const { status, busca, pagina } = req.query;
    const paginaAtual = Math.max(1, parseInt(pagina) || 1);
    const offset = (paginaAtual - 1) * LEADS_POR_PAGINA;
    
    // Construir query base
    let whereClause = '';
    let countWhereClause = '';
    const params = [];
    const countParams = [];
    
    // Filtro por status
    if (status && status !== 'todos') {
      const statusIdx = params.length + 1;
      whereClause += (params.length === 0 ? ' WHERE ' : ' AND ') + 'l.status = $' + statusIdx;
      params.push(status);
      const countIdx = countParams.length + 1;
      countWhereClause += (countParams.length === 0 ? ' WHERE ' : ' AND ') + 'l.status = $' + countIdx;
      countParams.push(status);
    }
    
    // Busca por texto
    if (busca && busca.trim()) {
      const buscaIdx = params.length + 1;
      const buscaPattern = '%' + busca.trim() + '%';
      whereClause += (params.length === 0 ? ' WHERE ' : ' AND ') + '(l.nome ILIKE $' + buscaIdx + ' OR l.email ILIKE $' + buscaIdx + ' OR l.whatsapp ILIKE $' + buscaIdx + ' OR l.cnh_extraida_cpf ILIKE $' + buscaIdx + ' OR v.placa ILIKE $' + buscaIdx + ' OR l.cnh_extraida_nome ILIKE $' + buscaIdx + ')';
      params.push(buscaPattern);
      const countIdx = countParams.length + 1;
      countWhereClause += (countParams.length === 0 ? ' WHERE ' : ' AND ') + '(l.nome ILIKE $' + countIdx + ' OR l.email ILIKE $' + countIdx + ' OR l.whatsapp ILIKE $' + countIdx + ' OR l.cnh_extraida_cpf ILIKE $' + countIdx + ' OR v.placa ILIKE $' + countIdx + ' OR l.cnh_extraida_nome ILIKE $' + countIdx + ')';
      countParams.push(buscaPattern);
    }
    
    // Total de leads (para paginação)
    let countQuery = 'SELECT COUNT(*) FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id' + countWhereClause;
    const countResult = await pool.query(countQuery, countParams);
    const totalLeads = parseInt(countResult.rows[0].count);
    const totalPaginas = Math.ceil(totalLeads / LEADS_POR_PAGINA);
    
    // Query principal com paginação
    const paramsWithLimit = [...params];
    paramsWithLimit.push(LEADS_POR_PAGINA);
    paramsWithLimit.push(offset);
    const query = 'SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id' + whereClause + ' ORDER BY l.created_at DESC LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2);
    const leads = await pool.query(query, paramsWithLimit);
    
    // Contadores por status (independente de busca/pagina)
    const counts = await pool.query('SELECT status, COUNT(*) as total FROM leads GROUP BY status');
    const statusCounts = {};
    counts.rows.forEach(r => statusCounts[r.status] = parseInt(r.total));
    
    // Preservar filtros para paginacao
    const queryParams = {};
    if (status && status !== 'todos') queryParams.status = status;
    if (busca && busca.trim()) queryParams.busca = busca.trim();
    
    res.render('admin/leads', {
      leads: leads.rows,
      statusCounts,
      filtro: status || 'todos',
      busca: busca || '',
      paginaAtual,
      totalPaginas,
      totalLeads,
      queryParams,
      path: '/admin/leads',
      user: req.session.user,
      extra_css: '/css/admin-leads.css?v=1'
    });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar leads' });
  }
});

// GET /admin/leads/novo - Formulário de cadastro de lead (wizard) pelo admin
// Usa a MESMA cápsula do público (interesse.ejs) com flag isAdmin
router.get('/leads/novo', requireAdmin, async (req, res) => {
  try {
    var veiculo = null;
    if (req.query.veiculo_id) {
      var vResult = await pool.query('SELECT v.*, COALESCE(vf.url, v.foto_url) as foto_url FROM veiculos v LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true WHERE v.id = $1 AND v.ativo = true', [req.query.veiculo_id]);
      if (vResult.rows.length > 0) veiculo = vResult.rows[0];
    }
    res.render('public/interesse', {
      veiculo: veiculo,
      modalidadePadrao: null,
      garantiaPadrao: null,
      user: req.session.user,
      path: req.path,
      isAdmin: true,
      formData: {},
      error: req.query.erro || null,
      success: false
    });
  } catch (err) {
    console.error('[LEAD FORM]', err);
    res.redirect('/admin/leads?erro=erro_carregar_form');
  }
});

// POST /admin/leads/aprovar-lote - Aprovacao em lote
router.post('/leads/aprovar-lote', requireAdmin, async (req, res) => {
  try {
    const { lead_ids } = req.body;
    if (!lead_ids || lead_ids.length === 0) {
      return res.redirect('/admin/leads?erro=nenhum_selecionado');
    }
    
    let aprovados = 0;
    let erros = 0;
    
    for (const leadId of lead_ids) {
      try {
        const leadResult = await pool.query('SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, v.valor_semanal, v.valor_caucao, v.km_rodado FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1', [leadId]);
        if (leadResult.rows.length === 0) { erros++; continue; }
        
        const lead = leadResult.rows[0];
        if (lead.status !== 'novo') { erros++; continue; }
        
        // Verificar veiculo disponivel
        const veiculoCheck = await pool.query('SELECT estado FROM veiculos WHERE id = $1', [lead.veiculo_id]);
        if (veiculoCheck.rows.length === 0 || veiculoCheck.rows[0].estado !== 'disponivel') { erros++; continue; }
        
        // Gerar token e datas
        const crypto = require('crypto');
        const tokenAssinatura = crypto.randomBytes(32).toString('hex');
        const dataInicio = new Date();
        const dataFim = new Date();
        dataFim.setDate(dataFim.getDate() + 90);
        const valorSemanal = lead.valor_semanal || 0;
        const caucao = lead.valor_caucao || 0;
        
        // Criar contrato
        const contratoResult = await pool.query(
          'INSERT INTO contratos (lead_id, veiculo_id, data_inicio, data_fim, valor_semanal, caucao, status, token_assinatura, conteudo) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
          [lead.id, lead.veiculo_id, dataInicio, dataFim, valorSemanal, caucao, 'aguardando_assinatura', tokenAssinatura, gerarConteudoContrato(lead, null, req.session.user.id, valorSemanal, caucao, dataInicio, dataFim)]
        );
        const contratoId = contratoResult.rows[0].id;
        
        // Criar locacao
        await pool.query(
          'INSERT INTO locacoes (user_id, veiculo_id, lead_id, contrato_id, data_inicio, data_fim, status, valor_semanal, dia_vencimento, admin_nome, admin_observacoes) VALUES ((SELECT id FROM users WHERE lead_id = $1), $2, $1, $3, $4, $5, $6, $7, $8, $9, $10)',
          [lead.id, lead.veiculo_id, contratoId, dataInicio, dataFim, 'aguardando_assinatura', valorSemanal, 5, req.session.user.nome, 'Aprovacao em lote']
        );
        
        // Gerar user se nao existir
        const userExists = await pool.query('SELECT id FROM users WHERE lead_id = $1', [lead.id]);
        if (userExists.rows.length === 0) {
          const senhaTemp = Math.random().toString(36).slice(-8);
          const senhaHash = await bcrypt.hash(senhaTemp, 10);
          await pool.query(
            'INSERT INTO users (nome, email, password, role, lead_id, ativo) VALUES ($1, $2, $3, $4, $5, $6)',
            [lead.nome, lead.email, senhaHash, 'cliente', lead.id, true]
          );
        }
        
        // Atualizar lead
        await pool.query(
          "UPDATE leads SET status = 'aprovado', contrato_id = $1, contrato_status = 'aguardando_assinatura', contrato_enviado_em = CURRENT_TIMESTAMP, token_assinatura = $2, admin_nome = $3, aprovado_em = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $4",
          [contratoId, tokenAssinatura, req.session.user.nome, lead.id]
        );
        
        // Reservar veiculo
        await pool.query("UPDATE veiculos SET estado = 'reservado', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [lead.veiculo_id]);
        
        await enviarContratoParaAssinatura(lead, tokenAssinatura, contratoId);
        
        // Registrar na timeline
        await registrarEvento({
          lead_id: lead.id,
          tipo: 'aprovado',
          titulo: 'Lead aprovado em lote',
          descricao: 'Contrato #' + contratoId + ' gerado. Veículo reservado. Aguardando assinatura.',
          icone: '✅',
          cor: 'verde',
          usuario: req.session.user.nome
        });
        
        await registrarEvento({
          lead_id: lead.id,
          tipo: 'contrato_enviado',
          titulo: 'Contrato enviado para assinatura',
          descricao: 'Contrato #' + contratoId + ' enviado. Token: ' + tokenAssinatura.substring(0, 12) + '...',
          icone: '📄',
          cor: 'azul',
          usuario: req.session.user.nome
        });
        
        aprovados++;
      } catch (e) {
        console.error('[LOTE] Erro ao aprovar lead', leadId, e.message);
        erros++;
      }
    }
    
    const msg = aprovados + ' lead(s) aprovado(s)' + (erros > 0 ? ', ' + erro(s) + ' erro(s)' : '');
    res.redirect('/admin/leads?sucesso=' + encodeURIComponent(msg));
  } catch (err) {
    console.error('[LOTE] Erro geral:', err);
    res.redirect('/admin/leads?erro=ao_processar_lote');
  }
});

// POST /admin/leads/reprovar-lote - Reprovacao em lote
router.post('/leads/reprovar-lote', requireAdmin, async (req, res) => {
  try {
    const { lead_ids, observacoes } = req.body;
    if (!lead_ids || lead_ids.length === 0) {
      return res.redirect('/admin/leads?erro=nenhum_selecionado');
    }
    
    let reprovados = 0;
    let erros = 0;
    const now = new Date();
    
    for (const leadId of lead_ids) {
      try {
        // Liberar veiculo se estava reservado
        const leadResult = await pool.query('SELECT veiculo_id, status FROM leads WHERE id = $1', [leadId]);
        if (leadResult.rows.length === 0) { erros++; continue; }
        const lead = leadResult.rows[0];
        
        await pool.query(
          "UPDATE leads SET status = 'reprovado', admin_nome = $1, admin_observacoes = $2, reprovado_em = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $3",
          [req.session.user.nome, observacoes || 'Reprovação em lote', leadId]
        );
        
        // Se veiculo estava reservado por este lead, liberar
        if (lead.veiculo_id) {
          const reservadoPorOutro = await pool.query(
            "SELECT COUNT(*) FROM leads WHERE veiculo_id = $1 AND status IN ('novo', 'aprovado') AND id != $2",
            [lead.veiculo_id, leadId]
          );
          if (parseInt(reservadoPorOutro.rows[0].count) === 0) {
            await pool.query("UPDATE veiculos SET estado = 'disponivel', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND estado = 'reservado'", [lead.veiculo_id]);
          }
        }
        
        // Registrar na timeline
        await registrarEvento({
          lead_id: leadId,
          tipo: 'reprovado',
          titulo: 'Lead reprovado em lote',
          descricao: observacoes || 'Lead reprovado em lote pelo administrador.',
          icone: '❌',
          cor: 'vermelho',
          usuario: req.session.user.nome
        });
        
        reprovados++;
      } catch (e) {
        console.error('[LOTE] Erro ao reprovar lead', leadId, e.message);
        erros++;
      }
    }
    
    const msg = reprovados + ' lead(s) reprovado(s)' + (erros > 0 ? ', ' + erros + ' erro(s)' : '');
    res.redirect('/admin/leads?sucesso=' + encodeURIComponent(msg));
  } catch (err) {
    console.error('[LOTE] Erro geral:', err);
    res.redirect('/admin/leads?erro=ao_processar_lote');
  }
});

router.get('/leads/:id', requireAdmin, async (req, res) => {
  try {
    const leadResult = await pool.query('SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1', [req.params.id]);
    if (leadResult.rows.length === 0) return res.redirect('/admin/leads');
    
    // Buscar timeline do lead
    const timeline = await buscarTimeline(req.params.id);
    
    // Buscar valores de contrato para o modelo selecionado
    var contractValues = null;
    if (leadResult.rows[0].contrato_modelo) {
      try {
        var catGarantia = leadResult.rows[0].contrato_modelo.split('_');
        var cat = catGarantia[0] + '_' + catGarantia[1]; // locacao_padrao ou locacao_compra
        var gar = catGarantia.length > 2 ? catGarantia.slice(2).join('_') : null;
        if (gar) {
          var cvQuery = 'SELECT * FROM contrato_modelos_categorias WHERE categoria = $1 AND garantia = $2 AND ativo = true';
          var cvResult = await pool.query(cvQuery, [cat, gar]);
          if (cvResult.rows.length > 0) {
            contractValues = {};
            contractValues[leadResult.rows[0].contrato_modelo] = {};
            cvResult.rows.forEach(function(r) {
              contractValues[leadResult.rows[0].contrato_modelo][r.veiculo_nome] = r;
            });
          }
        }
      } catch(e) { console.error('[CONTRACT VALUES]', e.message); }
    }
    
    res.render('admin/lead-detalhes', { lead: leadResult.rows[0], timeline, host: res.locals.baseUrl, path: '/admin/leads', user: req.session.user, contractValues: contractValues, extra_css: '/css/admin-lead-detalhes.css?v=1' });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/leads');
  }
});

// API: Buscar timeline do lead (para refresh via AJAX)
router.get('/leads/:id/timeline', requireAdmin, async (req, res) => {
  try {
    const timeline = await buscarTimeline(req.params.id);
    res.json({ success: true, timeline });
  } catch (err) {
    console.error('[API TIMELINE]', err);
    res.status(500).json({ success: false, error: 'Erro ao buscar timeline' });
  }
});

// =============================================
// FLUXO LEAD → CLIENTE (com assinatura de contrato)
// =============================================

router.post('/leads/:id/aprovar', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { observacoes } = req.body;
    
    // 1. Buscar lead com dados do veículo
    const leadResult = await pool.query('SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, v.valor_semanal, v.valor_caucao, v.km_rodado FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1', [id]);
    if (leadResult.rows.length === 0) return res.redirect('/admin/leads');
    const lead = leadResult.rows[0];

    // 2. Verificar se veículo está disponível
    if (lead.veiculo_id) {
      const veiculoResult = await pool.query("SELECT estado, ativo FROM veiculos WHERE id = $1", [lead.veiculo_id]);
      if (veiculoResult.rows.length === 0 || veiculoResult.rows[0].estado !== 'disponivel' || !veiculoResult.rows[0].ativo) {
        return res.redirect('/admin/leads/' + id + '?erro=veiculo_indisponivel');
      }
    }
    
    // 3. Verificar se cliente já existe (por email ou CPF)
    let userId;
    const clienteResult = await pool.query(
      "SELECT id FROM users WHERE email = $1 OR (cpf IS NOT NULL AND cpf = $2) LIMIT 1",
      [lead.email, lead.cnh_extraida_cpf]
    );
    if (clienteResult.rows.length > 0) {
      userId = clienteResult.rows[0].id;
    } else {
      // 4. Criar usuário cliente (INATIVO até assinar contrato)
      const tempPassword = '123456';
      const passwordHash = await bcrypt.hash(tempPassword, 10);
      const tempEmail = lead.email || 'cliente_' + Date.now() + '@lumina.com';
      const userResult = await pool.query(
        "INSERT INTO users (nome, email, password_hash, role, telefone, cpf, rg, ativo, created_at) VALUES ($1,$2,$3,'cliente', $4,$5,$6,false,CURRENT_TIMESTAMP) RETURNING id",
        [lead.nome, tempEmail, passwordHash, lead.whatsapp, lead.cnh_extraida_cpf, lead.rg]
      );
      userId = userResult.rows[0].id;
    }

    // 5. Buscar preço na matriz de precificação
    const categoria = lead.contrato_modalidade || 'locacao_padrao';
    const garantia = lead.contrato_garantia || 'fiador';
    const preco = await getPreco(lead.veiculo_id, categoria, garantia);
    const valorSemanal = preco ? preco.valor_semanal : (lead.valor_semanal || 0);
    const caucaoValor = preco ? preco.caucao_inicial : (lead.valor_caucao || 0);

    // 6. Criar locação (status 'aguardando_assinatura')
    const dataInicio = new Date();
    const dataFim = new Date();
    dataFim.setDate(dataFim.getDate() + 30);
    const kmInicial = lead.km_rodado || 0;

    const locacaoResult = await pool.query(
      "INSERT INTO locacoes (cliente_id, veiculo_id, lead_id, data_inicio, data_fim_prevista, valor_semanal, caucao, caucao_pago, km_inicial, status, observacoes, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,'aguardando_assinatura',$9,CURRENT_TIMESTAMP) RETURNING id",
      [userId, lead.veiculo_id, lead.id, dataInicio.toISOString().split('T')[0], dataFim.toISOString().split('T')[0], valorSemanal, caucaoValor, kmInicial, observacoes || null]
    );
    const locacaoId = locacaoResult.rows[0].id;

    // 6. Gerar contrato
    const tokenAssinatura = require('crypto').randomBytes(32).toString('hex');
    const dataExpiracao = new Date();
    dataExpiracao.setDate(dataExpiracao.getDate() + 2);

    const conteudoContrato = gerarConteudoContrato(lead, locacaoId, userId, valorSemanal, caucaoValor, dataInicio, dataFim);

    const contratoResult = await pool.query(
      "INSERT INTO contratos (lead_id, locacao_id, cliente_id, veiculo_id, template, conteudo_gerado, status, token_assinatura, data_envio, data_expiracao, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP,$9,CURRENT_TIMESTAMP) RETURNING id",
      [lead.id, locacaoId, userId, lead.veiculo_id, 'contrato_padrao', conteudoContrato, 'aguardando_assinatura', tokenAssinatura, dataExpiracao.toISOString()]
    );
    const contratoId = contratoResult.rows[0].id;

    // 7. Reservar veículo
    if (lead.veiculo_id) {
      await pool.query("UPDATE veiculos SET estado = 'reservado', motorista_atual_id = $1 WHERE id = $2", [userId, lead.veiculo_id]);
    }

    // 8. Atualizar lead
    await pool.query(
      "UPDATE leads SET status = 'aprovado', contrato_id = $1, contrato_status = 'aguardando_assinatura', contrato_enviado_em = CURRENT_TIMESTAMP, token_assinatura = $2, admin_nome = $3, admin_observacoes = $4, aprovado_em = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $5",
      [contratoId, tokenAssinatura, req.session.user.nome, observacoes || null, lead.id]
    );

    // 9. Atualizar locacao com contrato_id
    await pool.query("UPDATE locacoes SET contrato_id = $1 WHERE id = $2", [contratoId, locacaoId]);

    // 10. Registrar ação
    await logAction(req, 'approve_lead', 'lead', lead.id, 'Lead aprovado e contrato enviado: ' + lead.nome + ' | Veiculo reservado ate assinatura (48h)');

    // 10.5 Registrar na timeline
    await registrarEvento({
      lead_id: lead.id,
      tipo: 'aprovado',
      titulo: 'Lead aprovado',
      descricao: 'Contrato #' + contratoId + ' gerado. Aguardando assinatura. ' + (observacoes || ''),
      icone: '✅',
      cor: 'verde',
      usuario: req.session.user.nome
    });
    await registrarEvento({
      lead_id: lead.id,
      tipo: 'contrato_enviado',
      titulo: 'Contrato enviado para assinatura',
      descricao: 'Link de assinatura enviado via WhatsApp. Expira em 48h.',
      icone: '📄',
      cor: 'azul',
      usuario: req.session.user.nome
    });

    // 11. Enviar link de assinatura para o cliente (WhatsApp)
    const { enviarMensagem } = require('../services/mensagens');
    const linkAssinatura = res.locals.baseUrl + '/contrato/assinar/' + tokenAssinatura;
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

    res.redirect('/admin/leads/' + id + '?sucesso=contrato_enviado');
  } catch (err) {
    console.error('[APROVAR LEAD]', err);
    res.redirect('/admin/leads/' + req.params.id + '?erro=ao_aprovar');
  }
});


router.post('/leads/:id/reprovar', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { observacoes } = req.body;
    
    await pool.query("UPDATE leads SET status = 'reprovado', admin_nome = $1, admin_observacoes = $2, reprovado_em = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $3", [req.session.user.nome, observacoes || null, id]);
    
    await logAction(req, 'reject', 'lead', id, 'Lead reprovado');
    
    // Registrar na timeline
    await registrarEvento({
      lead_id: id,
      tipo: 'reprovado',
      titulo: 'Lead reprovado',
      descricao: observacoes || 'Lead reprovado pelo administrador.',
      icone: '❌',
      cor: 'vermelho',
      usuario: req.session.user.nome
    });
    
    res.redirect('/admin/leads?status=reprovado');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/leads');
  }
});

// ===================== VEICULOS (FROTA) =====================
router.get('/veiculos', requireAdmin, async (req, res) => {
  try {
    const filtro = req.query.estado || null;
    let whereClause = 'WHERE v.ativo = true';
    let params = [];
    if (filtro && filtro !== 'todos') {
      whereClause += ' AND v.estado = $1';
      params.push(filtro);
    }
    const result = await pool.query("SELECT v.*, u.nome as motorista_nome, vf.url as foto_principal_url, (SELECT COUNT(*) FROM contrato_modelos_categorias cmc WHERE cmc.veiculo_nome = v.modelo AND cmc.ativo = true) as modelos_contrato_count FROM veiculos v LEFT JOIN users u ON v.motorista_atual_id = u.id LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true " + whereClause + " ORDER BY v.modelo", params);
    // Stats
    const statsResult = await pool.query("SELECT estado, COUNT(*) as count FROM veiculos WHERE ativo = true GROUP BY estado");
    const stats = { total: 0, disponiveis: 0, locados: 0, manutencao: 0, bloqueados: 0, sinistrados: 0, reservados: 0 };
    statsResult.rows.forEach(r => {
      stats.total += parseInt(r.count);
      if (r.estado === 'disponivel') stats.disponiveis = parseInt(r.count);
      else if (r.estado === 'locado') stats.locados = parseInt(r.count);
      else if (r.estado === 'manutencao') stats.manutencao = parseInt(r.count);
      else if (r.estado === 'bloqueado') stats.bloqueados = parseInt(r.count);
      else if (r.estado === 'sinistrado') stats.sinistrados = parseInt(r.count);
      else if (r.estado === 'reservado') stats.reservados = parseInt(r.count);
    });
    res.render('admin/veiculos', { veiculos: result.rows, stats, filtro, path: req.path, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar veiculos' });
  }
});

router.get('/veiculos/novo', requireAdmin, async (req, res) => {
  try {
    const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
    const modelosResult = await pool.query("SELECT id, nome, padrao FROM contrato_modelos ORDER BY padrao DESC, nome");
    res.render('admin/veiculo-form', { clientes: clientes.rows, modelos: modelosResult.rows, veiculo: null, error: null, path: req.path, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/veiculos/novo', requireAdmin, async (req, res) => {
  try {
    const { marca, modelo, ano, placa, cor, chassi, estado, renavam, seguradora, valor_seguro, status_seguro, km_rodado, km_ultima_troca_oleo, km_ultima_troca_pneus, licenciamento, vencimento_licenciamento, motorista_atual_id, valor_fipe, ultima_revisao, observacoes_internas, categoria_veiculo, bateria, autonomia, motorizacao, cavalos, torque, porta_malas, cambio, categorias_uber, valor_semanal, valor_caucao, contrato_categorias, contrato_padrao_modelo_id, contrato_compra_modelo_id, contrato_padrao_valor_semanal, contrato_padrao_caucao_total, contrato_padrao_caucao_inicial, contrato_padrao_parcelas_qtd, contrato_padrao_parcelas_valor, contrato_compra_valor_semanal, contrato_compra_caucao_total, contrato_compra_caucao_inicial, contrato_compra_parcelas_qtd, contrato_compra_parcelas_valor } = req.body;
    const uberCats = Array.isArray(categorias_uber) ? categorias_uber.join(',') : (categorias_uber || '');
    const contratoCats = Array.isArray(contrato_categorias) ? contrato_categorias : (contrato_categorias ? [contrato_categorias] : []);
    await pool.query(
      "INSERT INTO veiculos (marca, modelo, ano, placa, cor, chassi, estado, renavam, seguradora, valor_seguro, status_seguro, km_rodado, km_ultima_troca_oleo, km_ultima_troca_pneus, licenciamento, vencimento_licenciamento, motorista_atual_id, valor_fipe, ultima_revisao, observacoes_internas, categoria_veiculo, bateria, autonomia, motorizacao, cavalos, torque, porta_malas, cambio, categorias_uber, valor_semanal, valor_caucao, contrato_categorias, contrato_padrao_modelo_id, contrato_compra_modelo_id, contrato_padrao_valor_semanal, contrato_padrao_caucao_total, contrato_padrao_caucao_inicial, contrato_padrao_parcelas_qtd, contrato_padrao_parcelas_valor, contrato_compra_valor_semanal, contrato_compra_caucao_total, contrato_compra_caucao_inicial, contrato_compra_parcelas_qtd, contrato_compra_parcelas_valor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44)",
      [marca, modelo, ano, placa, cor, chassi, estado || 'disponivel', renavam, seguradora, valor_seguro || 0, status_seguro, km_rodado || 0, km_ultima_troca_oleo || 0, km_ultima_troca_pneus || 0, licenciamento, vencimento_licenciamento || null, motorista_atual_id || null, valor_fipe || null, ultima_revisao || null, observacoes_internas || null, categoria_veiculo || null, bateria || null, autonomia || null, motorizacao || null, cavalos || null, torque || null, porta_malas || null, cambio || null, uberCats || null, valor_semanal || null, valor_caucao || null, contratoCats, contrato_padrao_modelo_id || null, contrato_compra_modelo_id || null, contrato_padrao_valor_semanal || null, contrato_padrao_caucao_total || null, contrato_padrao_caucao_inicial || null, contrato_padrao_parcelas_qtd || 0, contrato_padrao_parcelas_valor || 0, contrato_compra_valor_semanal || null, contrato_compra_caucao_total || null, contrato_compra_caucao_inicial || null, contrato_compra_parcelas_qtd || 0, contrato_compra_parcelas_valor || 0]
    );
    res.redirect('/admin/veiculos');
  } catch (err) {
    console.error(err);
    let msg = 'Erro ao cadastrar veículo.';
    if (err.code === '23505') {
      msg = 'Erro: Placa ou RENAVAM já cadastrado.';
    }
    try {
      const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
      const modelosResult = await pool.query("SELECT id, nome, padrao FROM contrato_modelos ORDER BY padrao DESC, nome");
      res.render('admin/veiculo-form', { clientes: clientes.rows, modelos: modelosResult.rows, veiculo: req.body, error: msg, path: req.path, user: req.session.user });
    } catch (e) {
      res.redirect('/admin/veiculos');
    }
  }
});

router.get('/veiculos/:id/editar', requireAdmin, async (req, res) => {
  try {
    const veiculo = await pool.query('SELECT * FROM veiculos WHERE id = $1', [req.params.id]);
    if (veiculo.rows.length === 0) return res.redirect('/admin/veiculos');
    const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
    const modelosResult = await pool.query("SELECT id, nome, padrao FROM contrato_modelos ORDER BY padrao DESC, nome");
    res.render('admin/veiculo-form', { clientes: clientes.rows, modelos: modelosResult.rows, veiculo: veiculo.rows[0], error: null, path: req.path, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/veiculos');
  }
});

router.post('/veiculos/:id/editar', requireAdmin, async (req, res) => {
  try {
    const { marca, modelo, ano, placa, cor, chassi, estado, renavam, seguradora, valor_seguro, status_seguro, km_rodado, km_ultima_troca_oleo, km_ultima_troca_pneus, licenciamento, vencimento_licenciamento, motorista_atual_id, valor_fipe, ultima_revisao, observacoes_internas, categoria_veiculo, bateria, autonomia, motorizacao, cavalos, torque, porta_malas, cambio, categorias_uber, valor_semanal, valor_caucao, contrato_categorias, contrato_padrao_modelo_id, contrato_compra_modelo_id, contrato_padrao_valor_semanal, contrato_padrao_caucao_total, contrato_padrao_caucao_inicial, contrato_padrao_parcelas_qtd, contrato_padrao_parcelas_valor, contrato_compra_valor_semanal, contrato_compra_caucao_total, contrato_compra_caucao_inicial, contrato_compra_parcelas_qtd, contrato_compra_parcelas_valor } = req.body;
    const uberCats = Array.isArray(categorias_uber) ? categorias_uber.join(',') : (categorias_uber || '');
    const contratoCats = Array.isArray(contrato_categorias) ? contrato_categorias : (contrato_categorias ? [contrato_categorias] : []);
    await pool.query(
      "UPDATE veiculos SET marca=$1, modelo=$2, ano=$3, placa=$4, cor=$5, chassi=$6, estado=$7, renavam=$8, seguradora=$9, valor_seguro=$10, status_seguro=$11, km_rodado=$12, km_ultima_troca_oleo=$13, km_ultima_troca_pneus=$14, licenciamento=$15, vencimento_licenciamento=$16, motorista_atual_id=$17, valor_fipe=$18, ultima_revisao=$19, observacoes_internas=$20, categoria_veiculo=$21, bateria=$22, autonomia=$23, motorizacao=$24, cavalos=$25, torque=$26, porta_malas=$27, cambio=$28, categorias_uber=$29, valor_semanal=$30, valor_caucao=$31, contrato_categorias=$32, contrato_padrao_modelo_id=$33, contrato_compra_modelo_id=$34, contrato_padrao_valor_semanal=$35, contrato_padrao_caucao_total=$36, contrato_padrao_caucao_inicial=$37, contrato_padrao_parcelas_qtd=$38, contrato_padrao_parcelas_valor=$39, contrato_compra_valor_semanal=$40, contrato_compra_caucao_total=$41, contrato_compra_caucao_inicial=$42, contrato_compra_parcelas_qtd=$43, contrato_compra_parcelas_valor=$44, updated_at=CURRENT_TIMESTAMP WHERE id=$45",
      [marca, modelo, ano, placa, cor, chassi, estado, renavam, seguradora, valor_seguro || 0, status_seguro, km_rodado || 0, km_ultima_troca_oleo || 0, km_ultima_troca_pneus || 0, licenciamento, vencimento_licenciamento || null, motorista_atual_id || null, valor_fipe || null, ultima_revisao || null, observacoes_internas || null, categoria_veiculo || null, bateria || null, autonomia || null, motorizacao || null, cavalos || null, torque || null, porta_malas || null, cambio || null, uberCats || null, valor_semanal || null, valor_caucao || null, contratoCats, contrato_padrao_modelo_id || null, contrato_compra_modelo_id || null, contrato_padrao_valor_semanal || null, contrato_padrao_caucao_total || null, contrato_padrao_caucao_inicial || null, contrato_padrao_parcelas_qtd || 0, contrato_padrao_parcelas_valor || 0, contrato_compra_valor_semanal || null, contrato_compra_caucao_total || null, contrato_compra_caucao_inicial || null, contrato_compra_parcelas_qtd || 0, contrato_compra_parcelas_valor || 0, req.params.id]
    );
    res.redirect('/admin/veiculos');
  } catch (err) {
    console.error(err);
    let msg = 'Erro ao editar veículo.';
    if (err.code === '23505') {
      msg = 'Erro: Placa ou RENAVAM já cadastrado em outro veículo.';
    }
    try {
      const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
      const veiculo = await pool.query('SELECT * FROM veiculos WHERE id = $1', [req.params.id]);
      if (veiculo.rows.length > 0) {
        res.render('admin/veiculo-form', { clientes: clientes.rows, veiculo: veiculo.rows[0], error: msg, path: req.path, user: req.session.user });
      } else {
        res.redirect('/admin/veiculos');
      }
    } catch (e) {
      res.redirect('/admin/veiculos');
    }
  }
});

router.post('/veiculos/:id/bloquear', requireAdmin, async (req, res) => {
  try {
    const { motivo } = req.body;
    if (!motivo) return res.redirect('/admin/veiculos');
    const veiculo = await pool.query('SELECT * FROM veiculos WHERE id = $1', [req.params.id]);
    if (veiculo.rows.length === 0) return res.redirect('/admin/veiculos');
    const v = veiculo.rows[0];
    await pool.query("UPDATE veiculos SET estado = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2", ['bloqueado', req.params.id]);
    await pool.query("INSERT INTO bloqueio_logs (veiculo_id, cliente_id, acao, motivo, admin_id) VALUES ($1,$2,$3,$4,$5)", [req.params.id, v.motorista_atual_id, 'bloquear', motivo, req.session.user.id]);
    await logAction(req, 'block', 'veiculo', req.params.id, 'Bloqueado: ' + motivo);
    if (v.motorista_atual_id) {
      await criarNotificacao({ tipo: 'bloqueio', destinatario_tipo: 'cliente', destinatario_id: v.motorista_atual_id, canal: 'sistema', dados: { veiculo_modelo: v.modelo, veiculo_placa: v.placa, motivo: motivo } });
    }
    res.redirect('/admin/veiculos');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/veiculos');
  }
});

router.post('/veiculos/:id/desbloquear', requireAdmin, async (req, res) => {
  try {
    const { motivo } = req.body;
    if (!motivo) return res.redirect('/admin/veiculos');
    const veiculo = await pool.query('SELECT * FROM veiculos WHERE id = $1', [req.params.id]);
    if (veiculo.rows.length === 0) return res.redirect('/admin/veiculos');
    const v = veiculo.rows[0];
    await pool.query("UPDATE veiculos SET estado = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2", ['disponivel', req.params.id]);
    await pool.query("INSERT INTO bloqueio_logs (veiculo_id, cliente_id, acao, motivo, admin_id) VALUES ($1,$2,$3,$4,$5)", [req.params.id, v.motorista_atual_id, 'desbloquear', motivo, req.session.user.id]);
    await logAction(req, 'unblock', 'veiculo', req.params.id, 'Desbloqueado: ' + motivo);
    if (v.motorista_atual_id) {
      await criarNotificacao({ tipo: 'desbloqueio', destinatario_tipo: 'cliente', destinatario_id: v.motorista_atual_id, canal: 'sistema', dados: { veiculo_modelo: v.modelo, veiculo_placa: v.placa } });
    }
    res.redirect('/admin/veiculos');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/veiculos');
  }
});

router.post('/veiculos/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE veiculos SET ativo = false, updated_at = CURRENT_TIMESTAMP WHERE id = $1", [req.params.id]);
    res.redirect('/admin/veiculos');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/veiculos');
  }
});

// ===================== FOTOS DO VEICULO =====================
router.post('/veiculos/:id/fotos', function(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(200).json({ success: false, error: 'Sessao expirada. Faca login novamente.', redirect: '/login' });
  }
  next();
}, function(req, res, next) {
  upload.array('fotos', 10)(req, res, function(err) {
    if (err) {
      console.error('MULTER ERROR:', err.message, err.code);
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Arquivo muito grande. Máximo 10MB por arquivo.' });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ error: 'Máximo de 10 arquivos.' });
      }
      return res.status(500).json({ error: 'Erro no upload: ' + err.message });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Nenhuma foto enviada.' });
    }
    const veiculoId = req.params.id;
    const uploadedFiles = [];
    for (const file of req.files) {
      const url = '/uploads/' + file.filename;
      const result = await pool.query(
        'INSERT INTO veiculo_fotos (veiculo_id, url, original_name, mime_type, size_bytes) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [veiculoId, url, file.originalname, file.mimetype, file.size]
      );
      uploadedFiles.push({ id: result.rows[0].id, url, original_name: file.originalname });
    }

    res.json({ success: true, fotos: uploadedFiles });
  } catch (err) {
    console.error('FOTOS UPLOAD ERROR:', err);
    res.status(500).json({ error: 'Erro ao enviar fotos.' });
  }
});

router.post('/veiculos/:id/fotos/principal', requireAdmin, async (req, res) => {
  try {
    const { foto_id } = req.body;
    const veiculoId = req.params.id;
    await pool.query('UPDATE veiculo_fotos SET is_principal = false WHERE veiculo_id = $1', [veiculoId]);
    await pool.query('UPDATE veiculo_fotos SET is_principal = true WHERE id = $1 AND veiculo_id = $2', [foto_id, veiculoId]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao definir foto principal.' });
  }
});

router.post('/veiculos/:id/fotos/:fotoId/excluir', requireAdmin, async (req, res) => {
  try {
    const { fotoId, id: veiculoId } = req.params;
    const foto = await pool.query('SELECT url FROM veiculo_fotos WHERE id = $1 AND veiculo_id = $2', [fotoId, veiculoId]);
    if (foto.rows.length > 0) {
      const filePath = path.join(__dirname, '..', 'public', foto.rows[0].url);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    await pool.query('DELETE FROM veiculo_fotos WHERE id = $1 AND veiculo_id = $2', [fotoId, veiculoId]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao excluir foto.' });
  }
});

router.get('/veiculos/:id/fotos', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM veiculo_fotos WHERE veiculo_id = $1 ORDER BY is_principal DESC, ordem ASC, created_at ASC', [req.params.id]);
    res.json({ success: true, fotos: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao carregar fotos.' });
  }
});

// ===================== EXTRACAO CRLV =====================
router.post('/veiculos/extrair-crlv', requireAdmin, upload.single('crlv'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    const pdfBuffer = fs.readFileSync(req.file.path);
    const resultado = await extrairDadosCRLV(pdfBuffer);
    fs.unlinkSync(req.file.path);
    if (!resultado.success) return res.status(422).json({ error: resultado.error });
    res.json({ success: true, dados: resultado.dados });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao processar documento.' });
  }
});

// ===================== BLOQUEIOS =====================
router.get('/bloqueios', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT bl.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, u.nome as cliente_nome, a.nome as admin_nome FROM bloqueio_logs bl JOIN veiculos v ON bl.veiculo_id = v.id LEFT JOIN users u ON bl.cliente_id = u.id LEFT JOIN users a ON bl.admin_id = a.id ORDER BY bl.created_at DESC LIMIT 100");
    res.render('admin/bloqueios', { logs: result.rows });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar historico de bloqueios' });
  }
});

// ===================== CLIENTES =====================
router.get('/clientes', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT u.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM users u LEFT JOIN veiculos v ON v.motorista_atual_id = u.id AND v.ativo = true WHERE u.role = 'cliente' AND u.ativo = true ORDER BY u.nome");
    // Stats
    const statsResult = await pool.query("SELECT COUNT(*) as total FROM users WHERE role = 'cliente' AND ativo = true");
    const ativosResult = await pool.query("SELECT COUNT(DISTINCT u.id) as count FROM users u JOIN veiculos v ON v.motorista_atual_id = u.id AND v.ativo = true WHERE u.role = 'cliente' AND u.ativo = true");
    const inadimplentesResult = await pool.query("SELECT COUNT(DISTINCT u.id) as count FROM users u JOIN locacoes l ON l.cliente_id = u.id WHERE u.role = 'cliente' AND u.ativo = true AND l.status = 'inadimplente'");
    const stats = {
      total: parseInt(statsResult.rows[0].count),
      comVeiculo: parseInt(ativosResult.rows[0].count),
      inadimplentes: parseInt(inadimplentesResult.rows[0].count)
    };
    res.render('admin/clientes', { clientes: result.rows, stats, path: req.path, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar clientes' });
  }
});

router.get('/clientes/novo', requireAdmin, async (req, res) => {
  res.render('admin/cliente-form', { cliente: null, error: null, path: req.path, user: req.session.user });
});

router.post('/clientes/novo', requireAdmin, async (req, res) => {
  try {
    const { nome, email, password, telefone, whatsapp, cpf, rg, cnh, cnh_categoria, cnh_validade, endereco, numero, bairro, cidade, estado, observacoes } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);
    await pool.query(
      "INSERT INTO users (nome, email, password_hash, role, telefone, whatsapp, cpf, rg, cnh, cnh_categoria, cnh_validade, endereco, numero, bairro, cidade, estado, observacoes) VALUES ($1,$2,$3,'cliente',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
      [nome, email, passwordHash, telefone, whatsapp, cpf, rg, cnh, cnh_categoria || null, cnh_validade || null, endereco, numero, bairro, cidade, estado, observacoes || null]
    );
    res.redirect('/admin/clientes');
  } catch (err) {
    console.error(err);
    res.render('admin/cliente-form', { cliente: req.body, error: 'Erro ao cadastrar cliente.', path: req.path, user: req.session.user });
  }
});

router.get('/clientes/:id/editar', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.redirect('/admin/clientes');
    res.render('admin/cliente-form', { cliente: result.rows[0], error: null, path: req.path, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/clientes');
  }
});

router.post('/clientes/:id/editar', requireAdmin, async (req, res) => {
  try {
    const { nome, email, telefone, whatsapp, cpf, rg, cnh, cnh_categoria, cnh_validade, endereco, numero, bairro, cidade, estado, observacoes, password } = req.body;
    if (password) {
      const passwordHash = await bcrypt.hash(password, 10);
      await pool.query("UPDATE users SET nome=$1, email=$2, password_hash=$3, telefone=$4, whatsapp=$5, cpf=$6, rg=$7, cnh=$8, cnh_categoria=$9, cnh_validade=$10, endereco=$11, numero=$12, bairro=$13, cidade=$14, estado=$15, observacoes=$16 WHERE id=$17", [nome, email, passwordHash, telefone, whatsapp, cpf, rg, cnh, cnh_categoria || null, cnh_validade || null, endereco, numero, bairro, cidade, estado, observacoes || null, req.params.id]);
    } else {
      await pool.query("UPDATE users SET nome=$1, email=$2, telefone=$3, whatsapp=$4, cpf=$5, rg=$6, cnh=$7, cnh_categoria=$8, cnh_validade=$9, endereco=$10, numero=$11, bairro=$12, cidade=$13, estado=$14, observacoes=$15 WHERE id=$16", [nome, email, telefone, whatsapp, cpf, rg, cnh, cnh_categoria || null, cnh_validade || null, endereco, numero, bairro, cidade, estado, observacoes || null, req.params.id]);
    }
    res.redirect('/admin/clientes');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/clientes');
  }
});

router.post('/clientes/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE users SET ativo = false WHERE id = $1", [req.params.id]);
    res.redirect('/admin/clientes');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/clientes');
  }
});

// ===================== HISTORICO DO CLIENTE =====================
router.get('/clientes/:id/historico', requireAdmin, async (req, res) => {
  try {
    const clienteId = req.params.id;

    // Dados do cliente
    const clienteResult = await pool.query('SELECT * FROM users WHERE id = $1', [clienteId]);
    if (clienteResult.rows.length === 0) return res.redirect('/admin/clientes');
    const cliente = clienteResult.rows[0];

    // Locacoes do cliente
    const locacoesResult = await pool.query(
      'SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM locacoes l JOIN veiculos v ON l.veiculo_id = v.id WHERE l.cliente_id = $1 ORDER BY l.created_at DESC',
      [clienteId]
    );
    const locacoes = locacoesResult.rows;

    // Pagamentos do cliente (via locacoes)
    const locacoesIds = locacoes.map(l => l.id);
    let pagamentos = [];
    if (locacoesIds.length > 0) {
      const pagResult = await pool.query(
        'SELECT p.*, l.cliente_id FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id WHERE l.cliente_id = $1 ORDER BY p.data_vencimento DESC',
        [clienteId]
      );
      pagamentos = pagResult.rows;
    }

    // Multas do cliente (via locacoes)
    let multas = [];
    if (locacoesIds.length > 0) {
      const multasResult = await pool.query(
        'SELECT m.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM multas m JOIN veiculos v ON m.veiculo_id = v.id WHERE m.locacao_id = ANY($1) ORDER BY m.data_infracao DESC',
        [locacoesIds]
      );
      multas = multasResult.rows;
    }

    // ===== CALCULO DO SCORE =====
    let score = 50; // Score base
    const scoreDetails = [];

    // 1. Historico de pagamentos (peso: 40 pontos)
    const totalPagamentos = pagamentos.length;
    const pagos = pagamentos.filter(p => p.status === 'pago').length;
    const atrasados = pagamentos.filter(p => p.status === 'atrasado').length;
    const pendentes = pagamentos.filter(p => p.status === 'pendente').length;

    if (totalPagamentos > 0) {
      const taxaPontualidade = pagos / totalPagamentos;
      const pontosPagamento = Math.round(taxaPontualidade * 40);
      score += pontosPagamento - 20; // -20 a +20
      scoreDetails.push({ label: 'Pontualidade de pagamento', valor: pontosPagamento - 20, max: 20, min: -20, icon: '💳' });
    } else {
      scoreDetails.push({ label: 'Pontualidade de pagamento', valor: 0, max: 20, min: -20, icon: '💳', note: 'Sem pagamentos registrados' });
    }

    // 2. Multas (peso: -15 pontos cada)
    const totalMultas = multas.length;
    if (totalMultas > 0) {
      const pontosMultas = Math.max(-30, -10 * totalMultas);
      score += pontosMultas;
      scoreDetails.push({ label: 'Multas (' + totalMultas + ')', valor: pontosMultas, max: 0, min: -30, icon: '⚠️' });
    } else {
      score += 10; // Bonus por zero multas
      scoreDetails.push({ label: 'Sem multas', valor: 10, max: 10, min: 0, icon: '✅' });
    }

    // 3. Tempo como cliente (peso: ate +10 pontos)
    if (locacoes.length > 0) {
      const primeiraLocacao = locacoes[locacoes.length - 1];
      const diasComoCliente = Math.floor((Date.now() - new Date(primeiraLocacao.data_inicio)) / (1000 * 60 * 60 * 24));
      const pontosTempo = Math.min(10, Math.floor(diasComoCliente / 30));
      score += pontosTempo;
      scoreDetails.push({ label: 'Tempo como cliente (' + diasComoCliente + ' dias)', valor: pontosTempo, max: 10, min: 0, icon: '📅' });
    }

    // 4. Locacoes encerradas sem problemas (peso: +5 cada)
    const encerradas = locacoes.filter(l => l.status === 'encerrada').length;
    if (encerradas > 0) {
      const pontosEncerradas = Math.min(15, encerradas * 5);
      score += pontosEncerradas;
      scoreDetails.push({ label: 'Locacoes encerradas (' + encerradas + ')', valor: pontosEncerradas, max: 15, min: 0, icon: '🏁' });
    }

    // 5. Inadimplencia (peso: -20 pontos)
    const inadimplente = locacoes.filter(l => l.status === 'inadimplente').length;
    if (inadimplente > 0) {
      score -= 20;
      scoreDetails.push({ label: 'Locacoes inadimplentes (' + inadimplente + ')', valor: -20, max: 0, min: -20, icon: '🔴' });
    }

    // Limitar score entre 0 e 100
    score = Math.max(0, Math.min(100, score));

    // Classificacao
    let classificacao = '';
    let classificacaoCor = '';
    if (score >= 80) { classificacao = 'Excelente'; classificacaoCor = '#16a34a'; }
    else if (score >= 60) { classificacao = 'Bom'; classificacaoCor = '#65a30d'; }
    else if (score >= 40) { classificacao = 'Regular'; classificacaoCor = '#d97706'; }
    else if (score >= 20) { classificacao = 'Ruim'; classificacaoCor = '#ea580c'; }
    else { classificacao = 'Critico'; classificacaoCor = '#dc2626'; }

    // Resumo financeiro
    const totalPago = pagamentos.filter(p => p.status === 'pago').reduce((sum, p) => sum + parseFloat(p.valor_pago || p.valor || 0), 0);
    const totalPendente = pagamentos.filter(p => p.status === 'pendente').reduce((sum, p) => sum + parseFloat(p.valor || 0), 0);
    const totalAtrasado = pagamentos.filter(p => p.status === 'atrasado').reduce((sum, p) => sum + parseFloat(p.valor || 0), 0);
    const totalMultasValor = multas.reduce((sum, m) => sum + parseFloat(m.valor || 0), 0);

    res.render('admin/cliente-historico', {
      cliente,
      locacoes,
      pagamentos,
      multas,
      score,
      classificacao,
      classificacaoCor,
      scoreDetails,
      path: req.path,
      user: req.session.user,
      resumo: {
        totalPagamentos,
        pagos,
        atrasados,
        pendentes,
        totalPago,
        totalPendente,
        totalAtrasado,
        totalMultas,
        totalMultasValor,
        totalLocacoes: locacoes.length,
        locacoesAtivas: locacoes.filter(l => l.status === 'ativa').length,
        locacoesEncerradas: encerradas
      }
    });
  } catch (err) {
    console.error('[HISTORICO CLIENTE]', err);
    res.redirect('/admin/clientes');
  }
});

// ===================== EXTRACAO CNH-E =====================
router.post('/clientes/extrair-cnh', requireAdmin, upload.single('cnh'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    const pdfBuffer = fs.readFileSync(req.file.path);
    const resultado = await extrairDadosCNH(pdfBuffer);
    fs.unlinkSync(req.file.path);
    if (!resultado.success) return res.status(422).json({ error: resultado.error });
    res.json({ success: true, dados: resultado.dados });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao processar documento.' });
  }
});

// ===================== MODELOS DE CONTRATO =====================

// Tabela de modelos (criar se não existir)
pool.query(`
  CREATE TABLE IF NOT EXISTS contrato_modelos (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    conteudo TEXT NOT NULL,
    padrao BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`).catch(e => console.error('[INIT] contrato_modelos:', e.message));

// Listar modelos
router.get('/contratos/modelos', requireAdmin, async (req, res) => {
  try {
    const modelos = await pool.query('SELECT * FROM contrato_modelos ORDER BY padrao DESC, nome ASC');
    res.render('admin/contrato-modelos', { modelos: modelos.rows });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar modelos' });
  }
});

// Form novo modelo
router.get('/contratos/modelos/novo', requireAdmin, async (req, res) => {
  const defaultContent = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Contrato de Locação</title>
<style>body{font-family:Arial,sans-serif;max-width:800px;margin:40px auto;padding:20px;line-height:1.6}h1{text-align:center;border-bottom:2px solid #333;padding-bottom:10px}.info{margin:20px 0;padding:15px;background:#f9f9f9;border-radius:8px}.clause{margin:15px 0}table{width:100%;border-collapse:collapse;margin:15px 0}td,th{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f0f0f0}.signature{margin-top:40px;display:flex;justify-content:space-between}.signature-box{text-align:center;width:45%}.line{border-top:1px solid #333;margin-top:60px;padding-top:5px}</style>
</head><body>
<h1>CONTRATO DE LOCAÇÃO DE VEÍCULO</h1>
<div class="info"><h3>Dados do Locatário</h3>
<p><strong>Nome:</strong> {{cliente.nome}}</p><p><strong>CPF:</strong> {{cliente.cpf}}</p>
<p><strong>RG:</strong> {{cliente.rg}}</p><p><strong>CNH:</strong> {{cliente.cnh}}</p>
<p><strong>Endereço:</strong> {{cliente.endereco}}</p></div>
<div class="info"><h3>Dados do Veículo</h3>
<p><strong>Modelo:</strong> {{veiculo.modelo}}</p><p><strong>Placa:</strong> {{veiculo.placa}}</p></div>
<div class="info"><h3>Condições da Locação</h3>
<table><tr><th>Item</th><th>Valor</th></tr>
<tr><td>Período</td><td>{{locacao.data_inicio}} a {{locacao.data_fim}}</td></tr>
<tr><td>Valor Semanal</td><td>R$ {{locacao.valor_semanal}}</td></tr>
<tr><td>Caução</td><td>R$ {{locacao.caucao}}</td></tr></table></div>
<div class="clause"><h3>Cláusulas</h3>
<p>1. O locatário se compromete a devolver o veículo nas mesmas condições de entrega.</p>
<p>2. O pagamento é semanal, com vencimento às sextas-feiras.</p>
<p>3. A caução será devolvida na devolução, deduzidos eventuais danos.</p>
<p>4. O locatário é responsável por multas e infrações durante o período.</p>
<p>5. O contrato pode ser rescindido com 7 dias de aviso prévio.</p></div>
<div class="signature">
  <div class="signature-box"><div class="line">Locadora</div><p>{{data_atual}}</p></div>
  <div class="signature-box"><div class="line">Locatário</div><p>{{cliente.nome}}</p></div>
</div></body></html>`;
  res.render('admin/contrato-modelo-form', { modelo: null, defaultContent });
});

// Criar modelo
router.post('/contratos/modelos/novo', requireAdmin, async (req, res) => {
  try {
    const { nome, conteudo, padrao } = req.body;
    if (!nome || !conteudo) return res.render('admin/contrato-modelo-form', { modelo: null, error: 'Nome e conteúdo são obrigatórios' });
    if (padrao) await pool.query('UPDATE contrato_modelos SET padrao = false');
    await pool.query('INSERT INTO contrato_modelos (nome, conteudo, padrao) VALUES ($1,$2,$3)', [nome, conteudo, padrao ? true : false]);
    res.redirect('/admin/contratos/modelos');
  } catch (err) {
    console.error(err);
    res.render('admin/contrato-modelo-form', { modelo: null, error: 'Erro ao salvar modelo' });
  }
});

// Editar modelo
router.get('/contratos/modelos/:id/editar', requireAdmin, async (req, res) => {
  try {
    const modelo = await pool.query('SELECT * FROM contrato_modelos WHERE id = $1', [req.params.id]);
    if (modelo.rows.length === 0) return res.redirect('/admin/contratos/modelos');
    res.render('admin/contrato-modelo-form', { modelo: modelo.rows[0], defaultContent: '' });
  } catch (err) { res.redirect('/admin/contratos/modelos'); }
});

// Salvar edição
router.post('/contratos/modelos/:id/editar', requireAdmin, async (req, res) => {
  try {
    const { nome, conteudo, padrao } = req.body;
    if (padrao) await pool.query('UPDATE contrato_modelos SET padrao = false WHERE id != $1', [req.params.id]);
    await pool.query('UPDATE contrato_modelos SET nome=$1, conteudo=$2, padrao=$3, updated_at=CURRENT_TIMESTAMP WHERE id=$4', [nome, conteudo, padrao ? true : false, req.params.id]);
    res.redirect('/admin/contratos/modelos');
  } catch (err) { res.redirect('/admin/contratos/modelos'); }
});

// Tornar padrão
router.get('/contratos/modelos/:id/padrao', requireAdmin, async (req, res) => {
  try {
    await pool.query('UPDATE contrato_modelos SET padrao = false');
    await pool.query('UPDATE contrato_modelos SET padrao = true WHERE id = $1', [req.params.id]);
    res.redirect('/admin/contratos/modelos');
  } catch (err) { res.redirect('/admin/contratos/modelos'); }
});

// Excluir
router.get('/contratos/modelos/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM contrato_modelos WHERE id = $1', [req.params.id]);
    res.redirect('/admin/contratos/modelos');
  } catch (err) { res.redirect('/admin/contratos/modelos'); }
});

// Pré-visualizar
router.get('/contratos/modelos/:id/previsualizar', requireAdmin, async (req, res) => {
  try {
    const modelo = await pool.query('SELECT * FROM contrato_modelos WHERE id = $1', [req.params.id]);
    if (modelo.rows.length === 0) return res.redirect('/admin/contratos/modelos');
    // Renderizar o conteúdo HTML do modelo com dados de exemplo
    const html = modelo.rows[0].conteudo
      .replace(/{{cliente.nome}}/g, 'João da Silva')
      .replace(/{{cliente.cpf}}/g, '123.456.789-00')
      .replace(/{{cliente.rg}}/g, '12.345.678-9')
      .replace(/{{cliente.cnh}}/g, '12345678901')
      .replace(/{{cliente.endereco}}/g, 'Rua das Flores, 123 - Centro, RJ')
      .replace(/{{veiculo.modelo}}/g, 'Dolphin Mini')
      .replace(/{{veiculo.placa}}/g, 'ABC1234')
      .replace(/{{locacao.valor_semanal}}/g, '1.250,00')
      .replace(/{{locacao.caucao}}/g, '3.000,00')
      .replace(/{{locacao.data_inicio}}/g, '21/05/2026')
      .replace(/{{locacao.data_fim}}/g, '21/06/2026')
      .replace(/{{data_atual}}/g, new Date().toLocaleDateString('pt-BR'));
    res.send(html);
  } catch (err) { res.redirect('/admin/contratos/modelos'); }
});

// ===================== MODELOS DE CONTRATO POR CATEGORIA =====================

// Tabela de modelos por categoria (criar se não existir)
pool.query(`
  CREATE TABLE IF NOT EXISTS contrato_modelos_categorias (
    id SERIAL PRIMARY KEY,
    categoria VARCHAR(50) NOT NULL CHECK (categoria IN ('locacao_padrao', 'locacao_compra')),
    garantia VARCHAR(50) NOT NULL CHECK (garantia IN ('fiador', 'avalista', 'sem_garantia')),
    veiculo_nome VARCHAR(100) NOT NULL,
    valor_semanal NUMERIC(10,2) NOT NULL,
    caucao_inicial NUMERIC(10,2) NOT NULL,
    parcelas_tipo VARCHAR(20) DEFAULT 'semanal',
    parcelas_quantidade INTEGER DEFAULT 0,
    parcelas_valor NUMERIC(10,2) DEFAULT 0,
    caucao_total NUMERIC(10,2) NOT NULL,
    prazo_caucao_semanas INTEGER NOT NULL,
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(categoria, garantia, veiculo_nome)
  )
`).catch(e => console.error('[INIT] contrato_modelos_categorias:', e.message));

// ===================== PRECIFICAÇÃO (NOVA TELA) =====================

// Matriz de precificação completa (listagem)
router.get('/precificacao', requireAdmin, async (req, res) => {
  try {
    const { sucesso, erro } = req.query;
    const matriz = await getMatriz();
    // Agrupar por veiculo (usar veiculo_id como key)
    const veiculosMap = {};
    matriz.forEach(m => {
      const vid = m.veiculo_id || 0;
      const key = vid;
      if (!veiculosMap[key]) veiculosMap[key] = { id: vid, nome: m.veiculo_nome_completo || m.veiculo_nome, placa: m.placa, categorias: {} };
      const catKey = m.categoria + '_' + m.garantia;
      veiculosMap[key].categorias[catKey] = m;
    });
    // Incluir veículos que não têm nenhuma entrada na matriz
    const veiculosDb = await pool.query('SELECT id, modelo, placa, estado FROM veiculos WHERE ativo = true ORDER BY modelo');
    veiculosDb.rows.forEach(v => {
      if (!veiculosMap[v.id]) {
        veiculosMap[v.id] = { id: v.id, nome: v.modelo, placa: v.placa, categorias: {} };
      }
    });
    res.render('admin/precificacao-matriz', {
      veiculos: Object.values(veiculosMap),
      sucesso: sucesso || null,
      erro: erro || null,
      extra_css: '/css/admin-pages.css?v=3'
    });
  } catch (err) {
    console.error('[PRECIFICACAO]', err);
    res.render('error', { message: 'Erro ao carregar precificação' });
  }
});

// Popular matriz via botão na UI
router.post('/precificacao/popular', requireAdmin, async (req, res) => {
  try {
    const result = await popularMatriz();
    res.redirect('/admin/precificacao?sucesso=Populados ' + (result.criados || 0) + ' registros para ' + (result.veiculos || 0) + ' veículos.');
  } catch (err) {
    res.redirect('/admin/precificacao?erro=' + encodeURIComponent(err.message));
  }
});

// Formulário de precificação de um veículo específico
router.get('/precificacao/:id/editar', requireAdmin, async (req, res) => {
  try {
    const veiculoId = parseInt(req.params.id);
    const veiculo = await pool.query('SELECT v.*, vf.url as foto FROM veiculos v LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true WHERE v.id = $1', [veiculoId]);
    if (veiculo.rows.length === 0) return res.redirect('/admin/precificacao?erro=Veículo não encontrado');
    const matriz = await getMatriz(veiculoId);
    const precos = {};
    matriz.forEach(m => {
      const key = m.categoria + '_' + m.garantia;
      precos[key] = {
        valor_semanal: m.valor_semanal,
        caucao_inicial: m.caucao_inicial,
        caucao_total: m.caucao_total,
        parcelas_quantidade: m.parcelas_quantidade,
        parcelas_valor: m.parcelas_valor,
        prazo_caucao_semanas: m.prazo_caucao_semanas,
        modelo_contrato_id: m.modelo_contrato_id
      };
    });
    const modelosContrato = await pool.query('SELECT id, nome, padrao FROM contrato_modelos ORDER BY padrao DESC, nome ASC');
    res.render('admin/precificacao-form', {
      veiculo: veiculo.rows[0],
      precos: precos,
      modelosContrato: modelosContrato.rows,
      extra_css: '/css/admin-pages.css?v=3'
    });
  } catch (err) {
    console.error('[PRECIFICACAO FORM]', err);
    res.redirect('/admin/precificacao?erro=' + encodeURIComponent(err.message));
  }
});

// Salvar precificação de um veículo
router.post('/precificacao/:id/editar', requireAdmin, async (req, res) => {
  try {
    const veiculoId = parseInt(req.params.id);
    const veiculo = await pool.query('SELECT id, modelo FROM veiculos WHERE id = $1', [veiculoId]);
    if (veiculo.rows.length === 0) return res.redirect('/admin/precificacao?erro=Veículo não encontrado');
    const vnome = veiculo.rows[0].modelo;
    const combinacoes = [
      { categoria: 'locacao_padrao', garantia: 'fiador' },
      { categoria: 'locacao_padrao', garantia: 'avalista' },
      { categoria: 'locacao_padrao', garantia: 'sem_garantia' },
      { categoria: 'locacao_compra', garantia: 'fiador' },
      { categoria: 'locacao_compra', garantia: 'avalista' },
      { categoria: 'locacao_compra', garantia: 'sem_garantia' }
    ];
    let salvos = 0;
    for (const combo of combinacoes) {
      const key = combo.categoria + '_' + combo.garantia;
      const vs = parseFloat(req.body[key + '_valor_semanal']) || 0;
      const ci = parseFloat(req.body[key + '_caucao_inicial']) || 0;
      const ct = parseFloat(req.body[key + '_caucao_total']) || 0;
      const pq = parseInt(req.body[key + '_parcelas_quantidade']) || 0;
      const pv = parseFloat(req.body[key + '_parcelas_valor']) || 0;
      const ps = parseInt(req.body[key + '_prazo_caucao_semanas']) || 0;
      const mcid = req.body[key + '_modelo_contrato_id'] || null;
      if (vs > 0 || ct > 0) {
        await setPreco({
          veiculo_id: veiculoId,
          veiculo_nome: vnome,
          categoria: combo.categoria,
          garantia: combo.garantia,
          valor_semanal: vs,
          caucao_inicial: ci,
          caucao_total: ct,
          parcelas_quantidade: pq,
          parcelas_valor: pv,
          prazo_caucao_semanas: ps,
          modelo_contrato_id: mcid
        });
        salvos++;
      } else {
        await pool.query('UPDATE contrato_modelos_categorias SET ativo = false WHERE veiculo_id = $1 AND categoria = $2 AND garantia = $3', [veiculoId, combo.categoria, combo.garantia]);
      }
    }
    res.redirect('/admin/precificacao?sucesso=Precificação do ' + vnome + ' salva com ' + salvos + ' combinações.');
  } catch (err) {
    console.error('[PRECIFICACAO SAVE]', err);
    res.redirect('/admin/precificacao/' + req.params.id + '/editar?erro=' + encodeURIComponent(err.message));
  }
});

// Listar modelos por categoria (página principal)
router.get('/contratos/categorias', requireAdmin, async (req, res) => {
  try {
    const modelos = await pool.query('SELECT * FROM contrato_modelos_categorias ORDER BY categoria, garantia, veiculo_nome');
    res.render('admin/contrato-modelos-categorias', { modelos: modelos.rows });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar modelos' });
  }
});

// API: Obter um modelo específico
router.get('/contratos/categorias/modelo/:id', requireAdmin, async (req, res) => {
  try {
    const modelo = await pool.query('SELECT * FROM contrato_modelos_categorias WHERE id = $1', [req.params.id]);
    if (modelo.rows.length === 0) return res.status(404).json({ success: false, error: 'Modelo não encontrado' });
    res.json({ success: true, modelo: modelo.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Erro ao carregar modelo' });
  }
});

// API: Atualizar valores de um modelo
router.post('/contratos/categorias/modelo/:id', requireAdmin, async (req, res) => {
  try {
    const { valor_semanal, caucao_inicial, parcelas_quantidade, parcelas_valor, caucao_total, prazo_caucao_semanas } = req.body;
    await pool.query(
      `UPDATE contrato_modelos_categorias SET
        valor_semanal = $1, caucao_inicial = $2, parcelas_quantidade = $3,
        parcelas_valor = $4, caucao_total = $5, prazo_caucao_semanas = $6,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $7`,
      [valor_semanal, caucao_inicial, parcelas_quantidade, parcelas_valor, caucao_total, prazo_caucao_semanas, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Erro ao atualizar modelo' });
  }
});

// API: Listar modelos (para uso no admin - formulário de contrato)
router.get('/api/contratos/categorias', requireAdmin, async (req, res) => {
  try {
    const { categoria, garantia } = req.query;
    let query = 'SELECT * FROM contrato_modelos_categorias WHERE ativo = true';
    const params = [];
    if (categoria) { query += ' AND categoria = $' + (params.length + 1); params.push(categoria); }
    if (garantia) { query += ' AND garantia = $' + (params.length + 1); params.push(garantia); }
    query += ' ORDER BY categoria, garantia, veiculo_nome';
    const modelos = await pool.query(query, params);
    res.json({ success: true, modelos: modelos.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Erro ao carregar modelos' });
  }
});

// ===================== CONTRATOS =====================
const CONTRATOS_POR_PAGINA = 15;

router.get('/contratos', requireAdmin, async (req, res) => {
  try {
    const { status, busca, vencimento, pagina } = req.query;
    const paginaAtual = Math.max(1, parseInt(pagina) || 1);
    const offset = (paginaAtual - 1) * CONTRATOS_POR_PAGINA;

    // Filtros de vencimento
    // avencer = vencem nos próximos 30 dias
    // atrasados = data_fim_prevista < hoje e status ativa
    // vigentes = ativas e não atrasadas
    let whereParts = [];
    let params = [];
    let countParams = [];

    if (status && status !== 'todos') {
      const idx = params.length + 1;
      whereParts.push('l.status = $' + idx);
      params.push(status);
      countParams.push(status);
    }

    if (vencimento === 'avencer') {
      whereParts.push("l.status = 'ativa'");
      whereParts.push('l.data_fim_prevista >= CURRENT_DATE');
      whereParts.push('l.data_fim_prevista <= CURRENT_DATE + INTERVAL \'30 days\'');
    } else if (vencimento === 'atrasados') {
      whereParts.push("l.status = 'ativa'");
      whereParts.push('l.data_fim_prevista < CURRENT_DATE');
    } else if (vencimento === 'vigentes') {
      whereParts.push("l.status = 'ativa'");
      whereParts.push('l.data_fim_prevista >= CURRENT_DATE');
    }

    if (busca && busca.trim()) {
      const idx = params.length + 1;
      const buscaPattern = '%' + busca.trim() + '%';
      whereParts.push('(u.nome ILIKE $' + idx + ' OR v.placa ILIKE $' + idx + ' OR v.modelo ILIKE $' + idx + ')');
      params.push(buscaPattern);
      countParams.push(buscaPattern);
    }

    const countWhere = whereParts.length > 0 ? ' WHERE ' + whereParts.join(' AND ') : '';
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id' + countWhere,
      countParams.length > 0 ? [...params] : []
    );
    const totalContratos = parseInt(countResult.rows[0].count);
    const totalPaginas = Math.ceil(totalContratos / CONTRATOS_POR_PAGINA);

    const dataWhere = whereParts.length > 0 ? ' WHERE ' + whereParts.join(' AND ') : '';
    const baseQuery = "SELECT l.*, u.nome as cliente_nome, v.modelo as veiculo_modelo, v.placa as veiculo_placa, (l.data_fim_prevista - CURRENT_DATE) as dias_restantes FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id" + dataWhere + " ORDER BY l.data_fim_prevista ASC NULLS LAST, l.created_at DESC";

    let finalQuery;
    let finalParams;
    if (params.length > 0) {
      finalParams = [...params, CONTRATOS_POR_PAGINA, offset];
      finalQuery = baseQuery + ' LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2);
    } else {
      finalParams = [CONTRATOS_POR_PAGINA, offset];
      finalQuery = baseQuery + ' LIMIT $1 OFFSET $2';
    }

    const result = await pool.query(finalQuery, finalParams);

    // Contadores por status (global, independente de filtros)
    const countsRes = await pool.query('SELECT status, COUNT(*) as total FROM locacoes GROUP BY status');
    const statusCounts = {};
    countsRes.rows.forEach(r => statusCounts[r.status] = parseInt(r.total));

    // Contadores especiais
    const avencerRes = await pool.query("SELECT COUNT(*) FROM locacoes WHERE status = 'ativa' AND data_fim_prevista >= CURRENT_DATE AND data_fim_prevista <= CURRENT_DATE + INTERVAL '30 days'");
    const atrasadosRes = await pool.query("SELECT COUNT(*) FROM locacoes WHERE status = 'ativa' AND data_fim_prevista < CURRENT_DATE");

    statusCounts.avencer = parseInt(avencerRes.rows[0].count);
    statusCounts.atrasados = parseInt(atrasadosRes.rows[0].count);
    statusCounts.vigentes = parseInt(statusCounts.ativa || 0) - statusCounts.avencer - statusCounts.atrasados;

    // Preservar query params
    const qParams = {};
    if (status && status !== 'todos') qParams.status = status;
    if (vencimento) qParams.vencimento = vencimento;
    if (busca && busca.trim()) qParams.busca = busca.trim();

    res.render('admin/contratos', {
      contratos: result.rows,
      statusCounts,
      filtro: status || 'todos',
      filtroVencimento: vencimento || 'todos',
      busca: busca || '',
      paginaAtual,
      totalPaginas,
      totalContratos,
      qParams,
      path: '/admin/contratos',
      user: req.session.user,
      extra_css: '/css/admin-contratos.css?v=1'
    });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar contratos' });
  }
});

router.get('/contratos/novo', requireAdmin, async (req, res) => {
  try {
    const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
    const veiculos = await pool.query("SELECT id, modelo, placa FROM veiculos WHERE estado = 'disponivel' AND ativo = true ORDER BY modelo");
    res.render('admin/contrato-form', { clientes: clientes.rows, veiculos: veiculos.rows, contrato: null, error: null, path: '/admin/contratos', user: req.session.user, extra_css: '/css/admin-contratos.css?v=1' });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/contratos/novo', requireAdmin, async (req, res) => {
  try {
    const { cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao, km_inicial, observacoes } = req.body;
    const result = await pool.query(
      "INSERT INTO locacoes (cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao, km_inicial, observacoes, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ativa') RETURNING id",
      [cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao || 0, km_inicial || 0, observacoes || null]
    );
    const locacaoId = result.rows[0].id;
    await pool.query("UPDATE veiculos SET estado = 'locado', motorista_atual_id = $1, km_rodado = $2 WHERE id = $3", [cliente_id, km_inicial || 0, veiculo_id]);
    // Gerar pagamentos semanais
    const dtInicio = new Date(data_inicio);
    const dtFim = new Date(data_fim_prevista);
    const semanas = Math.ceil((dtFim - dtInicio) / (7 * 24 * 60 * 60 * 1000));
    for (let i = 0; i < semanas; i++) {
      const dtIniSemana = new Date(dtInicio);
      dtIniSemana.setDate(dtIniSemana.getDate() + i * 7);
      const dtFimSemana = new Date(dtIniSemana);
      dtFimSemana.setDate(dtFimSemana.getDate() + 6);
      const dtVenc = new Date(dtFimSemana);
      dtVenc.setDate(dtVenc.getDate() + 1);
      await pool.query("INSERT INTO pagamentos (locacao_id, semana_numero, data_inicio_semana, data_fim_semana, valor, data_vencimento, status) VALUES ($1,$2,$3,$4,$5,$6,'pendente')", [locacaoId, i + 1, dtIniSemana.toISOString().split('T')[0], dtFimSemana.toISOString().split('T')[0], valor_semanal, dtVenc.toISOString().split('T')[0]]);
    }
    await logAction(req, 'create', 'contrato', locacaoId, 'Contrato criado para cliente ' + cliente_id);
    res.redirect('/admin/contratos');
  } catch (err) {
    console.error(err);
    try {
      const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
      const veiculos = await pool.query("SELECT id, modelo, placa FROM veiculos WHERE estado = 'disponivel' AND ativo = true ORDER BY modelo");
      res.render('admin/contrato-form', { clientes: clientes.rows, veiculos: veiculos.rows, contrato: req.body, error: 'Erro ao criar contrato.', path: '/admin/contratos', user: req.session.user, extra_css: '/css/admin-contratos.css?v=1' });
    } catch (e) {
      res.redirect('/admin/contratos');
    }
  }
});

router.get('/contratos/:id/editar', requireAdmin, async (req, res) => {
  try {
    const contrato = await pool.query('SELECT * FROM locacoes WHERE id = $1', [req.params.id]);
    if (contrato.rows.length === 0) return res.redirect('/admin/contratos');
    const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
    const veiculos = await pool.query("SELECT id, modelo, placa FROM veiculos WHERE ativo = true ORDER BY modelo");
    res.render('admin/contrato-form', { clientes: clientes.rows, veiculos: veiculos.rows, contrato: contrato.rows[0], error: null, path: '/admin/contratos', user: req.session.user, extra_css: '/css/admin-contratos.css?v=1' });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

router.post('/contratos/:id/editar', requireAdmin, async (req, res) => {
  try {
    const { cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao, caucao_pago, km_inicial, km_atual, observacoes, status } = req.body;
    await pool.query("UPDATE locacoes SET cliente_id=$1, veiculo_id=$2, data_inicio=$3, data_fim_prevista=$4, valor_semanal=$5, caucao=$6, caucao_pago=$7, km_inicial=$8, km_atual=$9, observacoes=$10, status=$11 WHERE id=$12", [cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao || 0, caucao_pago || 0, km_inicial || 0, km_atual || 0, observacoes || null, status, req.params.id]);
    res.redirect('/admin/contratos');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

router.get('/contratos/:id/encerrar', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const locResult = await pool.query('SELECT l.*, u.nome as cliente_nome, u.whatsapp as cliente_whatsapp, v.modelo as veiculo_modelo, v.placa as veiculo_placa, v.km_rodado FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1', [id]);
    if (locResult.rows.length === 0) return res.redirect('/admin/contratos');
    const loc = locResult.rows[0];
    // Buscar pagamentos pendentes detalhados
    const pagRes = await pool.query("SELECT COALESCE(SUM(valor - COALESCE(valor_pago,0)),0) as pendente FROM pagamentos WHERE locacao_id = $1 AND status IN ('pendente','atrasado')", [id]);
    const pendente = parseFloat(pagRes.rows[0].pendente) || 0;
    const pendentesRes = await pool.query("SELECT id, semana_numero, valor, valor_pago, data_vencimento, status FROM pagamentos WHERE locacao_id = $1 AND status IN ('pendente','atrasado') ORDER BY data_vencimento", [id]);
    const pendentes = pendentesRes.rows;
    res.render('admin/contrato-encerrar', { loc, pendente, pendentes, error: null, success: null, path: '/admin/contratos', user: req.session.user, extra_css: '/css/admin-contratos.css?v=1' });
  } catch (err) {
    console.error('[ENCERRAR GET]', err);
    res.redirect('/admin/contratos');
  }
});

router.post('/contratos/:id/encerrar', requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { km_final, observacoes } = req.body;
    const kmFinal = parseInt(km_final);
    if (isNaN(kmFinal)) return res.redirect('/admin/contratos/' + id + '/encerrar?erro=km_invalido');

    await client.query('BEGIN');

    // 1. Buscar locação com lock + dados do veículo
    const locResult = await client.query(
      'SELECT l.*, u.nome as cliente_nome, u.whatsapp as cliente_whatsapp, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1 FOR UPDATE',
      [id]
    );
    if (locResult.rows.length === 0) { await client.query('ROLLBACK'); return res.redirect('/admin/contratos'); }
    const loc = locResult.rows[0];

    if (kmFinal < loc.km_inicial) { await client.query('ROLLBACK'); return res.redirect('/admin/contratos/' + id + '/encerrar?erro=km_menor'); }

    // 2. Verificar pagamentos pendentes (alerta no log)
    const pendRes = await client.query("SELECT COALESCE(SUM(valor - COALESCE(valor_pago,0)),0) as total FROM pagamentos WHERE locacao_id = $1 AND status IN ('pendente','atrasado')", [id]);
    const totalPendente = parseFloat(pendRes.rows[0].total) || 0;
    if (totalPendente > 0) {
      console.log('[ENCERRAR] ⚠️ Contrato #' + id + ' encerrado com R$ ' + totalPendente.toFixed(2) + ' em pagamentos pendentes cancelados');
    }

    const kmRodados = kmFinal - loc.km_inicial;
    const kmExcedido = Math.max(0, kmRodados - (loc.km_limite || 999999));
    const valorKmExcedido = kmExcedido * (loc.valor_km_extra || 1.50);

    // 3. Criar devolução
    const devResult = await client.query(
      "INSERT INTO devolucoes (locacao_id, cliente_id, veiculo_id, km_final, km_excedido, valor_km_excedido, caucao_valor, status, admin_id, data_devolucao, observacoes) VALUES ($1,$2,$3,$4,$5,$6,$7,'inspecao',$8,CURRENT_TIMESTAMP,$9) RETURNING id",
      [id, loc.cliente_id, loc.veiculo_id, kmFinal, kmExcedido, valorKmExcedido, loc.caucao, req.session.user.id, observacoes || null]
    );
    const devolucaoId = devResult.rows[0].id;

    // 4. Criar itens de inspeção
    const itens = ['Pneus','Motor','Carroceria','Interior','Vidros','Faróis','Documentos','Acessórios','Combustível'];
    for (const item of itens) {
      await client.query("INSERT INTO devolucao_inspecao (devolucao_id, item, estado) VALUES ($1,$2,'pendente')", [devolucaoId, item]);
    }

    // 5. Atualizar locação para encerrada
    await client.query("UPDATE locacoes SET status='encerrada', km_atual=$1, data_fim_real=CURRENT_DATE, updated_at=CURRENT_TIMESTAMP WHERE id=$2", [kmFinal, id]);

    // 6. Atualizar veículo para disponível (libera para nova locação após inspeção)
    await client.query("UPDATE veiculos SET estado='disponivel', km_rodado=$1, motorista_atual_id=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=$2", [kmFinal, loc.veiculo_id]);

    // 7. Cancelar pagamentos pendentes
    await client.query("UPDATE pagamentos SET status='cancelado', updated_at=CURRENT_TIMESTAMP WHERE locacao_id=$1 AND status IN ('pendente','atrasado')", [id]);

    await client.query('COMMIT');

    // 8. Ações pós-commit (não críticas)
    await logAction(req, 'encerrar_contrato', 'locacao', id, 'Contrato encerrado. KM: ' + kmFinal + '. Devolucao #' + devolucaoId + (totalPendente > 0 ? '. Pendentes cancelados: R$ ' + totalPendente.toFixed(2) : ''));

    // 9. Registrar na timeline do lead (se houver lead associado)
    if (loc.lead_id) {
      try {
        const { registrarEvento } = require('../services/leadTimeline');
        await registrarEvento({
          lead_id: loc.lead_id,
          tipo: 'contrato_encerrado',
          titulo: 'Contrato encerrado',
          descricao: 'Contrato #' + id + ' encerrado. Veículo: ' + loc.veiculo_modelo + ' (' + loc.veiculo_placa + '). KM final: ' + kmFinal.toLocaleString('pt-BR') + '. Devolução #' + devolucaoId,
          icone: '🔒',
          cor: 'cinza',
          usuario: req.session.user.nome
        });
      } catch (tlErr) {
        console.error('[ENCERRAR] Erro timeline:', tlErr.message);
      }
    }

    // 10. Notificação para o admin
    try {
      const { criarNotificacao } = require('../services/notificacoes');
      await criarNotificacao({
        tipo: 'contrato_encerrado',
        destinatario_tipo: 'admin',
        destinatario_id: req.session.user.id,
        canal: 'sistema',
        dados: {
          cliente_nome: loc.cliente_nome,
          veiculo_modelo: loc.veiculo_modelo,
          veiculo_placa: loc.veiculo_placa,
          devolucao_id: devolucaoId,
          km_final: kmFinal
        }
      });
    } catch (notifErr) {
      console.error('[ENCERRAR] Erro notificacao:', notifErr.message);
    }

    // 11. Enviar WhatsApp ao cliente
    if (loc.cliente_whatsapp) {
      try {
        const { enviarMensagem } = require('../services/mensagens');
        await enviarMensagem({
          tipo: 'devolucao_confirmada',
          destino: loc.cliente_whatsapp,
          canal: 'whatsapp',
          dados: {
            veiculo_modelo: loc.veiculo_modelo || '',
            veiculo_placa: loc.veiculo_placa || '',
            caucao_valor: loc.caucao || 0
          }
        });
      } catch (msgErr) {
        console.error('[ENCERRAR] Erro WhatsApp:', msgErr.message);
      }
    }

    res.redirect('/admin/contratos/' + id + '/devolucao/' + devolucaoId);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[ENCERRAR POST]', err);
    res.redirect('/admin/contratos');
  } finally {
    client.release();
  }
});

// ===================== DEVOLUÇÃO / INSPEÇÃO =====================

router.get('/contratos/:id/devolucao/:devId', requireAdmin, async (req, res) => {
  try {
    const { id, devId } = req.params;
    const devResult = await pool.query('SELECT d.*, l.valor_semanal, l.km_inicial, u.nome as cliente_nome, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM devolucoes d JOIN locacoes l ON d.locacao_id = l.id JOIN users u ON d.cliente_id = u.id JOIN veiculos v ON d.veiculo_id = v.id WHERE d.id = $1 AND d.locacao_id = $2', [devId, id]);
    if (devResult.rows.length === 0) return res.redirect('/admin/contratos');
    const dev = devResult.rows[0];
    const inspResult = await pool.query('SELECT * FROM devolucao_inspecao WHERE devolucao_id = $1 ORDER BY id', [devId]);
    const fotosResult = await pool.query('SELECT * FROM devolucao_fotos WHERE devolucao_id = $1 ORDER BY id', [devId]);
    const pagRes = await pool.query("SELECT COALESCE(SUM(valor - COALESCE(valor_pago,0)),0) as pendente FROM pagamentos WHERE locacao_id = $1 AND status IN ('pendente','atrasado')", [id]);
    const pendente = parseFloat(pagRes.rows[0].pendente) || 0;
    res.render('admin/devolucao-inspecao', { dev, itens: inspResult.rows, fotos: fotosResult.rows, pendente, error: null });
  } catch (err) {
    console.error('[DEVOLUCAO GET]', err);
    res.redirect('/admin/contratos');
  }
});

router.post('/contratos/:id/devolucao/:devId/inspecao', requireAdmin, async (req, res) => {
  try {
    const { devId } = req.params;
    const { itens } = req.body;
    if (itens && typeof itens === 'object') {
      for (const [itemId, data] of Object.entries(itens)) {
        await pool.query('UPDATE devolucao_inspecao SET estado=$1, observacoes=$2 WHERE id=$3 AND devolucao_id=$4', [data.estado || 'ok', data.observacoes || null, itemId, devId]);
      }
    }
    res.redirect('/admin/contratos/' + req.params.id + '/devolucao/' + devId + '?salvo=1');
  } catch (err) {
    console.error('[DEVOLUCAO INSP]', err);
    res.redirect('/admin/contratos');
  }
});

router.post('/contratos/:id/devolucao/:devId/fotos', requireAdmin, function(req, res, next) {
  upload.array('fotos', 10)(req, res, async function(err) {
    if (err) return res.status(500).json({ error: 'Erro no upload: ' + err.message });
    try {
      const { devId } = req.params;
      const { tipo } = req.body;
      if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'Nenhuma foto enviada' });
      const uploaded = [];
      for (const file of req.files) {
        const url = '/uploads/' + file.filename;
        const result = await pool.query('INSERT INTO devolucao_fotos (devolucao_id, tipo, url, descricao) VALUES ($1,$2,$3,$4) RETURNING id', [devId, tipo || 'geral', url, file.originalname]);
        uploaded.push({ id: result.rows[0].id, url, tipo: tipo || 'geral' });
      }
      res.json({ success: true, fotos: uploaded });
    } catch (e) {
      console.error('[DEVOLUCAO FOTOS]', e);
      res.status(500).json({ error: 'Erro ao salvar fotos' });
    }
  });
});

router.post('/contratos/:id/devolucao/:devId/finalizar', requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id, devId } = req.params;
    const { caucao_descontada, motivo_desconto } = req.body;
    await client.query('BEGIN');

    const devResult = await client.query('SELECT d.*, l.caucao FROM devolucoes d JOIN locacoes l ON d.locacao_id = l.id WHERE d.id=$1 FOR UPDATE', [devId]);
    if (devResult.rows.length === 0) { await client.query('ROLLBACK'); return res.redirect('/admin/contratos'); }
    const dev = devResult.rows[0];

    const desconto = parseFloat(caucao_descontada) || 0;
    const caucaoDevolvida = Math.max(0, dev.caucao_valor - desconto);

    await client.query("UPDATE devolucoes SET status='finalizada', caucao_descontada=$1, caucao_devolvida=$2, motivo_desconto=$3, data_inspecao=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=$4", [desconto, caucaoDevolvida, motivo_desconto || null, devId]);
    await client.query("UPDATE veiculos SET estado='disponivel', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [dev.veiculo_id]);

    await logAction(req, 'devolucao_finalizada', 'devolucao', devId, 'Devolucao finalizada. Caucao: R$' + caucaoDevolvida + '. Desconto: R$' + desconto);

    const { criarNotificacao } = require('../services/notificacoes');
    await criarNotificacao({ tipo: 'devolucao_finalizada', destinatario_tipo: 'admin', destinatario_id: req.session.user.id, canal: 'sistema', dados: { devolucao_id: devId, veiculo_id: dev.veiculo_id, caucao_devolvida: caucaoDevolvida, desconto } });

    await client.query('COMMIT');
    res.redirect('/admin/contratos?sucesso=devolucao_finalizada');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[DEVOLUCAO FINAL]', err);
    res.redirect('/admin/contratos');
  } finally {
    client.release();
  }
});

router.post('/contratos/:id/renovar', requireAdmin, async (req, res) => {
  try {
    const contrato = await pool.query('SELECT * FROM locacoes WHERE id = $1', [req.params.id]);
    if (contrato.rows.length === 0) return res.redirect('/admin/contratos');
    const c = contrato.rows[0];
    const novaDataInicio = new Date(c.data_fim_prevista);
    novaDataInicio.setDate(novaDataInicio.getDate() + 1);
    const novaDataFim = new Date(novaDataInicio);
    novaDataFim.setDate(novaDataFim.getDate() + 90);
    const result = await pool.query("INSERT INTO locacoes (cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao, km_inicial, observacoes, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ativa') RETURNING id", [c.cliente_id, c.veiculo_id, novaDataInicio.toISOString().split('T')[0], novaDataFim.toISOString().split('T')[0], c.valor_semanal, c.caucao, c.km_atual || c.km_inicial, 'Renovacao do contrato #' + req.params.id]);
    const novoLocacaoId = result.rows[0].id;
    // Gerar pagamentos semanais para a renovação
    const semanasRenov = Math.ceil((novaDataFim - novaDataInicio) / (7 * 24 * 60 * 60 * 1000));
    for (let i = 0; i < semanasRenov; i++) {
      const dtIniSemana = new Date(novaDataInicio);
      dtIniSemana.setDate(dtIniSemana.getDate() + i * 7);
      const dtFimSemana = new Date(dtIniSemana);
      dtFimSemana.setDate(dtFimSemana.getDate() + 6);
      const dtVenc = new Date(dtFimSemana);
      dtVenc.setDate(dtVenc.getDate() + 1);
      await pool.query("INSERT INTO pagamentos (locacao_id, semana_numero, data_inicio_semana, data_fim_semana, valor, data_vencimento, status) VALUES ($1,$2,$3,$4,$5,$6,'pendente')", [novoLocacaoId, i + 1, dtIniSemana.toISOString().split('T')[0], dtFimSemana.toISOString().split('T')[0], c.valor_semanal, dtVenc.toISOString().split('T')[0]]);
    }
    res.redirect('/admin/contratos');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contratos');
  }
});

// ===================== FINANCEIRO =====================
router.get('/financeiro', requireAdmin, async (req, res) => {
  try {
    const totalRecebido = await pool.query("SELECT COALESCE(SUM(valor_pago), 0) as total FROM pagamentos WHERE status = 'pago'");
    const totalPendente = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status IN ('pendente', 'atrasado')");
    const totalAtrasado = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status = 'atrasado'");
    const inadimplentes = await pool.query("SELECT p.id, p.valor, p.data_vencimento, p.semana_numero, u.nome as cliente_nome, u.telefone, u.whatsapp, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE p.status IN ('pendente', 'atrasado') AND p.data_vencimento < CURRENT_DATE ORDER BY p.data_vencimento ASC LIMIT 20");
    const pagamentosRecentes = await pool.query("SELECT p.*, u.nome as cliente_nome, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id ORDER BY p.updated_at DESC LIMIT 10");

    res.render('admin/financeiro', {
      resumo: {
        totalRecebido: parseFloat(totalRecebido.rows[0].total) || 0,
        totalPendente: parseFloat(totalPendente.rows[0].total) || 0,
        totalAtrasado: parseFloat(totalAtrasado.rows[0].total) || 0
      },
      inadimplentes: inadimplentes.rows,
      pagamentosRecentes: pagamentosRecentes.rows,
      path: '/admin/financeiro',
      user: req.session.user,
      extra_css: '/css/admin-financeiro.css?v=1'
    });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar financeiro' });
  }
});

router.get('/financeiro/cobrancas', requireAdmin, async (req, res) => {
  try {
    const { status, cliente_id } = req.query;
    let query = "SELECT p.*, u.nome as cliente_nome, u.cpf as cliente_cpf, u.telefone as cliente_telefone, u.whatsapp as cliente_whatsapp, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE 1=1";
    const params = [];
    let paramCount = 0;
    if (status) { paramCount++; query += " AND p.status = $" + paramCount; params.push(status); }
    if (cliente_id) { paramCount++; query += " AND l.cliente_id = $" + paramCount; params.push(parseInt(cliente_id)); }
    query += " ORDER BY p.data_vencimento ASC";
    const result = await pool.query(query, params);
    const clientes = await pool.query("SELECT id, nome FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
    res.render('admin/cobrancas', { cobrancas: result.rows, clientes: clientes.rows, filtros: { status, cliente_id }, path: '/admin/financeiro', user: req.session.user, extra_css: '/css/admin-financeiro.css?v=1' });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar cobrancas' });
  }
});

router.post('/financeiro/pagamentos/:id/pagar', requireAdmin, async (req, res) => {
  try {
    const { valor_pago, metodo_pagamento } = req.body;
    await pool.query("UPDATE pagamentos SET valor_pago=$1, metodo_pagamento=$2, status='pago', data_pagamento=CURRENT_DATE, updated_at=CURRENT_TIMESTAMP WHERE id=$3", [valor_pago, metodo_pagamento || 'pix', req.params.id]);
    
    // Se for caução (semana_numero=0), atualizar caucao_pago na locação
    const pagResult = await pool.query('SELECT locacao_id, semana_numero FROM pagamentos WHERE id=$1', [req.params.id]);
    if (pagResult.rows.length > 0 && pagResult.rows[0].semana_numero === 0) {
      const valorPago = parseFloat(valor_pago) || 0;
      await pool.query('UPDATE locacoes SET caucao_pago=caucao_pago+$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2', [valorPago, pagResult.rows[0].locacao_id]);
    }
    
    res.redirect('/financeiro/cobrancas');
  } catch (err) {
    console.error(err);
    res.redirect('/financeiro/cobrancas');
  }
});

router.post('/financeiro/pagamentos/:id/parcial', requireAdmin, async (req, res) => {
  try {
    const { valor_parcial } = req.body;
    await pool.query("UPDATE pagamentos SET valor_pago=COALESCE(valor_pago,0)+$1, metodo_pagamento='pix', updated_at=CURRENT_TIMESTAMP WHERE id=$2", [parseFloat(valor_parcial), req.params.id]);
    res.redirect('/financeiro/cobrancas');
  } catch (err) {
    console.error(err);
    res.redirect('/financeiro/cobrancas');
  }
});

router.post('/financeiro/atrasados', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE pagamentos SET status='atrasado', updated_at=CURRENT_TIMESTAMP WHERE status='pendente' AND data_vencimento < CURRENT_DATE");
    await pool.query("UPDATE locacoes SET status='inadimplente' WHERE id IN (SELECT DISTINCT locacao_id FROM pagamentos WHERE status='atrasado' GROUP BY locacao_id HAVING COUNT(*) > 0)");
    res.redirect('/financeiro');
  } catch (err) {
    console.error(err);
    res.redirect('/financeiro');
  }
});

// ===================== MULTAS =====================
router.get('/multas', requireAdmin, async (req, res) => {
  try {
    const { status, tipo } = req.query;
    let query = "SELECT m.*, u.nome as cliente_nome, u.cpf as cliente_cpf, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM multas m JOIN locacoes l ON m.locacao_id = l.id JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE 1=1";
    const params = [];
    let paramCount = 0;
    if (status) { paramCount++; query += " AND m.status = $" + paramCount; params.push(status); }
    if (tipo) { paramCount++; query += " AND m.tipo = $" + paramCount; params.push(tipo); }
    query += " ORDER BY m.data_ocorrencia DESC";
    const result = await pool.query(query, params);
    res.render('admin/multas', { multas: result.rows, filtros: { status, tipo } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao listar multas' });
  }
});

router.get('/multas/nova', requireAdmin, async (req, res) => {
  try {
    const locacoes = await pool.query("SELECT l.id, u.nome as cliente_nome, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE l.status = 'ativa' ORDER BY u.nome");
    res.render('admin/multa-form', { locacoes: locacoes.rows, multa: null, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/multas/nova', requireAdmin, async (req, res) => {
  try {
    const { locacao_id, tipo, descricao, valor, data_ocorrencia, data_vencimento } = req.body;
    await pool.query("INSERT INTO multas (locacao_id, tipo, descricao, valor, data_ocorrencia, data_vencimento, status) VALUES ($1,$2,$3,$4,$5,$6,'pendente')", [locacao_id, tipo, descricao, valor, data_ocorrencia, data_vencimento || null]);
    res.redirect('/admin/multas');
  } catch (err) {
    console.error(err);
    try {
      const locacoes = await pool.query("SELECT l.id, u.nome as cliente_nome, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM locacoes l JOIN users u ON l.cliente_id = u.id JOIN veiculos v ON l.veiculo_id = v.id WHERE l.status = 'ativa' ORDER BY u.nome");
      res.render('admin/multa-form', { locacoes: locacoes.rows, multa: req.body, error: 'Erro ao registrar multa.' });
    } catch (e) {
      res.redirect('/admin/multas');
    }
  }
});

router.post('/multas/:id/pagar', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE multas SET status='pago', data_pagamento=CURRENT_DATE, updated_at=CURRENT_TIMESTAMP WHERE id=$1", [req.params.id]);
    res.redirect('/admin/multas');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/multas');
  }
});

router.post('/multas/:id/cancelar', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE multas SET status='cancelado', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [req.params.id]);
    res.redirect('/admin/multas');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/multas');
  }
});

// ===================== MANUTENCAO PREVENTIVA =====================
router.get('/manutencao', requireAdmin, async (req, res) => {
  try {
    const { status, veiculo_id } = req.query;
    let query = "SELECT mp.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, v.km_rodado FROM manutencao_planos mp JOIN veiculos v ON mp.veiculo_id = v.id WHERE 1=1";
    const params = [];
    let paramCount = 0;
    if (status) { paramCount++; query += " AND mp.status = $" + paramCount; params.push(status); }
    if (veiculo_id) { paramCount++; query += " AND mp.veiculo_id = $" + paramCount; params.push(parseInt(veiculo_id)); }
    query += " ORDER BY mp.km_proxima ASC";
    const result = await pool.query(query, params);
    const veiculos = await pool.query("SELECT id, modelo, placa FROM veiculos WHERE ativo = true ORDER BY modelo");
    res.render('admin/manutencao', { planos: result.rows, veiculos: veiculos.rows, filtros: { status, veiculo_id } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar manutencoes' });
  }
});

router.get('/manutencao/nova', requireAdmin, async (req, res) => {
  try {
    const veiculos = await pool.query("SELECT id, modelo, placa, km_rodado FROM veiculos WHERE ativo = true ORDER BY modelo");
    res.render('admin/manutencao-form', { veiculos: veiculos.rows, plano: null, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/manutencao/nova', requireAdmin, async (req, res) => {
  try {
    const { veiculo_id, tipo, descricao, intervalo_km, intervalo_dias, km_ultima_realizacao, data_ultima_realizacao } = req.body;
    const veiculo = await pool.query('SELECT km_rodado FROM veiculos WHERE id = $1', [veiculo_id]);
    const kmAtual = parseInt(veiculo.rows[0].km_rodado) || 0;
    const kmUltima = parseInt(km_ultima_realizacao) || kmAtual;
    const kmProxima = kmUltima + parseInt(intervalo_km);
    let dataProxima = null;
    if (intervalo_dias) {
      const dataBase = data_ultima_realizacao ? new Date(data_ultima_realizacao) : new Date();
      dataBase.setDate(dataBase.getDate() + parseInt(intervalo_dias));
      dataProxima = dataBase.toISOString().split('T')[0];
    }
    await pool.query("INSERT INTO manutencao_planos (veiculo_id, tipo, descricao, intervalo_km, intervalo_dias, km_ultima_realizacao, data_ultima_realizacao, km_proxima, data_proxima) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [veiculo_id, tipo, descricao, intervalo_km, intervalo_dias || null, kmUltima, data_ultima_realizacao || null, kmProxima, dataProxima]);
    await logAction(req, 'create', 'manutencao_plano', veiculo_id, 'Plano criado: ' + tipo);
    res.redirect('/admin/manutencao');
  } catch (err) {
    console.error(err);
    try {
      const veiculos = await pool.query("SELECT id, modelo, placa, km_rodado FROM veiculos WHERE ativo = true ORDER BY modelo");
      res.render('admin/manutencao-form', { veiculos: veiculos.rows, plano: req.body, error: 'Erro ao criar plano.' });
    } catch (e) {
      res.redirect('/admin/manutencao');
    }
  }
});

router.post('/manutencao/:id/concluir', requireAdmin, async (req, res) => {
  try {
    const plano = await pool.query('SELECT * FROM manutencao_planos WHERE id = $1', [req.params.id]);
    if (plano.rows.length > 0) {
      const p = plano.rows[0];
      await pool.query("INSERT INTO manutencao_historico (veiculo_id, plano_id, tipo, descricao, km_realizacao, data_realizacao) VALUES ($1,$2,$3,$4,$5,CURRENT_DATE)", [p.veiculo_id, p.id, p.tipo, p.descricao, p.km_proxima]);
      await pool.query("UPDATE manutencao_planos SET status=$1 WHERE id=$2", ['concluido', req.params.id]);
      await logAction(req, 'complete', 'manutencao_plano', req.params.id, 'Concluido: ' + p.tipo);
    }
    res.redirect('/admin/manutencao');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/manutencao');
  }
});

router.get('/manutencao/historico', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT mh.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM manutencao_historico mh JOIN veiculos v ON mh.veiculo_id = v.id ORDER BY mh.data_realizacao DESC LIMIT 50");
    res.render('admin/manutencao-historico', { historico: result.rows });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar historico' });
  }
});

// ===================== RELATORIOS =====================
router.get('/relatorios', requireAdmin, async (req, res) => {
  try {
    const { data_inicio, data_fim } = req.query;
    const dtIni = data_inicio || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    const dtFim = data_fim || new Date().toISOString().split('T')[0];
    const filtroData = "created_at >= '" + dtIni + "' AND created_at <= '" + dtFim + " 23:59:59'";

    // Receita por mês (para gráfico)
    const receita = await pool.query("SELECT DATE_TRUNC('month', data_vencimento) as mes, SUM(valor_pago) as total, COUNT(*) as qtd FROM pagamentos WHERE status='pago' AND data_vencimento >= $1 AND data_vencimento <= $2 GROUP BY DATE_TRUNC('month', data_vencimento) ORDER BY mes ASC LIMIT 12", [dtIni, dtFim]);
    
    // Receita vs Despesas por mês (para gráfico comparativo)
    const receitaPorMes = await pool.query("SELECT TO_CHAR(data_vencimento, 'YYYY-MM') as mes, SUM(valor_pago) as total FROM pagamentos WHERE status='pago' AND data_vencimento >= $1 AND data_vencimento <= $2 GROUP BY TO_CHAR(data_vencimento, 'YYYY-MM') ORDER BY mes ASC", [dtIni, dtFim]);
    const despesasPorMes = await pool.query("SELECT TO_CHAR(data_realizacao, 'YYYY-MM') as mes, SUM(custo) as total FROM manutencao_historico WHERE data_realizacao >= $1 AND data_realizacao <= $2 GROUP BY TO_CHAR(data_realizacao, 'YYYY-MM') ORDER BY mes ASC", [dtIni, dtFim]);
    
    // Inadimplência
    const inadimplencia = await pool.query("SELECT u.nome, u.cpf, SUM(p.valor - p.valor_pago) as total_devido, COUNT(*) as qtd_atrasados, MAX(p.data_vencimento) as ultimo_vencimento FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.status IN ('pendente','atrasado') AND p.data_vencimento < CURRENT_DATE GROUP BY u.nome, u.cpf ORDER BY total_devido DESC");
    
    // Ocupação da frota
    const ocupacao = await pool.query("SELECT estado, COUNT(*) as total FROM veiculos WHERE ativo = true GROUP BY estado");
    
    // Manutenção por veículo
    const manutencao = await pool.query("SELECT v.modelo, v.placa, SUM(mh.custo) as total_custo, COUNT(*) as qtd_manutencoes, MAX(mh.data_realizacao) as ultima FROM manutencao_historico mh JOIN veiculos v ON mh.veiculo_id = v.id WHERE mh.data_realizacao >= $1 AND mh.data_realizacao <= $2 GROUP BY v.modelo, v.placa ORDER BY total_custo DESC", [dtIni, dtFim]);
    
    // Multas por tipo
    const multas = await pool.query("SELECT m.tipo, COUNT(*) as qtd, SUM(m.valor) as total FROM multas m WHERE " + filtroData + " GROUP BY m.tipo ORDER BY total DESC");
    
    // ===== ROI POR VEÍCULO =====
    const roiVeiculos = await pool.query(`
      SELECT v.id, v.modelo, v.placa, v.valor_semanal,
        COALESCE(SUM(p.valor_pago), 0) as receita_total,
        COALESCE(SUM(mh.custo), 0) as custo_manutencao,
        COALESCE(SUM(m.valor), 0) as valor_multas,
        COUNT(DISTINCT l.id) as total_locacoes,
        COALESCE(SUM(p.valor_pago), 0) - COALESCE(SUM(mh.custo), 0) as lucro_liquido
      FROM veiculos v
      LEFT JOIN locacoes l ON l.veiculo_id = v.id
      LEFT JOIN pagamentos p ON p.locacao_id = l.id AND p.status = 'pago'
      LEFT JOIN manutencao_historico mh ON mh.veiculo_id = v.id
      LEFT JOIN multas m ON m.locacao_id = l.id
      WHERE v.ativo = true
      GROUP BY v.id, v.modelo, v.placa, v.valor_semanal
      ORDER BY lucro_liquido DESC
    `);

    // Totais gerais
    const totalRecebido = await pool.query("SELECT COALESCE(SUM(valor_pago), 0) as total FROM pagamentos WHERE status='pago' AND data_vencimento >= $1 AND data_vencimento <= $2", [dtIni, dtFim]);
    const totalPendente = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status IN ('pendente','atrasado')");
    const totalMultas = await pool.query("SELECT COALESCE(SUM(valor), 0) as total FROM multas WHERE status='pendente'");
    const totalManutencaoCusto = await pool.query("SELECT COALESCE(SUM(custo), 0) as total FROM manutencao_historico WHERE data_realizacao >= $1 AND data_realizacao <= $2", [dtIni, dtFim]);
    
    // Métricas adicionais
    const totalVeiculos = await pool.query("SELECT COUNT(*) FROM veiculos WHERE ativo = true");
    const totalLocacoesAtivas = await pool.query("SELECT COUNT(*) FROM locacoes WHERE status = 'ativa'");
    const totalClientesAtivos = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'cliente' AND ativo = true");
    const taxaOcupacao = await pool.query("SELECT COUNT(*) as locados FROM veiculos WHERE estado = 'locado' AND ativo = true");
    
    const nVeiculos = parseInt(totalVeiculos.rows[0].count) || 0;
    const nLocados = parseInt(taxaOcupacao.rows[0].locados) || 0;
    const ocupacaoPct = nVeiculos > 0 ? Math.round((nLocados / nVeiculos) * 100) : 0;
    
    // Calcular ROI geral
    const recebido = parseFloat(totalRecebido.rows[0].total) || 0;
    const manutencaoCusto = parseFloat(totalManutencaoCusto.rows[0].total) || 0;
    const multasPendentes = parseFloat(totalMultas.rows[0].total) || 0;
    const despesasTotais = manutencaoCusto + multasPendentes;
    const roiGeral = despesasTotais > 0 ? ((recebido - despesasTotais) / despesasTotais * 100) : (recebido > 0 ? 100 : 0);
    const margemLucro = recebido > 0 ? ((recebido - despesasTotais) / recebido * 100) : 0;

    res.render('admin/relatorios', {
      path: '/admin/relatorios',
      user: req.session.user,
      dados: {
        receita: receita.rows,
        receitaPorMes: receitaPorMes.rows,
        despesasPorMes: despesasPorMes.rows,
        inadimplencia: inadimplencia.rows,
        ocupacao: ocupacao.rows,
        manutencao: manutencao.rows,
        multas: multas.rows,
        roiVeiculos: roiVeiculos.rows,
        resumo: {
          totalRecebido: recebido,
          totalPendente: parseFloat(totalPendente.rows[0].total) || 0,
          totalMultas: multasPendentes,
          totalManutencao: manutencaoCusto,
          despesasTotais,
          roiGeral: Math.round(roiGeral * 10) / 10,
          margemLucro: Math.round(margemLucro * 10) / 10,
          ocupacaoPct,
          totalVeiculos: nVeiculos,
          totalLocacoesAtivas: parseInt(totalLocacoesAtivas.rows[0].count) || 0,
          totalClientesAtivos: parseInt(totalClientesAtivos.rows[0].count) || 0
        }
      },
      filtros: { data_inicio: dtIni, data_fim: dtFim },
      extra_css: '/css/admin-relatorios.css?v=1'
    });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao gerar relatorios' });
  }
});

router.get('/relatorios/exportar', requireAdmin, async (req, res) => {
  try {
    const { tipo, data_inicio, data_fim } = req.query;
    const dtIni = data_inicio || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    const dtFim = data_fim || new Date().toISOString().split('T')[0];
    let csv = '';
    let filename = '';

    if (tipo === 'receita') {
      filename = 'receita_' + dtIni + '_a_' + dtFim + '.csv';
      const result = await pool.query("SELECT p.id, u.nome as cliente, p.valor, p.valor_pago, p.data_vencimento, p.status FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.data_vencimento >= $1 AND p.data_vencimento <= $2 ORDER BY p.data_vencimento", [dtIni, dtFim]);
      csv = 'ID,Cliente,Valor,Valor Pago,Vencimento,Status\n';
      result.rows.forEach(r => { csv += r.id + ',"' + r.cliente + '",' + r.valor + ',' + (r.valor_pago || 0) + ',' + r.data_vencimento + ',' + r.status + '\n'; });
    } else if (tipo === 'inadimplencia') {
      filename = 'inadimplencia_' + dtIni + '_a_' + dtFim + '.csv';
      const result = await pool.query("SELECT u.nome, u.cpf, SUM(p.valor - p.valor_pago) as total_devido, COUNT(*) as qtd_atrasados FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.status IN ('pendente','atrasado') AND p.data_vencimento < CURRENT_DATE GROUP BY u.nome, u.cpf ORDER BY total_devido DESC");
      csv = 'Nome,CPF,Total Devido,Qtd Atrasados\n';
      result.rows.forEach(r => { csv += '"' + r.nome + '","' + (r.cpf || '') + '",' + r.total_devido + ',' + r.qtd_atrasados + '\n'; });
    } else if (tipo === 'manutencao') {
      filename = 'manutencao_' + dtIni + '_a_' + dtFim + '.csv';
      const result = await pool.query("SELECT v.modelo, v.placa, mh.tipo, mh.descricao, mh.km_realizacao, mh.data_realizacao, mh.custo, mh.oficina FROM manutencao_historico mh JOIN veiculos v ON mh.veiculo_id = v.id WHERE mh.data_realizacao >= $1 AND mh.data_realizacao <= $2 ORDER BY mh.data_realizacao DESC", [dtIni, dtFim]);
      csv = 'Veiculo,Placa,Tipo,Descricao,KM,Data,Custo,Oficina\n';
      result.rows.forEach(r => { csv += '"' + r.modelo + '","' + r.placa + '","' + r.tipo + '","' + (r.descricao || '') + '",' + r.km_realizacao + ',' + r.data_realizacao + ',' + (r.custo || 0) + ',"' + (r.oficina || '') + '"\n'; });
    } else {
      filename = 'relatorio_completo_' + dtIni + '_a_' + dtFim + '.csv';
      csv = 'Relatorio Completo - ' + dtIni + ' a ' + dtFim + '\n\n';
      csv += 'RESUMO FINANCEIRO\n';
      const rec = await pool.query("SELECT COALESCE(SUM(valor_pago), 0) as total FROM pagamentos WHERE status='pago' AND data_vencimento >= $1 AND data_vencimento <= $2", [dtIni, dtFim]);
      const pend = await pool.query("SELECT COALESCE(SUM(valor - valor_pago), 0) as total FROM pagamentos WHERE status IN ('pendente','atrasado')");
      csv += 'Total Recebido,' + rec.rows[0].total + '\n';
      csv += 'Total Pendente,' + pend.rows[0].total + '\n';
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.send('\uFEFF' + csv);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/relatorios');
  }
});

// ===================== EQUIPE =====================
router.get('/equipe', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT u.id, u.nome, u.email, u.role, r.name as role_name FROM users u LEFT JOIN user_roles ur ON u.id = ur.user_id LEFT JOIN roles r ON ur.role_id = r.id WHERE u.role IN ('admin', 'funcionario') GROUP BY u.id, u.role, r.name ORDER BY u.nome");
    const roles = await pool.query('SELECT * FROM roles ORDER BY name');
    res.render('admin/equipe', { equipe: result.rows, roles: roles.rows, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar equipe' });
  }
});

router.post('/equipe/nova', requireAdmin, async (req, res) => {
  try {
    const { nome, email, senha, role_id } = req.body;
    const hashedSenha = await bcrypt.hash(senha, 10);
    const result = await pool.query("INSERT INTO users (nome, email, password_hash, role) VALUES ($1,$2,$3,'funcionario') RETURNING id", [nome, email, hashedSenha]);
    await pool.query("INSERT INTO user_roles (user_id, role_id) VALUES ($1,$2)", [result.rows[0].id, role_id]);
    await logAction(req, 'create', 'user', result.rows[0].id, 'Usuario criado: ' + nome);
    res.redirect('/admin/equipe');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/equipe');
  }
});

router.post('/equipe/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM user_roles WHERE user_id = $1', [req.params.id]);
    await pool.query("UPDATE users SET role = NULL WHERE id = $1", [req.params.id]);
    await logAction(req, 'delete', 'user', req.params.id);
    res.redirect('/admin/equipe');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/equipe');
  }
});

// ===================== SUPORTE E CHAMADOS =====================
router.get('/suporte', requireAdmin, async (req, res) => {
  try {
    const { status, prioridade, tipo } = req.query;
    let query = "SELECT c.*, u.nome as cliente_nome, u.telefone as cliente_telefone, r.nome as responsavel_nome FROM chamados c LEFT JOIN users u ON c.cliente_id = u.id LEFT JOIN users r ON c.responsavel_id = r.id WHERE 1=1";
    const params = [];
    let paramCount = 0;
    if (status) { paramCount++; query += " AND c.status = $" + paramCount; params.push(status); }
    if (prioridade) { paramCount++; query += " AND c.prioridade = $" + paramCount; params.push(prioridade); }
    if (tipo) { paramCount++; query += " AND c.tipo = $" + paramCount; params.push(tipo); }
    query += " ORDER BY c.created_at DESC";
    const result = await pool.query(query, params);
    const responsaveis = await pool.query("SELECT id, nome FROM users WHERE role IN ('admin','funcionario') AND ativo = true ORDER BY nome");
    res.render('admin/suporte', { chamados: result.rows, responsaveis: responsaveis.rows, filtros: { status, prioridade, tipo } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar chamados' });
  }
});

router.get('/suporte/novo', requireAdmin, async (req, res) => {
  try {
    const clientes = await pool.query("SELECT id, nome, telefone FROM users WHERE role = 'cliente' AND ativo = true ORDER BY nome");
    const responsaveis = await pool.query("SELECT id, nome FROM users WHERE role IN ('admin','funcionario') AND ativo = true ORDER BY nome");
    res.render('admin/suporte-form', { clientes: clientes.rows, responsaveis: responsaveis.rows, chamado: null, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/suporte/novo', requireAdmin, async (req, res) => {
  try {
    const { cliente_id, tipo, assunto, descricao, prioridade, responsavel_id } = req.body;
    await pool.query("INSERT INTO chamados (cliente_id, tipo, assunto, descricao, prioridade, responsavel_id, status) VALUES ($1,$2,$3,$4,$5,$6,'aberto')", [cliente_id, tipo, assunto, descricao, prioridade, responsavel_id || null]);
    await logAction(req, 'create', 'chamado', null, 'Chamado criado: ' + assunto);
    await criarNotificacao({ tipo: 'chamado_novo', destinatario_tipo: 'admin', destinatario_id: req.session.user.id, canal: 'sistema', dados: { assunto: assunto, cliente_nome: '' } });
    res.redirect('/admin/suporte');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/suporte');
  }
});

router.get('/suporte/:id', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT c.*, u.nome as cliente_nome, u.telefone as cliente_telefone, u.email as cliente_email, r.nome as responsavel_nome FROM chamados c LEFT JOIN users u ON c.cliente_id = u.id LEFT JOIN users r ON c.responsavel_id = r.id WHERE c.id = $1", [req.params.id]);
    if (result.rows.length === 0) return res.redirect('/admin/suporte');
    const responsaveis = await pool.query("SELECT id, nome FROM users WHERE role IN ('admin','funcionario') AND ativo = true ORDER BY nome");
    res.render('admin/suporte-detalhe', { chamado: result.rows[0], responsaveis: responsaveis.rows });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/suporte');
  }
});

router.post('/suporte/:id/responder', requireAdmin, async (req, res) => {
  try {
    const { resposta, status, responsavel_id } = req.body;
    await pool.query("UPDATE chamados SET resposta=$1, status=$2, responsavel_id=$3, data_resposta=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=$4", [resposta, status, responsavel_id || null, req.params.id]);
    await logAction(req, 'update', 'chamado', req.params.id, 'Chamado atualizado: ' + status);
    res.redirect('/admin/suporte/' + req.params.id);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/suporte/' + req.params.id);
  }
});

router.post('/suporte/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM chamados WHERE id = $1', [req.params.id]);
    await logAction(req, 'delete', 'chamado', req.params.id);
    res.redirect('/admin/suporte');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/suporte');
  }
});

// ===================== EVENTOS E REGRAS =====================
router.get('/eventos', requireAdmin, async (req, res) => {
  try {
    const { tipo, lido } = req.query;
    let query = "SELECT e.*, u.nome as usuario_nome FROM eventos e LEFT JOIN users u ON e.entity_id = u.id WHERE 1=1";
    const params = [];
    let paramCount = 0;
    if (tipo) { paramCount++; query += " AND e.tipo = $" + paramCount; params.push(tipo); }
    if (lido === 'nao') { query += " AND e.lido = false"; }
    else if (lido === 'sim') { query += " AND e.lido = true"; }
    query += " ORDER BY e.created_at DESC LIMIT 100";
    const result = await pool.query(query, params);
    const naolidos = await pool.query('SELECT COUNT(*) FROM eventos WHERE lido = false');
    res.render('admin/eventos', { eventos: result.rows, naoluidos: parseInt(naolidos.rows[0].count), filtros: { tipo, lido } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar eventos' });
  }
});

router.post('/eventos/:id/marcar-lido', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE eventos SET lido = true WHERE id = $1", [req.params.id]);
    res.redirect('/admin/eventos');
  } catch (err) { console.error(err); res.redirect('/admin/eventos'); }
});

router.post('/eventos/marcar-todos-lidos', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE eventos SET lido = true WHERE lido = false");
    res.redirect('/admin/eventos');
  } catch (err) { console.error(err); res.redirect('/admin/eventos'); }
});

router.get('/regras', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM regras ORDER BY created_at DESC');
    res.render('admin/regras', { regras: result.rows });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar regras' });
  }
});

router.post('/regras/nova', requireAdmin, async (req, res) => {
  try {
    const { nome, descricao, evento_trigger, condicao, acao, acao_params } = req.body;
    await pool.query("INSERT INTO regras (nome, descricao, evento_trigger, condicao, acao, acao_params) VALUES ($1,$2,$3,$4,$5,$6)", [nome, descricao, evento_trigger, condicao || null, acao, acao_params || null]);
    await logAction(req, 'create', 'regra', null, 'Regra criada: ' + nome);
    res.redirect('/admin/regras');
  } catch (err) { console.error(err); res.redirect('/admin/regras'); }
});

router.post('/regras/:id/toggle', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE regras SET ativa = NOT ativa WHERE id = $1", [req.params.id]);
    res.redirect('/admin/regras');
  } catch (err) { console.error(err); res.redirect('/admin/regras'); }
});

router.post('/regras/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM regras WHERE id = $1", [req.params.id]);
    res.redirect('/admin/regras');
  } catch (err) { console.error(err); res.redirect('/admin/regras'); }
});

// ===================== NOTIFICACOES =====================
router.get('/notificacoes', requireAdmin, async (req, res) => {
  try {
    const { status, tipo, destinatario_tipo } = req.query;
    let query = "SELECT n.*, CASE WHEN n.destinatario_tipo = 'cliente' THEN u.nome WHEN n.destinatario_tipo = 'admin' THEN a.nome ELSE n.destinatario_tipo END as destinatario_nome FROM notificacoes n LEFT JOIN users u ON n.destinatario_id = u.id AND n.destinatario_tipo = 'cliente' LEFT JOIN users a ON n.destinatario_id = a.id AND n.destinatario_tipo = 'admin' WHERE 1=1";
    const params = [];
    let paramCount = 0;
    if (status) { paramCount++; query += " AND n.status = $" + paramCount; params.push(status); }
    if (tipo) { paramCount++; query += " AND n.tipo = $" + paramCount; params.push(tipo); }
    if (destinatario_tipo) { paramCount++; query += " AND n.destinatario_tipo = $" + paramCount; params.push(destinatario_tipo); }
    query += " ORDER BY n.created_at DESC LIMIT 100";
    const result = await pool.query(query, params);
    const pendentes = await pool.query("SELECT COUNT(*) FROM notificacoes WHERE status = 'pendente'");
    res.render('admin/notificacoes', { notificacoes: result.rows, pendentes: parseInt(pendentes.rows[0].count), filtros: { status, tipo, destinatario_tipo } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar notificacoes' });
  }
});

router.post('/notificacoes/enviar-pendentes', requireAdmin, async (req, res) => {
  try {
    const enviadas = await enviarNotificacoesPendentes();
    console.log('[Notificacao] ' + enviadas + ' notificacoes processadas');
    res.redirect('/admin/notificacoes');
  } catch (err) { console.error(err); res.redirect('/admin/notificacoes'); }
});

router.post('/notificacoes/:id/marcar-lida', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE notificacoes SET status='lido', data_leitura=CURRENT_TIMESTAMP WHERE id=$1", [req.params.id]);
    res.redirect('/admin/notificacoes');
  } catch (err) { console.error(err); res.redirect('/admin/notificacoes'); }
});

router.post('/notificacoes/:id/excluir', requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM notificacoes WHERE id = $1", [req.params.id]);
    res.redirect('/admin/notificacoes');
  } catch (err) { console.error(err); res.redirect('/admin/notificacoes'); }
});

// ===================== UPLOAD =====================
router.post('/upload', requireAdmin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    const { entity_type, entity_id } = req.body;
    if (!entity_type || !entity_id) return res.status(400).json({ error: 'entity_type e entity_id sao obrigatorios.' });
    const file = { entity_type, entity_id: parseInt(entity_id), filename: req.file.filename, original_name: req.file.originalname, mime_type: req.file.mimetype, size_bytes: req.file.size, url: '/uploads/' + req.file.filename };
    await pool.query('INSERT INTO uploads (entity_type, entity_id, filename, original_name, mime_type, size_bytes, url) VALUES ($1, $2, $3, $4, $5, $6, $7)', [file.entity_type, file.entity_id, file.filename, file.original_name, file.mime_type, file.size_bytes, file.url]);
    res.json({ success: true, file });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao salvar arquivo.' });
  }
});


// ===================== GATEWAY DE PAGAMENTO =====================
const { criarCobranca, consultarCobranca, processarWebhook, GATEWAYS } = require('../services/gateway');

router.get('/gateway', requireAdmin, async (req, res) => {
  try {
    const configs = await pool.query('SELECT * FROM gateway_config ORDER BY gateway');
    const cobrancas = await pool.query('SELECT c.*, p.status as pagamento_status, u.nome as cliente_nome FROM cobrancas c JOIN pagamentos p ON c.pagamento_id = p.id JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id ORDER BY c.created_at DESC LIMIT 20');
    res.render('admin/gateway', { configs: configs.rows, cobrancas: cobrancas.rows, gateways: Object.keys(GATEWAYS), error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar gateway' });
  }
});

router.post('/gateway/configurar', requireAdmin, async (req, res) => {
  try {
    const { gateway, api_key, api_secret, sandbox } = req.body;
    const existing = await pool.query('SELECT id FROM gateway_config WHERE gateway = $1', [gateway]);
    if (existing.rows.length > 0) {
      await pool.query('UPDATE gateway_config SET api_key=$1, api_secret=$2, sandbox=$3, updated_at=CURRENT_TIMESTAMP WHERE gateway=$4', [api_key, api_secret || null, sandbox === 'on', gateway]);
    } else {
      await pool.query('INSERT INTO gateway_config (gateway, api_key, api_secret, sandbox) VALUES ($1,$2,$3,$4)', [gateway, api_key, api_secret || null, sandbox === 'on']);
    }
    res.redirect('/admin/gateway');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/gateway');
  }
});

router.post('/gateway/:gateway/ativar', requireAdmin, async (req, res) => {
  try {
    await pool.query('UPDATE gateway_config SET ativo = NOT ativo, updated_at=CURRENT_TIMESTAMP WHERE gateway=$1', [req.params.gateway]);
    res.redirect('/admin/gateway');
  } catch (err) { console.error(err); res.redirect('/admin/gateway'); }
});

router.post('/gateway/cobranca/criar', requireAdmin, async (req, res) => {
  try {
    const { pagamento_id, gateway, tipo } = req.body;
    const pagamento = await pool.query('SELECT p.*, u.nome as cliente_nome, u.email as cliente_email, u.cpf as cliente_cpf, u.gateway_id as cliente_gateway_id FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.id = $1', [pagamento_id]);
    if (pagamento.rows.length === 0) return res.redirect('/admin/financeiro/cobrancas');
    const p = pagamento.rows[0];
    const result = await criarCobranca({ pagamentoId: parseInt(pagamento_id), gateway, tipo: tipo || 'pix', valor: p.valor, descricao: 'Pagamento semana ' + p.semana_numero, cliente: { id: p.cliente_id, email: p.cliente_email, cpf: p.cliente_cpf, gateway_id: p.cliente_gateway_id }, vencimento: p.data_vencimento });
    if (result.success) {
      console.log('[Gateway] Cobranca criada:', result.gateway_id);
    }
    res.redirect('/admin/financeiro/cobrancas');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/financeiro/cobrancas');
  }
});

router.post('/gateway/cobranca/:id/consultar', requireAdmin, async (req, res) => {
  try {
    await consultarCobranca(parseInt(req.params.id));
    res.redirect('/admin/gateway');
  } catch (err) { console.error(err); res.redirect('/admin/gateway'); }
});

// Webhook endpoint (publico, sem auth)
router.post('/webhook/:gateway', async (req, res) => {
  try {
    const result = await processarWebhook(req.params.gateway, req.body);
    res.json(result);
  } catch (err) {
    console.error('[Webhook] Erro:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

// ===================== SEGUROS =====================
router.get('/seguros', requireAdmin, async (req, res) => {
  try {
    const { status } = req.query;
    let query = 'SELECT s.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM seguros s JOIN veiculos v ON s.veiculo_id = v.id WHERE 1=1';
    const params = [];
    if (status) { query += ' AND s.status = $1'; params.push(status); }
    query += ' ORDER BY s.data_fim ASC';
    const result = await pool.query(query, params);
    res.render('admin/seguros', { seguros: result.rows, filtros: { status } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar seguros' });
  }
});

router.get('/seguros/novo', requireAdmin, async (req, res) => {
  try {
    const veiculos = await pool.query('SELECT id, modelo, placa FROM veiculos WHERE ativo = true ORDER BY modelo');
    res.render('admin/seguro-form', { veiculos: veiculos.rows, seguro: null, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/seguros/novo', requireAdmin, async (req, res) => {
  try {
    const { veiculo_id, seguradora, apolice, tipo_cobertura, valor_franquia, valor_seguro, premio, data_inicio, data_fim, observacoes } = req.body;
    await pool.query('INSERT INTO seguros (veiculo_id, seguradora, apolice, tipo_cobertura, valor_franquia, valor_seguro, premio, data_inicio, data_fim, observacoes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [veiculo_id, seguradora, apolice, tipo_cobertura, valor_franquia || 0, valor_seguro, premio || 0, data_inicio, data_fim, observacoes || null]);
    await logAction(req, 'create', 'seguro', null, 'Seguro criado: ' + apolice);
    res.redirect('/admin/seguros');
  } catch (err) {
    console.error(err);
    const veiculos = await pool.query('SELECT id, modelo, placa FROM veiculos WHERE ativo = true ORDER BY modelo');
    res.render('admin/seguro-form', { veiculos: veiculos.rows, seguro: req.body, error: 'Erro ao criar seguro.' });
  }
});

router.post('/seguros/:id/cancelar', requireAdmin, async (req, res) => {
  try {
    await pool.query("UPDATE seguros SET status='cancelado', updated_at=CURRENT_TIMESTAMP WHERE id=$1", [req.params.id]);
    res.redirect('/admin/seguros');
  } catch (err) { console.error(err); res.redirect('/admin/seguros'); }
});

// ===================== SINISTROS =====================
router.get('/sinistros', requireAdmin, async (req, res) => {
  try {
    const { status, tipo } = req.query;
    let query = 'SELECT si.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, u.nome as cliente_nome FROM sinistros si JOIN veiculos v ON si.veiculo_id = v.id LEFT JOIN users u ON si.cliente_id = u.id WHERE 1=1';
    const params = [];
    let paramCount = 0;
    if (status) { paramCount++; query += ' AND si.status = $' + paramCount; params.push(status); }
    if (tipo) { paramCount++; query += ' AND si.tipo = $' + paramCount; params.push(tipo); }
    query += ' ORDER BY si.data_ocorrencia DESC';
    const result = await pool.query(query, params);
    res.render('admin/sinistros', { sinistros: result.rows, filtros: { status, tipo } });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar sinistros' });
  }
});

router.get('/sinistros/novo', requireAdmin, async (req, res) => {
  try {
    const veiculos = await pool.query('SELECT v.id, v.modelo, v.placa FROM veiculos v WHERE v.ativo = true ORDER BY v.modelo');
    const seguros = await pool.query('SELECT s.id, s.apolice, s.seguradora, v.modelo as veiculo_modelo FROM seguros s JOIN veiculos v ON s.veiculo_id = v.id WHERE s.status = $1', ['ativo']);
    res.render('admin/sinistro-form', { veiculos: veiculos.rows, seguros: seguros.rows, sinistro: null, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulario' });
  }
});

router.post('/sinistros/novo', requireAdmin, async (req, res) => {
  try {
    const { veiculo_id, seguro_id, cliente_id, tipo, descricao, data_ocorrencia, local_ocorrencia, boletim_ocorrencia, terceiros_envolvidos, descricao_terceiros, valor_prejuizo, observacoes } = req.body;
    await pool.query('INSERT INTO sinistros (veiculo_id, seguro_id, cliente_id, tipo, descricao, data_ocorrencia, local_ocorrencia, boletim_ocorrencia, terceiros_envolvidos, descricao_terceiros, valor_prejuizo, observacoes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [veiculo_id, seguro_id || null, cliente_id || null, tipo, descricao, data_ocorrencia, local_ocorrencia || null, boletim_ocorrencia || null, terceiros_envolvidos === 'on', descricao_terceiros || null, valor_prejuizo || 0, observacoes || null]);
    await logAction(req, 'create', 'sinistro', null, 'Sinistro registrado: ' + tipo);
    res.redirect('/admin/sinistros');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/sinistros');
  }
});

router.get('/sinistros/:id', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT si.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, u.nome as cliente_nome, u.telefone as cliente_telefone, s.apolice, s.seguradora FROM sinistros si JOIN veiculos v ON si.veiculo_id = v.id LEFT JOIN users u ON si.cliente_id = u.id LEFT JOIN seguros s ON si.seguro_id = s.id WHERE si.id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.redirect('/admin/sinistros');
    const docs = await pool.query('SELECT * FROM sinistro_documentos WHERE sinistro_id = $1 ORDER BY uploaded_at DESC', [req.params.id]);
    res.render('admin/sinistro-detalhe', { sinistro: result.rows[0], documentos: docs.rows });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/sinistros');
  }
});

router.post('/sinistros/:id/status', requireAdmin, async (req, res) => {
  try {
    const { status, valor_indenizacao, franquia_utilizada, observacoes } = req.body;
    await pool.query('UPDATE sinistros SET status=$1, valor_indenizacao=$2, franquia_utilizada=$3, observacoes=$4, updated_at=CURRENT_TIMESTAMP WHERE id=$5', [status, valor_indenizacao || 0, franquia_utilizada || 0, observacoes || null, req.params.id]);
    if (status === 'indenizado') {
      await pool.query('UPDATE sinistros SET data_indenizacao=CURRENT_TIMESTAMP WHERE id=$1', [req.params.id]);
    }
    await logAction(req, 'update', 'sinistro', req.params.id, 'Status atualizado: ' + status);
    res.redirect('/admin/sinistros/' + req.params.id);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/sinistros/' + req.params.id);
  }
});

router.post('/sinistros/:id/upload', requireAdmin, upload.single('documento'), async (req, res) => {
  try {
    if (!req.file) return res.redirect('/admin/sinistros/' + req.params.id);
    const { tipo } = req.body;
    await pool.query('INSERT INTO sinistro_documentos (sinistro_id, tipo, filename, original_name, mime_type, size_bytes, url) VALUES ($1,$2,$3,$4,$5,$6,$7)', [req.params.id, tipo || 'outro', req.file.filename, req.file.originalname, req.file.mimetype, req.file.size, '/uploads/' + req.file.filename]);
    res.redirect('/admin/sinistros/' + req.params.id);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/sinistros/' + req.params.id);
  }
});

// ===================== COPILOTO IA =====================
const { registrarMemoria, buscarMemoria, buscarSugestoes, marcarSugestaoLida, aplicarSugestao, analisarOperacao, getEstatisticas } = require('../services/copiloto');

router.get('/copiloto', requireAdmin, async (req, res) => {
  try {
    const sugestoes = await buscarSugestoes({ lida: false, limite: 20 });
    const memoria = await buscarMemoria({ status: 'ativa', limite: 20 });
    const stats = await getEstatisticas();
    res.render('admin/copiloto', { sugestoes, memoria, stats, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar copiloto' });
  }
});

router.post('/copiloto/analisar', requireAdmin, async (req, res) => {
  try {
    const sugestoes = await analisarOperacao();
    console.log('[Copiloto] Analise executada: ' + sugestoes.length + ' sugestoes geradas');
    res.redirect('/admin/copiloto');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/copiloto');
  }
});

router.post('/copiloto/sugestao/:id/lida', requireAdmin, async (req, res) => {
  try {
    await marcarSugestaoLida(parseInt(req.params.id));
    res.redirect('/admin/copiloto');
  } catch (err) { console.error(err); res.redirect('/admin/copiloto'); }
});

router.post('/copiloto/sugestao/:id/aplicar', requireAdmin, async (req, res) => {
  try {
    await aplicarSugestao(parseInt(req.params.id));
    res.redirect('/admin/copiloto');
  } catch (err) { console.error(err); res.redirect('/admin/copiloto'); }
});

router.post('/copiloto/memoria/registrar', requireAdmin, async (req, res) => {
  try {
    const { tipo, titulo, descricao, prioridade } = req.body;
    await registrarMemoria({ tipo, titulo, descricao, prioridade, origem: 'admin' });
    res.redirect('/admin/copiloto');
  } catch (err) { console.error(err); res.redirect('/admin/copiloto'); }
});

// API para o dashboard buscar sugestoes nao lidas
router.get('/api/copiloto/sugestoes', requireAdmin, async (req, res) => {
  try {
    const sugestoes = await buscarSugestoes({ lida: false, limite: 5 });
    const stats = await getEstatisticas();
    res.json({ success: true, sugestoes, stats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== RASTREAMENTO =====================
const { registrarRastreador, getRastreadores, registrarLocalizacao, getUltimaLocalizacao, getTodasUltimasLocalizacoes, getHistoricoLocalizacoes, registrarAlerta, getAlertasNaoLidos, marcarAlertaLido, criarCerca, getCercasVeiculo, getEstatisticasRastreamento } = require('../services/rastreamento');

router.get('/rastreio', requireAdmin, async (req, res) => {
  try {
    const veiculos = await pool.query('SELECT v.id, v.modelo, v.placa, v.estado, u.nome as motorista_nome FROM veiculos v LEFT JOIN users u ON v.motorista_atual_id = u.id WHERE v.ativo = true ORDER BY v.modelo');
    const localizacoes = await getTodasUltimasLocalizacoes();
    const alertas = await getAlertasNaoLidos(10);
    const stats = await getEstatisticasRastreamento();
    res.render('admin/rastreio', { veiculos: veiculos.rows, localizacoes, alertas, stats, error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar rastreio' });
  }
});

router.get('/rastreio/veiculo/:id', requireAdmin, async (req, res) => {
  try {
    const veiculo = await pool.query('SELECT v.*, u.nome as motorista_nome FROM veiculos v LEFT JOIN users u ON v.motorista_atual_id = u.id WHERE v.id = $1', [req.params.id]);
    if (veiculo.rows.length === 0) return res.redirect('/admin/rastreio');
    const localizacao = await getUltimaLocalizacao(parseInt(req.params.id));
    const historico = await getHistoricoLocalizacoes(parseInt(req.params.id), 24);
    const cercas = await getCercasVeiculo(parseInt(req.params.id));
    const rastreador = await pool.query('SELECT * FROM rastreadores WHERE veiculo_id = $1', [req.params.id]);
    res.render('admin/rastreio-veiculo', { veiculo: veiculo.rows[0], localizacao, historico, cercas, rastreador: rastreador.rows[0] || null });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/rastreio');
  }
});

// =============================================
// FEATURE 1: LOCAÇÃO INICIADA PELO ADMIN
// =============================================

// API: Buscar clientes (AJAX)
router.get('/api/clientes/buscar', requireAdmin, async (req, res) => {
  try {
    const q = req.query.q || '';
    const result = await pool.query(
      "SELECT id, nome, cpf, email, telefone FROM users WHERE role = 'cliente' AND ativo = true AND (nome ILIKE $1 OR cpf ILIKE $2 OR email ILIKE $3) ORDER BY nome LIMIT 10",
      ['%' + q + '%', '%' + q + '%', '%' + q + '%']
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[API] Erro ao buscar clientes:', err.message);
    res.status(500).json({ error: 'Erro ao buscar clientes' });
  }
});

// API: Buscar veículos disponíveis (AJAX)
router.get('/api/veiculos/disponiveis', requireAdmin, async (req, res) => {
  try {
    const q = req.query.q || '';
    const result = await pool.query(
      "SELECT id, modelo, placa, cor, ano, valor_semanal, valor_caucao, km_rodado FROM veiculos WHERE estado = 'disponivel' AND ativo = true AND (modelo ILIKE $1 OR placa ILIKE $2) ORDER BY modelo LIMIT 10",
      ['%' + q + '%', '%' + q + '%']
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[API] Erro ao buscar veículos:', err.message);
    res.status(500).json({ error: 'Erro ao buscar veículos' });
  }
});

// View: Nova Locação (wizard)
router.get('/locacao/nova', requireAdmin, async (req, res) => {
  try {
    res.render('admin/locacao-nova', { error: null });
  } catch (err) {
    console.error(err);
    res.render('error', { message: 'Erro ao carregar formulário' });
  }
});

// Processar: Criar Locação
router.post('/locacao/nova', requireAdmin, async (req, res) => {
  const { cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao, km_inicial, observacoes } = req.body;

  // Validações
  if (!cliente_id || !veiculo_id || !data_inicio || !data_fim_prevista || !valor_semanal) {
    return res.render('admin/locacao-nova', { error: 'Preencha todos os campos obrigatórios.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Verificar se cliente existe e está ativo
    const clienteResult = await client.query(
      "SELECT id, nome, telefone FROM users WHERE id = $1 AND role = 'cliente' AND ativo = true",
      [cliente_id]
    );
    if (clienteResult.rows.length === 0) {
      throw new Error('Cliente não encontrado ou inativo');
    }
    const cliente = clienteResult.rows[0];

    // 2. Verificar se veículo está disponível
    const veiculoResult = await client.query(
      "SELECT id, modelo, placa, estado FROM veiculos WHERE id = $1 AND ativo = true FOR UPDATE",
      [veiculo_id]
    );
    if (veiculoResult.rows.length === 0) {
      throw new Error('Veículo não encontrado');
    }
    const veiculo = veiculoResult.rows[0];
    if (veiculo.estado !== 'disponivel') {
      throw new Error('Veículo não está disponível (estado: ' + veiculo.estado + ')');
    }

    // 3. Criar locação
    const locacaoResult = await client.query(
      "INSERT INTO locacoes (cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao, km_inicial, status, observacoes, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,'ativa', $8, CURRENT_TIMESTAMP) RETURNING id",
      [cliente_id, veiculo_id, data_inicio, data_fim_prevista, valor_semanal, caucao || 0, km_inicial || 0, observacoes || null]
    );
    const locacaoId = locacaoResult.rows[0].id;

    // 4. Atualizar veículo para locado
    await client.query(
      "UPDATE veiculos SET estado = 'locado', motorista_atual_id = $1, km_rodado = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3",
      [cliente_id, km_inicial || 0, veiculo_id]
    );

    // 5. Gerar pagamentos semanais
    const dtInicio = new Date(data_inicio);
    const dtFim = new Date(data_fim_prevista);
    const semanas = Math.ceil((dtFim - dtInicio) / (7 * 24 * 60 * 60 * 1000));
    for (let i = 0; i < semanas; i++) {
      const dtIniSemana = new Date(dtInicio);
      dtIniSemana.setDate(dtIniSemana.getDate() + i * 7);
      const dtFimSemana = new Date(dtIniSemana);
      dtFimSemana.setDate(dtFimSemana.getDate() + 6);
      const dtVenc = new Date(dtFimSemana);
      dtVenc.setDate(dtVenc.getDate() + 1);
      await client.query(
        "INSERT INTO pagamentos (locacao_id, semana_numero, data_inicio_semana, data_fim_semana, valor, data_vencimento, status) VALUES ($1,$2,$3,$4,$5,$6,'pendente')",
        [locacaoId, i + 1, dtIniSemana.toISOString().split('T')[0], dtFimSemana.toISOString().split('T')[0], valor_semanal, dtVenc.toISOString().split('T')[0]]
      );
    }

    await client.query('COMMIT');

    // 6. Log
    await logAction(req, 'create', 'locacao', locacaoId, 'Locação criada: ' + cliente.nome + ' → ' + veiculo.modelo + ' (' + veiculo.placa + ')');

    // 7. Enviar WhatsApp de boas-vindas
    try {
      const { enviarMensagem } = require('../services/mensagens');
      await enviarMensagem({
        tipo: 'caucao_pago_boas_vindas',
        canal: 'whatsapp',
        destino: cliente.telefone,
        dados: {
          clienteNome: cliente.nome,
          veiculoNome: veiculo.modelo,
          placa: veiculo.placa
        }
      });
    } catch (msgErr) {
      console.error('[LOCACAO] Erro ao enviar WhatsApp:', msgErr.message);
    }

    res.redirect('/admin/contratos?sucesso=locacao_criada');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[LOCACAO] Erro:', err.message);
    res.render('admin/locacao-nova', { error: 'Erro ao criar locação: ' + err.message });
  } finally {
    client.release();
  }
});

// =============================================

router.post('/rastreio/rastreador/novo', requireAdmin, async (req, res) => {
  try {
    const { veiculo_id, imei, modelo, operadora, chip } = req.body;
    await registrarRastreador({ veiculo_id, imei, modelo, operadora, chip });
    res.redirect('/admin/rastreio');
  } catch (err) { console.error(err); res.redirect('/admin/rastreio'); }
});

router.post('/rastreio/cerca/nova', requireAdmin, async (req, res) => {
  try {
    const { veiculo_id, nome, latitude, longitude, raio_metros } = req.body;
    await criarCerca({ veiculo_id, nome, latitude, longitude, raio_metros });
    res.redirect('/admin/rastreio/veiculo/' + veiculo_id);
  } catch (err) { console.error(err); res.redirect('/admin/rastreio'); }
});

router.post('/rastreio/alerta/:id/lido', requireAdmin, async (req, res) => {
  try {
    await marcarAlertaLido(parseInt(req.params.id));
    res.redirect('/admin/rastreio');
  } catch (err) { console.error(err); res.redirect('/admin/rastreio'); }
});

// API para receber dados do rastreador (publico, com token)
router.post('/api/rastreamento/localizacao', async (req, res) => {
  try {
    const { imei, latitude, longitude, velocidade, direcao, odometro, ignicao, sinal_gps, bateria, data_hora } = req.body;
    const rastreador = await pool.query('SELECT veiculo_id FROM rastreadores WHERE imei = $1 AND ativo = true', [imei]);
    if (rastreador.rows.length === 0) return res.status(404).json({ error: 'Rastreador nao encontrado' });
    await registrarLocalizacao({ veiculo_id: rastreador.rows[0].veiculo_id, latitude, longitude, velocidade, direcao, odometro, ignicao, sinal_gps, bateria, data_hora });
    res.json({ success: true });
  } catch (err) {
    console.error('[Rastreio] Erro:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// API para o cliente ver localização do seu veículo
router.get('/api/rastreamento/veiculo/:id', requireAdmin, async (req, res) => {
  try {
    const localizacao = await getUltimaLocalizacao(parseInt(req.params.id));
    res.json({ success: true, localizacao });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

