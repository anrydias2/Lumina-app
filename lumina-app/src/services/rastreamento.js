const { pool } = require('../models/db');

// ===================== RASTREADORES =====================

async function registrarRastreador({ veiculo_id, imei, modelo, operadora, chip, data_instalacao, observacoes }) {
  try {
    const result = await pool.query(
      'INSERT INTO rastreadores (veiculo_id, imei, modelo, operadora, chip, data_instalacao, observacoes) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [veiculo_id, imei, modelo, operadora, chip, data_instalacao || null, observacoes || null]
    );
    return { success: true, id: result.rows[0].id };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function getRastreadores() {
  try {
    const result = await pool.query('SELECT r.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM rastreadores r JOIN veiculos v ON r.veiculo_id = v.id ORDER BY v.modelo');
    return result.rows;
  } catch (err) { return []; }
}

// ===================== LOCALIZAÇÃO =====================

async function registrarLocalizacao({ veiculo_id, latitude, longitude, velocidade, direcao, odometro, ignicao, sinal_gps, bateria, dados_brutos, data_hora }) {
  try {
    await pool.query(
      'INSERT INTO localizacoes (veiculo_id, latitude, longitude, velocidade, direcao, odometro, ignicao, sinal_gps, bateria, dados_brutos, data_hora) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
      [veiculo_id, latitude, longitude, velocidade || 0, direcao || 0, odometro || 0, ignicao || false, sinal_gps || 0, bateria || 0, dados_brutos ? JSON.stringify(dados_brutos) : null, data_hora || new Date()]
    );
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function getUltimaLocalizacao(veiculo_id) {
  try {
    const result = await pool.query('SELECT * FROM localizacoes WHERE veiculo_id = $1 ORDER BY data_hora DESC LIMIT 1', [veiculo_id]);
    return result.rows[0] || null;
  } catch (err) { return null; }
}

async function getTodasUltimasLocalizacoes() {
  try {
    const result = await pool.query('SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa, v.estado as veiculo_estado FROM localizacoes l JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id IN (SELECT DISTINCT ON (veiculo_id) id FROM localizacoes ORDER BY veiculo_id, data_hora DESC) ORDER BY v.modelo');
    return result.rows;
  } catch (err) { return []; }
}

async function getHistoricoLocalizacoes(veiculo_id, horas = 24) {
  try {
    const result = await pool.query('SELECT * FROM localizacoes WHERE veiculo_id = $1 AND data_hora >= NOW() - make_interval(hours => $2) ORDER BY data_hora ASC', [veiculo_id, horas]);
    return result.rows;
  } catch (err) { return []; }
}

// ===================== ALERTAS =====================

async function registrarAlerta({ veiculo_id, tipo, descricao, latitude, longitude, data_hora }) {
  try {
    await pool.query(
      'INSERT INTO alertas_rastreamento (veiculo_id, tipo, descricao, latitude, longitude, data_hora) VALUES ($1,$2,$3,$4,$5,$6)',
      [veiculo_id, tipo, descricao, latitude, longitude, data_hora || new Date()]
    );
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function getAlertasNaoLidos(limite = 50) {
  try {
    const result = await pool.query('SELECT a.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM alertas_rastreamento a JOIN veiculos v ON a.veiculo_id = v.id WHERE a.lido = false ORDER BY a.data_hora DESC LIMIT $1', [limite]);
    return result.rows;
  } catch (err) { return []; }
}

async function marcarAlertaLido(id) {
  try {
    await pool.query('UPDATE alertas_rastreamento SET lido = true WHERE id = $1', [id]);
  } catch (err) { console.error('[Rastreio] Erro:', err.message); }
}

// ===================== CERCA VIRTUAL =====================

async function criarCerca({ veiculo_id, nome, latitude, longitude, raio_metros }) {
  try {
    const result = await pool.query(
      'INSERT INTO cercas_virtuais (veiculo_id, nome, latitude, longitude, raio_metros) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [veiculo_id, nome, latitude, longitude, raio_metros || 500]
    );
    return { success: true, id: result.rows[0].id };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function getCercasVeiculo(veiculo_id) {
  try {
    const result = await pool.query('SELECT * FROM cercas_virtuais WHERE veiculo_id = $1 AND ativa = true', [veiculo_id]);
    return result.rows;
  } catch (err) { return []; }
}

// ===================== ESTATÍSTICAS =====================

async function getEstatisticasRastreamento() {
  try {
    const totalRastreadores = await pool.query('SELECT COUNT(*) FROM rastreadores WHERE ativo = true');
    const veiculosOnline = await pool.query('SELECT COUNT(DISTINCT veiculo_id) FROM localizacoes WHERE data_hora >= NOW() - INTERVAL \'1 hour\'');
    const alertasNaoLidos = await pool.query('SELECT COUNT(*) FROM alertas_rastreamento WHERE lido = false');

    return {
      total_rastreadores: parseInt(totalRastreadores.rows[0].count),
      veiculos_online: parseInt(veiculosOnline.rows[0].count),
      alertas_nao_lidos: parseInt(alertasNaoLidos.rows[0].count)
    };
  } catch (err) {
    return { total_rastreadores: 0, veiculos_online: 0, alertas_nao_lidos: 0 };
  }
}

module.exports = {
  registrarRastreador, getRastreadores,
  registrarLocalizacao, getUltimaLocalizacao, getTodasUltimasLocalizacoes, getHistoricoLocalizacoes,
  registrarAlerta, getAlertasNaoLidos, marcarAlertaLido,
  criarCerca, getCercasVeiculo,
  getEstatisticasRastreamento
};