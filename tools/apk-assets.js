// يبني ملف HTML الواحد ويحطه في assets بتاع تطبيق أندرويد.
// بيشتغل من أي مكان: بيحسب مسار المستودع من مكان الملف نفسه.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const src = path.join(ROOT, 'dist', 'kk-matte.html');
const destDir = path.join(ROOT, 'android/app/src/main/assets/www');
const dest = path.join(destDir, 'kk-matte.html');

if (!fs.existsSync(src)) {
  console.error('مفيش ' + src + ' — شغّل build/build.sh الأول.');
  process.exit(1);
}
const size = fs.statSync(src).size;
if (size < 30 * 1024 * 1024) {
  console.error('الملف صغير أوي (' + size + ' بايت) — غالبًا الموديل مش جواه.');
  process.exit(1);
}
fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
const copied = fs.statSync(dest).size;
if (copied !== size) {
  console.error('النسخ ناقص: ' + copied + ' من ' + size);
  process.exit(1);
}
console.log('assets/www/kk-matte.html = ' + (copied / 1048576).toFixed(1) + 'MB');
