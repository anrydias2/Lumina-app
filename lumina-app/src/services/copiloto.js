const { pool } = require('../models/db');

// ===================== MEMORIA OPERACIONAL =====================

async function registrarMemoria({ tipo, titulo, descricao, dados = {}, prioridade = 'media', origem = 'sistema' }) {
  try {
    const result = await pool.query(
      'INSERT INTO memoria_operacional (tipo, titulo, descricao, dados, prioridade, origem) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [tipo, titulo, descricao, JSON.stringify(dados), prioridade, origem]
    );
    console.log('[Copiloto] Memoria registrada #' + result.rows[0].id + ': ' + titulo);
    return result.rows[0].id;
  } catch (err) {
    console.error('[Copiloto] Erro ao registrar memoria:', err.message);
    return null;
  }
}

async function buscarMemoria({ tipo, status = 'ativa', limite = 50 }) {
  try {
    let query = 'SELECT * FROM memoria_operacional WHERE status = $1';
    const params = [status];
    if (tipo) { query += ' AND tipo = $2'; params.push(tipo); }
    query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1);
    params.push(limite);
    const result = await pool.query(query, params);
    return result.rows;
  } catch (err) {
    console.error('[Copiloto] Erro ao buscar memoria:', err.message);
    return [];
  }
}

// ===================== SUGESTOES DO COPILOTO =====================

async function criarSugestao({ tipo, titulo, descricao, acao_sugerida, dados = {} }) {
  try {
    // Verificar se ja existe sugestao similar nao lida
    const existing = await pool.query('SELECT id FROM copiloto_sugestoes WHERE titulo = $1 AND lida = false AND created_at > NOW() - INTERVAL \'1 hour\'', [titulo]);
    if (existing.rows.length > 0) return null;

    const result = await pool.query(
      'INSERT INTO copiloto_sugestoes (tipo, titulo, descricao, acao_sugerida, dados) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [tipo, titulo, descricao, acao_sugerida, JSON.stringify(dados)]
    );
    console.log('[Copiloto] Sugestao criada #' + result.rows[0].id + ': ' + titulo);
    return result.rows[0].id;
  } catch (err) {
    console.error('[Copiloto] Erro ao criar sugestao:', err.message);
    return null;
  }
}

async function buscarSugestoes({ lida = false, limite = 20 }) {
  try {
    const result = await pool.query('SELECT * FROM copiloto_sugestoes WHERE lida = $1 ORDER BY created_at DESC LIMIT $2', [lida, limite]);
    return result.rows;
  } catch (err) {
    console.error('[Copiloto] Erro ao buscar sugestoes:', err.message);
    return [];
  }
}

async function marcarSugestaoLida(id) {
  try {
    await pool.query('UPDATE copiloto_sugestoes SET lida = true WHERE id = $1', [id]);
  } catch (err) { console.error('[Copiloto] Erro:', err.message); }
}

async function aplicarSugestao(id) {
  try {
    await pool.query('UPDATE copiloto_sugestoes SET aplicada = true, lida = true WHERE id = $1', [id]);
  } catch (err) { console.error('[Copiloto] Erro:', err.message); }
}

// ===================== ANALISE E MONITORAMENTO =====================

async function analisarOperacao() {
  try {
    const sugestoes = [];

    // 1. Verificar inadimplencia critica (> 7 dias)
    const inadimplenciaCritica = await pool.query("SELECT u.nome, u.cpf, SUM(p.valor - p.valor_pago) as total, MIN(p.data_vencimento) as primeiro_vencimento FROM pagamentos p JOIN locacoes l ON p.locacao_id = l.id JOIN users u ON l.cliente_id = u.id WHERE p.status IN ('pendente', 'atrasado') AND p.data_vencimento < CURRENT_DATE - INTERVAL '7 days' GROUP BY u.nome, u.cpf HAVING SUM(p.valor - p.valor_pago) > 0");
    if (inadimplenciaCritica.rows.length > 0) {
      const total = inadimplenciaCritica.rows.reduce((acc, r) => acc + parseFloat(r.total), 0);
      sugestoes.push({
        tipo: 'alerta',
        titulo: 'Inadimplencia critica detectada',
        descricao: inadimplenciaCritica.rows.length + ' cliente(s) com pagamento atrasado ha mais de 7 dias. Total: R$ ' + total.toLocaleString('pt-BR', {minimumFractionDigits: 2}),
        acao_sugerida: 'Considerar bloqueio dos veiculos ou contato direto com os clientes.',
        dados: { clientes: inadimplenciaCritica.rows }
      });
    }

    // 2. Verificar CNHs proximas do vencimento (< 30 dias)
    const cnhProxima = await pool.query("SELECT u.nome, u.cnh_validade, v.modelo, v.placa FROM users u LEFT JOIN veiculos v ON v.motorista_atual_id = u.id WHERE u.role = 'cliente' AND u.ativo = true AND u.cnh_validade IS NOT NULL AND u.cnh_validade <= CURRENT_DATE + INTERVAL '30 days' AND u.cnh_validade >= CURRENT_DATE ORDER BY u.cnh_validade ASC");
    if (cnhProxima.rows.length > 0) {
      sugestoes.push({
        tipo: 'alerta',
        titulo: 'CNH proxima do vencimento',
        descricao: cnhProxima.rows.length + ' cliente(s) com CNH vencendo em ate 30 dias.',
        acao_sugerida: 'Notificar os clientes sobre a necessidade de renovacao.',
        dados: { clientes: cnhProxima.rows }
      });
    }

    // 3. Verificar seguros proximos do vencimento (< 30 dias)
    const seguroProximo = await pool.query("SELECT s.seguradora, s.apolice, s.data_fim, v.modelo, v.placa FROM seguros s JOIN veiculos v ON s.veiculo_id = v.id WHERE s.status = 'ativo' AND s.data_fim <= CURRENT_DATE + INTERVAL '30 days' AND s.data_fim >= CURRENT_DATE ORDER BY s.data_fim ASC");
    if (seguroProximo.rows.length > 0) {
      sugestoes.push({
        tipo: 'alerta',
        titulo: 'Seguro proximo do vencimento',
        descricao: seguroProximo.rows.length + ' seguro(s) venceu/vera em ate 30 dias.',
        acao_sugerida: 'Renovar as apolices antes do vencimento.',
        dados: { seguros: seguroProximo.rows }
      });
    }

    // 4. Verificar manutencoes proximas (< 500 km)
    const manutencaoProxima = await pool.query("SELECT mp.tipo, mp.km_proxima, v.modelo, v.placa, v.km_rodado, (mp.km_proxima - v.km_rodado) as km_restante FROM manutencao_planos mp JOIN veiculos v ON mp.veiculo_id = v.id WHERE mp.status = 'ativo' AND (mp.km_proxima - v.km_rodado) <= 500 ORDER BY km_restante ASC");
    if (manutencaoProxima.rows.length > 0) {
      sugestoes.push({
        tipo: 'sugestao',
        titulo: 'Manutencao proxima',
        descricao: manutencaoProxima.rows.length + ' veiculo(s) proximos da manutencao programada.',
        acao_sugerida: 'Agendar manutencao preventiva.',
        dados: { manutencoes: manutencaoProxima.rows }
      });
    }

    // 5. Verificar taxa de ocupacao
    const ocupacao = await pool.query("SELECT COUNT(*) FILTER (WHERE estado = 'locado') as locados, COUNT(*) as total FROM veiculos WHERE ativo = true");
    const taxaOcupacao = ocupacao.rows[0].total > 0 ? Math.round((ocupacao.rows[0].locados / ocupacao.rows[0].total) * 100) : 0;
    if (taxaOcupacao < 50) {
      sugestoes.push({
        tipo: 'sugestao',
        titulo: 'Taxa de ocupacao baixa',
        descricao: 'A taxa de ocupacao da frota esta em ' + taxaOcupacao + '%. Considere campanhas de marketing ou revisao de precos.',
        acao_sugerida: 'Analisar precos e disponibilidade da frota.',
        dados: { taxa: taxaOcupacao, locados: ocupacao.rows[0].locados, total: ocupacao.rows[0].total }
      });
    }

    // 6. Verificar chamados em aberto ha mais de 48h
    const chamadosAbertos = await pool.query("SELECT c.id, c.assunto, c.created_at, u.nome as cliente_nome FROM chamados c LEFT JOIN users u ON c.cliente_id = u.id WHERE c.status = 'aberto' AND c.created_at < NOW() - INTERVAL '48 hours' ORDER BY c.created_at ASC");
    if (chamadosAbertos.rows.length > 0) {
      sugestoes.push({
        tipo: 'alerta',
        titulo: 'Chamados sem resposta',
        descricao: chamadosAbertos.rows.length + ' chamado(s) aberto(s) ha mais de 48 horas.',
        acao_sugerida: 'Priorizar a resposta desses chamados.',
        dados: { chamados: chamadosAbertos.rows }
      });
    }

    // Registrar sugestoes
    for (const s of sugestoes) {
      await criarSugestao(s);
    }

    return sugestoes;
  } catch (err) {
    console.error('[Copiloto] Erro na analise:', err.message);
    return [];
  }
}

// ===================== ESTATISTICAS DO COPILOTO =====================

async function getEstatisticas() {
  try {
    const sugestoesNaoLidas = await pool.query('SELECT COUNT(*) FROM copiloto_sugestoes WHERE lida = false');
    const memoriaAtiva = await pool.query('SELECT COUNT(*) FROM memoria_operacional WHERE status = \'ativa\'');
    const alertas = await pool.query('SELECT COUNT(*) FROM copiloto_sugestoes WHERE tipo = \'alerta\' AND lida = false');
    const sugestoes = await pool.query('SELECT COUNT(*) FROM copiloto_sugestoes WHERE tipo = \'sugestao\' AND lida = false');

    return {
      sugestoes_nao_lidas: parseInt(sugestoesNaoLidas.rows[0].count),
      memoria_ativa: parseInt(memoriaAtiva.rows[0].count),
      alertas: parseInt(alertas.rows[0].count),
      sugestoes: parseInt(sugestoes.rows[0].count)
    };
  } catch (err) {
    console.error('[Copiloto] Erro ao buscar estatisticas:', err.message);
    return { sugestoes_nao_lidas: 0, memoria_ativa: 0, alertas: 0, sugestoes: 0 };
  }
}

module.exports = {
  registrarMemoria, buscarMemoria,
  criarSugestao, buscarSugestoes, marcarSugestaoLida, aplicarSugestao,
  analisarOperacao, getEstatisticas
};