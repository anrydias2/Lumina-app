/**
 * =============================================
 * MÓDULO DE PRECIFICAÇÃO — LUMINA
 * =============================================
 *
 * Motor central de preços. Toda consulta de valor_semanal,
 * caucao, parcelas, etc. passa por aqui.
 *
 * Fonte de verdade: tabela contrato_modelos_categorias
 *   (veiculo_id + categoria + garantia)
 *
 * Fallback: veiculos.valor_semanal / veiculos.valor_caucao
 *   (para retrocompatibilidade durante migração)
 */

const { pool } = require('../models/db');

// =============================================
// CONSULTA DE PREÇO
// =============================================

/**
 * Retorna o preço completo para uma combinação
 * veículo + categoria (tipo de contrato) + garantia.
 *
 * @param {number} veiculo_id
 * @param {string} categoria     - 'locacao_padrao' | 'locacao_compra'
 * @param {string} garantia      - 'fiador' | 'avalista' | 'sem_garantia'
 * @returns {Promise<{valor_semanal, caucao_inicial, caucao_total, parcelas_qtd, parcelas_valor, prazo_semanas}>}
 */
async function getPreco(veiculo_id, categoria, garantia) {
  try {
    // 1. Buscar por veiculo_id + categoria + garantia
    let result = await pool.query(
      `SELECT valor_semanal, caucao_inicial, caucao_total,
              parcelas_quantidade, parcelas_valor, prazo_caucao_semanas
       FROM contrato_modelos_categorias
       WHERE veiculo_id = $1 AND categoria = $2 AND garantia = $3 AND ativo = true`,
      [veiculo_id, categoria, garantia]
    );

    // 2. Se não encontrou por veiculo_id, buscar por veiculo_nome (compatibilidade)
    if (result.rows.length === 0) {
      const veiculo = await pool.query('SELECT modelo FROM veiculos WHERE id = $1', [veiculo_id]);
      if (veiculo.rows.length > 0) {
        result = await pool.query(
          `SELECT valor_semanal, caucao_inicial, caucao_total,
                  parcelas_quantidade, parcelas_valor, prazo_caucao_semanas
           FROM contrato_modelos_categorias
           WHERE veiculo_nome = $1 AND categoria = $2 AND garantia = $3 AND ativo = true`,
          [veiculo.rows[0].modelo, categoria, garantia]
        );
      }
    }

    if (result.rows.length > 0) {
      const r = result.rows[0];
      return {
        valor_semanal: parseFloat(r.valor_semanal) || 0,
        caucao_inicial: parseFloat(r.caucao_inicial) || 0,
        caucao_total: parseFloat(r.caucao_total) || 0,
        parcelas_qtd: parseInt(r.parcelas_quantidade) || 0,
        parcelas_valor: parseFloat(r.parcelas_valor) || 0,
        prazo_semanas: parseInt(r.prazo_caucao_semanas) || 0,
        _fonte: 'matriz'
      };
    }

    // 3. Fallback: valores padrão do veículo (retrocompatibilidade)
    const veiculoFallback = await pool.query(
      'SELECT valor_semanal, valor_caucao FROM veiculos WHERE id = $1',
      [veiculo_id]
    );
    if (veiculoFallback.rows.length > 0) {
      const v = veiculoFallback.rows[0];
      return {
        valor_semanal: parseFloat(v.valor_semanal) || 0,
        caucao_inicial: parseFloat(v.valor_caucao) || 0,
        caucao_total: parseFloat(v.valor_caucao) || 0,
        parcelas_qtd: 0,
        parcelas_valor: 0,
        prazo_semanas: 0,
        _fonte: 'veiculo_fallback'
      };
    }

    return null;
  } catch (err) {
    console.error('[Precificacao] Erro getPreco:', err.message);
    return null;
  }
}

// =============================================
// MATRIZ COMPLETA DE PREÇOS
// =============================================

/**
 * Retorna a matriz completa de preços.
 */
async function getMatriz(veiculo_id) {
  try {
    let query = `
      SELECT cmc.*, v.modelo as veiculo_nome_completo, v.placa
      FROM contrato_modelos_categorias cmc
      LEFT JOIN veiculos v ON v.id = cmc.veiculo_id
      WHERE cmc.ativo = true
    `;
  const params = [];

    if (veiculo_id) {
      query += ' AND cmc.veiculo_id = $1';
      params.push(parseInt(veiculo_id));
    }

    query += ' ORDER BY v.modelo, cmc.categoria, cmc.garantia';

    const result = await pool.query(query, params);
    return result.rows;
  } catch (err) {
    console.error('[Precificacao] Erro getMatriz:', err.message);
    return [];
  }
}

// =============================================
// DEFINIR / ATUALIZAR PREÇO
// =============================================

/**
 * Define ou atualiza um preço na matriz.
 * Se veiculo_id está definido, usa. Se não, busca pelo nome.
 */
async function setPreco({ veiculo_id, veiculo_nome, categoria, garantia, valor_semanal, caucao_inicial, caucao_total, parcelas_quantidade, parcelas_valor, prazo_caucao_semanas, modelo_contrato_id }) {
  try {
    let vid = veiculo_id;
    let vnome = veiculo_nome;

    if (!vid && vnome) {
      const v = await pool.query('SELECT id FROM veiculos WHERE modelo = $1', [vnome]);
      if (v.rows.length > 0) vid = v.rows[0].id;
    }

    const mcid = modelo_contrato_id ? parseInt(modelo_contrato_id) : null;

    // Tenta UPDATE primeiro
    let updated = false;
    if (vid) {
      const upd = await pool.query(
        `UPDATE contrato_modelos_categorias SET
          valor_semanal = $1, caucao_inicial = $2, caucao_total = $3,
          parcelas_quantidade = $4, parcelas_valor = $5, prazo_caucao_semanas = $6,
          veiculo_id = $7, veiculo_nome = $8, modelo_contrato_id = $11,
          updated_at = CURRENT_TIMESTAMP
         WHERE veiculo_id = $7 AND categoria = $9 AND garantia = $10`,
        [valor_semanal, caucao_inicial, caucao_total, parcelas_quantidade, parcelas_valor, prazo_caucao_semanas, vid, vnome, categoria, garantia, mcid]
      );
      if (upd.rowCount > 0) updated = true;
    }

    // Se não fez UPDATE, INSERT
    if (!updated) {
      await pool.query(
        `INSERT INTO contrato_modelos_categorias
          (veiculo_id, veiculo_nome, categoria, garantia, valor_semanal, caucao_inicial, caucao_total, parcelas_quantidade, parcelas_valor, prazo_caucao_semanas, modelo_contrato_id, ativo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
         ON CONFLICT (categoria, garantia, veiculo_nome) DO UPDATE SET
          valor_semanal = EXCLUDED.valor_semanal,
          caucao_inicial = EXCLUDED.caucao_inicial,
          caucao_total = EXCLUDED.caucao_total,
          parcelas_quantidade = EXCLUDED.parcelas_quantidade,
          parcelas_valor = EXCLUDED.parcelas_valor,
          prazo_caucao_semanas = EXCLUDED.prazo_caucao_semanas,
          veiculo_id = EXCLUDED.veiculo_id,
          modelo_contrato_id = EXCLUDED.modelo_contrato_id,
          updated_at = CURRENT_TIMESTAMP`,
        [vid, vnome, categoria, garantia, valor_semanal, caucao_inicial, caucao_total, parcelas_quantidade, parcelas_valor, prazo_caucao_semanas, mcid]
      );
    }

    return { success: true };
  } catch (err) {
    console.error('[Precificacao] Erro setPreco:', err.message);
    return { success: false, error: err.message };
  }
}

// =============================================
// ATUALIZAÇÃO EM LOTE
// =============================================

/**
 * Atualiza múltiplos preços de uma vez.
 * Recebe array de objetos com os campos do setPreco.
 */
async function setMatriz(linhas) {
  const resultados = [];
  for (const linha of linhas) {
    const r = await setPreco(linha);
    resultados.push(r);
  }
  return resultados;
}

// =============================================
// POPULAR MATRIZ A PARTIR DE VEÍCULOS EXISTENTES
// =============================================

/**
 * Para cada veículo que tem valor_semanal/valor_caucao mas não tem
 * entradas na matriz, cria 6 linhas (2 categorias × 3 garantias).
 */
async function popularMatriz() {
  try {
    const veiculos = await pool.query(
      `SELECT v.id, v.modelo, v.valor_semanal, v.valor_caucao
       FROM veiculos v
       WHERE v.ativo = true
       AND v.valor_semanal IS NOT NULL
       AND v.valor_semanal > 0
       AND NOT EXISTS (
         SELECT 1 FROM contrato_modelos_categorias cmc
         WHERE cmc.veiculo_id = v.id AND cmc.ativo = true
       )`
    );

    const categorias = ['locacao_padrao', 'locacao_compra'];
    const garantias = ['fiador', 'avalista', 'sem_garantia'];
    let criados = 0;

    for (const v of veiculos.rows) {
      for (const cat of categorias) {
        for (const gar of garantias) {
          // Sem garantia: 10% mais caro
          const multiplicador = gar === 'sem_garantia' ? 1.10 : 1.0;
          const vs = parseFloat(v.valor_semanal) * multiplicador;
          const ct = parseFloat(v.valor_caucao) * (gar === 'fiador' ? 1.0 : gar === 'avalista' ? 2.0 : 3.0);

          await pool.query(
            `INSERT INTO contrato_modelos_categorias
              (veiculo_id, veiculo_nome, categoria, garantia, valor_semanal, caucao_inicial, caucao_total, parcelas_quantidade, parcelas_valor, prazo_caucao_semanas, ativo)
             VALUES ($1, $2, $3, $4, $5, $5, $6, 0, 0, 0, true)
             ON CONFLICT (categoria, garantia, veiculo_nome) DO NOTHING`,
            [v.id, v.modelo, cat, gar, vs.toFixed(2), ct.toFixed(2)]
          );
          criados++;
        }
      }
    }

    console.log(`[Precificacao] Matriz populada: ${criados} registros criados para ${veiculos.rows.length} veículos`);
    return { success: true, criados, veiculos: veiculos.rows.length };
  } catch (err) {
    console.error('[Precificacao] Erro popularMatriz:', err.message);
    return { success: false, error: err.message };
  }
}

// =============================================
// EXPORTS
// =============================================

module.exports = {
  getPreco,
  getMatriz,
  setPreco,
  setMatriz,
  popularMatriz
};
