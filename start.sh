#!/bin/zsh
set -e

cd "$(dirname "$0")"
PORT="${1:-8098}"

echo "🐾 正在启动爪友圈全栈服务 (REST API + SQLite WAL 持久化)..."
/usr/local/bin/python3 app.py "${PORT}" 2>/dev/null || python3 app.py "${PORT}"
