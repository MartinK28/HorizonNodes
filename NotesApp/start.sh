#!/bin/bash
# Notizen App - Startskript
# Startet die App im Entwicklungsmodus (Vite + Electron)

NODE_BIN="/home/martin/.local/share/zed/node/node-v22.5.1-linux-x64/bin"
PROJ="$(cd "$(dirname "$0")" && pwd)"
export PATH="$NODE_BIN:$PROJ/node_modules/.bin:$PATH"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Notizen App"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Starte Vite + Electron..."
echo "(Beenden mit Ctrl+C)"
echo ""

cd "$PROJ"
concurrently -k -n "VITE,ELEC" -c "cyan.bold,yellow.bold" \
  "vite" \
  "wait-on tcp:5173 && electron ."
