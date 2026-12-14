// فك ضغط الفيديو من mp4/mov بـ WebCodecs + mp4box — فريم ورا فريم بالترتيب، من غير seek.
import { createFile, DataStream } from './vendor/mp4box/mp4box.all.mjs';

export const hasWebCodecs = () =>
  typeof VideoDecoder !== 'undefined' && typeof EncodedVideoChunk !== 'undefined';

function descriptionFor(file, trackId) {
  const trak = file.getTrackById(trackId);
  if (!trak || !trak.mdia || !trak.mdia.minf || !trak.mdia.minf.stbl) return null;
  for (const entry of trak.mdia.minf.stbl.stsd.entries) {
    const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    if (box) {
      const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
      box.write(stream);
      return new Uint8Array(stream.buffer, 8); // شيل هيدر البوكس (8 بايت)
    }
  }
  return null;
}

function rotationFromMatrix(m) {
  if (!m || m.length < 9) return 0;
  const [a, b, , c, d] = m;
  const near = (x, y) => Math.abs(x - y) < 1e-3;
  if (near(a, 1) && near(d, 1)) return 0;
  if (near(a, -1) && near(d, -1)) return 180;
  if (near(a, 0) && near(d, 0)) return near(b, 1) && near(c, -1) ? 90 : 270;
  return 0;
}

export class Mp4FrameSource {
  constructor() {
    this.queue = [];
    this.i = 0;
    this.done = false;
    this.error = null;
    this.wake = null;
    this.flushed = false;
    this.frames = 0;
  }

  static async create(arrayBuffer) {
    const src = new Mp4FrameSource();
    const file = createFile();
    const ready = new Promise((resolve, reject) => {
      file.onReady = (info) => {
        const track = (info.videoTracks || [])[0];
        if (!track) return reject(new Error('الملف مفيهوش مسار فيديو.'));
        file.setExtractionOptions(track.id, null, { nbSamples: 1000000 });
        file.start();
        resolve({ info, track });
      };
      file.onError = (e) => reject(new Error('فشل قراءة MP4: ' + e));
    });
    file.onSamples = (id, user, samples) => {
      for (const s of samples) src.samples.push(s);
    };
    src.samples = [];
    const buf = arrayBuffer.slice(0);
    buf.fileStart = 0;
    file.appendBuffer(buf);
    file.flush();
    const { info, track } = await ready;

    src.info = info;
    src.track = track;
    src.rotation = rotationFromMatrix(track.matrix);
    const codedW = track.video ? track.video.width : track.track_width;
    const codedH = track.video ? track.video.height : track.track_height;
    const rot = src.rotation;
    src.displayW = (rot === 90 || rot === 270) ? codedH : codedW;
    src.displayH = (rot === 90 || rot === 270) ? codedW : codedH;
    src.codec = track.codec;
    src.fps = track.nb_samples && track.duration ? +(track.nb_samples / (track.duration / track.timescale)).toFixed(3) : 30;
    if (!src.samples.length) throw new Error('مفيش فريمات اتقريت من الملف.');
    src.description = descriptionFor(file, track.id);

    const cfg = {
      codec: track.codec,
      codedWidth: codedW,
      codedHeight: codedH,
      optimizeForLatency: true,
    };
    if (src.description) cfg.description = src.description;
    const support = await VideoDecoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
    if (!support.supported) throw new Error('المتصفح مش قادر يفك ترميز ' + track.codec);

    src.dec = new VideoDecoder({
      output: (frame) => {
        src.frames++;
        src.queue.push(frame);
        const w = src.wake; src.wake = null; if (w) w();
      },
      error: (e) => {
        src.error = e;
        const w = src.wake; src.wake = null; if (w) w();
      },
    });
    src.dec.configure(cfg);
    return src;
  }

  get frameCount() { return this.samples.length; }

  _feed(s) {
    const chunk = new EncodedVideoChunk({
      type: s.is_sync ? 'key' : 'delta',
      timestamp: Math.round((s.cts * 1e6) / s.timescale),
      duration: Math.round((s.duration * 1e6) / s.timescale),
      data: s.data,
    });
    this.dec.decode(chunk);
  }

  async next() {
    if (this.queue.length) return this.queue.shift();
    if (this.error) throw new Error('فشل فك الفيديو: ' + (this.error.message || this.error));
    if (this.i >= this.samples.length && this.flushed && this.done) return null;
    while (this.queue.length === 0) {
      while (this.i < this.samples.length && this.dec.decodeQueueSize < 12) this._feed(this.samples[this.i++]);
      if (this.i >= this.samples.length && !this.flushed) {
        this.flushed = true;
        this.dec.flush().then(() => { this.done = true; const w = this.wake; this.wake = null; if (w) w(); })
          .catch((e) => { this.error = e; const w = this.wake; this.wake = null; if (w) w(); });
      }
      if (this.error) throw new Error('فشل فك الفيديو: ' + (this.error.message || this.error));
      if (this.queue.length === 0) {
        if (this.done) return null;
        await new Promise((r) => { this.wake = r; });
        if (this.error) throw new Error('فشل فك الفيديو: ' + (this.error.message || this.error));
      }
    }
    return this.queue.shift();
  }

  close() {
    try { for (const f of this.queue) f.close(); } catch (e) { }
    this.queue = [];
    try { this.dec.close(); } catch (e) { }
  }
}

// رسم فريم مع مراعاة دوران الفيديو (موبايل)
export function drawFrame(ctx, frame, w, h, rotation) {
  if (!rotation) { ctx.drawImage(frame, 0, 0, w, h); return; }
  ctx.save();
  if (rotation === 90) { ctx.translate(w, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(frame, 0, 0, h, w); }
  else if (rotation === 180) { ctx.translate(w, h); ctx.rotate(Math.PI); ctx.drawImage(frame, 0, 0, w, h); }
  else { ctx.translate(0, h); ctx.rotate(-Math.PI / 2); ctx.drawImage(frame, 0, 0, h, w); }
  ctx.restore();
}

// مسار الصوت من MP4: بنمرّر الحزم المضغوطة زي ما هي (AAC) بدل ما نفكها ونعيد ترميزها.
function audioDescription(file, trackId) {
  const trak = file.getTrackById(trackId);
  if (!trak || !trak.mdia || !trak.mdia.minf || !trak.mdia.minf.stbl) return null;
  for (const entry of trak.mdia.minf.stbl.stsd.entries) {
    const esds = entry.esds;
    if (!esds) continue;
    const stack = [esds.esd];
    while (stack.length) {
      const node = stack.shift();
      if (!node) continue;
      if (node.data && node.data.length >= 2) return new Uint8Array(node.data);
      if (node.descs) for (const d of node.descs) stack.push(d);
    }
  }
  return null;
}

export class Mp4AudioSource {
  constructor(file, track, samples) {
    this.track = track;
    this.samples = samples;
    this.codec = track.codec;
    this.timescale = track.timescale || 1000;
    this.sampleRate = track.audio ? track.audio.sample_rate : 48000;
    this.channels = track.audio ? track.audio.channel_count : 2;
    this.duration = track.duration ? track.duration / this.timescale : 0;
    this.description = audioDescription(file, track.id);
  }

  static async create(arrayBuffer) {
    const file = createFile();
    const ready = new Promise((resolve, reject) => {
      file.onReady = (info) => {
        const track = (info.audioTracks || [])[0];
        if (!track) return reject(new Error('مفيش مسار صوت.'));
        file.setExtractionOptions(track.id, null, { nbSamples: 1000000 });
        file.start();
        resolve(track);
      };
      file.onError = (e) => reject(new Error('فشل قراءة الصوت: ' + e));
    });
    const samples = [];
    file.onSamples = (id, user, ss) => { for (const s of ss) samples.push(s); };
    const buf = arrayBuffer.slice(0);
    buf.fileStart = 0;
    file.appendBuffer(buf);
    file.flush();
    const track = await ready;
    return new Mp4AudioSource(file, track, samples);
  }
}
