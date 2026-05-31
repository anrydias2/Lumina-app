#!/bin/bash
# Auto-restart script for Lumina App with health check
while true; do
  echo "[$(date)] Starting Lumina App..."
  cd /data/.openclaw/workspace/lumina-app-deploy
  node src/server.js >> /tmp/lumina.log 2>&1 &
  NODE_PID=$!
  
  # Wait for app to start
  for i in $(seq 1 10); do
    sleep 1
    if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ | grep -q "200"; then
      echo "[$(date)] Lumina App started successfully (PID: $NODE_PID)"
      break
    fi
  done
  
  # Wait for process to exit
  wait $NODE_PID
  EXIT_CODE=$?
  echo "[$(date)] Lumina App exited with code $EXIT_CODE. Restarting in 2s..."
  sleep 2
done
