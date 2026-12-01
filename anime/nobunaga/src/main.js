// capture=1 のときは書き出し用API（window.SHORT）を公開、それ以外は音声付きで全編再生する。
import { Short } from './scene.js';
import { WIDTH, HEIGHT, DURATION, ANIM_FPS } from './timeline.js';
import { FONT } from './screens.js';

const qs = new URLSearchParams(location.search);
const scale = Number(qs.get('scale') || 1);
const capture = qs.get('capture') === '1';
const W = Math.round(WIDTH * scale);
const H = Math.round(HEIGHT * scale);
const stage = document.getElementById('stage');
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;
document.body.classList.add(capture ? 'capture' : 'play');

async function boot() {
  // 日本語フォントを先に読み込む（キャンバス描画で豆腐にならないように）
  await Promise.all([document.fonts.load(`bold 40px ${FONT}`), document.fonts.load(`40px ${FONT}`)]);
  const short = new Short(stage, W, H);
  for (const c of stage.querySelectorAll('canvas')) {
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
  }
  return short;
}

const ready = boot();
window.SHORT = {
  ready: ready.then(() => true),
  async renderAt(t) {
    const s = await ready;
    return s.renderAt(t);
  },
};

if (!capture) {
  ready.then((short) => {
    const fit = () => {
      const k = Math.min(innerWidth / W, innerHeight / H);
      stage.style.transform = `scale(${k})`;
      stage.style.marginLeft = `${(innerWidth - W * k) / 2}px`;
    };
    fit();
    addEventListener('resize', fit);
    const audio = new Audio('../build/audio.wav');
    const btn = document.getElementById('play');
    const seek = document.getElementById('seek');
    const label = document.getElementById('time');
    let last = -1;
    let playing = false;
    let t0 = 0;
    let base = 0;
    const now = () => (playing ? (audio.readyState >= 2 && !audio.paused ? audio.currentTime : base + (performance.now() - t0) / 1000) : base);
    const tick = () => {
      let t = now();
      if (t >= DURATION) {
        // ループ
        base = 0;
        t = 0;
        t0 = performance.now();
        audio.currentTime = 0;
        if (playing) audio.play().catch(() => {});
      }
      const step = Math.floor(t * ANIM_FPS);
      if (step !== last) {
        short.renderAt(t);
        last = step;
        seek.value = String(t);
        label.textContent = `${t.toFixed(1)}s`;
      }
      requestAnimationFrame(tick);
    };
    btn.addEventListener('click', () => {
      playing = !playing;
      if (playing) {
        t0 = performance.now();
        audio.currentTime = base;
        audio.play().catch(() => {});
        btn.textContent = '❚❚ 停止';
      } else {
        base = now();
        audio.pause();
        btn.textContent = '▶ 再生';
      }
    });
    seek.addEventListener('input', () => {
      base = Number(seek.value);
      t0 = performance.now();
      audio.currentTime = base;
      last = -1;
    });
    tick();
  });
}
