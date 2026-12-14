// قص الخلفية — أداة أوفلاين في المتصفح
// RVM (Robust Video Matting, ByteDance) عبر onnxruntime-web (wasm). كل الحساب على الجهاز.
// فك الفيديو: WebCodecs + mp4box (mp4/mov)، ولو مش متاح: seek.

import * as ort from './vendor/ort/ort.wasm.min.mjs';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from './vendor/webm-muxer.mjs';
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from './vendor/mp4-muxer.mjs';
import { Mp4FrameSource, hasWebCodecs, drawFrame } from './decode.js';

const $ = (s) => document.querySelector(s);
const T = (k, v) => (window.t ? window.t(k, v) : k);
const el = {
  file: $('#file'), pickLabel: $('#pickLabel'), meta: $('#meta'),
  quality: $('#quality'), step: $('#step'), alphaout: $('#alphaout'), runLabel: $('#runLabel'),
  run: $('#run'), stop: $('#stop'), prog: $('#prog'), stat: $('#stat'), log: $('#log'),
  cutout: $('#cutout'), matte: $('#matte'), preview: $('#previewPanel'),
  resultPanel: $('#resultPanel'), result: $('#result'), downloads: $('#downloads'),
  drop: $('#drop'), change: $('#changeBtn'), resultView: $('#resultView'), matteFig: $('#matteFig'),
  editBody: $('#editBody'), editEmpty: $('#editEmpty'), resultEmpty: $('#resultEmpty'),
  src: $('#src'),
};

const S = {
  session: null, loadMs: 0, ready: false, running: false, cancelled: false, file: null,
  duration: 0, vw: 0, vh: 0, name: '',
  modelW: 0, modelH: 0, ratio: 0.375, outW: 0, outH: 0, outFps: 30,
  stats: { frames: 0, inferMs: 0, decodeMs: 0, encodeMs: 0 },
};

function log(msg) {
  const t = new Date().toISOString().slice(11, 19);
  el.log.textContent += `[${t}] ${msg}\n`;
  el.log.scrollTop = el.log.scrollHeight;
}
const stat = (t) => { el.stat.textContent = t; };
function updateRunButton() {
  // لو فيه ملف بس لسه مجهزش، الزرار بيقول هو مستني إيه بدل ما يسكت
  const failed = !!S.loadFailed;
  const waiting = !failed && !!S.file && (!S.ready || S.loading);
  if (el.runLabel) {
    el.runLabel.textContent = failed ? T('btn.failed') : waiting ? T('btn.wait') : T(S.hasRendered ? 'btn.rerun' : 'btn.run');
  }
  if (el.run) el.run.disabled = failed || !S.ready || S.loading || S.running;
}
// ---------- شاشة واحدة: التابات ومنطقة الفيديو ----------
const TAB_BTNS = [...document.querySelectorAll('.tab')];
const TAB_PANELS = [...document.querySelectorAll('.panel')];
let CUR_TAB = 'result';
function selectTab(name) {
  CUR_TAB = name;
  for (const b of TAB_BTNS) b.classList.toggle('on', b.dataset.tab === name);
  for (const p of TAB_PANELS) p.classList.toggle('tab-on', p.dataset.tab === name);
  const box = $('#panels'); if (box) box.scrollTop = 0;
}
for (const b of TAB_BTNS) b.addEventListener('click', () => selectTab(b.dataset.tab));

// منطقة الفيديو: اختيار / معاينة / نتيجة
function setStage(mode) {
  const has = !!S.file;
  if (el.drop) el.drop.classList.toggle('hide', has);
  if (el.change) el.change.classList.toggle('hide', !has);
  if (el.preview) el.preview.classList.toggle('hide', !(has && mode !== 'result'));
  if (el.resultView) el.resultView.classList.toggle('hide', !(has && mode === 'result'));
}
const setProg = (p) => { el.prog.style.width = Math.max(0, Math.min(1, p)) * 100 + '%'; };

// ---------- الموديل ----------
const EMB = (typeof window !== 'undefined' && window.__RVM_EMBEDDED) || null;
function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function loadModel() {
  if (S.session) return S.session;
  ort.env.logLevel = 'error';
  if (EMB && EMB.wasm) ort.env.wasm.wasmBinary = b64ToBytes(EMB.wasm);
  else ort.env.wasm.wasmPaths = new URL('./vendor/ort/', import.meta.url).href;
  ort.env.wasm.numThreads =
    self.crossOriginIsolated && navigator.hardwareConcurrency
      ? Math.max(1, Math.min(4, navigator.hardwareConcurrency - 1)) : 1;
  ort.env.wasm.simd = true;
  const t0 = performance.now();
  const qp = new URLSearchParams(location.search).get('model');
  const modelSrc = (EMB && EMB.model) ? b64ToBytes(EMB.model) : (qp || './models/rvm_mobilenetv3_fp32.onnx');
  S.session = await ort.InferenceSession.create(modelSrc, {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all',
  });
  S.loadMs = performance.now() - t0;
  log(T('log.loaded', { s: (S.loadMs / 1000).toFixed(1), th: ort.env.wasm.numThreads, simd: ort.env.wasm.simd }));
  return S.session;
}
const zero = () => new ort.Tensor('float32', new Float32Array(1), [1, 1, 1, 1]);
const newRec = () => ({ r1i: zero(), r2i: zero(), r3i: zero(), r4i: zero() });

// ---------- قراءة الفيديو (الطريق الاحتياطي) ----------
function seek(video, t) {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - t) < 0.0005 && video.readyState >= 2) return resolve();
    let done = false;
    const finish = () => { if (done) return; done = true; video.removeEventListener('seeked', finish); resolve(); };
    video.addEventListener('seeked', finish);
    try { video.currentTime = t; } catch (e) { finish(); }
    setTimeout(finish, 3000);
  });
}
const evenDown = (n) => Math.max(2, Math.round(n / 2) * 2);
// مستويات الجودة: مقاس الخرج + المقاس الداخلي للموديل
const PRESETS = {
  low:    { side: 480,  lr: 256 },
  med:    { side: 720,  lr: 288 },
  high:   { side: 1080, lr: 320 },
  higher: { side: 1440, lr: 400 },
  max:    { side: 1920, lr: 400 },
};
let LR_TARGET = 320;

function computeSizes(srcW, srcH) {
  const preset = PRESETS[el.quality.value] || PRESETS.high;
  const side = preset.side;
  LR_TARGET = preset.lr;
  const scaleM = Math.min(1, side / Math.max(srcW, srcH));
  S.modelW = evenDown(srcW * scaleM);
  S.modelH = evenDown(srcH * scaleM);
  S.ratio = Math.max(0.1, Math.min(1, LR_TARGET / Math.max(S.modelW, S.modelH)));
  // الخرج بمقاس الماسك نفسه — من غير تكبير وهمي
  S.outW = S.modelW; S.outH = S.modelH;
}

// ---------- تحويلات ----------
const buf = {};
function initCanvases() {
  for (const k of ['srcModel', 'fgr', 'pha', 'out', 'matte', 'green']) {
    if (!buf[k]) buf[k] = document.createElement('canvas');
  }
  buf.srcModel.width = S.modelW; buf.srcModel.height = S.modelH;
  buf.fgr.width = S.modelW; buf.fgr.height = S.modelH;
  buf.pha.width = S.modelW; buf.pha.height = S.modelH;
  buf.out.width = S.outW; buf.out.height = S.outH;
  buf.matte.width = S.outW; buf.matte.height = S.outH;
  buf.green.width = S.outW; buf.green.height = S.outH;
  window.__buf = buf;
}

function frameToTensor(canvas) {
  const w = canvas.width, h = canvas.height;
  const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const n = w * h, f = new Float32Array(3 * n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    f[i] = px[j] / 255; f[n + i] = px[j + 1] / 255; f[2 * n + i] = px[j + 2] / 255;
  }
  return new ort.Tensor('float32', f, [1, 3, h, w]);
}

function writeCutout(fgr, pha) {
  const w = S.modelW, h = S.modelH, n = w * h, f = fgr.data, a = pha.data;
  const ctx = buf.fgr.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    d[j] = f[i] * 255; d[j + 1] = f[n + i] * 255; d[j + 2] = f[2 * n + i] * 255; d[j + 3] = a[i] * 255;
  }
  ctx.putImageData(img, 0, 0);
  const o = buf.out.getContext('2d');
  o.clearRect(0, 0, S.outW, S.outH);
  o.drawImage(buf.fgr, 0, 0, w, h, 0, 0, S.outW, S.outH);
}

function writeMatte(pha) {
  const w = S.modelW, h = S.modelH, n = w * h, a = pha.data;
  const ctx = buf.pha.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0; i < n; i++) {
    const v = a[i] * 255, j = i * 4;
    d[j] = v; d[j + 1] = v; d[j + 2] = v; d[j + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const m = buf.matte.getContext('2d');
  m.drawImage(buf.pha, 0, 0, w, h, 0, 0, S.outW, S.outH);
}

function writeGreen() {
  const g = buf.green.getContext('2d');
  g.fillStyle = '#00b140';
  g.fillRect(0, 0, S.outW, S.outH);
  g.drawImage(buf.out, 0, 0);
}

// ---------- الترميز ----------
async function pickCodec(list, base) {
  for (const codec of list) {
    try { const r = await VideoEncoder.isConfigSupported({ ...base, codec }); if (r.supported) return codec; } catch (e) { }
  }
  return null;
}
const bitrateFor = (w, h, fps) => Math.round(w * h * fps * 0.09);

async function makeSink(w, h, fps, bitrate, prefer) {
  const avc = await pickCodec(['avc1.42002A', 'avc1.420028', 'avc1.4D002A', 'avc1.640028'], { width: w, height: h, bitrate, framerate: fps });
  const vp9 = await pickCodec(['vp09.00.10.08', 'vp09.00.41.08', 'vp8'], { width: w, height: h, bitrate, framerate: fps });
  const kind = (prefer === 'avc' && avc) ? 'avc' : (vp9 ? 'vp9' : (avc ? 'avc' : null));
  if (!kind) return null;
  let enc, mux, target, ext, mime;
  if (kind === 'avc') {
    target = new Mp4Target();
    mux = new Mp4Muxer({ target, video: { codec: 'avc', width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
    enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => log(T('log.encodeError', { msg: e.message })) });
    enc.configure({ codec: avc, width: w, height: h, bitrate, framerate: fps });
    ext = 'mp4'; mime = 'video/mp4';
  } else {
    target = new WebmTarget();
    mux = new WebmMuxer({ target, video: { codec: vp9.startsWith('vp09') ? 'V_VP9' : 'V_VP8', width: w, height: h, frameRate: fps } });
    enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => log(T('log.encodeError', { msg: e.message })) });
    enc.configure({ codec: vp9, width: w, height: h, bitrate, framerate: fps });
    ext = 'webm'; mime = 'video/webm';
  }
  return {
    enc, ext, mime,
    add(canvas, i, frameDur) {
      const vf = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: frameDur });
      enc.encode(vf, { keyFrame: i % 60 === 0 });
      vf.close();
    },
    async finish() { await enc.flush(); mux.finalize(); return new Blob([target.buffer], { type: mime }); },
  };
}

async function makeAlphaSink(w, h, fps, bitrate) {
  const cfg = { codec: 'vp09.00.10.08', width: w, height: h, bitrate, framerate: fps, alpha: 'keep' };
  let ok = false;
  try { ok = (await VideoEncoder.isConfigSupported(cfg)).supported; } catch (e) { }
  if (!ok) return null;
  const target = new WebmTarget();
  const mux = new WebmMuxer({ target, video: { codec: 'V_VP9', width: w, height: h, frameRate: fps, alpha: true } });
  const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => log(T('log.alphaEncodeError', { msg: e.message })) });
  enc.configure(cfg);
  return {
    enc, ext: 'webm', mime: 'video/webm',
    add(canvas, i, frameDur) {
      const vf = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: frameDur });
      enc.encode(vf, { keyFrame: i % 60 === 0 });
      vf.close();
    },
    async finish() { await enc.flush(); mux.finalize(); return new Blob([target.buffer], { type: 'video/webm' }); },
  };
}

// ---------- ZIP (بدون ضغط) لتسلسل PNG ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function makeZip(entries) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const data = new Uint8Array(await e.blob.arrayBuffer());
    const name = enc.encode(e.name), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true); cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  let cdSize = 0; for (const p of central) cdSize += p.length;
  const eo = new DataView(new ArrayBuffer(22));
  eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, entries.length, true); eo.setUint16(10, entries.length, true);
  eo.setUint32(12, cdSize, true); eo.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(eo.buffer)], { type: 'application/zip' });
}
const toPngBlob = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// فيديو بخلفية شفافة: إعادة تشغيل الفريمات المحفوظة على كانفس وتسجيلها بـ MediaRecorder.
// كروم بيسجّل قناة alpha من الكانفس (AlphaMode=1 في WebM)، وده الطريق الوحيد المتاح في المتصفح
// لأن VideoEncoder بيرفض alpha ('Alpha encoding is not currently supported').
async function recordAlphaWebm(frames, w, h, fps, bitrate, onProgress) {
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : (MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : null);
  if (!mime) return { error: 'المتصفح مش بيدعم تسجيل WebM.' };
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0];
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  rec.start();

  const t0 = performance.now();
  const pending = [];
  let next = 0;
  const prefetch = async () => {
    while (pending.length < 3 && next < frames.length) pending.push(createImageBitmap(frames[next++].blob));
  };
  for (let i = 0; i < frames.length; i++) {
    await prefetch();
    const bmp = await pending.shift();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    if (track.requestFrame) track.requestFrame();
    const target = t0 + ((i + 1) * 1000) / fps;
    const wait = target - performance.now();
    if (wait > 0) await sleep(wait);
    if (onProgress && (i % 10 === 0)) onProgress(i + 1, frames.length);
  }
  await sleep(Math.max(120, 1000 / fps));
  rec.stop();
  await stopped;
  const drift = ((performance.now() - t0) / 1000) - frames.length / fps;
  return { blob: new Blob(chunks, { type: 'video/webm' }), mime, drift: +drift.toFixed(2) };
}

// ---------- الرندر ----------
async function render() {
  // رد فعل ظاهر على أي دوسة، حتى لو حاجة بعد كده فشلت
  if (S.running) { stat(T('stat.busy')); return; }
  if (!S.file) { stat(T('stat.nofile')); return; }
  stat(T('stat.starting'));
  S.running = true; S.cancelled = false;
  el.run.disabled = true; el.stop.disabled = false;
  setStage('rendering');
  selectTab('result');
  if (el.matteFig) el.matteFig.classList.add('hide');
  S.stats = { frames: 0, inferMs: 0, decodeMs: 0, encodeMs: 0 };
  const tStart = performance.now();
  const sinks = [];
  let stillBlob = null, pngEntries = [], pngBytes = 0, pngStopped = false, source = null, alphaWebm = null;

  try {
    const step = Math.max(1, Number(el.step.value) || 1);
    stat(T('stat.opening'));

    // مصدر الفريمات: WebCodecs لو الملف mp4/mov، وإلا seek
    let srcW, srcH, rotation = 0, total, outFps;
    const isMp4 = /\.(mp4|mov|m4v|qt)$/i.test(S.name) || /video\/(mp4|quicktime)/.test(S.file.type);
    if (hasWebCodecs() && isMp4) {
      try {
        source = await Mp4FrameSource.create(await S.file.arrayBuffer());
        srcW = source.displayW; srcH = source.displayH; rotation = source.rotation;
        outFps = Math.max(1, source.fps / step);
        total = Math.floor(source.frameCount / step);
        log(T('log.webcodecs', { codec: source.codec, w: srcW, h: srcH, fps: source.fps.toFixed(2), n: source.frameCount, rot: rotation }));
      } catch (e) {
        log(T('log.mp4fail', { msg: e.message }));
        source = null;
      }
    }
    if (!source) {
      srcW = S.vw; srcH = S.vh;
      outFps = 30 / step;
      total = Math.floor(S.duration * outFps);
      log(T('log.seek'));
    }

    computeSizes(srcW, srcH);
    S.outFps = outFps;
    setupEditCapture(total);
    S.edit.isMp4 = !!isMp4; S.edit.rotation = rotation; S.edit.step = step;
    if (el.editBody) el.editBody.classList.add('hide');
    if (el.editEmpty) el.editEmpty.classList.remove('hide');
    log(T('log.sizes', { ow: S.outW, oh: S.outH, fps: outFps.toFixed(2), mw: S.modelW, mh: S.modelH, lr: LR_TARGET, r: S.ratio.toFixed(3), n: total }));

    stat(T('stat.loading'));
    await loadModel();
    if (typeof VideoEncoder === 'undefined') throw new Error('المتصفح ده مفيهوش WebCodecs (VideoEncoder). لازم كروم حديث.');

    const bitrate = bitrateFor(S.outW, S.outH, outFps);
    const greenSink = await makeSink(S.outW, S.outH, outFps, bitrate, 'avc');
    const matteSink = await makeSink(S.outW, S.outH, outFps, Math.round(bitrate / 3), 'avc');
    const alphaSink = await makeAlphaSink(S.outW, S.outH, outFps, bitrate);
    if (!greenSink && !matteSink) throw new Error('مفيش مشفّر فيديو متاح في المتصفح.');
    if (!alphaSink) log(T('log.alphaUnsupported'));
    if (greenSink) sinks.push(greenSink);
    if (matteSink) sinks.push(matteSink);
    if (alphaSink) sinks.push(alphaSink);
    log(T('log.outputs', { list: sinks.map(s => s.ext).join(' + ') }));

    initCanvases();
    if (el.preview) el.preview.classList.remove('hide');
    el.cutout.width = S.outW; el.cutout.height = S.outH;
    el.matte.width = S.outW; el.matte.height = S.outH;
    const cutView = el.cutout.getContext('2d'), matteView = el.matte.getContext('2d');
    const srcCtx = buf.srcModel.getContext('2d', { willReadFrequently: true });

    const video = el.src;
    let rec = newRec();
    const ratioT = new ort.Tensor('float32', new Float32Array([S.ratio]), [1]);
    const frameDur = Math.round(1e6 / outFps);
    const session = S.session;
    const wantAlpha = el.alphaout ? el.alphaout.checked : true;

    for (let i = 0; i < total; i++) {
      if (S.cancelled) { log(T('log.cancelled')); break; }

      const tDec = performance.now();
      if (source) {
        let frame = null;
        for (let k = 0; k < step; k++) {
          if (frame) frame.close();
          frame = await source.next();
          if (!frame) break;
        }
        if (!frame) { log(T('log.sourceEnded', { i })); break; }
        drawFrame(srcCtx, frame, S.modelW, S.modelH, rotation);
        frame.close();
      } else {
        await seek(video, Math.min(S.duration - 1 / 240, Math.max(0.001, (i * step) / 30)));
        srcCtx.drawImage(video, 0, 0, S.modelW, S.modelH);
      }
      const srcT = frameToTensor(buf.srcModel);
      const decodeMs = performance.now() - tDec;

      const tInf = performance.now();
      const out = await session.run({ src: srcT, r1i: rec.r1i, r2i: rec.r2i, r3i: rec.r3i, r4i: rec.r4i, downsample_ratio: ratioT });
      const inferMs = performance.now() - tInf;
      rec = { r1i: out.r1o, r2i: out.r2o, r3i: out.r3o, r4i: out.r4o };

      const tEnc = performance.now();
      writeCutout(out.fgr, out.pha);
      writeMatte(out.pha);
      captureAlpha();
      writeGreen();

      if (greenSink) greenSink.add(buf.green, i, frameDur);
      if (matteSink) matteSink.add(buf.matte, i, frameDur);
      if (alphaSink) alphaSink.add(buf.out, i, frameDur);
      if (i === Math.floor(total / 2)) stillBlob = await toPngBlob(buf.out);
      if (wantAlpha && !pngStopped) {
        if (pngBytes > 400 * 1048576) { pngStopped = true; log(T('log.pngStopped')); }
        else { const b = await toPngBlob(buf.out); pngEntries.push({ name: `frame_${String(i).padStart(5, '0')}.png`, blob: b }); pngBytes += b.size; }
      }
      const encodeMs = performance.now() - tEnc;

      cutView.clearRect(0, 0, S.outW, S.outH);
      cutView.drawImage(buf.out, 0, 0);
      matteView.drawImage(buf.matte, 0, 0);

      S.stats.frames++; S.stats.inferMs += inferMs; S.stats.decodeMs += decodeMs; S.stats.encodeMs += encodeMs;

      const done = i + 1, elapsed = (performance.now() - tStart) / 1000;
      const fpsNow = done / elapsed, eta = fpsNow > 0 ? (total - done) / fpsNow : 0;
      setProg(done / total);
      S.lastStat = { kind: 'progress', vars: { i: done, n: total, fps: fpsNow.toFixed(2), eta: Math.round(eta), inf: inferMs.toFixed(0), dec: decodeMs.toFixed(0), enc: encodeMs.toFixed(0) } };
      stat(T('stat.progress', S.lastStat.vars));
      while (greenSink && greenSink.enc.encodeQueueSize > 3) await new Promise(r => setTimeout(r, 4));
      if ((i & 7) === 0) await new Promise(r => setTimeout(r, 0));
    }

    if (!S.cancelled) {
      stat(T('stat.collecting'));
      const results = [];
      for (const s of sinks) {
        const blob = await s.finish();
        const name = s === greenSink ? `cutout_green.${s.ext}` : s === matteSink ? `matte.${s.ext}` : `cutout_alpha.${s.ext}`;
        const labelKey = s === greenSink ? 'out.green' : s === matteSink ? 'out.matte' : 'out.alpha';
        results.push({ blob, name, labelKey });
      }
      if (pngEntries.length) {
        stat(T('stat.recording', { i: 0, n: pngEntries.length }));
        const bitrate = bitrateFor(S.outW, S.outH, S.outFps);
        const rec = await recordAlphaWebm(pngEntries, S.outW, S.outH, S.outFps, bitrate, (i, n) => {
          stat(T('stat.recording', { i, n }));
        });
        if (rec.error) log(T('log.alphaFailed', { msg: rec.error }));
        else {
          alphaWebm = rec;
          results.push({ blob: rec.blob, name: 'cutout_alpha.webm', labelKey: 'out.alpha' });
          log(T('log.alphaWebm', { mb: (rec.blob.size / 1048576).toFixed(1), mime: rec.mime, d: rec.drift }));
        }
        const zip = await makeZip(pngEntries);
        results.push({ blob: zip, name: 'frames_png.zip', labelKey: 'out.zip', vars: { n: pngEntries.length } });
      }
      if (stillBlob) results.push({ blob: stillBlob, name: 'still.png', labelKey: 'out.still' });

      S.results = results;
      renderDownloads();
      const playable = results.find(r => r.name.startsWith('cutout_alpha')) || results.find(r => r.name.startsWith('cutout_green'));
      if (playable) el.result.src = URL.createObjectURL(playable.blob);
      setStage('result');
      selectTab('result');
      if (el.matteFig) el.matteFig.classList.remove('hide');

      const totalSec = (performance.now() - tStart) / 1000, n = Math.max(1, S.stats.frames);
      const summary = {
        frames: S.stats.frames, seconds: +totalSec.toFixed(2), fps: +(S.stats.frames / totalSec).toFixed(2),
        inferMsPerFrame: +(S.stats.inferMs / n).toFixed(1), decodeMsPerFrame: +(S.stats.decodeMs / n).toFixed(1),
        encodeMsPerFrame: +(S.stats.encodeMs / n).toFixed(1),
        modelInput: `${S.modelW}x${S.modelH}`, output: `${S.outW}x${S.outH}`, outFps: +S.outFps.toFixed(2),
        ratio: +S.ratio.toFixed(3), threads: ort.env.wasm.numThreads, decoder: source ? source.codec : 'seek',
        step, alphaVideo: !!alphaWebm, alphaDrift: alphaWebm ? alphaWebm.drift : null, pngFrames: pngEntries.length, pngMB: +(pngBytes / 1048576).toFixed(1), loadMs: +S.loadMs.toFixed(0),
        outputs: results.map(r => `${r.name}:${(r.blob.size / 1048576).toFixed(1)}MB`),
      };
      S.hasRendered = true;
      updateRunButton();
      S.lastStat = { kind: 'done', vars: { n: summary.frames, s: summary.seconds, fps: summary.fps } };
      stat(T('stat.done', S.lastStat.vars));
      log('STATS ' + JSON.stringify(summary));
      window.__lastStats = summary;
      setProg(1);
      if (S.edit) { S.edit.frames = S.stats.frames; showEditPanel(); }
    }
  } catch (e) {
    log(T('log.failed', { msg: (e && e.message ? e.message : String(e)) }));
    stat(T('stat.failed', { msg: (e && e.message ? e.message : String(e)) }));
    console.error(e);
    window.__lastError = String(e && e.message ? e.message : e);
  } finally {
    try { el.src.pause(); } catch (e) { }
    if (source) source.close();
    S.running = false;
    updateRunButton();
    el.stop.disabled = true;
  }
}

// ---------- عرض مترجم ----------
const DL_ICON = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/></svg>';

function renderMeta() {
  if (!S.metaData) { el.meta.textContent = T('meta.none'); return; }
  const d = S.metaData;
  el.meta.innerHTML = `<span>${d.w}×${d.h}</span><i>·</i><span>${d.dur} ${T('unit.sec')}</span><i>·</i><span>${d.mb}MB</span>`;
}

function renderDownloads() {
  if (!S.results) return;
  for (const u of S.objectUrls || []) { try { URL.revokeObjectURL(u); } catch (e) { } }
  S.objectUrls = [];
  el.downloads.innerHTML = '';
  if (el.resultEmpty) el.resultEmpty.classList.toggle('hide', S.results.length > 0);
  for (const r of S.results) {
    const url = URL.createObjectURL(r.blob);
    S.objectUrls.push(url);
    const a = document.createElement('a');
    a.className = 'dl'; a.href = url; a.download = r.name;
    const mb = (r.blob.size / 1048576).toFixed(1);
    const vars = Object.assign({}, r.vars || {});
    if (r.bgKey) vars.bg = T(BG_KEYS[r.bgKey]);
    const label = T(r.labelKey, vars);
    a.innerHTML = DL_ICON + `<span class="txt"><span class="dl-label">${label}</span><span class="dl-meta">${r.name} · ${mb}MB</span></span>`;
    el.downloads.appendChild(a);
  }
}

window.__onLangChange = function () {
  updateRunButton();
  renderMeta();
  renderDownloads();
  if (S.file) el.pickLabel.textContent = S.file.name;
  if (S.lastStat) {
    stat(T(S.lastStat.kind === 'done' ? 'stat.done' : 'stat.progress', S.lastStat.vars));
  } else {
    stat(T('stat.ready'));
  }
};

// ---------- غرفة التعديل: كل التعديلات على الماسك المحفوظ، من غير إعادة الموديل ----------
const ED = {
  canvas: $('#edCanvas'), panel: $('#editPanel'), apply: $('#edApply'),
  feather: $('#edFeather'), choke: $('#edChoke'), spill: $('#edSpill'), specks: $('#edSpecks'),
  featherV: $('#edFeatherV'), chokeV: $('#edChokeV'), spillV: $('#edSpillV'), specksV: $('#edSpecksV'),
  bg: $('#edBg'), tIn: $('#edIn'), tOut: $('#edOut'),
};
const BG_COLORS = { green: '#00b140', blue: '#0047bb', black: '#000000' };
const BG_KEYS = { green: 'edit.bg.green', blue: 'edit.bg.blue', black: 'edit.bg.black' };
const ED_STATE = { bg: 'green', idx: -1, src: null, busy: false, timer: 0 };

function editParams() {
  return {
    feather: Number(ED.feather.value) || 0,
    choke: Number(ED.choke.value) || 0,
    spill: Number(ED.spill.value) || 0,
    specks: Number(ED.specks.value) || 0,
    bg: ED_STATE.bg,
  };
}

function editLabels() {
  ED.featherV.textContent = ED.feather.value;
  ED.chokeV.textContent = (Number(ED.choke.value) > 0 ? '+' : '') + ED.choke.value;
  ED.spillV.textContent = ED.spill.value + '%';
  ED.specksV.textContent = ED.specks.value;
}

// تخصيص الذاكرة لمخزون الماسك: أطول ضلع بيتصغّر لحد ما المخزون يبقى تحت ٩٦ ميجا
function setupEditCapture(total) {
  const aspect = S.modelW / Math.max(1, S.modelH);
  const budget = 96 * 1048576;
  let w = 0, h = 0;
  for (const side of [480, 400, 320, 256, 200, 160]) {
    if (aspect >= 1) { w = side; h = Math.max(2, Math.round(side / aspect)); }
    else { h = side; w = Math.max(2, Math.round(side * aspect)); }
    if (w * h * total <= budget) break;
  }
  const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
  const maskF = document.createElement('canvas'); maskF.width = w; maskF.height = h;
  const band = document.createElement('canvas'); band.width = w; band.height = h;
  const person = document.createElement('canvas'); person.width = S.outW; person.height = S.outH;
  const desat = document.createElement('canvas'); desat.width = S.outW; desat.height = S.outH;
  S.edit = {
    w, h, total, alphas: [], outW: S.outW, outH: S.outH, fps: S.outFps, step: +el.step.value,
    isMp4: false, rotation: 0, mask, maskF, band, person, desat,
    mctx: mask.getContext('2d', { willReadFrequently: true }),
    fctx: maskF.getContext('2d'),
    bctx: band.getContext('2d', { willReadFrequently: true }),
    cap: document.createElement('canvas'),
  };
  S.edit.cap.width = w; S.edit.cap.height = h;
  S.edit.capCtx = S.edit.cap.getContext('2d', { willReadFrequently: true });
  ED_STATE.idx = -1; ED_STATE.src = null;
}

function captureAlpha() {
  const E = S.edit;
  if (!E || !E.alphas) return;
  const ctx = E.capCtx;
  ctx.clearRect(0, 0, E.w, E.h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf.pha, 0, 0, S.modelW, S.modelH, 0, 0, E.w, E.h);
  const d = ctx.getImageData(0, 0, E.w, E.h).data;
  const a = new Uint8Array(E.w * E.h);
  for (let i = 0, j = 0; i < a.length; i++, j += 4) a[i] = d[j];
  E.alphas.push(a);
}

function chokeLut(k) {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let v = i / 255;
    if (k > 0) v = (v - k) / Math.max(1e-6, 1 - k);
    else if (k < 0) v = v / (1 + k);
    lut[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
  }
  return lut;
}

// تآكل (min filter) قابل للفصل: بيزوّد الماسك لجوه بنفس نصف قطر التنعيم
function erodeAlpha(a, w, h, r) {
  if (r < 1) return a;
  const tmp = new Uint8Array(a.length);
  const out = new Uint8Array(a.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let m = 255;
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) { const v = a[row + xx]; if (v < m) m = v; }
      tmp[row + x] = m;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 255;
      const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (let yy = y0; yy <= y1; yy++) { const v = tmp[yy * w + x]; if (v < m) m = v; }
      out[y * w + x] = m;
    }
  }
  return out;
}

// تنظيف النقط: نشيل الجزر الصغيرة ونقفل الثقوب الصغيرة
function despeckle(a, w, h, passes) {
  let src = a;
  let dst = new Uint8Array(a.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let on = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx; if (xx < 0 || xx >= w) continue;
            if (src[yy * w + xx] > 127) on++;
          }
        }
        dst[i] = src[i] > 127 ? (on >= 2 ? 255 : 0) : (on >= 7 ? 255 : 0);
      }
    }
    const t = dst; dst = src === a ? new Uint8Array(a.length) : src; src = t;
  }
  return src;
}

function buildMask(frameIdx, P) {
  const E = S.edit;
  const a = E && E.alphas[frameIdx];
  if (!a) return null;
  const w = E.w, h = E.h;
  let m = P.specks > 0 ? despeckle(a, w, h, P.specks) : a;
  const lut = P.choke ? chokeLut(P.choke / 60) : null;
  const rLow = P.feather > 0 ? P.feather * (w / Math.max(1, E.outW)) : 0;
  // التقليص قبل التنعيم، والتآكل بيخلي الحد الناعم جوّه الشخصية بدل ما يسحب من الخلفية القديمة
  if (rLow >= 1) m = erodeAlpha(m, w, h, Math.round(rLow));
  const img = E.mctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const v = lut ? lut[m[i]] : m[i];
    d[j] = 255; d[j + 1] = 255; d[j + 2] = 255; d[j + 3] = v;
  }
  E.mctx.putImageData(img, 0, 0);
  if (P.feather > 0) {
    const r = Math.max(0.5, rLow);
    E.fctx.clearRect(0, 0, w, h);
    E.fctx.filter = 'blur(' + r.toFixed(2) + 'px)';
    E.fctx.drawImage(E.mask, 0, 0);
    E.fctx.filter = 'none';
    return E.maskF;
  }
  return E.mask;
}

// شريط الحواف النص-شفاف: أقوى عند alpha ≈ 0.5
function buildBand(frameIdx, P) {
  const E = S.edit;
  const a = E && E.alphas[frameIdx];
  if (!a || P.spill <= 0) return null;
  const w = E.w, h = E.h;
  const s = P.spill / 100;
  const img = E.bctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const v = a[i] / 255;
    d[j] = 255; d[j + 1] = 255; d[j + 2] = 255;
    d[j + 3] = Math.round(4 * v * (1 - v) * s * 255);
  }
  E.bctx.putImageData(img, 0, 0);
  return E.band;
}

function composeTo(dst, srcCanvas, frameIdx, P) {
  const E = S.edit;
  const W = E.outW, H = E.outH;
  const mask = buildMask(frameIdx, P);
  if (!mask) return false;
  const band = buildBand(frameIdx, P);
  const pctx = E.person.getContext('2d');
  pctx.globalCompositeOperation = 'source-over';
  pctx.clearRect(0, 0, W, H);
  pctx.imageSmoothingEnabled = true; pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(srcCanvas, 0, 0, W, H);

  if (band) {
    const dctx = E.desat.getContext('2d');
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, W, H);
    dctx.drawImage(E.person, 0, 0);
    dctx.globalCompositeOperation = 'saturation';
    dctx.fillStyle = '#808080';
    dctx.fillRect(0, 0, W, H);
    dctx.globalCompositeOperation = 'destination-in';
    dctx.imageSmoothingEnabled = true; dctx.imageSmoothingQuality = 'high';
    dctx.drawImage(band, 0, 0, W, H);
    dctx.globalCompositeOperation = 'source-over';
    pctx.drawImage(E.desat, 0, 0);
  }

  pctx.globalCompositeOperation = 'destination-in';
  pctx.imageSmoothingEnabled = true; pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(mask, 0, 0, W, H);
  pctx.globalCompositeOperation = 'source-over';

  const g = dst.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = BG_COLORS[P.bg] || BG_COLORS.green;
  g.fillRect(0, 0, W, H);
  g.drawImage(E.person, 0, 0);
  return true;
}

function trimRange() {
  const E = S.edit;
  const fps = E ? E.fps : 30;
  const n = E ? E.alphas.length : 0;
  const first = Math.max(0, Math.min(n - 1, Math.round((Number(ED.tIn.value) || 0) * fps)));
  const outS = Number(ED.tOut.value) || (n / fps);
  const last = Math.max(first + 1, Math.min(n, Math.round(outS * fps)));
  return { first, last, fps };
}

// فريم المصدر للمعاينة: بنفكّه مرة واحدة عند نقطة القص وبنعيد استخدامه
async function preparePreviewSource(idx) {
  const E = S.edit;
  if (!E || !S.file) return false;
  if (ED_STATE.idx === idx && ED_STATE.src) return true;
  const c = ED_STATE.src && ED_STATE.src.width === E.outW ? ED_STATE.src : document.createElement('canvas');
  c.width = E.outW; c.height = E.outH;
  const ctx = c.getContext('2d');
  let got = false;
  if (hasWebCodecs() && E.isMp4) {
    let source = null;
    try {
      source = await Mp4FrameSource.create(await S.file.arrayBuffer());
      let frame = null;
      const want = idx * E.step;
      for (let i = 0; i <= want; i++) {
        if (frame) frame.close();
        frame = await source.next();
        if (!frame) break;
      }
      if (frame) { drawFrame(ctx, frame, E.outW, E.outH, E.rotation); frame.close(); got = true; }
    } catch (e) {
      log(T('log.mp4fail', { msg: e.message }));
    } finally {
      if (source) source.close();
    }
  }
  if (!got) {
    await seek(el.src, Math.min(Math.max(0.001, S.duration - 1 / 240), Math.max(0.001, (idx * E.step) / 30)));
    ctx.drawImage(el.src, 0, 0, E.outW, E.outH);
  }
  ED_STATE.src = c; ED_STATE.idx = idx;
  return true;
}

async function drawPreview() {
  const E = S.edit;
  if (!E || !E.alphas.length) return;
  const { first, last } = trimRange();
  const idx = Math.min(E.alphas.length - 1, first + Math.floor((last - first) / 2));
  if (!(await preparePreviewSource(idx))) return;
  ED.canvas.width = E.outW; ED.canvas.height = E.outH;
  composeTo(ED.canvas, ED_STATE.src, idx, editParams());
}

function schedulePreview() {
  clearTimeout(ED_STATE.timer);
  ED_STATE.timer = setTimeout(() => { drawPreview().catch(() => { }); }, 120);
}

function showEditPanel() {
  const E = S.edit;
  if (!E) return;
  const dur = E.alphas.length / E.fps;
  ED.tIn.max = dur.toFixed(1); ED.tOut.max = dur.toFixed(1);
  ED.tIn.value = '0'; ED.tOut.value = dur.toFixed(1);
  editLabels();
  if (el.editBody) el.editBody.classList.remove('hide');
  if (el.editEmpty) el.editEmpty.classList.add('hide');
  schedulePreview();
}

// التصدير: نفس الماسك المحفوظ + التعديلات، من غير الموديل
async function applyEdits() {
  const E = S.edit;
  if (!E || !E.alphas.length || ED_STATE.busy) return;
  ED_STATE.busy = true; ED.apply.disabled = true;
  S.cancelled = false; el.stop.disabled = false;
  const P = editParams();
  const { first, last, fps } = trimRange();
  const total = last - first;
  const W = E.outW, H = E.outH;
  const t0 = performance.now();
  let sink = null;
  try {
    stat(T('edit.applying'));
    sink = await makeSink(W, H, fps, bitrateFor(W, H, fps), 'avc');
    if (!sink) throw new Error('مفيش مشفّر فيديو متاح في المتصفح.');
    const dst = document.createElement('canvas'); dst.width = W; dst.height = H;
    const srcC = document.createElement('canvas'); srcC.width = W; srcC.height = H;
    const sctx = srcC.getContext('2d');

    let source = null;
    if (hasWebCodecs() && E.isMp4) {
      try { source = await Mp4FrameSource.create(await S.file.arrayBuffer()); } catch (e) { source = null; log(T('log.mp4fail', { msg: e.message })); }
    }
    let srcPos = -1;
    let outIdx = 0;
    for (let i = first; i < last; i++) {
      if (S.cancelled) { log(T('log.cancelled')); break; }
      if (source) {
        let frame = null;
        const want = i * E.step;
        while (srcPos < want) {
          if (frame) frame.close();
          frame = await source.next();
          if (!frame) break;
          srcPos++;
        }
        if (!frame) { log(T('log.sourceEnded', { i })); break; }
        sctx.clearRect(0, 0, W, H);
        drawFrame(sctx, frame, W, H, E.rotation);
        frame.close();
      } else {
        await seek(el.src, Math.min(Math.max(0.001, S.duration - 1 / 240), Math.max(0.001, (i * E.step) / 30)));
        sctx.clearRect(0, 0, W, H);
        sctx.drawImage(el.src, 0, 0, W, H);
      }
      if (!composeTo(dst, srcC, i, P)) break;
      sink.add(dst, outIdx, Math.round(1e6 / fps));
      outIdx++;
      setProg(outIdx / total);
      const el2 = (performance.now() - t0) / 1000;
      stat(T('stat.progress', { i: outIdx, n: total, fps: (outIdx / el2).toFixed(2), eta: Math.round((total - outIdx) / Math.max(0.1, outIdx / el2)), inf: '0', dec: '0', enc: '0' }));
      while (sink.enc.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 4));
      if ((outIdx & 7) === 0) await new Promise((r) => setTimeout(r, 0));
    }
    if (source) source.close();

    if (!S.cancelled && outIdx > 0) {
      const blob = await sink.finish();
      const name = 'cutout_' + P.bg + '_edited.' + sink.ext;
      S.results = (S.results || []).filter((r) => !/_edited\./.test(r.name));
      S.results.unshift({ blob, name, labelKey: 'out.edited', bgKey: P.bg });
      renderDownloads();
      el.result.src = URL.createObjectURL(blob);
      setStage('result');
      selectTab('result');
      setProg(1);
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      stat(T('edit.done') + ' · ' + secs + T('unit.sec'));
      log('EDIT ' + JSON.stringify({ frames: outIdx, seconds: +secs, out: W + 'x' + H, bg: P.bg, size: (blob.size / 1048576).toFixed(2) + 'MB', ...P }));
      window.__lastEdit = { frames: outIdx, seconds: +secs, out: W + 'x' + H, size: +(blob.size / 1048576).toFixed(2), params: P };
    }
  } catch (e) {
    log(T('log.failed', { msg: (e && e.message) || String(e) }));
    stat(T('stat.failed', { msg: (e && e.message) || String(e) }));
    console.error(e);
    window.__lastEditError = String((e && e.message) || e);
  } finally {
    ED_STATE.busy = false; ED.apply.disabled = false;
    el.stop.disabled = true;
  }
}

for (const k of ['feather', 'choke', 'spill', 'specks']) {
  ED[k].addEventListener('input', () => { editLabels(); schedulePreview(); });
}
ED.tIn.addEventListener('change', () => { ED_STATE.idx = -1; schedulePreview(); });
ED.tOut.addEventListener('change', () => { schedulePreview(); });
ED.bg.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-bg]');
  if (!b) return;
  ED_STATE.bg = b.dataset.bg;
  for (const x of ED.bg.querySelectorAll('button')) x.classList.toggle('on', x === b);
  schedulePreview();
});
ED.apply.addEventListener('click', applyEdits);

// ---------- التهيئة ----------
el.file.addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  S.file = f;
  S.name = f.name;
  S.ready = false;
  S.loading = true;
  S.loadFailed = false;
  updateRunButton();
  stat(T('stat.waitVideo'));
  el.pickLabel.textContent = f.name;
  el.src.src = URL.createObjectURL(f);
  let guard = 0;
  await new Promise((res) => {
    guard = setTimeout(res, 12000);
    if (el.src.readyState >= 1) return res();
    el.src.addEventListener('loadedmetadata', res, { once: true });
  });
  clearTimeout(guard);
  if (!(el.src.videoWidth > 0)) {
    S.loading = false;
    S.loadFailed = true;
    updateRunButton();
    stat(T('stat.videoFail'));
    log(T('stat.videoFail') + ' ' + f.name);
    return;
  }
  S.duration = el.src.duration || 0;
  S.vw = el.src.videoWidth; S.vh = el.src.videoHeight;
  S.metaData = { w: S.vw, h: S.vh, dur: S.duration.toFixed(1), mb: (f.size / 1048576).toFixed(1) };
  // مقاس الاستيدج على نسبة الفيديو نفسه، بحد أقصى للارتفاع
  if (S.vw && S.vh) {
    const ar = S.vw / S.vh;
    const wrap = document.querySelector('.stagewrap');
    if (wrap) {
      wrap.style.setProperty('--ar', ar.toFixed(4));
      wrap.style.setProperty('--stageH', ar < 0.9 ? '200px' : '240px');
    }
  }
  renderMeta();
  S.ready = true;
  S.loading = false;
  S.loadFailed = false;
  S.hasRendered = false;
  updateRunButton();
  stat(T('stat.ready'));
  setStage('idle');
  if (el.matteFig) el.matteFig.classList.add('hide');
  log(T('log.read', { w: S.vw, h: S.vh, dur: S.duration.toFixed(2) }));
});

if (el.change) el.change.addEventListener('click', () => el.file.click());
el.run.addEventListener('click', () => {
  render().catch((e) => {
    S.running = false;
    updateRunButton();
    el.stop.disabled = true;
    const msg = (e && e.message) || String(e);
    stat(T('stat.failed', { msg }));
    log(T('log.failed', { msg }));
    console.error(e);
  });
});
el.stop.addEventListener('click', () => { S.cancelled = true; el.stop.disabled = true; });

window.__app = { S, el, render, loadModel };
window.__setLr = (v) => { LR_TARGET = v; };
window.__setQuality = (v) => { el.quality.value = String(v); };
updateRunButton();
setStage('idle');
selectTab('result');
log(T('log.ready'));
log('viewport ' + window.innerWidth + 'x' + window.innerHeight + ' · dpr ' + (window.devicePixelRatio || 1) + ' · bar ' + Math.round((document.querySelector('.bar') || { getBoundingClientRect: () => ({ bottom: -1 }) }).getBoundingClientRect().bottom));
