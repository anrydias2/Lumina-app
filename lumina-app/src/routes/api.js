const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { extrairDadosCNH } = require('../services/cnhExtractor');
const { extrairDadosResidencia } = require('../services/residenciaExtractor');
const { analisarLeadPorId } = require('../services/perfilAnalyzer');

// Configuração do multer para análise de documentos
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    const dir = path.join(__dirname, '..', '..', 'public', 'uploads', 'temp');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: function(req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage: storage, limits: { fileSize: 10 * 1024 * 1024 } });

// Função auxiliar para limpar arquivo temporário
function cleanup(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) { /* ignora */ }
}

// =============================================
// API: Analisar CNH (com fallback Gemini → OpenRouter)
// =============================================
router.post('/analisar-cnh', upload.single('document'), async (req, res) => {
  let filePath = null;
  try {
    if (!req.file) {
      return res.json({ success: false, error: 'Nenhum arquivo enviado' });
    }

    filePath = req.file.path;
    const fileBuffer = fs.readFileSync(filePath);
    cleanup(filePath);
    filePath = null; // já limpou

    // Timeout global de 15s para toda a extração
    const TIMEOUT_MS = 15000;
    const result = await Promise.race([
      extrairDadosCNH(fileBuffer),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout global da extração')), TIMEOUT_MS))
    ]);

    if (!result.success) {
      return res.json({ success: false, error: result.error || 'Não foi possível extrair os dados' });
    }

    const d = result.dados;
    return res.json({
      success: true,
      nome: d.nome || null,
      cpf: d.cpf || null,
      rg: d.rg || null,
      orgao_expeditor: d.orgao_expeditor || d.orgao_expedidor || null,
      uf_expeditor: d.uf_expeditor || d.uf_rg || null,
      data_nascimento: d.data_nascimento || null,
      nome_mae: d.nome_mae || null,
      nome_pai: d.nome_pai || null,
      registro: d.registro || d.numero_registro || d.cnh_numero || null,
      categoria: d.categoria || null,
      validade: d.validade || null,
      primeira_habilitacao: d.primeira_habilitacao || d.primeira_habilitação || null,
      data_emissao: d.data_emissao || null,
      observacoes: d.observacoes || null
    });
  } catch (err) {
    console.error('[API CNH] Erro:', err);
    cleanup(filePath);
    return res.json({ success: false, error: 'Erro ao analisar CNH' });
  }
});

// =============================================
// API: Analisar Comprovante de Residência (com fallback Gemini → OpenRouter)
// =============================================
router.post('/analisar-residencia', upload.single('document'), async (req, res) => {
  let filePath = null;
  try {
    if (!req.file) {
      return res.json({ success: false, error: 'Nenhum arquivo enviado' });
    }

    filePath = req.file.path;
    const fileBuffer = fs.readFileSync(filePath);
    const mimeType = req.file.mimetype || 'application/pdf';
    cleanup(filePath);
    filePath = null;

    // Timeout global de 15s para toda a extração
    const TIMEOUT_MS = 15000;
    const result = await Promise.race([
      extrairDadosResidencia(fileBuffer, mimeType),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout global da extração')), TIMEOUT_MS))
    ]);

    if (!result.success) {
      return res.json({ success: false, error: result.error || 'Não foi possível extrair os dados' });
    }

    const d = result.dados;
    return res.json({
      success: true,
      endereco_completo: d.endereco_completo || null,
      logradouro: d.logradouro || null,
      numero: d.numero || null,
      complemento: d.complemento || null,
      bairro: d.bairro || null,
      cidade: d.cidade || null,
      estado: d.estado || null,
      cep: d.cep || null,
      nome_titular: d.nome_titular || null,
      tipo_documento: d.tipo_documento || null,
      data_emissao: d.data_emissao || null,
      data_vencimento: d.data_vencimento || null
    });
  } catch (err) {
    console.error('[API Residência] Erro:', err);
    cleanup(filePath);
    return res.json({ success: false, error: 'Erro ao analisar comprovante de residência' });
  }
});

// =============================================
// API genérica (mantida para compatibilidade)
// =============================================
router.post('/analisar-documento', upload.single('document'), async (req, res) => {
  let filePath = null;
  try {
    if (!req.file) {
      return res.json({ success: false, error: 'Nenhum arquivo enviado' });
    }

    const { type } = req.body;
    filePath = req.file.path;
    const fileBuffer = fs.readFileSync(filePath);
    const mimeType = req.file.mimetype || 'application/pdf';
    cleanup(filePath);
    filePath = null;

    if (type === 'cnh') {
      const result = await extrairDadosCNH(fileBuffer);
      if (!result.success) {
        return res.json({ success: false, error: result.error });
      }
      const d = result.dados;
      return res.json({
        success: true,
        nome: d.nome || null,
        cpf: d.cpf || null,
        rg: d.rg || null,
        orgao_expeditor: d.orgao_expeditor || d.orgao_expedidor || null,
        uf_expeditor: d.uf_expeditor || d.uf_rg || null,
        data_nascimento: d.data_nascimento || null,
        nome_mae: d.nome_mae || null,
        nome_pai: d.nome_pai || null,
        registro: d.registro || d.numero_registro || null,
        categoria: d.categoria || null,
        validade: d.validade || null,
        primeira_habilitacao: d.primeira_habilitacao || null,
        data_emissao: d.data_emissao || null
      });
    }

    if (type === 'residencia') {
      const result = await extrairDadosResidencia(fileBuffer, mimeType);
      if (!result.success) {
        return res.json({ success: false, error: result.error });
      }
      const d = result.dados;
      return res.json({
        success: true,
        endereco_completo: d.endereco_completo || null,
        logradouro: d.logradouro || null,
        numero: d.numero || null,
        complemento: d.complemento || null,
        bairro: d.bairro || null,
        cidade: d.cidade || null,
        estado: d.estado || null,
        cep: d.cep || null,
        nome_titular: d.nome_titular || null,
        tipo_documento: d.tipo_documento || null
      });
    }

    return res.json({ success: false, error: 'Tipo de documento não suportado' });
  } catch (err) {
    console.error('[API Documento] Erro:', err);
    cleanup(filePath);
    return res.json({ success: false, error: 'Erro ao analisar documento' });
  }
});

// =============================================
// API: Analisar Perfil do Lead (Copiloto)
// =============================================
router.post('/analisar-perfil/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;
    const resultado = await analisarLeadPorId(leadId);
    return res.json(resultado);
  } catch (err) {
    console.error('[API Perfil] Erro:', err);
    return res.json({ success: false, error: 'Erro ao analisar perfil' });
  }
});

// =============================================
// API: Upload de Imagem (Uber, Serasa)
// =============================================
const imgStorage = multer.diskStorage({
  destination: function(req, file, cb) {
    const dir = path.join(__dirname, '..', '..', 'public', 'uploads', 'leads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: function(req, file, cb) {
    var prefix = req.body.type || 'img';
    cb(null, prefix + '-' + Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.]/g, '_'));
  }
});
const uploadImg = multer({ storage: imgStorage, limits: { fileSize: 5 * 1024 * 1024 } });

router.post('/upload-imagem', uploadImg.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.json({ success: false, error: 'Nenhum arquivo enviado' });
    }
    var url = '/uploads/leads/' + req.file.filename;
    return res.json({ success: true, url: url, filename: req.file.filename });
  } catch (err) {
    console.error('[API Upload Imagem] Erro:', err);
    return res.json({ success: false, error: 'Erro ao fazer upload' });
  }
});

// GET /api/veiculos-disponiveis - Lista veículos disponíveis para locação
router.get('/veiculos-disponiveis', async (req, res) => {
  try {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://meu_usuario:minha_senha_segura@openclaw-postgres:5432/lumina_db' });
    const result = await pool.query(`
      SELECT v.id, v.modelo, v.marca, v.placa, v.valor_semanal,
             COALESCE(v.foto_url, vf.url) as foto_url
      FROM veiculos v
      LEFT JOIN veiculo_fotos vf ON vf.veiculo_id = v.id AND vf.is_principal = true
      WHERE v.ativo = true AND v.estado = 'disponivel'
      ORDER BY v.modelo
    `);
    pool.end();
    res.json({ success: true, veiculos: result.rows });
  } catch (err) {
    console.error('[API Veiculos] Erro:', err);
    res.status(500).json({ success: false, error: 'Erro ao buscar veículos' });
  }
});

module.exports = router;
