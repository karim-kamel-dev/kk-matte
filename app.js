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
  if (el.runLabel) el.runLabel.textContent = T(S.hasRendered ? 'btn.rerun' : 'btn.run');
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
  if (S.running || !S.file) return;
  S.running = true; S.cancelled = false;
  el.run.disabled = true; el.stop.disabled = false;
  el.resultPanel.classList.add('hide');
  el.downloads.innerHTML = '';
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
      el.resultPanel.classList.remove('hide');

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
    el.run.disabled = !S.ready;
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
  for (const r of S.results) {
    const url = URL.createObjectURL(r.blob);
    S.objectUrls.push(url);
    const a = document.createElement('a');
    a.className = 'dl'; a.href = url; a.download = r.name;
    const mb = (r.blob.size / 1048576).toFixed(1);
    const label = T(r.labelKey, r.vars || {});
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

// ---------- التهيئة ----------
el.file.addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  S.file = f;
  S.name = f.name;
  el.pickLabel.textContent = f.name;
  el.src.src = URL.createObjectURL(f);
  await new Promise((res) => {
    if (el.src.readyState >= 1) return res();
    el.src.addEventListener('loadedmetadata', res, { once: true });
  });
  S.duration = el.src.duration || 0;
  S.vw = el.src.videoWidth; S.vh = el.src.videoHeight;
  S.metaData = { w: S.vw, h: S.vh, dur: S.duration.toFixed(1), mb: (f.size / 1048576).toFixed(1) };
  renderMeta();
  S.ready = true;
  S.hasRendered = false;
  updateRunButton();
  el.resultPanel.classList.add('hide');
  el.downloads.innerHTML = '';
  el.run.disabled = false;
  log(T('log.read', { w: S.vw, h: S.vh, dur: S.duration.toFixed(2) }));
});

el.run.addEventListener('click', render);
el.stop.addEventListener('click', () => { S.cancelled = true; el.stop.disabled = true; });

window.__app = { S, el, render, loadModel };
window.__setLr = (v) => { LR_TARGET = v; };
window.__setQuality = (v) => { el.quality.value = String(v); };
updateRunButton();
log(T('log.ready'));
