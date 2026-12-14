// يولّد أوراق عرض لثلاثة اتجاهات لوقو (جرين سكرين على أسود) كصور PNG.
const puppeteer = require('/downloads/kk-matte/node_modules/puppeteer-core');
const fs = require('fs');

const GREEN = '#00b140';

const MARKS = {
  A: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <defs><clipPath id="tA"><rect width="100" height="100" rx="23"/></clipPath></defs>
        <g clip-path="url(#tA)">
          <rect width="100" height="100" fill="${GREEN}"/>
          <circle cx="50" cy="35" r="14.5" fill="#000"/>
          <path d="M50 53c-17.5 0-30 11.5-30 27v20h60V80c0-15.5-12.5-27-30-27z" fill="#000"/>
        </g>
      </svg>`,
  B: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100" height="100" rx="23" fill="#000"/>
        <path d="M69 31 A19 19 0 1 0 50 50 A19 19 0 1 1 31 69"
              fill="none" stroke="${GREEN}" stroke-width="13" stroke-linecap="butt"/>
      </svg>`,
  C: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <defs><clipPath id="tC"><rect width="100" height="100" rx="23"/></clipPath></defs>
        <g clip-path="url(#tC)">
          <rect width="100" height="100" fill="${GREEN}"/>
          <line x1="-8" y1="108" x2="108" y2="-8" stroke="#000" stroke-width="13"/>
        </g>
      </svg>`,
};

const TITLES = {
  A: ['Concept A — knockout', 'The screen with the subject still in it'],
  B: ['Concept B — monogram', 'A geometric s, no picture at all'],
  C: ['Concept C — slice', 'A green tile with the background cut away'],
};

const page = (k) => `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  body{margin:0;background:#141414;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#e8e8e8}
  .sheet{width:1200px;padding:34px 40px 40px}
  h1{margin:0;font-size:24px;font-weight:600;letter-spacing:-.01em}
  .sub{margin:6px 0 26px;font-size:14px;color:#8b8b8b}
  .row{display:flex;gap:22px;margin-bottom:22px}
  .panel{flex:1;border-radius:18px;padding:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px}
  .black{background:#0a0a0a;border:1px solid #1e1e1e}
  .light{background:#f4f4f4;border:1px solid #dcdcdc}
  .black span{color:#6f6f6f}.light span{color:#8a8a8a}
  .panel span{font-size:12.5px;letter-spacing:.02em}
  .icon svg{display:block}
  .big svg{width:300px;height:300px}
  .mid svg{width:96px;height:96px}
  .small svg{width:48px;height:48px}
  .row.small .panel{padding:20px;gap:12px}
  .row.small{display:grid;grid-template-columns:repeat(4,1fr)}
</style>
<div class="sheet">
  <h1>${TITLES[k][0]}</h1>
  <p class="sub">${TITLES[k][1]} · chroma green ${GREEN} on black</p>
  <div class="row">
    <div class="panel black"><div class="icon big">${MARKS[k]}</div><span>on a black launcher</span></div>
    <div class="panel light"><div class="icon big">${MARKS[k]}</div><span>on a light launcher</span></div>
  </div>
  <div class="row small">
    <div class="panel black"><div class="icon mid">${MARKS[k]}</div><span>96 px</span></div>
    <div class="panel black"><div class="icon small">${MARKS[k]}</div><span>48 px</span></div>
    <div class="panel light"><div class="icon mid">${MARKS[k]}</div><span>96 px</span></div>
    <div class="panel light"><div class="icon small">${MARKS[k]}</div><span>48 px</span></div>
  </div>
</div>`;

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1200, height: 900, deviceScaleFactor: 2 });
  for (const k of ['A', 'B', 'C']) {
    await p.setContent(page(k), { waitUntil: 'load' });
    const el = await p.$('.sheet');
    await el.screenshot({ path: `/downloads/kk-matte/out/logo_${k}.png` });
    console.log('wrote logo_' + k + '.png');
  }
  await b.close();
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
