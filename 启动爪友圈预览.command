#!/bin/zsh
cd "$(dirname "$0")"
PORT=8098
if lsof -iTCP:${PORT} -sTCP:LISTEN >/dev/null 2>&1; then
  open "http://127.0.0.1:${PORT}"
else
  (sleep 0.8 && open "http://127.0.0.1:${PORT}") &
  ./start.sh ${PORT}
fi
