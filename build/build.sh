#!/usr/bin/env bash
# يبني ملف HTML واحد في dist/kk-matte.html من المصدر في app/
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

ESBUILD="$ROOT/node_modules/.bin/esbuild"
if [ ! -x "$ESBUILD" ]; then
  ESBUILD="npx --yes esbuild@0.28.2"
fi

sed "s|ort.wasm.min.mjs|ort.bundle.min.mjs|" app/app.js > app/_entry.js
$ESBUILD app/_entry.js --bundle --format=esm --target=es2020 --outfile=app/_bundle.mjs --log-level=error
node build/make_single.js
rm -f app/_entry.js app/_bundle.js
ls -la dist/
