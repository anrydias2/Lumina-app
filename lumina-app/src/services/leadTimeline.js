const { pool } = require('../models/db');

/**
 * Registra um evento na timeline do lead
 */
async function registrarEvento({ lead_id, tipo, titulo, descricao, icone, cor, usuario, metadata }) {
  try {
    const result = await pool.query(
      `INSERT INTO lead_timeline (lead_id, tipo, titulo, descricao, icone, cor, usuario, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [lead_id, tipo, titulo, descricao, icone || '📌', cor || 'azul', usuario || 'Sistema', metadata || {}]
    );
    return result.rows[0];
  } catch (err) {
    console.error('[TIMELINE] Erro ao registrar evento:', err.message);
    return null;
  }
}

/**
 * Busca todos os eventos da timeline de um lead, ordenados cronologicamente
 */
async function buscarTimeline(lead_id) {
  try {
    const result = await pool.query(
      `SELECT * FROM lead_timeline
       WHERE lead_id = $1
       ORDER BY created_at ASC, id ASC`,
      [lead_id]
    );
    return result.rows;
  } catch (err) {
    console.error('[TIMELINE] Erro ao buscar timeline:', err.message);
    return [];
  }
}

/**
 * Remove todos os eventos da timeline de um lead
 */
async function limparTimeline(lead_id) {
  try {
    await pool.query('DELETE FROM lead_timeline WHERE lead_id = $1', [lead_id]);
    return true;
  } catch (err) {
    console.error('[TIMELINE] Erro ao limpar timeline:', err.message);
    return false;
  }
}

module.exports = { registrarEvento, buscarTimeline, limparTimeline };
