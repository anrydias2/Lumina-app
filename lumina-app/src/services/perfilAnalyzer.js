const { pool } = require('../models/db');

/**
 * PerfilAnalyzer — Análise de perfil financeiro do lead
 * 
 * Consulta dados públicos (situação RF via API externa), cruza com dados
 * da CNH e comprovante, e gera um score interno + recomendação.
 * 
 * Chamadas控制adas: 1 lead = 1 consulta à API de RF (sem paralelismo)
 */

// =============================================
// CONSULTA RECEITA FEDERAL
// =============================================

/**
 * Consulta situação cadastral do CPF na Receita Federal
 * Usa a API do Portal da Transparência do Governo Federal
 * Docs: https://portaldatransparencia.gov.br/api-de-dados
 */
async function consultarCPFReceitaFederal(cpf) {
  try {
    const cpfLimpo = cpf.replace(/[.\-]/g, '');
    
    // API do Portal da Transparência — consulta CPF
    // Documentação: https://api.portaldatransparencia.gov.br/
    
    // Tentar múltiplas fontes em sequência
    const resultado = await consultarDadosCPF(cpfLimpo);
    return resultado;
  } catch (err) {
    console.error('[PerfilAnalyzer] Erro ao consultar CPF:', err.message);
    return {
      consultado: false,
      situacao: 'desconhecida',
      erro: err.message
    };
  }
}

/**
 * Tenta consultar dados do CPF em múltiplas fontes gratuitas
 * Sequencial para evitar rate limit
 */
async function consultarDadosCPF(cpfLimpo) {
  // Fonte 1: Portal da Transparência (API oficial do governo)
  try {
    const response = await fetch(`https://api.portaldatransparencia.gov.br/api-de-dados/pessoas-fisicas/${cpfLimpo}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Chave-Api-Dados': process.env.PORTAL_TRANSPARENCIA_KEY || ''
      },
      timeout: 10000
    });

    if (response.ok) {
      const data = await response.json();
      return {
        consultado: true,
        fonte: 'Portal da Transparência',
        situacao: data.situacao || 'desconhecida',
        nome: data.nome || null,
        data_nascimento: data.dataNascimento || null,
        raw: data
      };
    }
  } catch (err) {
    console.log('[PerfilAnalyzer] Portal da Transparência indisponível, tentando alternativa...');
  }

  // Fonte 2: API alternativa (cpf-brasil.org)
  try {
    const response = await fetch(`https://api.cpf-brasil.org/v1/${cpfLimpo}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      timeout: 10000
    });

    if (response.ok) {
      const data = await response.json();
      return {
        consultado: true,
        fonte: 'CPF Brasil',
        situacao: data.situacao || data.status || 'desconhecida',
        nome: data.nome || null,
        data_nascimento: data.nascimento || null,
        raw: data
      };
    }
  } catch (err) {
    console.log('[PerfilAnalyzer] CPF Brasil indisponível.');
  }

  // Se nenhuma fonte funcionar
  return {
    consultado: false,
    situacao: 'indisponivel',
    erro: 'Nenhuma fonte de dados disponível no momento',
    nome: null,
    data_nascimento: null
  };
}

// =============================================
// CRUZAMENTO DE DADOS
// =============================================

function cruzarDados(lead, dadosRF) {
  const inconsistencias = [];
  let pontuacaoConsistencia = 100;

  // 1. Verificar se nome da CNH bate com nome salvo (se disponível)
  if (dadosRF.nome && lead.cnh_extraida_nome) {
    const nomeRF = normalizarTexto(dadosRF.nome);
    const nomeCNH = normalizarTexto(lead.cnh_extraida_nome);
    if (!nomeRF.includes(nomeCNH.split(' ')[0]) && !nomeCNH.includes(nomeRF.split(' ')[0])) {
      inconsistencias.push({
        campo: 'nome',
        mensagem: 'Nome da CNH difere do nome na Receita Federal',
        valorCNH: lead.cnh_extraida_nome,
        valorRF: dadosRF.nome
      });
      pontuacaoConsistencia -= 30;
    }
  }

  // 2. Verificar data de nascimento (se disponível nos dois)
  if (dadosRF.data_nascimento && lead.data_nascimento) {
    const nascRF = new Date(dadosRF.data_nascimento).toISOString().split('T')[0];
    const nascCNH = new Date(lead.data_nascimento).toISOString().split('T')[0];
    if (nascRF !== nascCNH) {
      inconsistencias.push({
        campo: 'data_nascimento',
        mensagem: 'Data de nascimento da CNH difere da Receita Federal',
        valorCNH: lead.data_nascimento,
        valorRF: dadosRF.data_nascimento
      });
      pontuacaoConsistencia -= 20;
    }
  }

  // 3. Verificar se CPF está na situação correta
  if (dadosRF.situacao) {
    const situacaoNormalizada = normalizarTexto(dadosRF.situacao);
    if (situacaoNormalizada.includes('cancelada') || situacaoRegular(situacaoNormalizada)) {
      inconsistencias.push({
        campo: 'situacao_cpf',
        mensagem: `CPF com situação irregular: ${dadosRF.situacao}`,
        valorRF: dadosRF.situacao
      });
      pontuacaoConsistencia -= 40;
    }
  }

  return {
    consistente: inconsistencias.length === 0,
    inconsistencias,
    pontuacaoConsistencia: Math.max(0, pontuacaoConsistencia)
  };
}

function situacaoRegular(situacao) {
  return situacao.includes('irregular') || situacao.includes('suspens') || situacao.includes('debito');
}

// =============================================
// CÁLCULO DO SCORE INTERNO
// =============================================

function calcularScore(lead, dadosRF, cruzamento) {
  let score = 0;
  const fatores = [];

  // 1. Situação cadastral (30 pontos)
  if (dadosRF.consultado && dadosRF.situacao) {
    const sit = normalizarTexto(dadosRF.situacao);
    if (sit.includes('regular')) {
      score += 30;
      fatores.push({ fator: 'Situação RF', pontos: 30, status: 'positivo', detalhe: 'CPF Regular' });
    } else if (sit.includes('pendente') || situacaoRegular(sit)) {
      score += 5;
      fatores.push({ fator: 'Situação RF', pontos: 5, status: 'negativo', detalhe: `CPF ${dadosRF.situacao}` });
    } else {
      score += 10;
      fatores.push({ fator: 'Situação RF', pontos: 10, status: 'atencao', detalhe: `${dadosRF.situacao} — verificar` });
    }
  } else {
    score += 15;
    fatores.push({ fator: 'Situação RF', pontos: 15, status: 'atencao', detalhe: 'Não foi possível consultar' });
  }

  // 2. Consistência dos dados (20 pontos)
  score += Math.round((cruzamento.pontuacaoConsistencia / 100) * 20);
  fatores.push({
    fator: 'Consistência dos dados',
    pontos: Math.round((cruzamento.pontuacaoConsistencia / 100) * 20),
    status: cruzamento.consistente ? 'positivo' : (cruzamento.inconsistencias.length > 1 ? 'negativo' : 'atencao'),
    detalhe: cruzamento.consistente ? 'Todos os dados batem' : `${cruzamento.inconsistencias.length} inconsistência(s) encontrada(s)`
  });

  // 3. Idade/Perfil etário (15 pontos)
  if (lead.data_nascimento) {
    const idade = calcularIdade(lead.data_nascimento);
    if (idade >= 25 && idade <= 55) {
      score += 15;
      fatores.push({ fator: 'Faixa etária', pontos: 15, status: 'positivo', detalhe: `${idade} anos — faixa ideal` });
    } else if (idade >= 18 && idade < 25) {
      score += 8;
      fatores.push({ fator: 'Faixa etária', pontos: 8, status: 'atencao', detalhe: `${idade} anos — jovem, considerar caução maior` });
    } else if (idade > 55 && idade <= 65) {
      score += 10;
      fatores.push({ fator: 'Faixa etária', pontos: 10, status: 'atencao', detalhe: `${idade} anos — atenção` });
    } else {
      score += 3;
      fatores.push({ fator: 'Faixa etária', pontos: 3, status: 'negativo', detalhe: `${idade} anos — fora da faixa ideal` });
    }
  } else {
    score += 5;
    fatores.push({ fator: 'Faixa etária', pontos: 5, status: 'atencao', detalhe: 'Data de nascimento não disponível' });
  }

  // 4. Estado civil (10 pontos)
  if (lead.estado_civil === 'casado' || lead.estado_civil === 'uniao_estavel') {
    score += 10;
    fatores.push({ fator: 'Estado civil', pontos: 10, status: 'positivo', detalhe: 'Casado/União estável — maior estabilidade' });
  } else if (lead.estado_civil === 'divorciado') {
    score += 6;
    fatores.push({ fator: 'Estado civil', pontos: 6, status: 'atencao', detalhe: 'Divorciado(a)' });
  } else {
    score += 5;
    fatores.push({ fator: 'Estado civil', pontos: 5, status: 'neutro', detalhe: 'Solteiro(a)' });
  }

  // 5. Documentação completa (15 pontos)
  let docsCompletos = 0;
  if (lead.cnh_pdf_url) docsCompletos++;
  if (lead.cnh_extraida_nome && lead.cnh_extraida_cpf) docsCompletos++;
  if (lead.comprovante_residencia_url) docsCompletos++;
  if (lead.endereco_completo) docsCompletos++;
  if (lead.certidao_casamento_url || lead.estado_civil !== 'casado') docsCompletos++;

  const pontuacaoDocs = Math.min(15, Math.round((docsCompletos / 5) * 15));
  score += pontuacaoDocs;
  fatores.push({
    fator: 'Documentação',
    pontos: pontuacaoDocs,
    status: docsCompletos >= 4 ? 'positivo' : (docsCompletos >= 2 ? 'atencao' : 'negativo'),
    detalhe: `${docsCompletos}/5 documentos/dados preenchidos`
  });

  // 6. Validade CNH (10 pontos)
  if (lead.cnh_extraida_validade) {
    const validade = new Date(lead.cnh_extraida_validade);
    const hoje = new Date();
    const diffMeses = (validade - hoje) / (1000 * 60 * 60 * 24 * 30);
    if (diffMeses > 12) {
      score += 10;
      fatores.push({ fator: 'Validade CNH', pontos: 10, status: 'positivo', detalhe: `Vence em ${Math.round(diffMeses)} meses` });
    } else if (diffMeses > 3) {
      score += 5;
      fatores.push({ fator: 'Validade CNH', pontos: 5, status: 'atencao', detalhe: `Vence em ${Math.round(diffMeses)} meses — atenção` });
    } else {
      score += 0;
      fatores.push({ fator: 'Validade CNH', pontos: 0, status: 'negativo', detalhe: `Vence em ${Math.round(diffMeses)} meses — renovar!` });
    }
  } else {
    score += 3;
    fatores.push({ fator: 'Validade CNH', pontos: 3, status: 'atencao', detalhe: 'Validade não extraída da CNH' });
  }

  return { score: Math.min(100, score), fatores };
}

// =============================================
// GERAÇÃO DA RECOMENDAÇÃO
// =============================================

function gerarRecomendacao(score, cruzamento, lead) {
  if (score >= 70) {
    if (cruzamento.consistente) {
      return {
        recomendacao: 'APROVAR',
        descricao: 'Perfil consistente com bons indicadores. Aprovação recomendada.',
        cor: 'success',
        emoji: '🟢'
      };
    } else {
      return {
        recomendacao: 'APROVAR_COM_ATENCAO',
        descricao: 'Score alto mas com inconsistências nos dados. Verificar antes de aprovar.',
        cor: 'warning',
        emoji: '🟡'
      };
    }
  } else if (score >= 40) {
    return {
      recomendacao: 'ANALISE_MANUAL',
      descricao: 'Perfil intermediário. Recomenda-se análise manual detalhada antes de decidir.',
      cor: 'warning',
      emoji: '🟡'
    };
  } else {
    return {
      recomendacao: 'REPROVAR',
      descricao: 'Perfil com indicadores de risco. Reprovação recomendada.',
      cor: 'danger',
      emoji: '🔴'
    };
  }
}

// =============================================
// FUNÇÃO PRINCIPAL
// =============================================

async function analisarPerfil(lead) {
  console.log(`[PerfilAnalyzer] Analisando lead #${lead.id} — ${lead.nome}`);

  // 1. Consultar dados públicos do CPF (sequencial, sem paralelismo)
  let dadosRF = { consultado: false, situacao: 'nao_consultado', erro: 'CPF não disponível no lead' };
  
  if (lead.cnh_extraida_cpf) {
    dadosRF = await consultarCPFReceitaFederal(lead.cnh_extraida_cpf);
  } else {
    console.log('[PerfilAnalyzer] Lead sem CPF extraído — pulando consulta RF');
  }

  // 2. Cruzar dados
  const cruzamento = cruzarDados(lead, dadosRF);

  // 3. Calcular score
  const { score, fatores } = calcularScore(lead, dadosRF, cruzamento);

  // 4. Gerar recomendação
  const recomendacao = gerarRecomendacao(score, cruzamento, lead);

  // 5. Montar resultado completo
  const resultado = {
    lead_id: lead.id,
    analisado_em: new Date().toISOString(),
    dados_receita_federal: {
      consultado: dadosRF.consultado,
      situacao: dadosRF.situacao,
      nome_rf: dadosRF.nome || null,
      fonte: dadosRF.fonte || null,
      erro: dadosRF.erro || null
    },
    cruzamento: {
      consistente: cruzamento.consistente,
      inconsistencias: cruzamento.inconsistencias
    },
    score: {
      total: score,
      fatores
    },
    recomendacao
  };

  console.log(`[PerfilAnalyzer] Lead #${lead.id} — Score: ${score}/100 — ${recomendacao.recomendacao}`);

  return resultado;
}

// =============================================
// SALVAR RESULTADO NO BANCO
// =============================================

async function salvarAnaliseLead(leadId, resultado) {
  try {
    await pool.query(`
      UPDATE leads 
      SET perfil_analisado = true,
          perfil_resultado = $1,
          perfil_score = $2,
          perfil_recomendacao = $3,
          perfil_analisado_em = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
    `, [
      JSON.stringify(resultado),
      resultado.score.total,
      resultado.recomendacao.recomendacao,
      leadId
    ]);
    console.log(`[PerfilAnalyzer] Análise salva no lead #${leadId}`);
    return true;
  } catch (err) {
    console.error('[PerfilAnalyzer] Erro ao salvar análise:', err.message);
    return false;
  }
}

// =============================================
// BUSCAR LEAD E ANALISAR (função de entrada)
// =============================================

async function analisarLeadPorId(leadId) {
  try {
    const leadResult = await pool.query(
      'SELECT l.*, v.modelo as veiculo_modelo, v.placa as veiculo_placa FROM leads l LEFT JOIN veiculos v ON l.veiculo_id = v.id WHERE l.id = $1',
      [leadId]
    );

    if (leadResult.rows.length === 0) {
      return { success: false, error: 'Lead não encontrado' };
    }

    const lead = leadResult.rows[0];

    // Verificar se já foi analisado
    if (lead.perfil_analisado) {
      let resultado = lead.perfil_resultado;
      if (typeof resultado === 'string') {
        try { resultado = JSON.parse(resultado); } catch(e) {}
      }
      return {
        success: true,
        mensagem: 'Lead já foi analisado anteriormente',
        resultado: resultado,
        ja_analisado: true
      };
    }

    // Rodar análise
    const resultado = await analisarPerfil(lead);

    // Salvar no banco
    await salvarAnaliseLead(leadId, resultado);

    // Registrar na memória operacional
    try {
      const { registrarMemoria } = require('./copiloto');
      await registrarMemoria({
        tipo: 'analise_lead',
        titulo: `Análise de Perfil: ${lead.nome}`,
        descricao: `Score: ${resultado.score.total}/100 — ${resultado.recomendacao.recomendacao} — ${resultado.recomendacao.descricao}`,
        dados: { lead_id: leadId, score: resultado.score.total, recomendacao: resultado.recomendacao.recomendacao },
        prioridade: resultado.score.total >= 70 ? 'baixa' : (resultado.score.total >= 40 ? 'media' : 'alta'),
        origem: 'copiloto'
      });
    } catch (e) {
      // Não crítico se falhar o registro de memória
    }

    return { success: true, resultado };
  } catch (err) {
    console.error('[PerfilAnalyzer] Erro ao analisar lead:', err);
    return { success: false, error: 'Erro ao analisar lead: ' + err.message };
  }
}

// =============================================
// AUXILIARES
// =============================================

function normalizarTexto(texto) {
  if (!texto) return '';
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function calcularIdade(dataNascimento) {
  if (!dataNascimento) return null;
  const nasc = new Date(dataNascimento);
  const hoje = new Date();
  let idade = hoje.getFullYear() - nasc.getFullYear();
  const mes = hoje.getMonth() - nasc.getMonth();
  if (mes < 0 || (mes === 0 && hoje.getDate() < nasc.getDate())) {
    idade--;
  }
  return idade;
}

module.exports = {
  analisarPerfil,
  analisarLeadPorId,
  salvarAnaliseLead,
  consultarCPFReceitaFederal,
  cruzarDados,
  calcularScore,
  gerarRecomendacao
};
