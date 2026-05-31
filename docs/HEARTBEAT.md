# HEARTBEAT.md

## Monitoramento do Webhook WhatsApp

Verificar se o webhook na porta 3001 está rodando. Se não estiver, reiniciar:
- Comando: `cd /data/openclaw-webhook && nohup node index.js > webhook.log 2>&1 &`
- Verificação: `curl -s http://127.0.0.1:3001/message -H "Content-Type: application/json" -H "x-webhook-secret: lumina2026" -d '{"numero": "5521988804459", "mensagem": "🟢 Webhook OK - teste heartbeat"}'`
