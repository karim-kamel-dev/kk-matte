// يبني ملف HTML واحد فيه الموديل وwasm والكود والخطوط — يتفتح من file:// من غير سيرفر.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const out = path.join(ROOT, 'dist', 'kk-matte.html');
fs.mkdirSync(path.dirname(out), { recursive: true });

// المصدر ممكن يكون في app/ (المجلد المحلي) أو في جذر المستودع (الشكل المنشور)
const SRC = fs.existsSync(path.join(ROOT, 'app/app.js')) ? path.join(ROOT, 'app') : ROOT;
let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const bundle = fs.readFileSync(path.join(SRC, '_bundle.mjs'), 'utf8');
const i18n = fs.readFileSync(path.join(SRC, 'i18n.js'), 'utf8');
const fonts = fs.readFileSync(path.join(SRC, 'fonts.css'), 'utf8');
const wasmB64 = fs.readFileSync(path.join(SRC, 'vendor/ort/ort-wasm-simd-threaded.wasm')).toString('base64');
const modelB64 = fs.readFileSync(path.join(SRC, 'models/rvm_mobilenetv3_fp32.onnx')).toString('base64');
const model2B64 = fs.readFileSync(path.join(SRC, 'models/u2netp.onnx')).toString('base64');

const linkTag = '<link rel="stylesheet" href="./fonts.css">';
const i18nTag = '<script src="./i18n.js"></script>';
const scriptTag = '<script type="module" src="./app.js"></script>';
for (const t of [linkTag, i18nTag, scriptTag]) {
  if (!html.includes(t)) throw new Error('tag not found: ' + t);
}

const embedded =
  '<script>window.__RVM_EMBEDDED={wasm:"' + wasmB64 + '",model:"' + modelB64 + '",model2:"' + model2B64 + '"};</script>\n' +
  '<script>\n' + i18n + '\n</script>\n' +
  '<script type="module">\n' + bundle + '\n</script>';

html = html.replace(linkTag, '<style>\n' + fonts + '\n</style>');
html = html.replace(i18nTag, '');
html = html.replace(scriptTag, embedded);

fs.writeFileSync(out, html);
console.log('wrote', out, (fs.statSync(out).size / 1048576).toFixed(1) + 'MB');
