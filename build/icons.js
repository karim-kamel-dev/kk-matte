// يبني طقم أيقونات أندرويد من الاتجاه A (تايل جرين + ظل الشخص) + معاينة للماسكات.
const puppeteer = require('/downloads/kk-matte/node_modules/puppeteer-core');
const fs = require('fs');
const path = require('path');

const GREEN = '#00b140';
const RES = '/downloads/kk-matte/android/app/src/main/res';

const PERSON = `
  <circle cx="50" cy="35" r="14.5" fill="#000"/>
  <path d="M50 53c-17.5 0-30 11.5-30 27v20h60V80c0-15.5-12.5-27-30-27z" fill="#000"/>`;

const legacySVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs><clipPath id="t"><rect width="100" height="100" rx="23"/></clipPath></defs>
  <g clip-path="url(#t)"><rect width="100" height="100" fill="${GREEN}"/>${PERSON}</g></svg>`;

const roundSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs><clipPath id="r"><circle cx="50" cy="50" r="50"/></clipPath></defs>
  <g clip-path="url(#r)"><rect width="100" height="100" fill="${GREEN}"/>${PERSON}</g></svg>`;

const bgSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
  <rect width="108" height="108" fill="${GREEN}"/></svg>`;

const fgSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
  <g transform="translate(15,30) scale(0.78)">${PERSON}</g></svg>`;

const DENS = [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]];

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();

  async function render(svg, size, out) {
    await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
    await p.setContent(`<style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${sized}`, { waitUntil: 'load' });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await p.screenshot({ path: out, clip: { x: 0, y: 0, width: size, height: size }, omitBackground: true });
    console.log(path.relative(RES, out), size + 'x' + size, fs.statSync(out).size + 'B');
  }

  for (const [d, k] of DENS) {
    const legacy = Math.round(48 * k);
    await render(legacySVG, legacy, `${RES}/mipmap-${d}/ic_launcher.png`);
    await render(roundSVG, legacy, `${RES}/mipmap-${d}/ic_launcher_round.png`);
    const layer = Math.round(108 * k);
    await render(bgSVG, layer, `${RES}/drawable-${d}/ic_launcher_background.png`);
    await render(fgSVG, layer, `${RES}/drawable-${d}/ic_launcher_foreground.png`);
  }
  await render(legacySVG, 512, '/downloads/kk-matte/repo/store/icon-512.png');
  fs.copyFileSync('/downloads/kk-matte/repo/store/icon-512.png', '/downloads/kk-matte/out/skreen-icon-512.png');

  await p.setViewport({ width: 900, height: 340, deviceScaleFactor: 2 });
  const b64 = (s) => Buffer.from(s).toString('base64');
  const preview = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#141414;font:13px system-ui;color:#8b8b8b;display:flex;gap:26px;padding:26px;align-items:flex-start}
    .box{text-align:center}
    .wrap{width:200px;height:200px;position:relative;margin-bottom:10px}
    .wrap div{position:absolute;inset:0}
    .sq{border-radius:46px;overflow:hidden}
    .ci{border-radius:50%;overflow:hidden}
    .bg{background:${GREEN}}
    .fg{background:url(data:image/svg+xml;base64,${b64(fgSVG)}) center/100% 100% no-repeat}
    .legacy{background:url(data:image/svg+xml;base64,${b64(legacySVG)}) center/100% 100% no-repeat}
  </style>
  <div class="box"><div class="wrap sq"><div class="bg"></div><div class="fg"></div></div>adaptive · squircle mask</div>
  <div class="box"><div class="wrap ci"><div class="bg"></div><div class="fg"></div></div>adaptive · circle mask</div>
  <div class="box"><div class="wrap"><div class="legacy"></div></div>legacy icon (pre-8)</div>
  <div class="box"><div class="wrap" style="width:96px;height:96px"><div class="legacy"></div></div>48dp × 2</div>`;
  await p.setContent(preview, { waitUntil: 'load' });
  await p.screenshot({ path: '/downloads/kk-matte/out/icon_preview.png' });
  console.log('preview ok');
  await b.close();
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
