#!/bin/bash
cd /data/.openclaw/workspace/lumina-app-deploy/

# Parar o webhook antigo
pkill -f "node /data/openclaw-webhook/index.js" 2>/dev/null
sleep 1

# Parar o app antigo
OLD_PID=$(pgrep -f "node src/server.js" | head -1)
if [ -n "$OLD_PID" ]; then
  echo "Parando PID $OLD_PID..."
  kill $OLD_PID 2>/dev/null
  sleep 3
fi

# Garantir que parou
pkill -f "node src/server.js" 2>/dev/null
sleep 2

# Iniciar novo
echo "Iniciando novo processo..."
nohup node src/server.js > /tmp/lumina.log 2>&1 &
echo "Novo PID: $!"

# Aguardar iniciar
sleep 4

# Iniciar webhook
nohup env WEBHOOK_SECRET=lumina2026 node /data/openclaw-webhook/index.js > /data/openclaw-webhook/webhook.log 2>&1 &
echo "Webhook PID: $!"
sleep 1

# Verificar
NEW_PID=$(pgrep -f "node src/server.js" | head -1)
echo "Lumina PID: $NEW_PID"
curl -s -o /dev/null -w "Lumina HTTP: %{http_code}" http://localhost:3000/
echo ""
curl -s -o /dev/null -w "Webhook HTTP: %{http_code}" http://localhost:3001/message -X POST -H "Content-Type: application/json" -H "x-webhook-secret: lumina2026" -d '{"numero":"5521990135212","mensagem":"teste"}' > /dev/null 2>&1
echo ""
cat /tmp/lumina.log
