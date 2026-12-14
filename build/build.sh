#!/usr/bin/env bash
# يبني ملف HTML واحد في dist/kk-matte.html من المصدر.
# بيشتغل في الشكلين: ملفات المصدر في app/ (المجلد المحلي) أو في جذر المستودع (الشكل المنشور).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

SRC="$ROOT/app"
if [ ! -f "$SRC/app.js" ]; then SRC="$ROOT"; fi

ESBUILD="$ROOT/node_modules/.bin/esbuild"
if [ ! -x "$ESBUILD" ]; then
  ESBUILD="npx --yes esbuild@0.28.2"
fi

echo "source: $SRC"
sed "s|ort.wasm.min.mjs|ort.bundle.min.mjs|" "$SRC/app.js" > "$SRC/_entry.js"
$ESBUILD "$SRC/_entry.js" --bundle --format=esm --target=es2020 --outfile="$SRC/_bundle.mjs" --log-level=error
node build/make_single.js
rm -f "$SRC/_entry.js" "$SRC/_bundle.js"
ls -la dist/
