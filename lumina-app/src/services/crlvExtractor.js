const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 30000;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Modelos Gemini direto (gratuitos, mas com quota limitada)
const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-2.5-flash'];

// Modelos OpenRouter como fallback (visão)
const OPENROUTER_MODELS = [
  'google/gemini-2.0-flash-001',
  'google/gemini-2.5-flash-preview',
  'anthropic/claude-3.5-sonnet'
];

const CRLV_PROMPT = `Analise este documento CRLV (Certificado de Registro e Licenciamento de Veiculo) e extraia os seguintes dados em formato JSON:

{
  "placa": "placa do veiculo",
  "chassi": "numero do chassi",
  "renavam": "numero do RENAVAM",
  "marca": "marca/fabricante",
  "modelo": "modelo do veiculo",
  "ano_fabricacao": "ano de fabricacao",
  "ano_modelo": "ano do modelo",
  "cor": "cor predominante",
  "combustivel": "tipo de combustivel",
  "categoria": "categoria do veiculo",
  "especie": "especie/tipo",
  "capacidade_passageiros": "capacidade de passageiros",
  "municipio": "municipio de registro",
  "uf": "UF de registro",
  "cpf_cnpj_proprietario": "CPF ou CNPJ do proprietario",
  "nome_proprietario": "nome do proprietario",
  "data_licenciamento": "data do ultimo licenciamento",
  "situacao": "situacao do veiculo"
}

Retorne APENAS o JSON. Se algum campo nao for encontrado, use null.`;

async function extrairComGemini(pdfBuffer) {
  for (const modelName of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[CRLV] Gemini ${modelName} tentativa ${attempt}...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent([
          CRLV_PROMPT,
          { inlineData: { mimeType: 'application/pdf', data: pdfBuffer.toString('base64') } }
        ]);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('JSON não encontrado na resposta');
        const dados = JSON.parse(jsonMatch[0]);
        console.log(`[CRLV] ✅ Sucesso com Gemini ${modelName}`);
        return { success: true, dados };
      } catch (err) {
        console.error(`[CRLV] Gemini ${modelName} erro: ${err.message.substring(0, 150)}`);
        if (err.message.includes('429') || err.message.includes('quota') || err.message.includes('Too Many')) {
          if (attempt < MAX_RETRIES) await sleep(RETRY_DELAY_MS);
        } else {
          break; // Erro não é de quota, próximo modelo
        }
      }
    }
  }
  return null;
}

async function extrairComOpenRouter(pdfBuffer) {
  if (!OPENROUTER_KEY) return null;

  const base64 = pdfBuffer.toString('base64');

  for (const modelName of OPENROUTER_MODELS) {
    try {
      console.log(`[CRLV] OpenRouter ${modelName}...`);
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENROUTER_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://lumina.com.br',
          'X-Title': 'Lumina Mobilidade'
        },
        body: JSON.stringify({
          model: modelName,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: CRLV_PROMPT },
                { type: 'image_url', image_url: { url: `data:application/pdf;base64,${base64}` } }
              ]
            }
          ]
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error(`[CRLV] OpenRouter ${modelName} erro HTTP ${response.status}: ${errText.substring(0, 150)}`);
        continue;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error(`[CRLV] OpenRouter ${modelName}: JSON não encontrado`);
        continue;
      }
      const dados = JSON.parse(jsonMatch[0]);
      console.log(`[CRLV] ✅ Sucesso com OpenRouter ${modelName}`);
      return { success: true, dados };
    } catch (err) {
      console.error(`[CRLV] OpenRouter ${modelName} erro: ${err.message}`);
    }
  }
  return null;
}

async function extrairDadosCRLV(pdfBuffer) {
  // 1. Tentar Gemini direto
  const resultadoGemini = await extrairComGemini(pdfBuffer);
  if (resultadoGemini) return resultadoGemini;

  // 2. Fallback: OpenRouter
  console.log('[CRLV] Gemini indisponível, tentando OpenRouter...');
  const resultadoOR = await extrairComOpenRouter(pdfBuffer);
  if (resultadoOR) return resultadoOR;

  // 3. Falha total
  return { success: false, error: 'Serviço de IA indisponível no momento. Preencha os campos manualmente.' };
}

module.exports = { extrairDadosCRLV };
