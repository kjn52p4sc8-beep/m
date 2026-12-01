// 固定タイムライン：映像（ブラウザ）と音声（Node）の両方から読み込む共通定義。
// 時間はすべて秒。出力は30fps、人形の動きは15コマ/秒（2コマ打ち）のストップモーション。

export const FPS = 30;
export const ANIM_FPS = 15;
export const DURATION = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

// カット割り（開始時刻順）
export const SHOTS = [
  { id: 'A1', start: 0.0, note: 'スマホ大写し・未来の記録を受信' },
  { id: 'A2', start: 2.0, note: '信長の二度見' },
  { id: 'B1', start: 3.9, note: '光秀とのトーク・即既読' },
  { id: 'B2', start: 5.5, note: '障子越しのポン・首だけ振り向く' },
  { id: 'C1', start: 8.4, note: '立ち上がりマントを翻す' },
  { id: 'C2', start: 9.8, note: 'タブレットを立てかけ入力・退場' },
  { id: 'D1', start: 14.3, note: '光秀が障子を開ける' },
  { id: 'D2', start: 15.9, note: '引き：がらんとした部屋' },
  { id: 'D3a', start: 17.0, note: 'タブレット大写し・生成中' },
  { id: 'D3b', start: 18.6, note: '律儀に待つ光秀' },
  { id: 'D3c', start: 20.0, note: '肩越しの生成中' },
  { id: 'E1', start: 21.0, note: '信長の返信' },
  { id: 'E2', start: 23.6, note: '光秀、自分のスマホを見る' },
  { id: 'F1', start: 26.0, note: '朝日・生還' },
  { id: 'F2', start: 27.5, note: '送信取り消し' },
  { id: 'F3', start: 28.7, note: '吹き出しかける' },
  { id: 'F4', start: 29.4, note: '同じ通知音・ループ' },
];

export function shotAt(t) {
  let s = SHOTS[0];
  for (const sh of SHOTS) if (t >= sh.start) s = sh;
  const i = SHOTS.indexOf(s);
  const end = i + 1 < SHOTS.length ? SHOTS[i + 1].start : DURATION;
  return { ...s, end, local: t - s.start, len: end - s.start };
}

// 字幕（原則1行）。style: normal | whisper
export const SUBTITLES = [
  { t0: 2.85, t1: 3.85, who: '信長', text: '……光秀が？' },
  { t0: 7.3, t1: 8.4, who: '信長', text: '……近いのう。' },
  { t0: 10.55, t1: 11.75, who: '家臣', text: '殿、それもお持ちに！' },
  { t0: 11.85, t1: 13.15, who: '信長', text: 'いや。返事を頼んだ。' },
  { t0: 14.6, t1: 15.9, who: '光秀', text: '信長様、覚悟……！' },
  { t0: 24.5, t1: 26.0, who: '光秀', text: '……既読でござったか。', style: 'whisper' },
];

export const SPEAKER_COLORS = {
  信長: '#e0473a',
  光秀: '#7ea6ff',
  家臣: '#7cc47f',
};

// 効果音キュー（音声生成スクリプトが参照）
export const SFX = [
  { t: 0.0, type: 'notify' },
  { t: 2.05, type: 'setdown' },
  { t: 2.72, type: 'grab' },
  ...'光秀、起きておるか？'.split('').map((_, i) => ({ t: 3.95 + i * 0.08, type: 'tap' })),
  { t: 4.85, type: 'send' },
  { t: 5.05, type: 'read' },
  { t: 5.75, type: 'pon' },
  { t: 6.6, type: 'creak' },
  { t: 8.55, type: 'stand' },
  { t: 8.85, type: 'swoosh' },
  ...[9.3, 9.45, 9.6, 9.75].map((t) => ({ t, type: 'step', gain: 0.8 })),
  { t: 10.15, type: 'clack' },
  ...[10.35, 10.47, 10.62, 10.71, 10.86, 11.0, 11.12, 11.3].map((t) => ({ t, type: 'tap', gain: 0.8 })),
  ...[12.95, 13.15, 13.35, 13.55, 13.75, 13.95].map((t, i) => ({ t, type: 'step', gain: 1 - i * 0.12 })),
  { t: 14.3, type: 'shoji' },
  { t: 14.42, type: 'hit' },
  ...[16.2, 16.4, 16.6, 16.8].map((t) => ({ t, type: 'step', gain: 0.7 })),
  { t: 19.1, type: 'setsword' },
  { t: 21.0, type: 'msg' },
  { t: 24.0, type: 'pocket' },
  { t: 26.0, type: 'birds' },
  { t: 27.3, type: 'buzz' },
  { t: 28.75, type: 'puff' },
  { t: 29.45, type: 'notify' },
];

// BGM区間（無音の間を明示）
export const MUSIC = [
  { t0: 0.3, t1: 5.5, mood: 'night' },
  // 5.5〜8.4 は無音（ポンと首の回転だけ）
  { t0: 8.4, t1: 14.25, mood: 'drive' },
  { t0: 14.3, t1: 16.95, mood: 'tense' },
  // 17.0〜26.0 は無音（生成待ち・オチ）
  { t0: 26.0, t1: 29.4, mood: 'morning' },
];
