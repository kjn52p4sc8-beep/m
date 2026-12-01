// 効果音とBGMを外部素材なしで合成し、build/audio.wav（48kHz/16bit/ステレオ）を作る。
// セリフ音声は使わない（字幕を焼き込み）。無音の間もタイムラインどおりに残す。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DURATION, SFX, MUSIC } from '../src/timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SR = 48000;
const N = Math.round(DURATION * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);
const MUS_L = new Float32Array(N);
const MUS_R = new Float32Array(N);

let seed = 12345;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const noise = () => rnd() * 2 - 1;

function add(buf, bufR, t, samples, gain = 1, pan = 0) {
  const s0 = Math.round(t * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < samples.length; i++) {
    const j = s0 + i;
    if (j < 0 || j >= N) continue;
    buf[j] += samples[i] * gl;
    bufR[j] += samples[i] * gr;
  }
}
const sfx = (t, s, g, p) => add(L, R, t, s, g, p);
const mus = (t, s, g, p) => add(MUS_L, MUS_R, t, s, g, p);

function gen(dur, fn) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fn(i / SR, i);
  return out;
}
function lowpass(x, fc) {
  const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
  let y = 0;
  return x.map((v) => (y += a * (v - y)));
}
function highpass(x, fc) {
  const lp = lowpass(x, fc);
  return x.map((v, i) => v - lp[i]);
}
// 減衰する正弦の束（ブロック同士がぶつかる音など）
function modal(modes, dur = 0.2) {
  return gen(dur, (t) => modes.reduce((s, [f, a, tau]) => s + a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / tau), 0) * Math.min(1, t / 0.0008));
}
function env(t, a, d) {
  return Math.min(1, t / a) * Math.exp(-t / d);
}

// ---------------------------------------------------------------- 効果音
const S = {
  notify: () => {
    const tone = (f, t0) => gen(0.7, (t) => (t < t0 ? 0 : env(t - t0, 0.003, 0.22) * (Math.sin(2 * Math.PI * f * (t - t0)) + 0.3 * Math.sin(4 * Math.PI * f * (t - t0)) + 0.1 * Math.sin(6.01 * Math.PI * f * (t - t0)))));
    const a = tone(1318.5, 0);
    const b = tone(1975.5, 0.11);
    return a.map((v, i) => 0.5 * v + 0.55 * b[i]);
  },
  pon: () => lowpass(gen(0.5, (t) => env(t, 0.004, 0.09) * Math.sin(2 * Math.PI * (1046 - 120 * t) * t)), 2500),
  tap: () => highpass(gen(0.03, (t) => noise() * Math.exp(-t / 0.004)), 2000).map((v, i) => v + 0.3 * Math.sin((2 * Math.PI * 2600 * i) / SR) * Math.exp(-i / SR / 0.006)),
  read: () => gen(0.12, (t) => env(t, 0.002, 0.03) * Math.sin(2 * Math.PI * 1600 * t)),
  send: () => {
    const w = lowpass(gen(0.18, (t) => noise() * Math.sin((Math.PI * t) / 0.18)), 3000);
    const blip = gen(0.18, (t) => env(t, 0.002, 0.04) * Math.sin(2 * Math.PI * (900 + 2600 * t) * t));
    return w.map((v, i) => 0.35 * v + 0.5 * blip[i]);
  },
  setdown: () => modal([[1850, 0.5, 0.02], [3300, 0.3, 0.012], [190, 0.6, 0.04]], 0.15),
  grab: () => {
    const w = lowpass(gen(0.12, (t) => noise() * Math.sin((Math.PI * t) / 0.12)), 1800);
    const c = modal([[2100, 0.5, 0.015], [3700, 0.25, 0.01]], 0.1);
    return w.map((v, i) => 0.5 * v + (i > 3500 ? c[i - 3500] || 0 : 0));
  },
  creak: () => {
    // 首のポッチが回るカチカチ
    const out = new Float32Array(Math.round(1.25 * SR));
    for (let k = 0; k < 18; k++) {
      const c = modal([[2900 + rnd() * 400, 0.4, 0.004], [1500, 0.2, 0.006]], 0.03);
      const o = Math.round(k * 0.068 * SR);
      c.forEach((v, i) => o + i < out.length && (out[o + i] += v));
    }
    return out;
  },
  stand: () => {
    const c = modal([[1600, 0.4, 0.02], [260, 0.5, 0.05]], 0.15);
    const r = lowpass(gen(0.3, (t) => noise() * env(t, 0.03, 0.1)), 1200);
    return r.map((v, i) => 0.5 * v + (c[i] || 0));
  },
  swoosh: () => {
    let ph = 0;
    const raw = gen(0.45, (t) => noise() * Math.sin((Math.PI * t) / 0.45) ** 2);
    // 掃引バンドパス（簡易）
    let lp1 = 0;
    let lp2 = 0;
    return raw.map((v, i) => {
      const t = i / SR;
      const fc = 400 + 2600 * Math.sin((Math.PI * t) / 0.45);
      const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
      lp1 += a * (v - lp1);
      lp2 += (a * 0.5) * (lp1 - lp2);
      ph += 1;
      return (lp1 - lp2) * 2.2;
    });
  },
  step: () => modal([[2300 + rnd() * 300, 0.45, 0.008], [880, 0.35, 0.015], [5200, 0.12, 0.004]], 0.06),
  clack: () => modal([[1200, 0.5, 0.03], [2400, 0.3, 0.015], [150, 0.5, 0.05]], 0.2),
  shoji: () => {
    const slide = lowpass(gen(0.2, (t) => noise() * Math.min(1, t / 0.02) * (t < 0.15 ? 1 : Math.exp(-(t - 0.15) / 0.02))), 900);
    const knock = modal([[310, 0.9, 0.06], [720, 0.5, 0.04], [1500, 0.25, 0.02]], 0.35);
    const out = new Float32Array(Math.round(0.6 * SR));
    slide.forEach((v, i) => (out[i] += v * 1.3));
    const o = Math.round(0.14 * SR);
    knock.forEach((v, i) => (out[o + i] += v));
    return out;
  },
  hit: () => gen(1.2, (t) => env(t, 0.003, 0.35) * Math.sin(2 * Math.PI * (62 + 50 * Math.exp(-t / 0.05)) * t) + 0.25 * noise() * Math.exp(-t / 0.03)),
  setsword: () => modal([[2500, 0.3, 0.12], [3720, 0.22, 0.09], [5130, 0.12, 0.06], [400, 0.3, 0.03]], 0.4),
  msg: () => gen(0.25, (t) => env(t, 0.004, 0.06) * (Math.sin(2 * Math.PI * 740 * t) + 0.5 * Math.sin(2 * Math.PI * 1110 * t))),
  pocket: () => lowpass(gen(0.3, (t) => noise() * env(t, 0.05, 0.08)), 800),
  buzz: () => gen(0.55, (t) => ((t % 0.28) < 0.16 ? 1 : 0) * Math.sign(Math.sin(2 * Math.PI * 155 * t)) * 0.25 * Math.min(1, (t % 0.28) / 0.01)).map((v, i, a) => v),
  puff: () => highpass(gen(0.22, (t) => noise() * env(t, 0.01, 0.06)), 700),
  birds: () => {
    const out = new Float32Array(Math.round(3.4 * SR));
    const chirp = (t0, f0, f1, d) => {
      const o = Math.round(t0 * SR);
      const n = Math.round(d * SR);
      let ph = 0;
      for (let i = 0; i < n && o + i < out.length; i++) {
        const x = i / n;
        const f = f0 + (f1 - f0) * x;
        ph += (2 * Math.PI * f) / SR;
        out[o + i] += Math.sin(ph) * Math.sin(Math.PI * x) * 0.5;
      }
    };
    const times = [0.15, 0.32, 0.9, 1.05, 1.2, 1.9, 2.05, 2.7, 2.86];
    times.forEach((t, k) => chirp(t, 3200 + (k % 3) * 400, 4600 - (k % 2) * 900, 0.08 + (k % 2) * 0.03));
    return out;
  },
};
const GAIN = { notify: 0.75, pon: 0.32, tap: 0.22, read: 0.18, send: 0.4, setdown: 0.5, grab: 0.5, creak: 0.14, stand: 0.5, swoosh: 0.5, step: 0.42, clack: 0.5, shoji: 0.7, hit: 0.42, setsword: 0.3, msg: 0.35, pocket: 0.3, buzz: 0.25, puff: 0.35, birds: 0.3 };
const PAN = { pon: 0.35, shoji: 0.15, step: -0.1, birds: 0.3 };

for (const e of SFX) {
  sfx(e.t, S[e.type](), (GAIN[e.type] ?? 0.4) * (e.gain ?? 1), PAN[e.type] ?? 0);
}

// ---------------------------------------------------------------- BGM（琴風）
function koto(freq, dur = 1.6, bright = 0.5) {
  const n = Math.round(dur * SR);
  const p = Math.max(2, Math.round(SR / freq));
  const buf = new Float32Array(p);
  for (let i = 0; i < p; i++) buf[i] = noise() * (0.5 + 0.5 * bright);
  const out = new Float32Array(n);
  let idx = 0;
  const damp = 0.996;
  for (let i = 0; i < n; i++) {
    const a = buf[idx];
    const b = buf[(idx + 1) % p];
    const v = damp * (bright * a + (1 - bright) * 0.5 * (a + b));
    buf[idx] = v;
    out[i] = a;
    idx = (idx + 1) % p;
  }
  // 撥のアタック
  for (let i = 0; i < 200; i++) out[i] *= i / 200;
  return out;
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 都節音階（D, Eb, G, A, Bb）
const MIYAKO = [62, 63, 67, 69, 70, 74, 75, 79];
const YO = [62, 64, 67, 69, 71, 74, 76, 79, 81];
function taiko(t, g = 0.5) {
  mus(t, gen(0.6, (tt) => env(tt, 0.002, 0.18) * Math.sin(2 * Math.PI * (70 + 60 * Math.exp(-tt / 0.03)) * tt)), g);
}
function drone(t0, t1, midi, g) {
  mus(t0, gen(t1 - t0, (t) => Math.min(1, t / 0.3, (t1 - t0 - t) / 0.05) * (Math.sin(2 * Math.PI * hz(midi) * t) + 0.3 * Math.sin(4 * Math.PI * hz(midi) * t))), g);
}
for (const sec of MUSIC) {
  const { t0, t1, mood } = sec;
  if (mood === 'night') {
    const pat = [0, 1, 0, 2, 3, 2, 1, 0, 4, 3, 1, 0];
    drone(t0, t1, 38, 0.05);
    for (let i = 0, t = t0; t < t1 - 0.2; i++, t += 0.43) mus(t, koto(hz(MIYAKO[pat[i % pat.length]] - 12), 1.4, 0.45), 0.4, -0.2);
  } else if (mood === 'drive') {
    const pat = [0, 2, 1, 2, 0, 3, 4, 3, 5, 4, 3, 2];
    drone(t0, t1, 38, 0.05);
    for (let i = 0, t = t0; t < t1 - 0.1; i++, t += 0.215) mus(t, koto(hz(MIYAKO[pat[i % pat.length]]), 0.9, 0.55), 0.3, 0.15 * Math.sin(i));
    for (let t = t0; t < t1 - 0.1; t += 0.86) taiko(t, 0.16);
  } else if (mood === 'tense') {
    drone(t0, t1, 39, 0.08);
    for (let i = 0, t = t0 + 0.15; t < t1 - 0.05; i++, t += 0.1) mus(t, koto(hz(MIYAKO[i % 2] - 12), 0.4, 0.6), 0.1 + 0.08 * ((t - t0) / (t1 - t0)), -0.1);
  } else if (mood === 'morning') {
    const pat = [4, 5, 6, 5, 4, 2, 3, 4, 7, 6, 5];
    for (let i = 0, t = t0 + 0.05; t < t1 - 0.2; i++, t += 0.32) mus(t, koto(hz(YO[pat[i % pat.length]]), 1.6, 0.6), 0.34, 0.2 * Math.sin(i * 1.3));
  }
  // 区間の終わりはきっぱり止める（短いフェード）
  const e = Math.round(t1 * SR);
  const f = Math.round(0.03 * SR);
  for (let i = e - f; i < N; i++) {
    if (i < 0) continue;
    const next = MUSIC.find((m) => m.t0 * SR > e - f && m.t0 * SR <= i);
    if (next) break;
    const k = i < e ? (e - i) / f : 0;
    MUS_L[i] *= k;
    MUS_R[i] *= k;
  }
}

// ---------------------------------------------------------------- 夜のルームトーン（ろうそくのパチッ）
const roomEnd = 26.0;
{
  let b = 0;
  for (let i = 0; i < roomEnd * SR; i++) {
    b = 0.995 * b + 0.02 * noise();
    const v = b * 0.05;
    L[i] += v;
    R[i] += v;
  }
  for (let t = 0.7; t < roomEnd; t += 0.9 + rnd() * 1.6) sfx(t, highpass(gen(0.02, (tt) => noise() * Math.exp(-tt / 0.003)), 1500), 0.06, rnd() - 0.5);
}

// ---------------------------------------------------------------- ミックスと簡易リバーブ
const out = [new Float32Array(N), new Float32Array(N)];
for (let i = 0; i < N; i++) {
  out[0][i] = L[i] + MUS_L[i];
  out[1][i] = R[i] + MUS_R[i];
}
function reverb(x, wet, dSec) {
  const ds = dSec.map((d) => Math.round(d * SR));
  const y = new Float32Array(x.length);
  for (const d of ds) {
    const buf = new Float32Array(d);
    let k = 0;
    for (let i = 0; i < x.length; i++) {
      const v = buf[k];
      buf[k] = x[i] + v * 0.72;
      y[i] += v / ds.length;
      k = (k + 1) % d;
    }
  }
  return x.map((v, i) => v + wet * y[i]);
}
out[0] = reverb(out[0], 0.22, [0.0297, 0.0371, 0.0411, 0.0437]);
out[1] = reverb(out[1], 0.22, [0.0311, 0.0353, 0.0427, 0.0451]);
let peak = 0;
for (const ch of out) for (const v of ch) peak = Math.max(peak, Math.abs(v));
const norm = 0.89 / peak;

const data = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  for (let c = 0; c < 2; c++) {
    const v = Math.max(-1, Math.min(1, out[c][i] * norm));
    data.writeInt16LE(Math.round(v * 32767), i * 4 + c * 2);
  }
}
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0);
hdr.writeUInt32LE(36 + data.length, 4);
hdr.write('WAVE', 8);
hdr.write('fmt ', 12);
hdr.writeUInt32LE(16, 16);
hdr.writeUInt16LE(1, 20);
hdr.writeUInt16LE(2, 22);
hdr.writeUInt32LE(SR, 24);
hdr.writeUInt32LE(SR * 4, 28);
hdr.writeUInt16LE(4, 32);
hdr.writeUInt16LE(16, 34);
hdr.write('data', 36);
hdr.writeUInt32LE(data.length, 40);
fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'build/audio.wav'), Buffer.concat([hdr, data]));
console.log(`build/audio.wav を作成（${DURATION}秒, ピーク正規化 ${(20 * Math.log10(norm)).toFixed(1)}dB）`);
