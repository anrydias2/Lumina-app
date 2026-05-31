require('dotenv').config();

// Base URL — usar variavel de ambiente ou protocolo/host padrao
var BASE_URL = process.env.LUMINA_BASE_URL || '';

// Prevenir quedas por erros não tratados
process.on('uncaughtException', function(err) {
  console.error('[UNCAUGHT]', err.message, err.stack);
});
process.on('unhandledRejection', function(reason, promise) {
  console.error('[UNHANDLED]', reason);
});
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const path = require('path');
const multer = require('multer');
const { pool } = require('./models/db');

// Configuração do Multer para uploads
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'leads');
    const fs = require('fs');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: function(req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, unique + '-' + file.originalname);
  }
});
const upload = multer({ storage: storage, limits: { fileSize: 10 * 1024 * 1024 } });

// Garantir que diretórios de upload existam
const fs = require('fs');
const uploadDirs = [
  path.join(__dirname, '..', 'public', 'uploads', 'leads'),
  path.join(__dirname, '..', 'public', 'uploads', 'temp')
];
uploadDirs.forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const app = express();
const PORT = process.env.LUMINA_PORT || 3000;

// Middlewares
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.json({ limit: '50mb' }));
// Aumentar timeout do servidor para uploads grandes
app.use((req, res, next) => {
  req.setTimeout(120000); // 2 minutos
  res.setTimeout(120000);
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public')));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('view cache', false);

// Session - usando PostgreSQL store
app.use(session({
  store: new pgSession({ pool: pool, tableName: 'user_sessions', createTableIfMissing: true }),
  secret: process.env.SESSION_SECRET || 'lumina-secret-key',
  resave: true,
  saveUninitialized: true,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000,
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    // domain omitted — browser will use request host
  }
}));

// Global locals
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.path = req.path;
  res.locals.baseUrl = BASE_URL || req.protocol + '://' + req.get('host');
  // Prevent Nginx/browser caching of all dynamic HTML pages
  if (!req.path.startsWith('/css/') && !req.path.startsWith('/js/') && !req.path.startsWith('/img/') && !req.path.startsWith('/uploads/')) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.set('Vary', '*');
  }
  next();
});

// Debug route - test session
app.get('/debug/session', (req, res) => {
  res.json({ session: req.session, user: req.session.user || null, sid: req.sessionID });
});

// Public Routes (Landing Page, Catalogo)
app.get('/', async (req, res) => {
  try {
    const veiculos = await pool.query("SELECT v.*, u.nome as motorista_nome, vf.url as foto_principal_url FROM veiculos v LEFT JOIN users u ON v.motorista_atual_id = u.id LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true WHERE v.ativo = true AND v.estado = 'disponivel' ORDER BY v.modelo LIMIT 6");
    const depoimentos = await pool.query('SELECT * FROM depoimentos WHERE aprovado = true ORDER BY created_at DESC LIMIT 6');
    res.render('public/index', { veiculos: veiculos.rows, depoimentos: depoimentos.rows, error: null });
  } catch (err) {
    res.render('public/index', { veiculos: [], depoimentos: [], error: null });
  }
});

app.get('/catalogo', async (req, res) => {
  try {
    const { categoria, modelo, busca, cor, preco_min, preco_max, ano, estado, ordenar } = req.query;
    let query = "SELECT v.*, u.nome as motorista_nome, vf.url as foto_principal_url FROM veiculos v LEFT JOIN users u ON v.motorista_atual_id = u.id LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true WHERE v.ativo = true AND v.estado = 'disponivel'";
    const params = [];
    
    // Filtro por estado (disponivel, locado, manutencao, etc)
    if (estado) {
      query += ' AND v.estado = $' + (params.length + 1);
      params.push(estado);
    }
    
    // Filtro por categoria
    if (categoria) {
      query += ' AND v.categoria_veiculo = $' + (params.length + 1);
      params.push(categoria);
    }
    
    // Filtro por modelo
    if (modelo) {
      const modeloMap = {
        'dolphin-mini': 'Dolphin Mini',
        'dolphin-gs': 'Dolphin GS',
        'dolphin-plus': 'Dolphin Plus',
        'yuan-plus': 'Yuan Plus',
        'king-gl': 'King GL'
      };
      const modeloNome = modeloMap[modelo] || modelo;
      query += ' AND v.modelo ILIKE $' + (params.length + 1);
      params.push('%' + modeloNome + '%');
    }
    
    // Filtro por busca livre
    if (busca) {
      query += ' AND (v.modelo ILIKE $' + (params.length + 1) + ' OR v.marca ILIKE $' + (params.length + 2) + ' OR v.cor ILIKE $' + (params.length + 3) + ' OR v.placa ILIKE $' + (params.length + 4) + ')';
      const buscaLike = '%' + busca + '%';
      params.push(buscaLike, buscaLike, buscaLike, buscaLike);
    }
    
    // Filtro por cor
    if (cor) {
      query += ' AND v.cor ILIKE $' + (params.length + 1);
      params.push('%' + cor + '%');
    }
    
    // Filtro por preço mínimo
    if (preco_min) {
      query += ' AND v.valor_semanal >= $' + (params.length + 1);
      params.push(parseFloat(preco_min));
    }
    
    // Filtro por preço máximo
    if (preco_max) {
      query += ' AND v.valor_semanal <= $' + (params.length + 1);
      params.push(parseFloat(preco_max));
    }
    
    // Filtro por ano
    if (ano) {
      query += ' AND v.ano = $' + (params.length + 1);
      params.push(ano);
    }
    
    // Ordenação
    const ordenacoes = {
      'preco_asc': 'v.valor_semanal ASC NULLS LAST',
      'preco_desc': 'v.valor_semanal DESC NULLS LAST',
      'modelo_asc': 'v.modelo ASC',
      'modelo_desc': 'v.modelo DESC',
      'ano_desc': 'v.ano DESC NULLS LAST',
      'km_asc': 'v.km_rodado ASC NULLS LAST',
      'relevancia': 'v.destaque DESC NULLS LAST, v.modelo ASC'
    };
    query += ' ORDER BY ' + (ordenacoes[ordenar] || ordenacoes['relevancia']);
    
    const veiculos = await pool.query(query, params);
    
    // Buscar cores distintas para o filtro
    const coresResult = await pool.query("SELECT DISTINCT cor FROM veiculos WHERE ativo = true AND cor IS NOT NULL AND cor != '' ORDER BY cor");
    
    res.render('public/catalogo', {
      veiculos: veiculos.rows,
      filtros: { categoria, modelo, busca, cor, preco_min, preco_max, ano, estado, ordenar: ordenar || 'relevancia' },
      cores: coresResult.rows,
      extra_css: '/css/catalogo.css?v=1'
    });
  } catch (err) {
    console.error('[CATALOGO]', err);
    res.render('public/catalogo', { veiculos: [], filtros: {}, cores: [], extra_css: '/css/catalogo.css?v=1' });
  }
});

app.get('/veiculo/:id', async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT v.*, vf.url as foto_principal_url FROM veiculos v LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true WHERE v.id = $1 AND v.ativo = true",
      [req.params.id]
    );
    if (result.rows.length === 0) return res.redirect('/catalogo');
    const veiculo = result.rows[0];
    const fotos = await pool.query('SELECT * FROM veiculo_fotos WHERE veiculo_id = $1 ORDER BY is_principal DESC, ordem ASC', [req.params.id]);
    res.render('public/veiculo-detalhes', { veiculo, fotos: fotos.rows });
  } catch (err) {
    res.redirect('/catalogo');
  }
});

app.get('/apresentacao-investidor', (req, res) => {
  res.render('public/apresentacao-investidor', { extra_css: '/css/apresentacao-investidor.css?v=1' });
});

app.get('/sobre', (req, res) => {
  res.render('public/sobre');
});

app.get('/contato', (req, res) => {
  res.render('public/contato');
});

// Página Acompanhar Pedido
app.get('/acompanhar', async (req, res) => {
  try {
    const { codigo } = req.query;
    
    if (!codigo) {
      return res.render('public/acompanhar', { resultado: null, codigo: '', error: null });
    }
    
    const codigoUpper = codigo.trim().toUpperCase();
    
    // Buscar por código de rastreamento (formato: LM-XXXXX)
    // Pode ser lead_id, locacao_id ou contrato_id
    let resultado = null;
    
    // Tentar buscar como lead_id numérico
    if (/^\d+$/.test(codigoUpper)) {
      const leadResult = await pool.query(
        'SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1',
        [parseInt(codigoUpper)]
      );
      if (leadResult.rows.length > 0) {
        const lead = leadResult.rows[0];
        resultado = {
          tipo: 'lead',
          codigo: lead.id,
          nome: lead.nome,
          email: lead.email,
          status: lead.status,
          veiculo: lead.veiculo_modelo ? lead.veiculo_modelo + ' (' + lead.veiculo_placa + ')' : null,
          criado_em: lead.created_at,
          contrato_status: lead.contrato_status,
          aprovado_em: lead.aprovado_em,
          reprovado_em: lead.reprovado_em,
          contrato_enviado_em: lead.contrato_enviado_em,
          contrato_assinado_em: lead.contrato_assinado_em,
          contrato_expirado_em: lead.contrato_expirado_em,
          admin_observacoes: lead.admin_observacoes
        };
      }
    }
    
    // Tentar buscar como locacao_id
    if (!resultado && /^\d+$/.test(codigoUpper)) {
      const locResult = await pool.query(
        'SELECT l.*, u.nome as cliente_nome, u.email as cliente_email, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM locacoes l JOIN users u ON l.cliente_id = u.id LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1',
        [parseInt(codigoUpper)]
      );
      if (locResult.rows.length > 0) {
        const loc = locResult.rows[0];
        resultado = {
          tipo: 'locacao',
          codigo: loc.id,
          nome: loc.cliente_nome,
          email: loc.cliente_email,
          status: loc.status,
          veiculo: loc.veiculo_modelo ? loc.veiculo_modelo + ' (' + loc.veiculo_placa + ')' : null,
          criado_em: loc.created_at,
          data_inicio: loc.data_inicio,
          data_fim_prevista: loc.data_fim_prevista,
          data_fim_real: loc.data_fim_real,
          valor_semanal: loc.valor_semanal,
          km_inicial: loc.km_inicial,
          km_atual: loc.km_atual
        };
      }
    }
    
    // Tentar buscar por token de assinatura
    if (!resultado && codigoUpper.startsWith('LM-')) {
      const token = codigoUpper.replace('LM-', '');
      const leadResult = await pool.query(
        'SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.token_assinatura LIKE $1',
        [token + '%']
      );
      if (leadResult.rows.length > 0) {
        const lead = leadResult.rows[0];
        resultado = {
          tipo: 'lead',
          codigo: lead.id,
          nome: lead.nome,
          email: lead.email,
          status: lead.status,
          veiculo: lead.veiculo_modelo ? lead.veiculo_modelo + ' (' + lead.veiculo_placa + ')' : null,
          criado_em: lead.created_at,
          contrato_status: lead.contrato_status,
          aprovado_em: lead.aprovado_em,
          reprovado_em: lead.reprovado_em,
          contrato_enviado_em: lead.contrato_enviado_em,
          contrato_assinado_em: lead.contrato_assinado_em,
          contrato_expirado_em: lead.contrato_expirado_em,
          admin_observacoes: lead.admin_observacoes
        };
      }
    }
    
    if (!resultado) {
      return res.render('public/acompanhar', { resultado: null, codigo: codigoUpper, error: 'Nenhum pedido encontrado com este código. Verifique e tente novamente.' });
    }
    
    res.render('public/acompanhar', { resultado, codigo: codigoUpper, error: null });
  } catch (err) {
    console.error('[ACOMPANHAR]', err);
    res.render('public/acompanhar', { resultado: null, codigo: req.query.codigo || '', error: 'Erro ao buscar pedido. Tente novamente.' });
  }
});

app.get('/interesse', async (req, res) => {
  try {
    const { veiculo_id, modalidade, garantia } = req.query;
    let veiculo = null;
    if (veiculo_id) {
      const result = await pool.query('SELECT v.*, COALESCE(vf.url, v.foto_url) as foto_url FROM veiculos v LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true WHERE v.id = $1 AND v.ativo = true', [veiculo_id]);
      if (result.rows.length > 0) veiculo = result.rows[0];
    }
    res.render('public/interesse', { veiculo, modalidadePadrao: modalidade || null, garantiaPadrao: garantia || null, formData: {}, error: null, success: false });
  } catch (err) {
    res.redirect('/catalogo');
  }
});

// API de análise de documentos
app.use('/api', require('./routes/api'));

// API: Modelos de contrato por categoria (pública, para o wizard de interesse)
app.get('/api/contratos/categorias', async (req, res) => {
  try {
    const { categoria, garantia, veiculo_id } = req.query;
    let query = 'SELECT * FROM contrato_modelos_categorias WHERE ativo = true';
    const params = [];
    if (veiculo_id) { query += ' AND (veiculo_id = $' + (params.length + 1) + ' OR veiculo_id IS NULL)'; params.push(parseInt(veiculo_id)); }
    if (categoria) { query += ' AND categoria = $' + (params.length + 1); params.push(categoria); }
    if (garantia) { query += ' AND garantia = $' + (params.length + 1); params.push(garantia); }
    query += ' ORDER BY veiculo_id DESC, categoria, garantia, veiculo_nome';
    const modelos = await pool.query(query, params);
    res.json({ success: true, modelos: modelos.rows });
  } catch (err) {
    console.error('[API CONTRATOS]', err.message);
    res.status(500).json({ success: false, error: 'Erro ao carregar modelos' });
  }
});

// Salvar etapa do wizard (progresso na sessão)
app.post('/leads/salvar-etapa', express.json(), async (req, res) => {
  try {
    const { etapa, dados } = req.body;
    if (!req.session) return res.status(401).json({ error: 'Sessao invalida' });
    if (!req.session.wizardLead) req.session.wizardLead = {};
    req.session.wizardLead['etapa' + etapa] = dados;
    req.session.wizardLead.ultimaEtapa = etapa;
    req.session.wizardLead.updatedAt = Date.now();
    res.json({ success: true, etapa });
  } catch (err) {
    console.error('[SALVAR ETAPA]', err.message);
    res.status(500).json({ error: 'Erro ao salvar progresso' });
  }
});

// POST /upload-garante — Upload de documentos do fiador ou avalista
const garanteStorage = multer.diskStorage({
  destination: function(req, file, cb) {
    const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'garante');
    const fs = require('fs');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: function(req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, unique + '-' + file.originalname);
  }
});
const uploadGarante = multer({ storage: garanteStorage }).single('documento');

app.post('/upload-garante', (req, res) => {
  uploadGarante(req, res, async function(err) {
    console.log('[UPLOAD GARANTE] chamado, err:', err, 'body:', req.body, 'file:', req.file ? req.file.filename : null);
    if (err) {
      console.error('[UPLOAD GARANTE] multer err:', err.message, err.code);
      return res.status(500).json({ ok: false, error: 'Erro no upload: ' + err.message + (err.code ? ' (' + err.code + ')' : '') });
    }
    try {
      const { tipo } = req.body;
      if (!tipo || !req.file) {
        console.log('[UPLOAD GARANTE] missing:', { tipo, file: !!req.file });
        return res.status(400).json({ ok: false, error: 'tipo e documento são obrigatórios' });
      }
      const url = '/uploads/garante/' + req.file.filename;
      console.log('[UPLOAD GARANTE] OK:', url);
      res.json({ ok: true, url: url });
    } catch (e) {
      console.error('[UPLOAD GARANTE] catch:', e);
      res.status(500).json({ ok: false, error: 'Erro ao salvar' });
    }
  });
});

app.post('/leads/criar', upload.fields([
    { name: 'cnh_pdf', maxCount: 1 },
    { name: 'comprovante_residencia', maxCount: 1 },
    { name: 'certidao_casamento', maxCount: 1 },
    { name: 'print_uber', maxCount: 1 },
    { name: 'print_serasa', maxCount: 1 },
    { name: 'garante_fiador_doc_file', maxCount: 1 },
    { name: 'garante_fiador_extra_file', maxCount: 1 },
    { name: 'garante_avalista_doc_file', maxCount: 1 },
    { name: 'garante_avalista_serasa_file', maxCount: 1 },
    // Campos legacy do form (inputs com name direto)
    { name: 'fiador_documento', maxCount: 1 },
    { name: 'fiador_documento_extra', maxCount: 1 },
    { name: 'avalista_documento', maxCount: 1 },
    { name: 'avalista_serasa', maxCount: 1 }
  ]), async (req, res) => {
  console.log('[LEADS CRIAR] called, user:', req.session.user ? req.session.user.id : 'none', 'body keys:', Object.keys(req.body).length, 'files:', req.files ? Object.keys(req.files) : 'none');
  try {
    const { nome, email, whatsapp, cpf, estado_civil, codigo_indicacao, veiculo_id, contrato_modelo, contrato_modalidade, contrato_garantia, garantia_tipo, garantia_nome, fiador_nome, fiador_cpf, fiador_rg, avalista_nome, avalista_cpf, avalista_rg } = req.body;
    
    // Arquivos já foram salvos pelo multer diskStorage
    let cnhPdfUrl = null;
    let comprovanteResidenciaUrl = null;
    let certidaoCasamentoUrl = null;
    let printUberUrl = null;
    let printSerasaUrl = null;
    let fiadorDocUrl = null;
    let fiadorExtraUrl = null;
    let avalistaDocUrl = null;
    let avalistaSerasaUrl = null;
    
    if (req.files) {
      if (req.files.cnh_pdf) {
        cnhPdfUrl = '/uploads/leads/' + req.files.cnh_pdf[0].filename;
      }
      if (req.files.comprovante_residencia) {
        comprovanteResidenciaUrl = '/uploads/leads/' + req.files.comprovante_residencia[0].filename;
      }
      if (req.files.certidao_casamento) {
        certidaoCasamentoUrl = '/uploads/leads/' + req.files.certidao_casamento[0].filename;
      }
      if (req.files.print_uber) {
        printUberUrl = '/uploads/leads/' + req.files.print_uber[0].filename;
      }
      if (req.files.print_serasa) {
        printSerasaUrl = '/uploads/leads/' + req.files.print_serasa[0].filename;
      }
      // Arquivos do garante enviados no submit final (aceitar tanto garante_*_*_file quanto legacy name)
      if (req.files.garante_fiador_doc_file) { fiadorDocUrl = '/uploads/leads/' + req.files.garante_fiador_doc_file[0].filename; }
      else if (req.files.fiador_documento) { fiadorDocUrl = '/uploads/leads/' + req.files.fiador_documento[0].filename; }
      if (req.files.garante_fiador_extra_file) { fiadorExtraUrl = '/uploads/leads/' + req.files.garante_fiador_extra_file[0].filename; }
      else if (req.files.fiador_documento_extra) { fiadorExtraUrl = '/uploads/leads/' + req.files.fiador_documento_extra[0].filename; }
      if (req.files.garante_avalista_doc_file) { avalistaDocUrl = '/uploads/leads/' + req.files.garante_avalista_doc_file[0].filename; }
      else if (req.files.avalista_documento) { avalistaDocUrl = '/uploads/leads/' + req.files.avalista_documento[0].filename; }
      if (req.files.garante_avalista_serasa_file) { avalistaSerasaUrl = '/uploads/leads/' + req.files.garante_avalista_serasa_file[0].filename; }
      else if (req.files.avalista_serasa) { avalistaSerasaUrl = '/uploads/leads/' + req.files.avalista_serasa[0].filename; }
    }
    
    // Dados extraídos da CNH e residência (preenchidos pelo JS após análise IA)
    const { 
      cnh_extraida_nome, cnh_extraida_cpf, cnh_extraida_rg, cnh_extraida_orgao, cnh_extraida_uf,
      cnh_extraida_nascimento, cnh_extraida_mae, cnh_extraida_pai, cnh_extraida_registro,
      cnh_extraida_categoria, cnh_extraida_validade, cnh_extraida_primeira, cnh_extraida_emissao,
      endereco_completo, endereco_logradouro, endereco_numero, endereco_complemento,
      endereco_bairro, endereco_cidade, endereco_estado, endereco_cep
    } = req.body;
    
    const leadResult = await pool.query(
      'INSERT INTO leads (veiculo_id, nome, email, whatsapp, cpf, estado_civil, codigo_indicacao, cnh_pdf_url, cnh_extraida_nome, cnh_extraida_cpf, rg, orgao_expeditor, uf_expeditor, data_nascimento, nome_mae, nome_pai, cnh_extraida_registro, categoria_cnh, cnh_extraida_validade, primeira_habilitacao, data_emissao, comprovante_residencia_url, certidao_casamento_url, print_uber_url, print_serasa_url, endereco_completo, endereco_logradouro, endereco_numero, endereco_complemento, endereco_bairro, endereco_cidade, endereco_estado, endereco_cep, contrato_modelo, contrato_modalidade, contrato_garantia, garantia_tipo, garantia_nome, fiador_nome, fiador_cpf, fiador_rg, fiador_documento_url, fiador_documento_extra_url, avalista_nome, avalista_cpf, avalista_rg, avalista_documento_url, avalista_serasa_url, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44,$45,$46,$47,$48,$49) RETURNING id',
      [veiculo_id || null, nome, email, whatsapp, cpf || null, estado_civil || null, codigo_indicacao || null, cnhPdfUrl, cnh_extraida_nome || null, cnh_extraida_cpf || null, cnh_extraida_rg || null, cnh_extraida_orgao || null, cnh_extraida_uf || null, cnh_extraida_nascimento || null, cnh_extraida_mae || null, cnh_extraida_pai || null, cnh_extraida_registro || null, cnh_extraida_categoria || null, cnh_extraida_validade || null, cnh_extraida_primeira || null, cnh_extraida_emissao || null, comprovanteResidenciaUrl, certidaoCasamentoUrl, printUberUrl, printSerasaUrl, endereco_completo || null, endereco_logradouro || null, endereco_numero || null, endereco_complemento || null, endereco_bairro || null, endereco_cidade || null, endereco_estado || null, endereco_cep || null, contrato_modelo || null, contrato_modalidade || 'locacao_padrao', contrato_garantia || 'fiador', garantia_tipo || null, garantia_nome || null, fiador_nome || null, fiador_cpf || null, fiador_rg || null, fiadorDocUrl, fiadorExtraUrl, avalista_nome || null, avalista_cpf || null, avalista_rg || null, avalistaDocUrl, avalistaSerasaUrl, 'novo']
    );
    const leadId = leadResult.rows[0].id;

    // Inserir documentos do garante (enviados como arquivos no submit final e/ou URLs em hidden inputs)
    const { garante_doc_fiador_doc, garante_doc_fiador_extra, garante_doc_avalista_doc, garante_doc_avalista_serasa } = req.body;
    const garanteDocs = [
      { tipo: 'fiador-doc', url: garante_doc_fiador_doc || fiadorDocUrl },
      { tipo: 'fiador-extra', url: garante_doc_fiador_extra || fiadorExtraUrl },
      { tipo: 'avalista-doc', url: garante_doc_avalista_doc || avalistaDocUrl },
      { tipo: 'avalista-serasa', url: garante_doc_avalista_serasa || avalistaSerasaUrl }
    ];
    for (const doc of garanteDocs) {
      if (doc.url && doc.url.trim() !== '' && doc.url !== 'null') {
        await pool.query(
          'INSERT INTO garante_documentos (lead_id, tipo, url) VALUES ($1, $2, $3)',
          [leadId, doc.tipo, doc.url]
        );
      }
    }

    // Buscar dados do veiculo para notificação
    let veiculoModelo = null;
    if (veiculo_id) {
      const vResult = await pool.query('SELECT modelo FROM veiculos WHERE id = $1', [veiculo_id]);
      if (vResult.rows.length > 0) veiculoModelo = vResult.rows[0].modelo;
    }

    // Notificar admin sobre novo lead
    const { criarNotificacao } = require('./services/notificacoes');
    await criarNotificacao({
      tipo: 'lead_novo',
      destinatario_tipo: 'admin',
      destinatario_id: 1,
      canal: 'sistema',
      dados: { lead_id: leadId, lead_nome: nome, veiculo_modelo: veiculoModelo }
    });

    // Enviar confirmação para o cliente (WhatsApp)
    if (whatsapp) {
      const { enviarMensagem } = require('./services/mensagens');
      await enviarMensagem({
        tipo: 'lead_cadastro_completo',
        destino: whatsapp,
        canal: 'whatsapp',
        dados: { nome, veiculo_modelo: veiculoModelo }
      });
    }

    // Se admin enviou, redirecionar para página de detalhes do lead
    if (req.session.user && (req.session.user.role === 'admin' || req.session.user.role === 'funcionario')) {
      return res.redirect('/admin/leads/' + leadId);
    }
    res.render('public/interesse', { veiculo: null, modalidadePadrao: null, garantiaPadrao: null, success: true });
  } catch (err) {
    console.error(err);
    res.render('public/interesse', { veiculo: null, modalidadePadrao: null, garantiaPadrao: null, error: 'Erro ao enviar. Tente novamente.', success: false });
  }
});

app.post('/contato', async (req, res) => {
  try {
    const { nome, telefone, email, assunto, mensagem } = req.body;
    // Registrar na memoria operacional
    const { registrarMemoria } = require('./services/copiloto');
    await registrarMemoria({
      tipo: 'contexto',
      titulo: 'Contato recebido: ' + (assunto || 'geral'),
      descricao: 'Mensagem de ' + nome + ' (' + telefone + '): ' + mensagem.substring(0, 200),
      prioridade: 'media',
      origem: 'site'
    });
    res.render('public/contato', { success: true });
  } catch (err) {
    res.render('public/contato', { success: false });
  }
});

// Auth & App Routes
app.use('/', require('./routes/auth'));


// =============================================
// ROTAS PÚBLICAS — ASSINATURA DE CONTRATO
// =============================================

function fmtValor(v) { return parseFloat(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,style:'currency',currency:'BRL'}); }

app.get('/contrato/assinar/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const ct = await pool.query(
      'SELECT c.*, l.nome as lead_nome, l.email as lead_email, l.whatsapp as lead_whatsapp, v.modelo as veiculo_modelo, v.placa as veiculo_placa, loc.valor_semanal, loc.caucao, loc.data_inicio, loc.data_fim_prevista FROM contratos c JOIN leads l ON c.lead_id = l.id JOIN veiculos v ON c.veiculo_id = v.id JOIN locacoes loc ON c.locacao_id = loc.id WHERE c.token_assinatura = $1', [token]);
    if (!ct.rows.length) return res.status(404).send('<h1>Contrato nao encontrado</h1>');
    const c = ct.rows[0];
    if (c.data_expiracao && new Date(c.data_expiracao) < new Date()) return res.status(410).send('<h1>Contrato expirado</h1>');
    if (c.status === 'assinado') return res.send('<h1>Contrato ja assinado</h1><p>Obrigado!</p>');
    const html = `<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Assinar Contrato</title><style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;padding:20px;background:#f5f5f5}.card{background:#fff;border-radius:12px;padding:32px;margin-bottom:20px;box-shadow:0 2px 8px rgba(0,0,0,0.1)}h1{color:#1a1a2e;font-size:1.4rem}.info{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}.label{font-size:0.75rem;color:#666;text-transform:uppercase}.value{font-weight:600}.contract{background:#f9f9f9;border:1px solid #ddd;border-radius:8px;padding:16px;font-family:monospace;font-size:0.8rem;white-space:pre-wrap;max-height:250px;overflow-y:auto}.btn{display:block;width:100%;padding:14px;background:#16a34a;color:#fff;border:none;border-radius:8px;font-size:1rem;font-weight:600;cursor:pointer;text-align:center;text-decoration:none;margin-top:16px}.btn:hover{background:#15803d}.check{display:flex;gap:12px;padding:16px;background:#f0fdf4;border-radius:8px;border:1px solid #bbf7d0;margin:16px 0;align-items:flex-start}.check input{margin-top:3px;width:18px;height:18px}@media(max-width:600px){.info{grid-template-columns:1fr}}</style></head><body>
<div class="card"><h1>Contrato de Locacao</h1><p style="color:#666">Revise os termos e assine para confirmar sua locacao.</p>
<div class="info"><div><div class="label">Locatario</div><div class="value">${c.lead_nome}</div></div><div><div class="label">Veiculo</div><div class="value">${c.veiculo_modelo}</div></div><div><div class="label">Periodo</div><div class="value">${new Date(c.data_inicio).toLocaleDateString('pt-BR')} a ${new Date(c.data_fim_prevista).toLocaleDateString('pt-BR')}</div></div><div><div class="label">Valores</div><div class="value">Semanal: ${fmtValor(c.valor_semanal)} | Caução: ${fmtValor(c.caucao)}</div></div></div></div>
<div class="card"><h3>Termos do Contrato</h3><div class="contract">${c.conteudo_gerado||'Contrato nao disponivel.'}</div></div>
<div class="card"><h3>Assinatura Digital</h3><form method="POST" action="/contrato/assinar/${token}"><div class="check"><input type="checkbox" name="aceito" value="true" required><span><strong>Li e aceito os termos do contrato de locacao.</strong><br>Declaro que todas as informacoes sao verdadeiras.</span></div><button type="submit" class="btn">Assinar Contrato e Confirmar Locacao</button></form></div>
<p style="text-align:center;font-size:0.8rem;color:#999">Este contrato e valido por 48 horas.</p></body></html>`;
    res.send(html);
  } catch(e) { console.error('[ASSINATURA GET]', e); res.status(500).send('Erro ao carregar contrato'); }
});

app.post('/contrato/assinar/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const ct = await pool.query('SELECT * FROM contratos WHERE token_assinatura = $1', [token]);
    if (!ct.rows.length) return res.status(404).send('<h1>Contrato nao encontrado</h1>');
    const c = ct.rows[0];
    if (c.status === 'assinado') return res.send('<h1>Contrato ja assinado</h1>');
    if (c.data_expiracao && new Date(c.data_expiracao) < new Date()) return res.status(410).send('<h1>Contrato expirado</h1>');
    await pool.query("UPDATE contratos SET status='assinado', data_assinatura=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=$1", [c.id]);
    await pool.query("UPDATE users SET ativo=true WHERE id=$1", [c.cliente_id]);
    await pool.query("UPDATE locacoes SET status='ativa' WHERE id=$1", [c.locacao_id]);
    await pool.query("UPDATE veiculos SET estado='locado' WHERE id=$1", [c.veiculo_id]);
    await pool.query("UPDATE leads SET contrato_status='assinado', contrato_assinado_em=CURRENT_TIMESTAMP WHERE id=$1", [c.lead_id]);
    const loc = await pool.query('SELECT * FROM locacoes WHERE id=$1', [c.locacao_id]);
    const l = loc.rows[0];
    if (parseFloat(l.caucao) > 0) await pool.query("INSERT INTO pagamentos (locacao_id, semana_numero, data_inicio_semana, data_fim_semana, data_vencimento, valor, status) VALUES ($1, 0, CURRENT_DATE, CURRENT_DATE, CURRENT_DATE, $2, 'pendente')", [c.locacao_id, l.caucao]);
    if (parseFloat(l.valor_semanal) > 0) {
      const venc = new Date(); venc.setDate(venc.getDate()+7);
      await pool.query("INSERT INTO pagamentos (locacao_id, semana_numero, data_inicio_semana, data_fim_semana, data_vencimento, valor, status) VALUES ($1, 1, CURRENT_DATE, $2, $3, $4, 'pendente')", [c.locacao_id, new Date().toISOString().split('T')[0], venc.toISOString().split('T')[0], l.valor_semanal]);
    }
    const { registrarMemoria } = require('./services/copiloto');
    await registrarMemoria({ tipo: 'contrato_assinado', titulo: 'Contrato assinado', descricao: 'Contrato #' + c.id + ' assinado. Cliente ativado.', dados: { contrato_id: c.id }, prioridade: 'alta', origem: 'assinatura' });

    // Notificações pós-assinatura
    const { criarNotificacao } = require('./services/notificacoes');
    const { enviarMensagem } = require('./services/mensagens');

    // Dados para notificação
    const leadInfo = await pool.query('SELECT nome, whatsapp, email FROM leads WHERE id = $1', [c.lead_id]);
    const lead = leadInfo.rows[0] || {};
    const veiculoInfo = await pool.query('SELECT modelo, placa FROM veiculos WHERE id = $1', [c.veiculo_id]);
    const veiculo = veiculoInfo.rows[0] || {};
    const clienteInfo = await pool.query('SELECT nome, email, telefone, whatsapp FROM users WHERE id = $1', [c.cliente_id]);
    const cliente = clienteInfo.rows[0] || {};
    const locDados = await pool.query('SELECT data_inicio, data_fim_prevista, valor_semanal FROM locacoes WHERE id = $1', [c.locacao_id]);
    const locD = locDados.rows[0] || {};
    const baseUrl = BASE_URL || req.protocol + '://' + req.get('host');

    // Notificar admin
    await criarNotificacao({
      tipo: 'contrato_criado',
      destinatario_tipo: 'admin',
      destinatario_id: 1,
      canal: 'sistema',
      dados: {
        cliente_nome: lead.nome,
        veiculo_modelo: veiculo.modelo,
        veiculo_placa: veiculo.placa,
        data_inicio: locD.data_inicio ? new Date(locD.data_inicio).toLocaleDateString('pt-BR') : '',
        data_fim: locD.data_fim_prevista ? new Date(locD.data_fim_prevista).toLocaleDateString('pt-BR') : ''
      }
    });

    // Enviar boas-vindas ao cliente (WhatsApp)
    if (cliente.whatsapp || lead.whatsapp) {
      await enviarMensagem({
        tipo: 'contrato_assinado_cliente',
        destino: cliente.whatsapp || lead.whatsapp,
        canal: 'whatsapp',
        dados: {
          veiculo_modelo: veiculo.modelo,
          email: cliente.email || lead.email,
          senha: '123456',
          link_login: baseUrl + '/login'
        }
      });
    }

    // Página de sucesso melhorada
    res.send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Contrato Assinado — Lumina</title><style>body{font-family:Arial,sans-serif;background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;margin:0}.card{background:#fff;border-radius:16px;padding:48px;max-width:500px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.3)}.icon{font-size:64px;margin-bottom:16px}h1{color:#1a1a2e;margin-bottom:8px}p{color:#666;margin-bottom:24px;line-height:1.6}.info{background:#f8f9fa;border-radius:12px;padding:20px;margin-bottom:24px;text-align:left}.info h3{margin-bottom:12px;color:#1a1a2e;font-size:0.9rem}.info ol{color:#555;padding-left:20px;line-height:1.8;font-size:0.9rem}.btn{display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#667eea,#764ba2);color:#fff;border-radius:8px;text-decoration:none;font-weight:600;margin-bottom:12px;font-size:1rem}.btn:hover{opacity:0.9}.small{color:#999;font-size:0.85rem}</style></head><body><div class="card"><div class="icon">🎉</div><h1>Contrato Assinado!</h1><p>Sua locação foi confirmada com sucesso. Seu veículo já está liberado.</p><div class="info"><h3>📋 Próximos passos:</h3><ol><li>Acesse seu painel com o e-mail e senha enviados</li><li>Confira seus pagamentos semanais</li><li>Retire o veículo na data de início</li></ol></div><a href="/login" class="btn">Acessar Meu Painel →</a><p class="small">Enviamos um WhatsApp com seus dados de acesso.</p></div></body></html>`);
  } catch(e) { console.error('[ASSINATURA POST]', e); res.status(500).send('Erro ao processar assinatura'); }
});

app.use('/admin', require('./routes/admin'));
app.use('/cliente', require('./routes/cliente'));

// ===================== API PRECIFICAÇÃO =====================
const { getPreco, getMatriz, setPreco, setMatriz, popularMatriz } = require('./services/precificacao.service');

// Listar matriz de preços (admin)
app.get('/api/precificacao/matriz', async (req, res) => {
  try {
    const { veiculo_id } = req.query;
    const matriz = await getMatriz(veiculo_id || null);
    res.json({ success: true, matriz });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Calcular preço específico
app.get('/api/precificacao/calcular', async (req, res) => {
  try {
    const { veiculo_id, categoria, garantia } = req.query;
    if (!veiculo_id || !categoria || !garantia) {
      return res.status(400).json({ success: false, error: 'Informe veiculo_id, categoria e garantia' });
    }
    const preco = await getPreco(parseInt(veiculo_id), categoria, garantia);
    if (!preco) return res.json({ success: true, preco: null, mensagem: 'Preço não encontrado' });
    res.json({ success: true, preco });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Atualizar preço (admin)
app.put('/api/precificacao', async (req, res) => {
  try {
    const result = await setPreco(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Atualizar matriz em lote (admin)
app.put('/api/precificacao/batch', async (req, res) => {
  try {
    const { linhas } = req.body;
    if (!Array.isArray(linhas)) return res.status(400).json({ success: false, error: 'Esperava array de linhas' });
    const resultados = await setMatriz(linhas);
    res.json({ success: true, resultados });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Popular matriz a partir de veículos existentes
app.post('/api/precificacao/popular', async (req, res) => {
  try {
    const result = await popularMatriz();
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Webhook de pagamento (publico, sem auth)
app.post('/webhook/:gateway', async (req, res) => {
  try {
    const { processarWebhook } = require('./services/gateway');
    const result = await processarWebhook(req.params.gateway, req.body);
    res.json(result);
  } catch (err) {
    console.error('[Webhook] Erro:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Home redirect
app.get('/', (req, res) => {
  if (req.session.user) {
    if (req.session.user.role === 'admin') return res.redirect('/admin/dashboard');
    return res.redirect('/cliente/dashboard');
  }
  res.redirect('/login');
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('error', { message: 'Erro interno do servidor' });
});

// ===================== CRON JOBS AUTOMÁTICOS =====================
const { verificarContratosAssinaturaExpirados, rotinaDiaria } = require('./services/cronjobs');

// A cada hora: contratos de assinatura expirados
setInterval(() => {
  verificarContratosAssinaturaExpirados().catch(e => console.error('[Cron] Erro expirados:', e.message));
}, 60 * 60 * 1000);

// Rotina diária: atrasos, vencimentos, lembretes, regras
const rodarDiaria = () => {
  rotinaDiaria().catch(e => console.error('[Cron] Erro rotina diária:', e.message));
};
rodarDiaria();
setInterval(rodarDiaria, 24 * 60 * 60 * 1000);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Lumina App rodando na porta ${PORT}`);
  console.log('[Cron] Jobs automáticos registrados (expirados: 1h, diário: 24h)');
});
