// 벽돌 모음: 입체 상자(윤곽선 + 은은한 발광), 위에서 떨어져 들어오는 연출, 맞을 때 눌리는 움직임.
// 벽돌은 미리 만들어 두고 돌려써요(풀링).
import * as THREE from 'three';
import { glowTex } from '../../core/effects.js';
import { FIELD, BRICK, ROW_COLORS, TOUGH_HP, BOOM_COLOR, STEEL_COLOR } from './config.js';

const FALL_H = 12; // 떨어지기 시작하는 높이
const FALL_T = 0.55; // 떨어지는 시간
const WHITE = new THREE.Color(0xffffff);
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- 윗면에 붙이는 무늬 그림
function decal(draw) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const font = '900 54px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
let DECALS = null;
function decals() {
  if (DECALS) return DECALS;
  DECALS = {
    item: decal((g) => {
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.75)';
      g.shadowBlur = 8;
      g.fillStyle = '#ffffff';
      g.fillText('?', 64, 36);
      g.shadowBlur = 0;
      g.fillText('?', 64, 36);
    }),
    boom: decal((g) => {
      // 8갈래 별 + 가운데 동그라미 (폭발 표시)
      g.translate(64, 32);
      g.fillStyle = '#ffe9a0';
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 ? 11 : 27;
        g.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.fillStyle = '#b01a0c';
      g.beginPath();
      g.arc(0, 0, 8, 0, Math.PI * 2);
      g.fill();
    }),
    steel: decal((g) => {
      g.fillStyle = 'rgba(20,28,44,0.55)';
      g.fillRect(14, 12, 100, 40);
      g.strokeStyle = 'rgba(235,245,255,0.8)';
      g.lineWidth = 3;
      g.strokeRect(14, 12, 100, 40);
      g.fillStyle = 'rgba(235,245,255,0.95)';
      for (const [x, y] of [[24, 22], [104, 22], [24, 42], [104, 42]]) {
        g.beginPath();
        g.arc(x, y, 4, 0, Math.PI * 2);
        g.fill();
      }
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(40, 40);
      g.lineTo(88, 24);
      g.moveTo(40, 24);
      g.lineTo(88, 40);
      g.stroke();
    }),
    // 튼튼한 벽돌: 남은 체력만큼 점
    pips: [1, 2, 3].map((n) =>
      decal((g) => {
        g.fillStyle = '#ffffff';
        g.shadowColor = 'rgba(0,0,0,0.6)';
        g.shadowBlur = 5;
        for (let i = 0; i < n; i++) {
          g.beginPath();
          g.arc(64 + (i - (n - 1) / 2) * 24, 32, 7.5, 0, Math.PI * 2);
          g.fill();
        }
      })
    ),
  };
  return DECALS;
}

export class BrickField {
  constructor(scene) {
    this.scene = scene;
    const w = BRICK.w;
    const h = BRICK.h;
    const d = BRICK.d;
    this.boxGeo = new THREE.BoxGeometry(w, h, d);
    this.edgeGeo = new THREE.EdgesGeometry(this.boxGeo);
    this.decalGeo = new THREE.PlaneGeometry(w * 0.74, d * 0.72);
    this.glowGeo = new THREE.PlaneGeometry(w * 2.0, d * 2.6);
    this.zTop = FIELD.row0z - FIELD.cd / 2; // 맨 뒤 줄 벽돌 칸의 뒤쪽 끝
    this.pool = [];
    for (let i = 0; i < FIELD.cols * FIELD.maxRows; i++) this.pool.push(this.make(i));
    this.grid = new Array(FIELD.cols * FIELD.maxRows).fill(null);
    this.remaining = 0; // 깨야 하는 벽돌 수 (강철 제외)
    this.time = 0;
  }

  make(i) {
    const group = new THREE.Group();
    const inner = new THREE.Group(); // 눌리는 움직임은 이 안쪽만 흔들어요
    group.add(inner);
    const mat = new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x112233, emissiveIntensity: 0.4, metalness: 0.3, roughness: 0.45 });
    const body = new THREE.Mesh(this.boxGeo, mat);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    const edges = new THREE.LineSegments(this.edgeGeo, edgeMat);
    const decalMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    const dec = new THREE.Mesh(this.decalGeo, decalMat);
    dec.rotation.x = -Math.PI / 2;
    dec.position.y = BRICK.h / 2 + 0.012;
    inner.add(body, edges, dec);
    const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 });
    const glow = new THREE.Mesh(this.glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -BRICK.h / 2 + 0.03;
    group.add(glow);
    group.visible = false;
    this.scene.add(group);
    return {
      i, group, inner, mat, edgeMat, decalMat, dec, glowMat, glow,
      alive: false, landed: false, kind: 'normal', hp: 1, maxHp: 1, c: 0, r: 0, x: 0, z: 0,
      score: 100, t: 0, sq: 0, hnx: 0, hnz: 0, flash: 0, ei: 0.4, pcd: 0, color: new THREE.Color(),
      drop: false, glowBase: 0.34,
    };
  }

  // 모든 벽돌을 치워요
  clear() {
    for (const b of this.pool) {
      b.alive = false;
      b.group.visible = false;
    }
    this.grid.fill(null);
    this.remaining = 0;
  }

  // 배치(글자 줄들)대로 벽돌을 놓고, 위에서 차례로 떨어지게 해요
  build(rows) {
    this.clear();
    let n = 0;
    rows.forEach((row, r) => {
      for (let c = 0; c < FIELD.cols; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        const b = this.pool[n++];
        this.setup(b, ch, c, r);
        this.grid[r * FIELD.cols + c] = b;
        if (b.kind !== 'steel') this.remaining++;
      }
    });
    return this.remaining;
  }

  setup(b, ch, c, r) {
    b.c = c;
    b.r = r;
    b.x = FIELD.xMin + FIELD.cw * (c + 0.5);
    b.z = FIELD.row0z + r * FIELD.cd;
    b.alive = true;
    b.landed = false;
    b.drop = false;
    b.t = -(r * 0.075 + c * 0.012 + rnd(0, 0.09)); // 뒤쪽 줄부터 차례로
    b.sq = 0;
    b.flash = 0;
    b.pcd = 0;
    b.hnx = b.hnz = 0;
    if (ch >= '1' && ch <= '6') {
      b.kind = 'normal';
      b.hp = b.maxHp = 1;
      b.score = 100;
      b.color.setHex(ROW_COLORS[ch]);
    } else if (ch === 'T' || ch === 't') {
      b.kind = 'tough';
      b.hp = b.maxHp = ch === 'T' ? 3 : 2;
      b.score = ch === 'T' ? 300 : 200;
    } else if (ch === 'E') {
      b.kind = 'boom';
      b.hp = b.maxHp = 1;
      b.score = 150;
      b.color.setHex(BOOM_COLOR);
    } else if (ch === 'I') {
      b.kind = 'item';
      b.hp = b.maxHp = 1;
      b.score = 150;
      b.color.setHex(0xffd84d);
    } else {
      b.kind = 'steel';
      b.hp = b.maxHp = 999;
      b.score = 0;
      b.color.setHex(STEEL_COLOR);
    }
    b.group.position.set(b.x, BRICK.h / 2 + FALL_H, b.z);
    b.group.visible = false;
    b.inner.position.set(0, 0, 0);
    b.inner.scale.set(1, 1, 1);
    this.refresh(b);
  }

  // 종류와 남은 체력에 맞게 색/재질을 맞춰요
  refresh(b) {
    const D = decals();
    const { mat, edgeMat, decalMat, glowMat } = b;
    decalMat.map = null;
    decalMat.opacity = 1;
    decalMat.color.set(0xffffff);
    b.dec.visible = false;
    if (b.kind === 'normal') {
      mat.color.copy(b.color).multiplyScalar(0.5);
      mat.emissive.copy(b.color);
      b.ei = 0.42;
      mat.metalness = 0.25;
      mat.roughness = 0.45;
      edgeMat.color.copy(b.color).lerp(WHITE, 0.6);
      glowMat.color.copy(b.color);
      glowMat.opacity = 0.34;
    } else if (b.kind === 'tough') {
      const s = TOUGH_HP[Math.max(1, Math.min(3, b.hp))];
      mat.color.setHex(s.body);
      mat.emissive.setHex(s.glow);
      b.ei = b.hp === 3 ? 0.4 : b.hp === 2 ? 0.55 : 0.8;
      mat.metalness = 0.45;
      mat.roughness = 0.35;
      edgeMat.color.setHex(s.glow).lerp(WHITE, 0.55);
      glowMat.color.setHex(s.glow);
      glowMat.opacity = 0.3 + (3 - b.hp) * 0.08;
      decalMat.map = D.pips[Math.max(1, Math.min(3, b.hp)) - 1];
      decalMat.color.setHex(s.glow).lerp(WHITE, 0.6);
      decalMat.needsUpdate = true;
      b.dec.visible = true;
    } else if (b.kind === 'boom') {
      mat.color.setHex(0x5a0e0a);
      mat.emissive.setHex(BOOM_COLOR);
      b.ei = 0.7;
      mat.metalness = 0.2;
      mat.roughness = 0.5;
      edgeMat.color.setHex(0xffb09a);
      glowMat.color.setHex(0xff3a1a);
      glowMat.opacity = 0.5;
      decalMat.map = D.boom;
      decalMat.needsUpdate = true;
      b.dec.visible = true;
    } else if (b.kind === 'item') {
      mat.color.setHex(0x2b2140);
      mat.emissive.setHex(0xffd84d);
      b.ei = 0.55;
      mat.metalness = 0.3;
      mat.roughness = 0.4;
      edgeMat.color.setHex(0xfff2a8);
      glowMat.color.setHex(0xffd84d);
      glowMat.opacity = 0.5;
      decalMat.map = D.item;
      decalMat.needsUpdate = true;
      b.dec.visible = true;
    } else {
      mat.color.setHex(0xaab4c4);
      mat.emissive.setHex(0x26324a);
      b.ei = 0.5;
      mat.metalness = 0.3;
      mat.roughness = 0.45;
      edgeMat.color.setHex(0xffffff);
      glowMat.color.setHex(0x8fb0ff);
      glowMat.opacity = 0.2;
      decalMat.map = D.steel;
      decalMat.needsUpdate = true;
      b.dec.visible = true;
    }
    b.glowBase = glowMat.opacity;
    mat.emissiveIntensity = b.ei;
  }

  // 한 번 맞았을 때: 'steel'(안 깨짐) | 'hurt'(아직 남음) | 'dead'(깨졌어요 — kill()은 부른 쪽에서)
  hit(b, dmg, nx = 0, nz = 0) {
    b.sq = 1;
    b.hnx = nx;
    b.hnz = nz;
    b.flash = 1;
    if (b.kind === 'steel') return 'steel';
    b.hp -= dmg;
    if (b.hp <= 0) return 'dead';
    this.refresh(b);
    return 'hurt';
  }

  kill(b) {
    if (!b.alive) return;
    b.alive = false;
    b.group.visible = false;
    this.grid[b.r * FIELD.cols + b.c] = null;
    if (b.kind !== 'steel') this.remaining--;
  }

  // 칸 주변(3x3)의 살아 있는 벽돌들
  neighbors(b, out) {
    out.length = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const r = b.r + dr;
        const c = b.c + dc;
        if (r < 0 || r >= FIELD.maxRows || c < 0 || c >= FIELD.cols) continue;
        const o = this.grid[r * FIELD.cols + c];
        if (o && o.alive) out.push(o);
      }
    }
    return out;
  }

  steelBricks(out) {
    out.length = 0;
    for (const b of this.pool) if (b.alive && b.kind === 'steel') out.push(b);
    return out;
  }

  // 공(x,z,반지름 r)이 닿을 수 있는 벽돌들 (땅에 내려앉은 것만)
  near(x, z, r, out) {
    out.length = 0;
    const c0 = Math.max(0, Math.floor((x - r - FIELD.xMin) / FIELD.cw));
    const c1 = Math.min(FIELD.cols - 1, Math.floor((x + r - FIELD.xMin) / FIELD.cw));
    const r0 = Math.max(0, Math.floor((z - r - this.zTop) / FIELD.cd));
    const r1 = Math.min(FIELD.maxRows - 1, Math.floor((z + r - this.zTop) / FIELD.cd));
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const b = this.grid[rr * FIELD.cols + cc];
        if (b && b.alive && b.landed) out.push(b);
      }
    }
    return out;
  }

  // 매 프레임: 떨어지는 연출, 눌렸다 돌아오는 움직임, 반짝임
  // blocked(brick): 공이 막 내려앉으려는 자리에 있으면 true — 그동안은 내려앉기를 잠깐 미뤄요
  update(dt, blocked) {
    this.time += dt;
    const T = this.time;
    for (const b of this.pool) {
      if (!b.alive) continue;
      b.pcd = Math.max(0, b.pcd - dt);
      if (!b.landed) {
        b.t += dt;
        if (b.t < 0) continue;
        const u = Math.min(1, b.t / FALL_T);
        b.group.visible = true;
        b.group.position.y = BRICK.h / 2 + (1 - u * u) * FALL_H;
        if (u >= 1) {
          if (blocked && blocked(b)) {
            b.group.position.y = BRICK.h / 2;
            continue;
          }
          b.landed = true;
          b.sq = 0.8; // 내려앉으며 살짝 눌려요
          b.glowMat.opacity = b.glowBase;
          b.group.position.y = BRICK.h / 2;
        } else {
          b.glowMat.opacity = 0.08 + (b.glowBase - 0.08) * u * u;
          continue;
        }
      }
      // 눌렸다 돌아오는 움직임
      if (b.sq > 0.002) {
        b.sq *= Math.exp(-dt * 9);
        const k = b.sq;
        const sy = 1 - 0.38 * k;
        const sxz = 1 + 0.1 * k;
        b.inner.scale.set(sxz, sy, sxz);
        b.inner.position.set(-b.hnx * 0.2 * k, -(1 - sy) * BRICK.h * 0.5, -b.hnz * 0.17 * k);
      } else if (b.sq !== 0) {
        b.sq = 0;
        b.inner.scale.set(1, 1, 1);
        b.inner.position.set(0, 0, 0);
      }
      if (b.flash > 0.01) b.flash *= Math.exp(-dt * 8);
      else b.flash = 0;
      let ei = b.ei;
      if (b.kind === 'boom') {
        const p = 0.5 + 0.5 * Math.sin(T * 7 + b.c * 0.9 + b.r);
        ei = 0.45 + 0.75 * p;
        b.glowMat.opacity = 0.35 + 0.3 * p;
      } else if (b.kind === 'item') {
        const hue = (T * 0.35 + b.c * 0.06 + b.r * 0.04) % 1; // 무지개처럼 색이 바뀌어요
        b.mat.emissive.setHSL(hue, 1, 0.52);
        b.edgeMat.color.setHSL(hue, 1, 0.8);
        b.glowMat.color.setHSL(hue, 1, 0.55);
        b.glowMat.opacity = 0.42 + 0.14 * Math.sin(T * 4 + b.c);
        ei = 0.5 + 0.2 * Math.sin(T * 4 + b.c);
      }
      b.mat.emissiveIntensity = ei + b.flash * 1.6;
      if (b.kind === 'steel') b.mat.emissive.setHex(0x26324a).lerp(WHITE, Math.min(1, b.flash));
    }
  }
}
