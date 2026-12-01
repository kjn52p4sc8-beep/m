// 3Dブロック戦国ジオラマ。時刻tを渡すと、その瞬間の1枚を決定的に描画する。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ANIM_FPS, SHOTS, shotAt, SUBTITLES, SPEAKER_COLORS } from './timeline.js';
import { drawPhone, drawTablet, drawScroll, drawShojiGlow, drawOverlay } from './screens.js';

const PI = Math.PI;

// ------------------------------------------------------------------ 補助
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const E = {
  lin: (x) => x,
  io: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  in: (x) => x * x * x,
  back: (x) => {
    const c1 = 2.2;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  step: (x) => (x < 1 ? 0 : 1),
};
// キーフレーム: keys = [[t, v], ...]（vは数値または配列）、各区間に任意のイージング
function kf(t, keys, ease = 'io') {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1, e] = keys[i + 1];
    if (t <= t1) {
      const x = E[e || ease]((t - t0) / (t1 - t0));
      if (Array.isArray(v0)) return v0.map((a, j) => a + (v1[j] - a) * x);
      return v0 + (v1 - v0) * x;
    }
  }
  return keys[keys.length - 1][1];
}
const ramp = (t, t0, t1, e = 'io') => E[e](clamp01((t - t0) / (t1 - t0)));
function hash(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
const jit = (step, salt) => hash(step * 131 + salt * 7919) * 2 - 1;

// ------------------------------------------------------------------ 色と素材
const C = {
  black: 0x1c1c20,
  red: 0xc4281c,
  darkRed: 0x7b1c14,
  navy: 0x1f2f66,
  navyLight: 0x5b7bc7,
  silver: 0xb9bec8,
  gold: 0xd2a43a,
  skin: 0xf2c935,
  white: 0xf3f0e6,
  plaster: 0xd9cba6,
  tatami: 0xc4be78,
  tatamiEdge: 0x2c4a2a,
  wood: 0x6b4226,
  darkWood: 0x3a2416,
  lacquer: 0x3b1410,
  stone: 0x6e6f73,
  roof: 0x3a3e48,
  roofDark: 0x2a2d35,
  ground: 0x1e2b22,
  green: 0x3c7d3a,
  darkGreen: 0x1f4d2b,
  sand: 0xb8a97a,
  purple: 0x5b2a6e,
  kimono: 0x5f7f52,
  hakama: 0x3d3a35,
  hair: 0x141416,
};
const matCache = new Map();
function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.34, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, ...(o.extra || {}) }),
    );
  }
  return matCache.get(key);
}
const geoCache = new Map();
function rbox(w, h, d, r = 0.05) {
  const key = [w, h, d, r].join(',');
  if (!geoCache.has(key)) {
    const rad = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    geoCache.set(key, rad > 0.005 ? new RoundedBoxGeometry(w, h, d, 2, rad) : new THREE.BoxGeometry(w, h, d));
  }
  return geoCache.get(key);
}
function mesh(geo, mat, parent, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = recv;
  if (parent) parent.add(m);
  return m;
}

// 静的なセットを組むためのビルダー（ポッチはインスタンス描画）
const studGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 14);
class Builder {
  constructor(group) {
    this.g = group;
    this.studs = new Map();
  }
  // x,zは中心、yは底面
  brick(x, y, z, w, h, d, color, o = {}) {
    const m = mesh(rbox(w, h, d, o.round ?? 0.04), o.mat || M(color, o), this.g, { x, y: y + h / 2, z, ry: o.ry || 0, cast: o.cast ?? true });
    if (o.studs && Number.isInteger(w) && Number.isInteger(d) && !o.ry) {
      const list = this.studs.get(color) || [];
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) list.push([x - w / 2 + 0.5 + i, y + h + 0.09, z - d / 2 + 0.5 + j]);
      this.studs.set(color, list);
    }
    return m;
  }
  finish() {
    const tmp = new THREE.Object3D();
    for (const [color, list] of this.studs) {
      const im = new THREE.InstancedMesh(studGeo, M(color), list.length);
      list.forEach((p, i) => {
        tmp.position.set(...p);
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      });
      im.receiveShadow = true;
      this.g.add(im);
    }
  }
}

// ------------------------------------------------------------------ 人形
const LEG_H = 1.35;
const SIT_HIP = 0.5;
function makeFig(o) {
  const f = { o };
  const root = new THREE.Group();
  f.root = root;
  const hip = new THREE.Group();
  hip.position.y = LEG_H;
  root.add(hip);
  f.hip = hip;
  // 脚
  f.legs = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * 0.48, 0, 0);
    hip.add(p);
    mesh(rbox(0.9, LEG_H, 0.95, 0.06), M(o.leg), p, { y: -LEG_H / 2 });
    mesh(rbox(0.9, 0.3, 0.25, 0.04), M(o.leg), p, { y: -LEG_H + 0.15, z: 0.55 });
    return p;
  });
  mesh(rbox(1.95, 0.3, 0.95, 0.05), M(o.hips ?? o.leg), hip, { y: 0.15 });
  // 胴
  const body = new THREE.Group();
  body.position.y = 0.3;
  hip.add(body);
  f.body = body;
  const tg = new THREE.BoxGeometry(1.95, 1.25, 0.95, 1, 1, 1);
  const pos = tg.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setX(i, pos.getX(i) * 0.76);
  tg.computeVertexNormals();
  mesh(tg, M(o.torso), body, { y: 0.625 });
  if (o.armorLines) {
    for (let i = 0; i < 4; i++) {
      const w = 1.85 - i * 0.12;
      mesh(rbox(w * 0.92, 0.07, 0.06, 0.02), M(o.armorLines, o.armorMetal ? { metal: 0.6, rough: 0.3 } : {}), body, { y: 0.18 + i * 0.25, z: 0.49 });
    }
  }
  if (o.collar) {
    mesh(rbox(0.32, 0.6, 0.06, 0.02), M(o.collar), body, { y: 0.95, z: 0.49, x: -0.18, rz: -0.5 });
    mesh(rbox(0.32, 0.6, 0.06, 0.02), M(o.collar), body, { y: 0.95, z: 0.49, x: 0.18, rz: 0.5 });
    mesh(rbox(1.9, 0.18, 0.98, 0.04), M(o.belt ?? o.collar), body, { y: 0.12 });
  }
  // 腕
  f.arms = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * 0.86, 1.02, 0);
    body.add(p);
    const a = mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.9, 16), M(o.arm ?? o.torso), p, { y: -0.4, z: 0.02 });
    mesh(new THREE.SphereGeometry(0.24, 16, 10), M(o.arm ?? o.torso), p);
    if (o.sode) {
      const sd = mesh(rbox(0.32, 0.8, 0.95, 0.05), M(o.sode), p, { x: s * 0.2, y: -0.32, rz: s * 0.18 });
      if (o.sodeEdge) mesh(rbox(0.34, 0.08, 0.97, 0.02), M(o.sodeEdge, { metal: 0.6, rough: 0.3 }), p, { x: s * 0.26, y: -0.7, rz: s * 0.18 });
      void sd;
    }
    const hand = new THREE.Group();
    hand.position.set(0, -0.98, 0.04);
    p.add(hand);
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), M(C.skin), hand, { y: 0.06 });
    mesh(new THREE.TorusGeometry(0.17, 0.085, 10, 20, PI * 1.55), M(C.skin), hand, { y: -0.14, rx: PI / 2, rz: PI / 2 + PI * 0.22 });
    void a;
    return { pivot: p, hand };
  });
  // 首と頭
  mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.15, 16), M(C.skin), body, { y: 1.32 });
  const head = new THREE.Group();
  head.position.y = 1.4;
  body.add(head);
  f.head = head;
  mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.98, 32), M(C.skin), head, { y: 0.49 });
  mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 16), M(C.skin), head, { y: 1.06 });
  const face = new THREE.Group();
  head.add(face);
  f.face = face;
  const onFace = (x, y, geo, mat, extra = {}) => {
    const ang = Math.asin(clamp(x / 0.6, -1, 1));
    const g = new THREE.Group();
    g.rotation.y = ang;
    face.add(g);
    const m = mesh(geo, mat, g, { y, z: 0.6, cast: false, ...extra });
    return m;
  };
  const eyeGeo = new THREE.SphereGeometry(0.1, 14, 10);
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.25 });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  f.eyes = [-1, 1].map((s) => {
    const e = onFace(s * 0.21, 0.56, eyeGeo, black);
    e.scale.set(0.75, 1, 0.3);
    const hl = mesh(new THREE.SphereGeometry(0.028, 8, 6), white, e, { x: 0.03, y: 0.04, z: 0.08, cast: false });
    void hl;
    return e;
  });
  f.brows = [-1, 1].map((s) => onFace(s * 0.22, 0.75, rbox(0.25, 0.055, 0.04, 0.012), black));
  f.mouth = onFace(0, 0.28, rbox(0.26, 0.045, 0.04, 0.012), black);
  if (o.mustache) {
    f.stache = [-1, 1].map((s) => {
      const m = onFace(s * 0.14, 0.4, rbox(0.26, 0.07, 0.04, 0.02), black);
      m.rotation.z = -s * 0.42;
      return m;
    });
  }
  // 髪・兜
  if (o.hair) {
    mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.22, 32), M(C.hair), head, { y: 0.92 });
    mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.7, 32, 1, false, PI * 0.5, PI), M(C.hair), head, { y: 0.6 });
    // 月代（そり上げ）と髷
    mesh(rbox(0.22, 0.2, 0.75, 0.08), M(C.hair), head, { y: 1.13, z: 0.05, rx: -0.12 });
    mesh(new THREE.SphereGeometry(0.2, 12, 8), M(C.hair), head, { y: 1.08, z: -0.42 });
  }
  if (o.kabuto) {
    const silver = M(C.silver, { metal: 0.55, rough: 0.28 });
    const bowl = mesh(new THREE.SphereGeometry(0.68, 32, 14, 0, PI * 2, 0, PI / 2), silver, head, { y: 0.78 });
    bowl.scale.y = 0.85;
    mesh(new THREE.CylinderGeometry(0.69, 1.08, 0.48, 32, 1, true, PI * 0.18, PI * 1.64), M(C.silver, { metal: 0.55, rough: 0.3, side: THREE.DoubleSide }), head, { y: 0.56 });
    mesh(rbox(1.3, 0.06, 0.34, 0.02), silver, head, { y: 0.8, z: 0.55, rx: 0.3 });
    // 吹返し
    for (const s of [-1, 1]) mesh(rbox(0.06, 0.36, 0.3, 0.02), silver, head, { x: s * 0.82, y: 0.55, z: 0.4, ry: s * 0.6 });
    // 三日月の前立て（金）
    mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 28, PI), M(C.gold, { metal: 0.7, rough: 0.3 }), head, { y: 1.42, z: 0.5, rz: PI });
    mesh(rbox(0.16, 0.3, 0.08, 0.02), M(C.gold, { metal: 0.7, rough: 0.3 }), head, { y: 1.0, z: 0.58 });
  }
  // マント（3分割でひるがえる）
  if (o.cape) {
    const capeMat = M(C.red, { rough: 0.5 });
    mesh(rbox(1.6, 0.42, 0.18, 0.06), capeMat, body, { y: 1.3, z: -0.42 });
    let parent = body;
    let y = 1.18;
    const segs = [];
    const widths = [1.75, 2.0, 2.25];
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Group();
      p.position.set(0, i === 0 ? y : -0.95, i === 0 ? -0.56 : 0);
      parent.add(p);
      mesh(rbox(widths[i], 0.97, 0.07, 0.03), capeMat, p, { y: -0.475 });
      segs.push(p);
      parent = p;
      y = 0;
    }
    f.cape = segs;
  }
  if (o.sword) {
    const s = new THREE.Group();
    mesh(rbox(0.07, 2.4, 0.16, 0.02), M(0xdfe3ea, { metal: 0.8, rough: 0.18 }), s, { y: 1.45 });
    mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), M(C.gold, { metal: 0.7, rough: 0.3 }), s, { y: 0.24 });
    mesh(rbox(0.13, 0.55, 0.16, 0.04), M(C.black), s, { y: -0.05 });
    f.sword = s;
  }
  f.all = root;
  return f;
}

const DEF_POSE = {
  x: 0, y: 0, z: 0, ry: 0, sit: 0, kneel: 0, lean: 0, twist: 0,
  head: [0, 0, 0], armL: [-0.08, 0, 0.1], armR: [-0.08, 0, -0.1], legL: 0, legR: 0,
  gaze: [0, 0], eye: 1, eyeBig: 1, brow: 0, browUp: 0, mouth: 'n', cape: 0, capeSwing: 0,
};
function pose(f, p, step, salt) {
  const q = { ...DEF_POSE, ...p };
  // 手で動かした感じの微小な揺れ（コマごとに変わる）
  const jx = jit(step, salt) * 0.012;
  const jz = jit(step, salt + 1) * 0.012;
  const jr = jit(step, salt + 2) * 0.008;
  f.root.position.set(q.x + jx, q.y, q.z + jz);
  f.root.rotation.set(0, q.ry + jr, 0);
  const s = Math.max(q.sit, q.kneel);
  f.hip.position.y = LEG_H + (SIT_HIP - LEG_H) * s;
  f.legs[0].rotation.x = -PI / 2 * q.sit + (PI / 2) * q.kneel + q.legR;
  f.legs[1].rotation.x = -PI / 2 * q.sit + (PI / 2) * q.kneel + q.legL;
  f.body.rotation.set(q.lean, q.twist, 0);
  f.head.rotation.set(q.head[0], q.head[1], q.head[2]);
  f.arms[0].pivot.rotation.set(q.armR[0], q.armR[1], q.armR[2]);
  f.arms[1].pivot.rotation.set(q.armL[0], q.armL[1], q.armL[2]);
  f.arms.forEach((a) => a.pivot.quaternion.setFromEuler(a.pivot.rotation));
  // 表情
  f.eyes.forEach((e, i) => {
    const sgn = i === 0 ? -1 : 1;
    const ang = Math.asin((sgn * 0.21 + q.gaze[0] * 0.07) / 0.6);
    e.parent.rotation.y = ang;
    e.position.y = 0.56 + q.gaze[1] * 0.05;
    e.scale.set(0.75 * q.eyeBig, Math.max(0.08, q.eye) * q.eyeBig, 0.3);
  });
  f.brows.forEach((b, i) => {
    const sgn = i === 0 ? -1 : 1;
    b.rotation.z = sgn * q.brow;
    b.position.y = 0.75 + q.browUp * 0.08;
  });
  const m = f.mouth;
  if (q.mouth === 'o') m.scale.set(0.5, 3.2, 1);
  else if (q.mouth === 'puff') m.scale.set(1.25, 2.2, 1);
  else if (q.mouth === 'small') m.scale.set(0.55, 1, 1);
  else if (q.mouth === 'smile') m.scale.set(1.1, 1.4, 1);
  else m.scale.set(1, 1, 1);
  if (f.cape) {
    const c = q.cape;
    const sw = q.capeSwing;
    // 座っているときは床に垂れる
    f.cape[0].rotation.set(0.08 + c * 0.9 + s * 0.15, sw * 0.4, sw * 0.15);
    f.cape[1].rotation.set(c * 0.45 + s * 1.1, sw * 0.25, sw * 0.1);
    f.cape[2].rotation.set(c * 0.3 + s * 0.35, sw * 0.15, 0);
  }
}

// ------------------------------------------------------------------ 小道具
function makeDevice(w, h, d, texW, texH, color) {
  const g = new THREE.Group();
  mesh(rbox(w, h, d, Math.min(w, h) * 0.12), M(color, { rough: 0.25, metal: 0.3 }), g);
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const sw = w * 0.9;
  const sh = h * 0.92;
  const scr = mesh(new THREE.PlaneGeometry(sw, sh), mat, g, { z: d / 2 + 0.003, cast: false, recv: false });
  return { group: g, canvas, ctx: canvas.getContext('2d'), tex, mat, screen: scr, key: '' };
}

function makeFlame(parent, y) {
  const g = new THREE.Group();
  g.position.y = y;
  parent.add(g);
  const flame = mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }), g, { y: 0.12, cast: false });
  flame.scale.set(1, 2.1, 1);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,220,150,0.9)');
  gr.addColorStop(0.25, 'rgba(255,170,70,0.35)');
  gr.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sp.scale.set(1.6, 1.6, 1);
  sp.position.y = 0.15;
  g.add(sp);
  return { g, flame, sp };
}

// ------------------------------------------------------------------ 本体
export class Short {
  constructor(container, width, height) {
    this.W = width;
    this.H = height;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(width, height, false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);
    this.renderer = r;
    const ov = document.createElement('canvas');
    ov.width = width;
    ov.height = height;
    container.appendChild(ov);
    this.overlay = ov.getContext('2d');

    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 400);

    this.night = new THREE.Group();
    this.morning = new THREE.Group();
    this.scene.add(this.night, this.morning);
    this.buildNight();
    this.buildMorning();
    this.buildCast();
  }

  // ---------------------------------------------------------------- 夜の本能寺
  buildNight() {
    const g = this.night;
    const b = new Builder(g);
    // 地面と基壇
    b.brick(0, -2.4, 0, 56, 1.2, 50, C.ground, { studs: false, round: 0 });
    b.brick(0, -1.2, -1, 22, 1.0, 24, C.stone, { round: 0.03 });
    b.brick(0, -0.2, 0, 18, 0.2, 18, C.darkWood, { round: 0 });
    // 縁側（障子の外）
    for (let i = 0; i < 8; i++) b.brick(0, -0.25, -9.6 - i * 0.42, 20, 0.25, 0.4, C.wood, { round: 0.02 });
    // 畳（4x8タイル）
    for (let ix = 0; ix < 4; ix++) {
      for (let iz = 0; iz < 2; iz++) {
        const x = -6 + ix * 4;
        const z = -4 + iz * 8;
        b.brick(x, -0.2, z, 3.92, 0.2, 7.92, C.tatami, { round: 0.03, rough: 0.7 });
        b.brick(x - 1.86, -0.18, z, 0.2, 0.2, 7.92, C.tatamiEdge, { round: 0.02 });
        b.brick(x + 1.86, -0.18, z, 0.2, 0.2, 7.92, C.tatamiEdge, { round: 0.02 });
      }
    }
    // 左右の壁
    const wall = (x, side) => {
      b.brick(x, 0, 0, 0.8, 8.4, 18, C.plaster, { round: 0.02, rough: 0.8 });
      for (const z of [-8.6, -4, 0, 4, 8.6]) b.brick(x + side * 0.12, 0, z, 0.9, 8.4, 0.8, C.darkWood);
      b.brick(x + side * 0.18, 6.2, 0, 0.9, 0.5, 18, C.darkWood);
      b.brick(x + side * 0.18, 0, 0, 0.9, 0.4, 18, C.darkWood);
    };
    wall(-8.8, 1);
    wall(8.8, -1);
    // 前の壁（引きの画では外す）
    this.frontWall = new THREE.Group();
    g.add(this.frontWall);
    const fb = new Builder(this.frontWall);
    fb.brick(0, 0, 8.9, 18, 8.4, 0.8, C.plaster, { round: 0.02, rough: 0.8 });
    for (const x of [-8.6, -4, 0, 4, 8.6]) fb.brick(x, 0, 8.75, 0.8, 8.4, 0.9, C.darkWood);
    fb.brick(0, 6.2, 8.7, 18, 0.5, 0.9, C.darkWood);
    fb.finish();
    // 奥の壁：障子
    b.brick(0, 7.2, -8.5, 18, 1.2, 0.8, C.plaster, { round: 0.02, rough: 0.8 });
    b.brick(0, 6.9, -8.4, 18, 0.35, 1.0, C.darkWood);
    b.brick(0, -0.05, -8.4, 18, 0.15, 1.0, C.darkWood);
    for (const x of [-7.5, 7.5]) b.brick(x, 0, -8.5, 3, 6.9, 0.8, C.plaster, { round: 0.02, rough: 0.8 });
    for (const x of [-8.6, -6.1, 6.1, 8.6]) b.brick(x, 0, -8.35, 0.7, 8.4, 0.9, C.darkWood);
    // 障子の紙（光る1枚はキャンバスで影を描く）
    const gc = document.createElement('canvas');
    gc.width = 256;
    gc.height = 512;
    this.glowCanvas = gc;
    this.glowTex = new THREE.CanvasTexture(gc);
    this.glowTex.colorSpace = THREE.SRGBColorSpace;
    const paper = new THREE.MeshStandardMaterial({ color: 0xf4efe0, roughness: 0.9, emissive: 0xffe7c4, emissiveIntensity: 0.05 });
    this.glowPaper = new THREE.MeshStandardMaterial({ color: 0xf4efe0, roughness: 0.9, emissive: 0xffffff, emissiveMap: this.glowTex, emissiveIntensity: 2.6 });
    this.shoji = [];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Group();
      const x0 = -4.5 + i * 3;
      p.position.set(x0, 0, i % 2 ? -8.25 : -8.55);
      p.userData.x0 = x0;
      g.add(p);
      const pm = i === 2 ? this.glowPaper : paper;
      mesh(new THREE.BoxGeometry(2.8, 6.6, 0.04), pm, p, { y: 3.45, cast: false });
      const fr = M(C.darkWood);
      mesh(rbox(3, 0.2, 0.18, 0.02), fr, p, { y: 0.1 });
      mesh(rbox(3, 0.2, 0.18, 0.02), fr, p, { y: 6.8 });
      mesh(rbox(0.2, 6.9, 0.18, 0.02), fr, p, { x: -1.4, y: 3.45 });
      mesh(rbox(0.2, 6.9, 0.18, 0.02), fr, p, { x: 1.4, y: 3.45 });
      const lat = M(0x5a3b22);
      for (const lx of [-0.47, 0.47]) mesh(new THREE.BoxGeometry(0.07, 6.6, 0.1), lat, p, { x: lx, y: 3.45, cast: false });
      for (let k = 1; k < 6; k++) mesh(new THREE.BoxGeometry(2.8, 0.07, 0.1), lat, p, { y: 0.2 + k * 1.1, cast: false });
      this.shoji.push(p);
    }
    // 掛け軸（左の壁）
    const sc = document.createElement('canvas');
    sc.width = 200;
    sc.height = 800;
    drawScroll(sc.getContext('2d'), 200, 800);
    const st = new THREE.CanvasTexture(sc);
    st.colorSpace = THREE.SRGBColorSpace;
    mesh(new THREE.PlaneGeometry(1.1, 4.2), new THREE.MeshStandardMaterial({ map: st, roughness: 0.9 }), g, { x: -8.38, y: 4.0, z: -2, ry: PI / 2, cast: false });
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), M(C.darkWood), g, { x: -8.35, y: 6.1, z: -2, rx: PI / 2, rz: 0 }).rotation.set(0, 0, PI / 2);
    // 文机
    this.desk = new THREE.Group();
    this.desk.position.set(0, 0, -0.3);
    g.add(this.desk);
    mesh(rbox(5.2, 0.3, 2.0, 0.06), M(C.lacquer, { rough: 0.2 }), this.desk, { y: 1.55 });
    for (const s of [-1, 1]) mesh(rbox(0.3, 1.4, 1.8, 0.04), M(C.lacquer, { rough: 0.2 }), this.desk, { x: s * 2.3, y: 0.7 });
    mesh(rbox(0.9, 0.12, 0.6, 0.03), M(0x2b2b2e), this.desk, { x: 1.7, y: 1.76, z: 0.3 });
    // 座布団
    b.brick(0, 0, -2.6, 2.6, 0.28, 2.6, C.purple, { round: 0.12, rough: 0.8 });
    // 燭台（スタンド）
    const cs = new THREE.Group();
    cs.position.set(-4.4, 0, -4.6);
    g.add(cs);
    mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.22, 20), M(C.black), cs, { y: 0.11 });
    mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 10), M(C.black), cs, { y: 1.6 });
    mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.12, 20), M(C.black), cs, { y: 3.1 });
    mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 14), M(C.white), cs, { y: 3.46 });
    this.flame1 = makeFlame(cs, 3.78);
    // 机の上のろうそく
    const dc = new THREE.Group();
    dc.position.set(-2.2, 1.7, -1.0);
    g.add(dc);
    mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 16), M(C.gold, { metal: 0.6, rough: 0.35 }), dc, { y: 0.06 });
    mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 12), M(C.white), dc, { y: 0.37 });
    this.flame2 = makeFlame(dc, 0.64);
    // 屋根（段々に積んだ瓦）
    b.brick(0, 8.4, -0.5, 19, 0.5, 19, C.darkWood);
    for (let i = 0; i < 7; i++) {
      const s = 24 - i * 3;
      b.brick(0, 8.9 + i * 0.65, -0.5, s, 0.65, s - 1, i % 2 ? C.roof : C.roofDark, { round: 0.06 });
    }
    b.brick(0, 13.45, -0.5, 4, 0.8, 1.2, C.roofDark, { studs: false });
    for (const s of [-1, 1]) b.brick(s * 2.1, 13.45, -0.5, 0.6, 1.2, 0.8, C.gold, { metal: 0.6 });
    // 外の松と灯籠
    const pine = (x, z, sc2) => {
      b.brick(x, -1.2, z, 0.8, 3 * sc2, 0.8, C.wood);
      for (let i = 0; i < 4; i++) b.brick(x, -1.2 + 2 * sc2 + i * 0.9 * sc2, z, Math.round((5 - i) * sc2), 0.8 * sc2, Math.round((4 - i) * sc2), C.darkGreen, { studs: true });
    };
    pine(-15, -6, 1.3);
    pine(14, -9, 1.1);
    pine(-13, 9, 0.9);
    b.brick(12, -1.2, 6, 1, 1.6, 1, C.stone);
    b.brick(12, 0.4, 6, 2, 0.9, 2, C.stone);
    b.brick(12, 1.3, 6, 2.4, 0.4, 2.4, C.stone);
    b.finish();
    // 月
    const moon = mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ color: 0xe8ecff, toneMapped: false }), g, { x: -22, y: 30, z: -80, cast: false });
    moon.lookAt(0, 0, 0);

    // ライト
    this.nl = {};
    this.nl.hemi = new THREE.HemisphereLight(0x3b4a80, 0x1a0e08, 0.5);
    this.nl.moon = new THREE.DirectionalLight(0x8ea2d8, 0.5);
    this.nl.moon.position.set(-10, 20, -20);
    this.nl.c1 = new THREE.SpotLight(0xff9a45, 40, 0, 1.25, 0.9, 1.6);
    this.nl.c1.position.set(-4.4, 4.2, -4.6);
    this.nl.c1.target.position.set(1, 0.5, 1);
    this.nl.c1.castShadow = true;
    this.nl.c1.shadow.mapSize.set(1024, 1024);
    this.nl.c1.shadow.bias = -0.0008;
    this.nl.c1.shadow.camera.near = 0.3;
    this.nl.c2 = new THREE.PointLight(0xff9a40, 10, 0, 1.7);
    this.nl.c2.position.set(-2.2, 2.6, -1.0);
    this.nl.fill = new THREE.PointLight(0xff8a3a, 6, 0, 1.4);
    this.nl.fill.position.set(0, 5, 6);
    this.nl.phone = new THREE.PointLight(0xbfd6ff, 0, 0, 2);
    this.nl.tablet = new THREE.PointLight(0xc8dbff, 0, 0, 2);
    this.nl.glow = new THREE.PointLight(0xc6dcff, 0, 0, 1.6);
    this.nl.glow.position.set(1.5, 3.2, -9.6);
    for (const l of Object.values(this.nl)) g.add(l);
    g.add(this.nl.c1.target);
  }

  // ---------------------------------------------------------------- 朝
  buildMorning() {
    const g = this.morning;
    const b = new Builder(g);
    b.brick(0, -1.2, -10, 60, 1.2, 50, C.green, { studs: false, round: 0 });
    // 手前の地面はポッチあり
    b.brick(0, 0, 1, 16, 0.4, 12, C.green, { studs: true, round: 0.02 });
    b.brick(-3, 0, -6, 10, 0.4, 3, C.sand, { studs: true });
    // 縁台（毛氈）
    b.brick(0, 1.4, 0, 9, 0.4, 2.4, C.wood);
    b.brick(0, 1.8, 0, 8.6, 0.12, 2.2, C.red, { round: 0.02, rough: 0.8 });
    for (const x of [-4, 4]) for (const z of [-0.9, 0.9]) b.brick(x, 0.4, z, 0.5, 1.0, 0.5, C.darkWood);
    // 遠くの山（段々ブロック）
    const mountain = (x, z, w, h, color) => {
      const layers = Math.round(h / 1.6);
      for (let i = 0; i < layers; i++) {
        const t = i / layers;
        const ww = Math.max(2, Math.round(w * (1 - t)));
        b.brick(x + Math.sin(i * 1.7) * 0.6, -1.2 + i * 1.6, z, ww, 1.6, Math.max(2, Math.round(ww * 0.5)), color, { round: 0.1 });
      }
    };
    mountain(-26, -95, 60, 30, 0x5d6f9e);
    mountain(28, -100, 70, 36, 0x55679a);
    mountain(4, -75, 46, 20, 0x4c6c78);
    mountain(-30, -55, 34, 13, 0x3d6658);
    mountain(26, -50, 30, 11, 0x3f6a52);
    // 寺の屋根（左奥）
    b.brick(-13, 0, -14, 8, 5, 6, C.plaster, { rough: 0.8 });
    for (const x of [-16.8, -13, -9.2]) b.brick(x, 0, -10.9, 0.6, 5, 0.6, C.darkWood);
    for (let i = 0; i < 5; i++) b.brick(-13, 5 + i * 0.6, -14, 12 - i * 2.2, 0.6, 9 - i * 1.6, i % 2 ? C.roof : C.roofDark, { round: 0.06 });
    // 松
    const pine = (x, z, s) => {
      b.brick(x, 0, z, 0.8, 4 * s, 0.8, C.wood);
      for (let i = 0; i < 4; i++) b.brick(x + (i % 2 ? 0.4 : -0.3), 2.6 * s + i * 0.9 * s, z, Math.round((5 - i) * s), 0.8 * s, Math.round((4 - i) * s), C.darkGreen, { studs: true });
    };
    pine(7.5, -6, 1.2);
    pine(12, -16, 1.4);
    pine(-22, -24, 1.6);
    // 茶道具
    b.brick(3.6, 1.92, 0.3, 0.6, 0.5, 0.6, 0x2b2b2e, { round: 0.12 });
    b.finish();
    // 太陽
    this.sun = mesh(new THREE.CircleGeometry(6, 40), new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false, fog: false }), g, { x: -3, y: 27, z: -140, cast: false });
    const sc = document.createElement('canvas');
    sc.width = sc.height = 256;
    const x = sc.getContext('2d');
    const gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,230,170,0.9)');
    gr.addColorStop(0.4, 'rgba(255,170,100,0.3)');
    gr.addColorStop(1, 'rgba(255,140,90,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 256, 256);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sc), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    halo.position.set(-3, 27, -139);
    halo.scale.set(60, 60, 1);
    g.add(halo);
    // 空
    const sky = document.createElement('canvas');
    sky.width = 4;
    sky.height = 512;
    const sx = sky.getContext('2d');
    const sg = sx.createLinearGradient(0, 0, 0, 512);
    sg.addColorStop(0, '#3a4f8f');
    sg.addColorStop(0.45, '#c88aa0');
    sg.addColorStop(0.75, '#ffb27a');
    sg.addColorStop(1, '#ffd9a0');
    sx.fillStyle = sg;
    sx.fillRect(0, 0, 4, 512);
    this.skyTex = new THREE.CanvasTexture(sky);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;

    this.ml = {};
    this.ml.hemi = new THREE.HemisphereLight(0xffe2c4, 0x3a5a3a, 1.3);
    this.ml.key = new THREE.DirectionalLight(0xffd2a0, 2.6);
    this.ml.key.position.set(12, 14, 14);
    this.ml.key.castShadow = true;
    this.ml.key.shadow.mapSize.set(2048, 2048);
    const sc2 = this.ml.key.shadow.camera;
    sc2.left = -14;
    sc2.right = 14;
    sc2.top = 14;
    sc2.bottom = -14;
    sc2.near = 1;
    sc2.far = 60;
    this.ml.key.shadow.bias = -0.0006;
    this.ml.rim = new THREE.DirectionalLight(0xff9a60, 2.2);
    this.ml.rim.position.set(6, 6, -20);
    this.ml.phone = new THREE.PointLight(0xbfd6ff, 0, 0, 2);
    for (const l of Object.values(this.ml)) g.add(l);
  }

  // ---------------------------------------------------------------- 登場人物
  buildCast() {
    this.nobu = makeFig({ torso: C.black, leg: C.black, arm: C.black, armorLines: C.gold, armorMetal: true, sode: C.black, sodeEdge: C.gold, cape: true, mustache: true, hair: true });
    this.mitsu = makeFig({ torso: C.navy, leg: C.navy, arm: C.navy, armorLines: C.navyLight, sode: C.navy, sodeEdge: C.silver, kabuto: true, sword: true });
    this.kashin = makeFig({ torso: C.kimono, leg: C.hakama, arm: C.kimono, collar: 0xe8e2d0, belt: C.hakama, hair: true });
    this.scene.add(this.nobu.root, this.mitsu.root, this.kashin.root);
    this.mitsu.swordGroup = this.mitsu.sword;
    this.scene.add(this.mitsu.sword);

    this.phone = makeDevice(0.82, 1.6, 0.1, 1080, 2104, 0x15161a);
    this.scene.add(this.phone.group);
    // 手に持っているときのアップ用の手
    this.gripHand = new THREE.Group();
    mesh(new THREE.TorusGeometry(0.17, 0.085, 10, 20, PI * 1.55), M(C.skin), this.gripHand, { rx: 0, rz: -PI * 0.28 });
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 12), M(C.skin), this.gripHand, { y: -0.25 });
    mesh(new THREE.CylinderGeometry(0.21, 0.24, 1.0, 16), M(C.black), this.gripHand, { y: -0.85 });
    this.phone.group.add(this.gripHand);
    this.gripHand.position.set(-0.43, -0.45, -0.02);
    this.gripHand.rotation.set(0, 0, 0.35);
    this.gripHand.scale.setScalar(0.8);

    this.mphone = makeDevice(0.82, 1.6, 0.1, 270, 526, 0x2a2c33);
    this.scene.add(this.mphone.group);

    this.cup = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.36, 16), M(0x6f8a5a, { rough: 0.5 }), this.cup, { y: 0.18 });
    mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0x8fae3a, roughness: 0.2 }), this.cup, { y: 0.33, cast: false });
    this.scene.add(this.cup);

    this.tablet = makeDevice(1.5, 2.1, 0.08, 1080, 1394, 0x2e3036);
    mesh(rbox(0.8, 1.05, 0.05, 0.03), M(0x2e3036), this.tablet.group, { y: -0.35, z: -0.25, rx: -0.45 });
    this.scene.add(this.tablet.group);
  }

  // ---------------------------------------------------------------- 画面テクスチャ
  updateDevice(dev, st, drawFn) {
    const key = JSON.stringify(st);
    if (key !== dev.key) {
      drawFn(dev.ctx, dev.canvas.width, dev.canvas.height, st);
      dev.tex.needsUpdate = true;
      dev.key = key;
    }
  }

  // 人形の手のワールド座標
  handPos(f, side) {
    this.scene.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    f.arms[side === 'R' ? 0 : 1].hand.getWorldPosition(v);
    return v;
  }
  headPos(f) {
    this.scene.updateMatrixWorld(true);
    const v = new THREE.Vector3(0, 0.55, 0);
    return f.head.localToWorld(v);
  }

  // カメラ設定
  cam(pos, look, fov = 40, roll = 0) {
    const c = this.camera;
    c.up.set(0, 1, 0);
    c.position.set(...pos);
    c.fov = fov;
    c.lookAt(...look);
    if (roll) c.rotateZ(roll);
    c.updateProjectionMatrix();
  }
  // 画面に対して正面から寄るカメラ（dist=画面中心からの距離）
  camOnScreen(dev, dist, fov = 40, offset = [0, 0], roll = 0, upHint) {
    this.scene.updateMatrixWorld(true);
    const g = dev.group;
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(g.quaternion);
    const center = g.position.clone().addScaledVector(right, offset[0]).addScaledVector(up, offset[1]);
    const p = center.clone().addScaledVector(n, dist);
    const c = this.camera;
    c.up.copy(upHint || up);
    c.position.copy(p);
    c.fov = fov;
    c.lookAt(center);
    if (roll) c.rotateZ(roll);
    c.updateProjectionMatrix();
  }

  // ================================================================ 1枚描画
  renderAt(tRaw) {
    // ストップモーション：15コマ/秒で保持
    const step = Math.floor(tRaw * ANIM_FPS + 1e-6);
    const t = step / ANIM_FPS;
    const sh = shotAt(t);
    const L = sh.local;
    const N = this.nobu;
    const Mi = this.mitsu;
    const K = this.kashin;

    // ---- 既定状態
    const isMorning = sh.id.startsWith('F');
    this.night.visible = !isMorning;
    this.morning.visible = isMorning;
    this.frontWall.visible = true;
    this.scene.background = isMorning ? this.skyTex : new THREE.Color(0x060a14);
    this.scene.fog = isMorning ? new THREE.Fog(0xf0b496, 40, 170) : null;
    this.scene.environmentIntensity = isMorning ? 0.55 : 0.12;
    this.renderer.toneMappingExposure = isMorning ? 1.0 : 1.05;
    for (const f of [N, Mi, K]) f.root.visible = true;
    N.head.visible = true;
    if (N.cape) N.cape[0].visible = true;
    Mi.sword.visible = true;
    this.phone.group.visible = true;
    this.mphone.group.visible = false;
    this.gripHand.visible = false;
    this.tablet.group.visible = !isMorning;
    this.shoji.forEach((p) => (p.position.x = p.userData.x0));
    this.nl.phone.intensity = 0;
    this.nl.tablet.intensity = 0;
    this.nl.glow.intensity = 0;
    this.nl.fill.intensity = 6;
    this.ml.phone.intensity = 0;
    let glow = 0;
    // ろうそくのゆらぎ
    const fl = 0.85 + 0.15 * Math.sin(step * 2.1) * Math.sin(step * 0.73 + 1) + 0.06 * jit(step, 99);
    this.nl.c1.intensity = 46 * fl;
    this.nl.c2.intensity = 9 * (0.9 + 0.1 * jit(step, 98));
    this.flame1.flame.scale.set(1, 2.1 * (0.9 + 0.15 * fl), 1);
    this.flame2.flame.scale.set(1, 2.0 * (0.9 + 0.12 * jit(step, 97)), 1);

    // 信長：机に座っている
    const nSeat = { x: 0, y: 0.28, z: -2.6, sit: 1, armL: [-0.95, 0, 0.12], armR: [-0.95, 0, -0.12] };
    // 光秀：縁側で待機（画面外）
    const mOut = { x: 4.5, y: -0.25, z: -11.5 };
    // 家臣：画面外
    const kOut = { x: -20, z: 0 };
    let nP = { ...nSeat };
    let mP = { ...mOut };
    let kP = { ...kOut };

    // 既定の小道具
    const phoneSt = { mode: 'off' };
    const tabSt = { mode: 'off' };
    const mphSt = { mode: 'chat', sent: true, read: 1, typed: 0 };
    // タブレット：机の上に平置き
    const tabFlat = () => {
      this.tablet.group.position.set(1.0, 1.75, 0.05);
      this.tablet.group.rotation.set(-PI / 2, 0, 0.15);
    };
    const tabUp = () => {
      this.tablet.group.position.set(1.3, 2.78, -0.5);
      this.tablet.group.rotation.set(-0.2, PI, 0);
    };
    tabFlat();
    // スマホ：机の上
    const phoneOnDesk = () => {
      this.phone.group.position.set(-1.3, 1.76, -0.6);
      this.phone.group.rotation.set(-PI / 2, 0, 0.25);
    };
    phoneOnDesk();
    let phoneLit = 0;

    const lockNight = (banner, big) => ({ mode: 'lock', clock: '22:14', date: '天正十年 六月一日', banner: +banner.toFixed(2), big: +big.toFixed(2) });
    const lockMorning = (banner) => ({ mode: 'lock', morning: true, clock: '6:02', date: '天正十年 六月二日', banner: +banner.toFixed(2), big: 0 });

    // 手に持ったスマホ（POVアップ用）
    const phoneHero = (yaw = 0, pitch = 0) => {
      this.phone.group.position.set(-0.35, 2.55, -1.15);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.7 + pitch, PI + yaw, 0, 'YXZ'));
      this.phone.group.quaternion.copy(q);
      this.gripHand.visible = true;
    };

    switch (sh.id) {
      // ------------------------------------------------------------ 0〜2秒：通知
      case 'A1': {
        phoneHero(0.06, 0);
        nP.armR = [-1.2, 0, -0.2];
        N.head.visible = false;
        phoneSt.mode = 'lock';
        Object.assign(phoneSt, lockNight(ramp(L, 0, 0.2, 'out') * 0 + 1, ramp(L, 0.3, 0.55, 'out')));
        phoneLit = 1;
        const d = kf(L, [[0, 2.25], [2.0, 2.6]], 'io');
        this.camOnScreen(this.phone, d, 40, [0, 0.0], 0.03);
        break;
      }
      // ------------------------------------------------------------ 2〜3.9秒：二度見
      case 'A2': {
        Object.assign(phoneSt, lockNight(1, 1));
        phoneLit = 1;
        // 0〜0.12 置く / 0.12〜0.55 ろうそくを見る / 0.6 首だけ戻る / 0.72 取り直す
        const holdIn = L < 0.08 || L >= 0.72;
        const armR = kf(L, [[0, [-1.25, 0.2, -0.25]], [0.1, [-0.85, 0.05, -0.15]], [0.68, [-0.85, 0.05, -0.15]], [0.78, [-1.55, 0.3, -0.3], 'back']]);
        nP.armR = armR;
        nP.armL = [-0.9, 0, 0.12];
        const hy = kf(L, [[0, 0], [0.18, 0], [0.4, -0.85], [0.58, -0.85], [0.64, 0.06, 'out']]);
        const hx = kf(L, [[0, 0.25], [0.18, 0.05], [0.58, 0.05], [0.64, 0.32, 'out']]);
        nP.head = [hx, hy, 0];
        nP.gaze = L < 0.6 ? [kf(L, [[0.2, 0], [0.35, -1]]), 0] : [0, -0.6];
        nP.eyeBig = L >= 0.6 ? 1.3 : 1;
        nP.browUp = L >= 0.6 ? 1 : 0;
        nP.brow = L >= 0.6 ? -0.15 : 0.05;
        nP.mouth = L >= 0.85 ? 'o' : 'n';
        nP.lean = L >= 0.72 ? 0.12 : 0;
        if (L > 1.15) {
          nP.eye = (L > 1.3 && L < 1.4) ? 0.15 : 1;
        }
        pose(N, nP, step, 1);
        if (holdIn) {
          const hp = this.handPos(N, 'R');
          const head = this.headPos(N);
          this.phone.group.position.copy(hp).add(new THREE.Vector3(-0.1, 0.42, 0.15));
          this.phone.group.lookAt(head);
        } else phoneOnDesk();
        this.cam([-3.4, 3.5, 4.6], [-0.3, 2.6, -2.2], 38);
        break;
      }
      // ------------------------------------------------------------ 3.9〜5.5秒：トーク
      case 'B1': {
        phoneHero(0.0, 0.05);
        N.head.visible = false;
        phoneLit = 1;
        const typed = Math.floor(clamp((L - 0.05) / 0.08 + 1, 0, 10));
        const sent = L >= 0.95;
        phoneSt.mode = 'chat';
        phoneSt.typed = typed;
        phoneSt.caret = step % 2 === 0;
        phoneSt.sent = sent;
        phoneSt.sentP = +ramp(L, 0.95, 1.1, 'out').toFixed(2);
        phoneSt.read = L >= 1.15 ? 1 : 0;
        phoneSt.highlight = +ramp(L, 1.2, 1.4, 'out').toFixed(2);
        const d = kf(L, [[0, 2.6], [1.15, 2.5], [1.45, 1.55, 'out']]);
        const off = kf(L, [[0, [0, 0]], [1.15, [0, 0]], [1.45, [-0.08, 0.1], 'out']]);
        this.camOnScreen(this.phone, d, 40, off, 0.02);
        break;
      }
      // ------------------------------------------------------------ 5.5〜8.4秒：障子越しの光
      case 'B2': {
        phoneSt.mode = 'chat';
        Object.assign(phoneSt, { sent: true, read: 1, sentP: 1, highlight: 0 });
        phoneLit = 1;
        nP.armR = [-1.25, 0.2, -0.25];
        nP.armL = [-0.9, 0, 0.12];
        // ポン（0.25）→ 光 0.25〜0.85
        glow = L < 0.25 ? 0 : kf(L - 0.25, [[0, 0], [0.08, 1, 'out'], [0.45, 0.85], [0.6, 0, 'in']]);
        // 体は止めたまま、目→首の順でゆっくり
        nP.gaze = [kf(L, [[0.7, 0], [0.9, 1]]), 0];
        const hy = kf(L, [[1.0, 0], [2.2, 2.35]], 'lin');
        nP.head = [0.05, hy, 0];
        nP.brow = -0.1;
        nP.eyeBig = 1.05;
        pose(N, nP, step, 1);
        const hp = this.handPos(N, 'R');
        this.phone.group.position.copy(hp).add(new THREE.Vector3(-0.1, 0.42, 0.15));
        this.phone.group.lookAt(this.headPos(N));
        const push = kf(L, [[0, 0], [2.9, 1]], 'lin');
        this.cam([-1.1 + push * 0.2, 3.3, 6.2 - push * 0.8], [0.55, 3.0, -6.5], 44);
        break;
      }
      // ------------------------------------------------------------ 8.4〜9.8秒：立ち上がる
      case 'C1': {
        phoneOnDesk();
        Object.assign(phoneSt, { mode: 'off' });
        const up = ramp(L, 0.12, 0.5, 'out');
        nP = {
          x: 0, y: 0.28 * (1 - up), z: -2.6, sit: 1 - up,
          armL: kf(L, [[0, [-0.9, 0, 0.12]], [0.5, [-0.2, 0, 0.5]], [1.0, [-0.1, 0, 0.15]]]),
          armR: kf(L, [[0, [-0.9, 0, -0.12]], [0.5, [-0.6, 0, -0.9]], [1.0, [-0.1, 0, -0.15]]]),
          head: [0, 2.35 * (1 - ramp(L, 0, 0.35, 'out')), 0],
          twist: kf(L, [[0.35, 0], [0.55, -0.45], [0.85, 0.12], [1.1, 0]]),
          cape: kf(L, [[0.35, 0], [0.55, 1.2, 'out'], [0.8, 0.6], [1.1, 0.1], [1.4, 0]]),
          capeSwing: kf(L, [[0.35, 0], [0.6, -1.2], [0.9, 0.5], [1.2, 0]]),
          brow: 0.25,
          mouth: 'n',
        };
        pose(N, nP, step, 1);
        // 家臣が駆け込む
        const kin = ramp(L, 0.85, 1.4, 'out');
        kP = { x: -9 + kin * 7.0, z: -3.3, ry: PI / 2, legL: Math.sin(step * 2) * 0.5 * (1 - kin), legR: -Math.sin(step * 2) * 0.5 * (1 - kin), armL: [Math.sin(step * 2) * 0.5, 0, 0.1], armR: [-Math.sin(step * 2) * 0.5, 0, -0.1] };
        this.cam([0.4, 2.6, 5.6], [-1.2, 3.3, -2.6], 48);
        break;
      }
      // ------------------------------------------------------------ 9.8〜14.3秒：タブレット・退場
      case 'C2': {
        phoneOnDesk();
        // タブレットを立てる（0〜0.45）、入力（0.5〜1.5）
        const raise = ramp(L, 0.05, 0.45, 'out');
        if (raise < 1) {
          const a = new THREE.Vector3(1.0, 1.75, 0.05);
          const bpos = new THREE.Vector3(1.3, 2.78, -0.5);
          this.tablet.group.position.lerpVectors(a, bpos, raise);
          this.tablet.group.rotation.set(-PI / 2 + raise * (PI / 2 - 0.2), PI * raise, 0.15 * (1 - raise));
        } else tabUp();
        tabSt.mode = L > 0.45 ? 'typing' : 'off';
        const typing = L > 0.5 && L < 1.55;
        const tp = Math.sin(step * 2.7);
        // 退場（3.1〜）
        const walkT = clamp((L - 3.35) / 1.0, 0, 1);
        const walking = L > 3.3;
        const wl = Math.sin(step * 1.9);
        nP = {
          x: -walkT * 7.5, z: -2.6, ry: walking ? -PI / 2 + 0.25 : 0,
          sit: 0,
          armL: typing ? [-1.1 + tp * 0.12, 0, 0.05] : walking ? [wl * 0.5, 0, 0.1] : [-0.15, 0, 0.12],
          armR: typing ? [-1.1 - tp * 0.12, 0, -0.05] : walking ? [-wl * 0.5, 0, -0.1] : (L > 2.1 && L < 3.0 ? [-0.95, 0, -0.1] : [-0.15, 0, -0.12]),
          legL: walking ? wl * 0.55 : 0,
          legR: walking ? -wl * 0.55 : 0,
          head: [typing ? 0.25 : 0, L > 1.9 && L < 3.05 ? -0.9 : 0, 0],
          gaze: L > 1.9 && L < 3.05 ? [-0.6, 0] : [0, typing ? -0.5 : 0],
          twist: typing ? 0.35 : 0,
          brow: 0.2,
          cape: walking ? 0.35 + Math.abs(wl) * 0.15 : 0,
          capeSwing: walking ? 0.3 : 0,
          mouth: L > 2.05 && L < 3.3 ? 'small' : 'n',
        };
        // 家臣
        const kw = clamp((L - 3.05) / 1.1, 0, 1);
        const kwalking = L > 3.0;
        const kl = Math.sin(step * 1.9 + 1);
        kP = {
          x: -2.0 - kw * 6, z: -3.3, ry: kwalking ? -PI / 2 : PI / 2,
          armR: L > 0.75 && L < 1.95 ? [-1.5, 0, -0.35] : kwalking ? [kl * 0.5, 0, -0.1] : [-0.2, 0, -0.1],
          armL: kwalking ? [-kl * 0.5, 0, 0.1] : [-0.2, 0, 0.1],
          legL: kwalking ? kl * 0.55 : 0, legR: kwalking ? -kl * 0.55 : 0,
          brow: -0.2, browUp: L > 0.75 && L < 1.95 ? 0.8 : 0,
          mouth: L > 0.75 && L < 1.95 ? 'o' : 'n',
          head: [0, L > 2.0 && L < 3.3 ? 0.3 : 0, 0],
        };
        pose(N, nP, step, 1);
        if (L > 0.45 && L < 3.1) {
          this.nl.tablet.intensity = 4;
          this.nl.tablet.position.set(1.2, 2.9, -1.3);
        }
        if (L < 3.95) this.cam([-2.6, 3.6, 6.2], [-0.4, 2.8, -1.8], 50);
        else this.cam([3.2, 3.8, 5.4], [0.6, 2.5, -1.2], 40);
        break;
      }
      // ------------------------------------------------------------ 14.3〜15.9秒：光秀が開ける
      case 'D1': {
        tabUp();
        tabSt.mode = 'gen';
        tabSt.dots = 0;
        N.root.visible = false;
        K.root.visible = false;
        phoneOnDesk();
        const open = ramp(L, 0, 0.12, 'out');
        this.shoji[2].position.x = this.shoji[2].userData.x0 + open * 2.9;
        const stepIn = ramp(L, 0.08, 0.5, 'out');
        mP = {
          x: 1.5, y: -0.25 * (1 - stepIn), z: -10.6 + stepIn * 3.4,
          armL: [-PI + 0.35, 0, 0.15], armR: [-PI + 0.35, 0, -0.15],
          legL: stepIn < 1 ? 0.5 : 0, legR: stepIn < 1 ? -0.4 : 0,
          brow: 0.4, mouth: L < 1.1 ? 'o' : 'n',
          gaze: L > 1.15 ? [kf(L, [[1.15, 0], [1.3, 1], [1.45, -1]]), 0] : [0, 0],
          head: [0, L > 1.15 ? kf(L, [[1.15, 0], [1.3, 0.3], [1.45, -0.3]]) : 0, 0],
        };
        this.cam([-0.2, 2.5, 3.6], [1.2, 3.3, -8], 42);
        break;
      }
      // ------------------------------------------------------------ 15.9〜17秒：引き
      case 'D2': {
        tabUp();
        tabSt.mode = 'gen';
        tabSt.dots = 0;
        N.root.visible = false;
        K.root.visible = false;
        this.frontWall.visible = false;
        this.shoji[2].position.x = this.shoji[2].userData.x0 + 2.9;
        phoneOnDesk();
        const w = ramp(L, 0.25, 1.1, 'lin');
        const ml = Math.sin(step * 1.8);
        mP = {
          x: 1.5 - w * 1.5, z: -7.2 + w * 2.6, ry: -0.1,
          armR: [-0.4, 0, -0.2], armL: [ml * 0.3, 0, 0.1],
          legL: w > 0 && w < 1 ? ml * 0.5 : 0, legR: w > 0 && w < 1 ? -ml * 0.5 : 0,
          brow: 0.1, gaze: [0, 0],
        };
        const dz = kf(L, [[0, 25], [1.1, 23.5]], 'lin');
        this.cam([0.5, 8.6, dz], [0.3, 3.6, -3], 40);
        this.nl.fill.intensity = 14;
        break;
      }
      // ------------------------------------------------------------ 17〜18.6秒：生成中（大写し）
      case 'D3a': {
        tabUp();
        N.root.visible = false;
        K.root.visible = false;
        this.shoji[2].position.x = this.shoji[2].userData.x0 + 2.9;
        tabSt.mode = 'gen';
        tabSt.dots = L < 0.35 ? 0 : L < 0.75 ? 1 : L < 1.15 ? 2 : 3;
        mP = { x: 1.3, z: -2.9, kneel: 1, armL: [-0.55, 0, 0.1], armR: [-0.55, 0, -0.1] };
        Mi.root.visible = false;
        Mi.sword.visible = false;
        this.camOnScreen(this.tablet, kf(L, [[0, 3.2], [1.6, 3.0]], 'lin'), 40, [0, 0.0]);
        break;
      }
      // ------------------------------------------------------------ 18.6〜20秒：律儀に待つ
      case 'D3b': {
        tabUp();
        N.root.visible = false;
        K.root.visible = false;
        this.shoji[2].position.x = this.shoji[2].userData.x0 + 2.9;
        tabSt.mode = 'gen';
        tabSt.dots = (Math.floor(L / 0.4) % 4);
        const place = ramp(L, 0.2, 0.55, 'io');
        const back = ramp(L, 0.62, 0.85, 'io');
        mP = {
          x: 1.3, z: -2.9, kneel: 1,
          lean: place * (1 - back) * 0.35,
          armL: kf(L, [[0, [-0.55, 0, 0.1]], [0.25, [-0.9, 0, -0.1]], [0.55, [-0.9, 0, 0.35]], [0.85, [-0.55, 0, 0.1]]]),
          armR: kf(L, [[0, [-0.55, 0, -0.1]], [0.25, [-0.9, 0, 0.1]], [0.55, [-0.9, 0, -0.35]], [0.85, [-0.55, 0, -0.1]]]),
          eye: (L > 0.1 && L < 0.17) || (L > 1.05 && L < 1.12) ? 0.12 : 1,
          gaze: [0, place * (1 - back) * -0.8],
          head: [place * (1 - back) * 0.25, 0, L > 1.15 ? 0.08 : 0],
          brow: -0.05,
        };
        this.nl.tablet.intensity = 3.5;
        this.nl.tablet.position.set(1.3, 2.9, -1.2);
        this.cam([4.6, 2.8, 1.8], [1.3, 2.0, -2.9], 42);
        break;
      }
      // ------------------------------------------------------------ 20〜21秒：肩越し
      case 'D3c': {
        tabUp();
        N.root.visible = false;
        K.root.visible = false;
        this.shoji[2].position.x = this.shoji[2].userData.x0 + 2.9;
        tabSt.mode = 'gen';
        tabSt.dots = L < 0.15 ? 0 : L < 0.45 ? 1 : L < 0.75 ? 2 : 3;
        mP = { x: 1.3, z: -2.9, kneel: 1, armL: [-0.55, 0, 0.1], armR: [-0.55, 0, -0.1], head: [0.05, 0, 0.08] };
        this.nl.tablet.intensity = 3.5;
        this.nl.tablet.position.set(1.3, 2.9, -1.2);
        const p = kf(L, [[0, 0], [1, 1]], 'lin');
        this.cam([3.9 - p * 0.1, 4.6, -6.0 + p * 0.3], [1.1, 2.8, -0.5], 34);
        break;
      }
      // ------------------------------------------------------------ 21〜23.6秒：返信
      case 'E1': {
        tabUp();
        N.root.visible = false;
        K.root.visible = false;
        this.shoji[2].position.x = this.shoji[2].userData.x0 + 2.9;
        tabSt.mode = 'reply';
        tabSt.chars = Math.floor(clamp(L / 0.04, 0, 30));
        tabSt.sig = +ramp(L, 1.25, 1.5, 'out').toFixed(2);
        mP = { x: 1.3, z: -2.9, kneel: 1, armL: [-0.55, 0, 0.1], armR: [-0.55, 0, -0.1] };
        Mi.root.visible = false;
        Mi.sword.visible = false;
        this.camOnScreen(this.tablet, kf(L, [[0, 3.4], [2.6, 3.25]], 'lin'), 40, [0, 0.0]);
        break;
      }
      // ------------------------------------------------------------ 23.6〜26秒：既読でござったか
      case 'E2': {
        tabUp();
        N.root.visible = false;
        K.root.visible = false;
        this.shoji[2].position.x = this.shoji[2].userData.x0 + 2.9;
        tabSt.mode = 'reply';
        tabSt.sig = 1;
        const lift = ramp(L, 0.25, 0.6, 'out');
        mP = {
          x: 1.3, z: -2.9, kneel: 1,
          armL: [-0.55 - lift * 0.55, 0, 0.1 - lift * 0.35],
          armR: [-0.55, 0, -0.1],
          head: [lift * 0.42, 0, 0],
          gaze: [0, -lift],
          eye: L > 1.6 && L < 1.67 ? 0.12 : 1,
          brow: -0.25 * lift,
          browUp: 0.3 * lift,
          mouth: L > 0.9 && L < 2.3 ? 'small' : 'n',
        };
        pose(Mi, mP, step, 2);
        this.mphone.group.visible = lift > 0;
        const hp = this.handPos(Mi, 'L');
        this.mphone.group.position.copy(hp).add(new THREE.Vector3(-0.05, 0.08, 0.5));
        this.mphone.group.lookAt(this.headPos(Mi));
        this.nl.phone.position.copy(this.mphone.group.position).add(new THREE.Vector3(0, 0.2, 0.25));
        this.nl.phone.intensity = 7 * lift;
        this.nl.tablet.intensity = 2.5;
        this.nl.tablet.position.set(1.3, 2.9, -1.2);
        const p = kf(L, [[0, 0], [2.4, 1]], 'lin');
        this.cam([5.8 - p * 0.4, 3.2, 1.9 - p * 0.3], [1.3, 2.5, -2.9], 40);
        break;
      }
      // ------------------------------------------------------------ 26〜27.5秒：朝・生還
      case 'F1':
      case 'F2':
      case 'F3':
      case 'F4': {
        const T = t - 26.0;
        // 信長が茶を飲む／家臣が隣に
        const sip = sh.id === 'F1' ? kf(L, [[0, 0], [0.35, 1], [1.1, 1], [1.4, 0.3]]) : 0.3;
        const spit = sh.id === 'F3' ? ramp(L, 0.05, 0.15, 'out') : 0;
        nP = {
          x: -1.3, y: 1.92, z: 0.1, sit: 1,
          armR: [-1.25 - sip * 0.6 - spit * 0.2, 0, -0.35 + sip * 0.2],
          armL: [-0.7, 0, 0.1],
          head: [-0.1 * sip + spit * 0.15, sh.id === 'F1' && T > 1.3 ? -0.5 : 0, 0],
          eye: sip > 0.6 ? 0.12 : spit > 0 ? 0.1 : 1,
          gaze: sh.id === 'F1' && T > 1.3 ? [-1, -0.5] : [0, 0],
          mouth: spit > 0 ? 'puff' : 'smile',
          brow: spit > 0 ? 0.35 : -0.15,
          lean: spit * 0.18,
        };
        kP = {
          x: 1.5, y: 1.92, z: 0.1, sit: 1, ry: -0.15,
          armR: [-0.7, 0, -0.1], armL: [-0.7, 0, 0.1],
          head: [0, sh.id === 'F3' ? -0.7 * ramp(L, 0.15, 0.3) : -0.25, 0],
          gaze: sh.id === 'F3' ? [-1, 0] : [-0.5, 0],
          mouth: 'smile', brow: -0.1,
          eyeBig: sh.id === 'F3' && L > 0.25 ? 1.2 : 1,
        };
        mP = { x: 50, z: 50 };
        Mi.root.visible = false;
        Mi.sword.visible = false;
        pose(N, nP, step, 1);
        // 湯のみ
        const hp = this.handPos(N, 'R');
        this.cup.visible = true;
        this.cup.position.copy(hp).add(new THREE.Vector3(0, 0.18, 0.12));
        this.cup.rotation.set(spit * 0.5, 0, sip * 0.35);
        // スマホは毛氈の上
        this.phone.group.position.set(-3.1, 1.98, 0.55);
        this.phone.group.rotation.set(-PI / 2, 0, 0.18);
        if (sh.id === 'F1') {
          Object.assign(phoneSt, T > 1.3 ? { mode: 'chat', morning: true, recall: 1 } : { mode: 'off' });
          phoneLit = T > 1.3 ? 1 : 0;
          const p = kf(L, [[0, 0], [1.5, 1]], 'lin');
          this.cam([0.6 - p * 0.3, 3.6, 13.5 - p * 0.8], [-0.2, 5.0, -4], 46);
        } else if (sh.id === 'F2') {
          Object.assign(phoneSt, { mode: 'chat', morning: true, recall: +ramp(L, 0.0, 0.25, 'out').toFixed(2) });
          phoneLit = 1;
          this.camOnScreen(this.phone, kf(L, [[0, 2.4], [1.2, 2.25]], 'lin'), 40, [0, 0.02], 0, new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.18));
        } else if (sh.id === 'F3') {
          Object.assign(phoneSt, { mode: 'chat', morning: true, recall: 1 });
          phoneLit = 1;
          this.cam([-0.4, 5.0, 6.2], [-1.2, 4.4, 0], 40);
        } else {
          // 冒頭と同じ通知でループ
          Object.assign(phoneSt, lockMorning(ramp(L, 0.05, 0.25, 'out')));
          phoneLit = 1;
          const d = kf(L, [[0, 4.2], [0.45, 2.45, 'out']]);
          this.camOnScreen(this.phone, d, 40, [0, 0], 0.03, new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.18));
        }
        break;
      }
    }

    if (!isMorning) this.cup.visible = false;
    // 姿勢を反映（各ケースで未適用の人物）
    if (!['A2', 'B2', 'C1', 'C2', 'F1', 'F2', 'F3', 'F4'].includes(sh.id)) pose(N, nP, step, 1);
    if (sh.id !== 'E2') pose(Mi, mP, step, 2);
    pose(K, kP, step, 3);
    // 刀：光秀の右手
    {
      this.scene.updateMatrixWorld(true);
      const hp = this.handPos(Mi, 'R');
      const s = Mi.sword;
      if (['D3a', 'D3b', 'D3c', 'E1', 'E2'].includes(sh.id) && !(sh.id === 'D3b' && t - SHOTS.find((x) => x.id === 'D3b').start < 0.4)) {
        // 横に揃えて置いてある
        s.position.set(2.55, 0.12, -4.1);
        s.rotation.set(PI / 2, 0, 0);
      } else {
        const raised = Mi.arms[0].pivot.rotation.x < -2;
        const dir = raised ? new THREE.Vector3(0.15, 0.75, -0.65) : new THREE.Vector3(0.1, -0.35, 1);
        dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), Mi.root.rotation.y);
        s.position.copy(hp);
        s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      }
    }

    // 画面とスマホの光
    this.updateDevice(this.phone, phoneSt, drawPhone);
    this.updateDevice(this.tablet, tabSt, drawTablet);
    this.updateDevice(this.mphone, mphSt, drawPhone);
    if (phoneLit && !isMorning) {
      this.scene.updateMatrixWorld(true);
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.phone.group.quaternion);
      this.nl.phone.position.copy(this.phone.group.position).addScaledVector(n, 0.35);
      this.nl.phone.intensity = 3.6;
    }
    if (phoneLit && isMorning) {
      this.ml.phone.position.copy(this.phone.group.position).add(new THREE.Vector3(0, 0.4, 0));
      this.ml.phone.intensity = 1.5;
    }
    // 障子越しの光
    drawShojiGlow(this.glowCanvas.getContext('2d'), 256, 512, glow);
    this.glowTex.needsUpdate = true;
    this.nl.glow.intensity = glow * 25;

    this.renderer.render(this.scene, this.camera);
    drawOverlay(this.overlay, this.W, this.H, t, SUBTITLES, SPEAKER_COLORS);
    return { shot: sh.id, step };
  }
}
