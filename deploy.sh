#!/usr/bin/env bash
# 把 site/ 发布到服务器。用法：bash deploy.sh
# 可用环境变量覆盖：BLOG_HOST / BLOG_KEY / BLOG_DIR

set -euo pipefail

HOST="${BLOG_HOST:-root@121.40.99.173}"
KEY="${BLOG_KEY:-$HOME/.ssh/id_ed25519}"
DIR="${BLOG_DIR:-/www/wwwroot/blog}"
URL="${BLOG_URL:-http://121.40.99.173/}"

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "[deploy] 构建内容…"
node build.mjs

echo "[deploy] 上传到 $HOST:$DIR"
tar czf - index.html post.html posts.html about.html assets | \
  ssh -i "$KEY" -o BatchMode=yes "$HOST" "mkdir -p '$DIR' && tar xzf - -C '$DIR'"

echo "[deploy] 完成：$URL"
