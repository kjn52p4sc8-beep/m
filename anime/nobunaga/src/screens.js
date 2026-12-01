// スマホ・タブレットの画面、掛け軸、字幕を2Dキャンバスで描く（日本語フォントで合成）。
// 公式ロゴは使わない。アイコンは汎用の図形のみ。

export const FONT = '"IPAPGothic","IPAGothic","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic UI","Yu Gothic","Meiryo","Noto Sans CJK JP",sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function font(px, bold = true) {
  return `${bold ? 'bold ' : ''}${px}px ${FONT}`;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// 色付きの部分文字列を含む1行を描く: segs = [[text,color],...]
function drawSegs(ctx, segs, x, y, align = 'left') {
  let total = 0;
  for (const [s] of segs) total += ctx.measureText(s).width;
  let cx = align === 'center' ? x - total / 2 : x;
  ctx.textAlign = 'left';
  for (const [s, c] of segs) {
    ctx.fillStyle = c;
    ctx.fillText(s, cx, y);
    cx += ctx.measureText(s).width;
  }
}

function wallpaper(ctx, W, H, morning) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (morning) {
    g.addColorStop(0, '#22304f');
    g.addColorStop(1, '#4a2f4f');
  } else {
    g.addColorStop(0, '#0d1630');
    g.addColorStop(1, '#2a1838');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 青海波
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 4;
  const r = 70;
  for (let row = 0; row < H / (r * 0.5) + 2; row++) {
    for (let col = -1; col < W / (r * 2) + 2; col++) {
      const cx = col * r * 2 + (row % 2) * r;
      const cy = row * r * 0.5;
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (r * k) / 3, Math.PI, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }
}

function aiIcon(ctx, x, y, s) {
  // 汎用アイコン：黒い角丸＋白いきらめき（公式ロゴではない）
  rr(ctx, x, y, s, s, s * 0.24);
  ctx.fillStyle = '#16181d';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  const cx = x + s / 2;
  const cy = y + s / 2;
  const a = s * 0.32;
  const b = s * 0.07;
  ctx.beginPath();
  ctx.moveTo(cx, cy - a);
  ctx.quadraticCurveTo(cx + b, cy - b, cx + a, cy);
  ctx.quadraticCurveTo(cx + b, cy + b, cx, cy + a);
  ctx.quadraticCurveTo(cx - b, cy + b, cx - a, cy);
  ctx.quadraticCurveTo(cx - b, cy - b, cx, cy - a);
  ctx.fill();
}

// ---------------------------------------------------------------- スマホ
// state.mode: off | lock | chat | chatMorning
export function drawPhone(ctx, W, H, st) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (st.mode === 'off') {
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return;
  }
  if (st.mode === 'lock') drawLock(ctx, W, H, st);
  else drawChat(ctx, W, H, st);
  ctx.restore();
}

function drawLock(ctx, W, H, st) {
  wallpaper(ctx, W, H, st.morning);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = font(40);
  ctx.fillText(st.date, W / 2, H * 0.085);
  ctx.font = `200px ${FONT}`;
  ctx.fillText(st.clock, W / 2, H * 0.19);

  // 通知バナー
  const p = clamp01(st.banner);
  if (p > 0) {
    const e = 1 - Math.pow(1 - p, 3);
    const by = H * 0.235 - (1 - e) * 220;
    ctx.globalAlpha = e;
    const bx = 40;
    const bw = W - 80;
    const bh = 250;
    rr(ctx, bx, by, bw, bh, 54);
    ctx.fillStyle = 'rgba(245,246,250,0.94)';
    ctx.fill();
    aiIcon(ctx, bx + 40, by + 44, 112);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111';
    ctx.font = font(52);
    ctx.fillText('ChatGPT', bx + 182, by + 100);
    ctx.fillStyle = '#777';
    ctx.font = font(38, false);
    ctx.textAlign = 'right';
    ctx.fillText('いま', bx + bw - 44, by + 98);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c4281c';
    ctx.font = font(64);
    ctx.fillText('未来の記録を受信', bx + 182, by + 190);
    ctx.globalAlpha = 1;
  }

  // 本文（大きく）
  const q = clamp01(st.big);
  if (q > 0) {
    ctx.globalAlpha = q;
    const cy = H * 0.37 + (1 - q) * 40;
    const ch = 560;
    rr(ctx, 40, cy, W - 80, ch, 54);
    ctx.fillStyle = 'rgba(8,10,18,0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = font(100);
    drawSegs(ctx, [['今夜、', '#ffffff']], W / 2, cy + 165, 'center');
    drawSegs(ctx, [['明智光秀', '#ffd24a'], ['が', '#ffffff']], W / 2, cy + 305, 'center');
    ctx.font = font(92);
    drawSegs(ctx, [['本能寺', '#ff6a5a'], ['を襲撃します。', '#ffffff']], W / 2, cy + 445, 'center');
    ctx.globalAlpha = 1;
  }
  // ホームバー
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  rr(ctx, W / 2 - 150, H - 40, 300, 12, 6);
  ctx.fill();
}

function wrapChars(ctx, text, maxW) {
  const lines = [];
  let cur = '';
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      lines.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}

function bubble(ctx, W, y, text, side, opts = {}) {
  ctx.font = font(opts.size || 54, false);
  const maxW = W * 0.66;
  const lines = wrapChars(ctx, text, maxW);
  const lh = (opts.size || 54) * 1.3;
  let tw = 0;
  for (const l of lines) tw = Math.max(tw, ctx.measureText(l).width);
  const padX = 40;
  const padY = 30;
  const bw = tw + padX * 2;
  const bh = lines.length * lh + padY * 2 - (lh - (opts.size || 54)) ;
  const x = side === 'right' ? W - 50 - bw : 170;
  rr(ctx, x, y, bw, bh, 44);
  ctx.fillStyle = side === 'right' ? '#b8322a' : '#ffffff';
  ctx.fill();
  ctx.fillStyle = side === 'right' ? '#ffffff' : '#1d1d1f';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x + padX, y + padY + i * lh));
  ctx.textBaseline = 'alphabetic';
  return { x, y, w: bw, h: bh };
}

function avatar(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#22325e';
  ctx.fill();
  // 銀の兜の簡易アイコン
  ctx.fillStyle = '#c9ced8';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.15, r * 0.5, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(x - r * 0.7, y + r * 0.12, r * 1.4, r * 0.16);
  ctx.strokeStyle = '#e1b54a';
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.55, r * 0.32, 0.15 * Math.PI, 0.85 * Math.PI, true);
  ctx.stroke();
}

function drawChat(ctx, W, H, st) {
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(0, 0, W, H);
  // ヘッダー
  ctx.fillStyle = '#1d2433';
  ctx.fillRect(0, 0, W, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = font(36, false);
  ctx.textAlign = 'left';
  ctx.fillText(st.morning ? '6:02' : '22:15', 60, 70);
  ctx.font = font(80, false);
  ctx.fillText('‹', 40, 200);
  avatar(ctx, 175, 172, 52);
  ctx.font = font(56);
  ctx.fillText('明智光秀', 250, 192);

  // 以前のメッセージ
  ctx.fillStyle = '#8b8478';
  ctx.font = font(34, false);
  ctx.textAlign = 'center';
  ctx.fillText('六月一日', W / 2, 360);
  avatar(ctx, 100, 450, 44);
  const b0 = bubble(ctx, W, 410, '明日の茶会、楽しみにしております。', 'left', { size: 50 });
  ctx.fillStyle = '#8b8478';
  ctx.font = font(32, false);
  ctx.textAlign = 'left';
  ctx.fillText('18:02', b0.x + b0.w + 16, b0.y + b0.h - 6);

  const msg = '光秀、起きておるか？';
  if (st.sent || st.morning) {
    const yb = 760;
    const pop = st.morning ? 1 : clamp01(st.sentP ?? 1);
    ctx.save();
    ctx.globalAlpha = pop;
    const b = bubble(ctx, W, yb + (1 - pop) * 60, msg, 'right', { size: 60 });
    ctx.restore();
    // 既読
    const rp = st.morning ? 1 : clamp01(st.read);
    if (rp > 0) {
      const hl = st.morning ? 0 : clamp01(st.highlight || 0);
      const size = 42 + hl * 16;
      ctx.textAlign = 'right';
      const rx = b.x - 18;
      const ry = b.y + b.h - 50;
      if (hl > 0) {
        ctx.strokeStyle = `rgba(255,200,40,${hl})`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(rx - 50, ry - 18, 92 + hl * 6, 62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = rp;
      ctx.fillStyle = hl > 0.2 ? '#c4281c' : '#6e675c';
      ctx.font = font(size);
      ctx.fillText('既読', rx, ry);
      ctx.font = font(32, false);
      ctx.fillStyle = '#8b8478';
      ctx.fillText('22:15', rx, ry + 48);
      ctx.globalAlpha = 1;
    }
  }

  if (st.morning) {
    const p = clamp01(st.recall);
    if (p > 0) {
      ctx.globalAlpha = p;
      ctx.fillStyle = '#8b8478';
      ctx.font = font(34, false);
      ctx.textAlign = 'center';
      ctx.fillText('六月二日', W / 2, 1065);
      rr(ctx, 60, 1110, W - 120, 250, 60);
      ctx.fillStyle = 'rgba(70,64,56,0.86)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = font(58);
      ctx.fillText('明智光秀が', W / 2, 1210);
      ctx.font = font(54);
      ctx.fillText('メッセージの送信を取り消しました', W / 2, 1300);
      ctx.globalAlpha = 1;
    }
  }

  // 入力欄
  ctx.fillStyle = '#f8f5ee';
  ctx.fillRect(0, H - 300, W, 300);
  rr(ctx, 40, H - 250, W - 220, 120, 60);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#d6cfc0';
  ctx.lineWidth = 3;
  ctx.stroke();
  const typed = st.sent || st.morning ? '' : msg.slice(0, st.typed || 0);
  ctx.textAlign = 'left';
  ctx.font = font(50, false);
  ctx.fillStyle = typed ? '#1d1d1f' : '#a59d90';
  ctx.fillText(typed || 'メッセージ', 90, H - 172);
  if (!st.sent && !st.morning && st.caret) {
    const w = ctx.measureText(typed).width;
    ctx.fillStyle = '#c4281c';
    ctx.fillRect(94 + w, H - 222, 5, 64);
  }
  ctx.beginPath();
  ctx.arc(W - 100, H - 190, 62, 0, Math.PI * 2);
  ctx.fillStyle = typed ? '#c4281c' : '#cfc7b8';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(W - 125, H - 222);
  ctx.lineTo(W - 70, H - 190);
  ctx.lineTo(W - 125, H - 158);
  ctx.closePath();
  ctx.fill();
}

// ---------------------------------------------------------------- タブレット
// state.mode: off | typing | gen | reply
export function drawTablet(ctx, W, H, st) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = st.mode === 'off' ? '#050608' : '#17191e';
  ctx.fillRect(0, 0, W, H);
  if (st.mode === 'off') {
    ctx.restore();
    return;
  }
  // ヘッダー
  aiIcon(ctx, 60, 60, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8e8ea';
  ctx.font = font(52);
  ctx.fillText('ChatGPT', 180, 128);
  ctx.fillStyle = '#80838c';
  ctx.font = font(36, false);
  ctx.fillText('自動返信：明智光秀 宛', 180, 182);
  ctx.fillStyle = '#2a2d34';
  ctx.fillRect(0, 230, W, 4);

  if (st.mode === 'typing') {
    // 入力中（内容は見せない設計だが念のため伏せ字）
    ctx.fillStyle = '#2b2f37';
    rr(ctx, 60, H - 260, W - 120, 160, 50);
    ctx.fill();
    ctx.fillStyle = '#9aa0aa';
    ctx.font = font(52, false);
    ctx.fillText('●●●●●●●', 110, H - 160);
  }

  if (st.mode === 'gen') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = font(96);
    ctx.fillText('ChatGPTが', W / 2, H * 0.36);
    ctx.font = font(116);
    ctx.fillText('返信を生成中', W / 2, H * 0.36 + 150);
    const n = st.dots || 0;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(W / 2 + (i - 1) * 190, H * 0.66, 56, 0, Math.PI * 2);
      ctx.fillStyle = i < n ? '#ffffff' : '#3a3e47';
      ctx.fill();
    }
  }

  if (st.mode === 'reply') {
    const lines = [
      [['『起きておるか？』に', '#ffffff']],
      [['即', '#ffd24a'], ['既読', '#ff6a5a'], ['は、', '#ffffff']],
      [['さすがに怪しい。', '#ffffff']],
    ];
    let left = st.chars ?? 999;
    ctx.font = font(94);
    lines.forEach((segs, li) => {
      const cut = [];
      for (const [s, c] of segs) {
        if (left <= 0) break;
        const take = s.slice(0, left);
        left -= take.length;
        cut.push([take, c]);
      }
      if (cut.length) drawSegs(ctx, cut, 70, H * 0.32 + li * 150, 'left');
    });
    const sg = clamp01(st.sig || 0);
    if (sg > 0) {
      ctx.globalAlpha = sg;
      ctx.fillStyle = '#ffffff';
      ctx.font = font(92);
      ctx.textAlign = 'right';
      ctx.fillText('信長', W * 0.62, H * 0.32 + 3 * 150 + 40);
      // 朱印
      const sx = W * 0.64;
      const sy = H * 0.32 + 3 * 150 - 50;
      rr(ctx, sx, sy, 110, 110, 12);
      ctx.fillStyle = '#c4281c';
      ctx.fill();
      ctx.fillStyle = '#fff3e6';
      ctx.font = font(44);
      ctx.textAlign = 'center';
      ctx.fillText('天下', sx + 55, sy + 50);
      ctx.fillText('布武', sx + 55, sy + 96);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 掛け軸
export function drawScroll(ctx, W, H) {
  ctx.fillStyle = '#efe7d0';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2a4a3a';
  ctx.fillRect(0, 0, W, H * 0.12);
  ctx.fillRect(0, H * 0.88, W, H * 0.12);
  ctx.fillStyle = '#1a1a1a';
  ctx.font = font(W * 0.62);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  '天下布武'.split('').forEach((c, i) => ctx.fillText(c, W / 2, H * 0.22 + i * H * 0.185));
}

// ---------------------------------------------------------------- 障子の光と影
export function drawShojiGlow(ctx, W, H, glow) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (glow <= 0) return;
  const cx = W * 0.5;
  const cy = H * 0.47;
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, W * 0.9);
  g.addColorStop(0, `rgba(205,225,255,${glow})`);
  g.addColorStop(0.5, `rgba(120,160,255,${glow * 0.45})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 兜の影（三日月の前立て）
  ctx.fillStyle = `rgba(0,0,0,${0.85 * glow})`;
  const hx = W * 0.5;
  const hy = H * 0.37;
  const s = W * 0.42;
  ctx.beginPath();
  ctx.arc(hx, hy, s * 0.5, Math.PI, 0);
  ctx.lineTo(hx + s * 0.85, hy + s * 0.35);
  ctx.lineTo(hx - s * 0.85, hy + s * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(hx - s * 0.45, hy + s * 0.3, s * 0.9, s * 1.1);
  ctx.fillRect(hx - s * 0.95, hy + s * 1.3, s * 1.9, H);
  ctx.lineWidth = s * 0.1;
  ctx.strokeStyle = `rgba(0,0,0,${0.85 * glow})`;
  ctx.beginPath();
  ctx.arc(hx, hy - s * 0.75, s * 0.42, 0.1 * Math.PI, 0.9 * Math.PI, true);
  ctx.stroke();
}

// ---------------------------------------------------------------- 字幕・オーバーレイ
export function drawOverlay(ctx, W, H, t, subs, colors) {
  ctx.clearRect(0, 0, W, H);
  const s = W / 1080;
  // ビネット
  const v = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.5, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

  // 画面上部の小さな「歴史IF」
  ctx.save();
  ctx.font = font(40 * s);
  const label = '歴史IF';
  const lw = ctx.measureText(label).width + 48 * s;
  const lx = 64 * s;
  const ly = 168 * s;
  rr(ctx, lx, ly, lw, 66 * s, 33 * s);
  ctx.fillStyle = 'rgba(10,10,14,0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(226,182,80,0.9)';
  ctx.lineWidth = 3 * s;
  ctx.stroke();
  ctx.fillStyle = '#f3d27a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, lx + 24 * s, ly + 35 * s);
  ctx.restore();

  // 字幕（大きく・1行・中央やや左寄り、下端と右端を避ける）
  for (const sub of subs) {
    if (t < sub.t0 || t >= sub.t1) continue;
    const age = t - sub.t0;
    const pop = Math.min(1, age / 0.14);
    const whisper = sub.style === 'whisper';
    const size = (whisper ? 66 : 80) * s;
    const cx = 520 * s;
    const cy = 1380 * s;
    ctx.save();
    ctx.translate(cx, cy);
    const sc = 0.92 + 0.08 * pop;
    ctx.scale(sc, sc);
    ctx.globalAlpha = Math.min(1, 0.35 + pop);
    // 話者名
    ctx.font = font(36 * s);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const nw = ctx.measureText(sub.who).width + 40 * s;
    rr(ctx, -nw / 2, -size * 1.28, nw, 52 * s, 26 * s);
    ctx.fillStyle = colors[sub.who] || '#888';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub.who, 0, -size * 1.28 + 27 * s);
    // 本文
    ctx.font = font(size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 16 * s;
    ctx.strokeStyle = 'rgba(0,0,0,0.92)';
    ctx.strokeText(sub.text, 0, 0);
    ctx.fillStyle = whisper ? '#d9dde6' : '#ffffff';
    ctx.fillText(sub.text, 0, 0);
    ctx.restore();
  }
}
