const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';
const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 2000;
const API_TIMEOUT_MS = 8000;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-2.5-flash'];

const OPENROUTER_MODELS = [
  'google/gemini-2.0-flash-001',
  'google/gemini-2.5-flash',
  'openrouter/auto'
];

const CNH_PROMPT = `Analise este documento CNH-e (Carteira Nacional de Habilitacao eletronica) e extraia os seguintes dados em formato JSON:

{
  "nome": "nome completo do condutor",
  "cpf": "CPF do condutor",
  "rg": "RG do condutor",
  "orgao_expedidor": "orgao expedidor do RG",
  "uf_rg": "UF do orgao expedidor do RG",
  "data_nascimento": "data de nascimento (formato YYYY-MM-DD)",
  "nome_mae": "nome da mae",
  "nome_pai": "nome do pai (se disponivel)",
  "numero_registro": "numero de registro da CNH",
  "numero_cnh": "numero da CNH (11 digitos)",
  "categoria": "categoria da CNH (A, B, AB, C, D, E, etc)",
  "validade": "data de validade da CNH (formato YYYY-MM-DD)",
  "data_emissao": "data de emissao (formato YYYY-MM-DD)",
  "primeira_habilitacao": "data da primeira habilitacao (formato YYYY-MM-DD)",
  "local_expedicao": "local de expedicao",
  "observacoes": "observacoes ou restricoes"
}

Retorne APENAS o JSON. Se algum campo nao for encontrado, use null.`;

async function extrairComGemini(pdfBuffer) {
  for (const modelName of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[CNH] Gemini ${modelName} tentativa ${attempt}...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await Promise.race([
          model.generateContent([
            CNH_PROMPT,
            { inlineData: { mimeType: 'application/pdf', data: pdfBuffer.toString('base64') } }
          ]),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), API_TIMEOUT_MS))
        ]);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('JSON não encontrado na resposta');
        const dados = JSON.parse(jsonMatch[0]);
        console.log(`[CNH] ✅ Sucesso com Gemini ${modelName}`);
        return { success: true, dados };
      } catch (err) {
        console.error(`[CNH] Gemini ${modelName} erro: ${err.message.substring(0, 150)}`);
        if (err.message.includes('429') || err.message.includes('quota') || err.message.includes('Too Many') || err.message.includes('Timeout')) {
          if (attempt < MAX_RETRIES) await sleep(RETRY_DELAY_MS);
        } else {
          break;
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
      console.log(`[CNH] OpenRouter ${modelName}...`);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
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
                { type: 'text', text: CNH_PROMPT },
                { type: 'image_url', image_url: { url: `data:application/pdf;base64,${base64}` } }
              ]
            }
          ]
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text();
        console.error(`[CNH] OpenRouter ${modelName} erro HTTP ${response.status}: ${errText.substring(0, 150)}`);
        continue;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error(`[CNH] OpenRouter ${modelName}: JSON não encontrado`);
        continue;
      }
      const dados = JSON.parse(jsonMatch[0]);
      console.log(`[CNH] ✅ Sucesso com OpenRouter ${modelName}`);
      return { success: true, dados };
    } catch (err) {
      console.error(`[CNH] OpenRouter ${modelName} erro: ${err.message}`);
    }
  }
  return null;
}

async function extrairDadosCNH(pdfBuffer) {
  const resultadoGemini = await extrairComGemini(pdfBuffer);
  if (resultadoGemini) return resultadoGemini;

  console.log('[CNH] Gemini indisponível, tentando OpenRouter...');
  const resultadoOR = await extrairComOpenRouter(pdfBuffer);
  if (resultadoOR) return resultadoOR;

  return { success: false, error: 'Serviço de IA indisponível no momento. Preencha os campos manualmente.' };
}

module.exports = { extrairDadosCNH };
