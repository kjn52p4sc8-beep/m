// フレームを固定タイムラインで描画し、FFmpegでMP4に書き出す。
//   node scripts/render.mjs              … 本番 1080x1920 / 30fps / H.264 → output/nobunaga_chatgpt.mp4
//   node scripts/render.mjs --preview    … 540x960 の軽量プレビュー → build/preview.mp4
//   node scripts/render.mjs --stills 0.5,2.6  … 指定秒の静止画 → build/stills/
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer, ROOT } from './serve.mjs';
import { DURATION, ANIM_FPS, FPS, WIDTH, HEIGHT } from '../src/timeline.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = await import('playwright'));
}

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const stillsArg = args.includes('--stills') ? args[args.indexOf('--stills') + 1] : null;
const scale = preview ? 0.5 : Number(process.env.SCALE || 1);
const W = Math.round(WIDTH * scale);
const H = Math.round(HEIGHT * scale);
const outFile = preview ? path.join(ROOT, 'build/preview.mp4') : path.join(ROOT, 'output/nobunaga_chatgpt.mp4');
const audio = path.join(ROOT, 'build/audio.wav');

fs.mkdirSync(path.join(ROOT, 'build/stills'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'output'), { recursive: true });

const server = await startServer();
const port = server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text());
});
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`http://127.0.0.1:${port}/src/index.html?capture=1&scale=${scale}`);
await page.evaluate(() => window.SHORT.ready);

async function shot(t) {
  await page.evaluate((tt) => window.SHORT.renderAt(tt), t);
  return page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
}

if (stillsArg) {
  for (const s of stillsArg.split(',')) {
    const t = Number(s);
    const buf = await shot(t);
    const f = path.join(ROOT, `build/stills/t${t.toFixed(2).padStart(5, '0')}.png`);
    fs.writeFileSync(f, buf);
    console.log('still', f);
  }
} else {
  if (!fs.existsSync(audio)) {
    console.error('build/audio.wav がありません。先に npm run audio を実行してください。');
    process.exit(1);
  }
  const steps = Math.round(DURATION * ANIM_FPS);
  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(ANIM_FPS), '-c:v', 'png', '-i', '-',
    '-i', audio,
    '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11',
    '-vf', `fps=${FPS},format=yuv420p`,
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', preview ? 'veryfast' : 'slow', '-crf', preview ? '26' : '17',
    '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-t', String(DURATION),
    '-movflags', '+faststart',
    outFile,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = 0; i < steps; i++) {
    const buf = await shot(i / ANIM_FPS + 1e-4);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 15 === 0) {
      const el = (Date.now() - t0) / 1000;
      process.stdout.write(`\r${i}/${steps} コマ  ${el.toFixed(0)}秒経過  残り約${((el / (i + 1)) * (steps - i - 1)).toFixed(0)}秒   `);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log(`\n書き出し完了: ${outFile}`);
}
await browser.close();
server.close();
