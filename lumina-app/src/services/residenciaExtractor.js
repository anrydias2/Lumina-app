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

const RESIDENCIA_PROMPT = `Analise este documento de comprovante de residência brasileiro (conta de luz, água, telefone, gás, internet, etc.) e extraia TODAS as informações de endereço possíveis. Retorne APENAS um JSON válido no formato:

{
  "endereco_completo": "Endereço completo formatado em uma linha (rua, número, complemento, bairro, cidade, estado, CEP)",
  "logradouro": "Nome da rua/avenida/travessa",
  "numero": "Número do imóvel",
  "complemento": "Complemento (apto, casa, bloco, etc.) ou null se não houver",
  "bairro": "Bairro",
  "cidade": "Cidade",
  "estado": "Sigla do estado (2 letras maiúsculas, ex: RJ, SP, MG, BA)",
  "cep": "CEP no formato 00000-000",
  "nome_titular": "Nome do titular da conta (se disponível)",
  "tipo_documento": "Tipo do documento (conta de luz, conta de água, conta de telefone, fatura de internet, etc.)",
  "data_emissao": "Data de emissão do documento (DD/MM/AAAA) ou null",
  "data_vencimento": "Data de vencimento (DD/MM/AAAA) ou null"
}

Regras:
- Se um campo não for encontrado, use null
- Para o CEP, use o formato 00000-000
- Para o estado, use apenas a sigla (2 letras maiúsculas)
- Para datas, use DD/MM/AAAA
- Retorne APENAS o JSON, sem texto adicional
- Se o documento não for um comprovante de residência, retorne {"erro": "Documento não identificado como comprovante de residência"}`;

async function extrairComGemini(pdfBuffer, mimeType) {
  for (const modelName of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[Residência] Gemini ${modelName} tentativa ${attempt}...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await Promise.race([
          model.generateContent([
            RESIDENCIA_PROMPT,
            { inlineData: { mimeType: mimeType, data: pdfBuffer.toString('base64') } }
          ]),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), API_TIMEOUT_MS))
        ]);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('JSON não encontrado na resposta');
        const dados = JSON.parse(jsonMatch[0]);
        console.log(`[Residência] ✅ Sucesso com Gemini ${modelName}`);
        return { success: true, dados };
      } catch (err) {
        console.error(`[Residência] Gemini ${modelName} erro: ${err.message.substring(0, 150)}`);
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

async function extrairComOpenRouter(pdfBuffer, mimeType) {
  if (!OPENROUTER_KEY) return null;

  const base64 = pdfBuffer.toString('base64');
  const dataUrl = mimeType === 'application/pdf'
    ? `data:application/pdf;base64,${base64}`
    : `data:${mimeType};base64,${base64}`;

  for (const modelName of OPENROUTER_MODELS) {
    try {
      console.log(`[Residência] OpenRouter ${modelName}...`);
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
                { type: 'text', text: RESIDENCIA_PROMPT },
                { type: 'image_url', image_url: { url: dataUrl } }
              ]
            }
          ]
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text();
        console.error(`[Residência] OpenRouter ${modelName} erro HTTP ${response.status}: ${errText.substring(0, 150)}`);
        continue;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error(`[Residência] OpenRouter ${modelName}: JSON não encontrado`);
        continue;
      }
      const dados = JSON.parse(jsonMatch[0]);
      console.log(`[Residência] ✅ Sucesso com OpenRouter ${modelName}`);
      return { success: true, dados };
    } catch (err) {
      console.error(`[Residência] OpenRouter ${modelName} erro: ${err.message}`);
    }
  }
  return null;
}

async function extrairDadosResidencia(pdfBuffer, mimeType) {
  const resultadoGemini = await extrairComGemini(pdfBuffer, mimeType);
  if (resultadoGemini) return resultadoGemini;

  console.log('[Residência] Gemini indisponível, tentando OpenRouter...');
  const resultadoOR = await extrairComOpenRouter(pdfBuffer, mimeType);
  if (resultadoOR) return resultadoOR;

  return { success: false, error: 'Serviço de IA indisponível no momento. Preencha os campos manualmente.' };
}

module.exports = { extrairDadosResidencia };
