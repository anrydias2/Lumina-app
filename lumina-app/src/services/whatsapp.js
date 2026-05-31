// src/services/whatsapp.js
const WEBHOOK_URL = process.env.WHATSAPP_WEBHOOK_URL || 'http://127.0.0.1:3001/message';
const WEBHOOK_SECRET = process.env.WHATSAPP_WEBHOOK_SECRET || '';

async function enviarWhatsApp(numero, mensagem) {
  const res = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': WEBHOOK_SECRET,
    },
    body: JSON.stringify({ numero, mensagem }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Webhook falhou [${res.status}]: ${err}`);
  }

  return res.json();
}

module.exports = { enviarWhatsApp };
