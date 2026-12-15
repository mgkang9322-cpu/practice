// 공들: 빛나는 구슬 + 바닥에 번지는 빛 + 뒤에 남는 빛꼬리(리본). 미리 만들어 두고 돌려써요.
import * as THREE from 'three';
import { glowTex } from '../../core/effects.js';
import { BALL, MAX_BALLS } from './config.js';

const TL = 18; // 빛꼬리 길이(기록해 두는 위치 수)
const TAIL_W = 0.34; // 꼬리 시작 폭(절반)
const tmpC = new THREE.Color();
const WHITE = new THREE.Color(0xffffff);

export class Balls {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    const sphere = new THREE.SphereGeometry(BALL.r, 22, 16);
    const flat = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < MAX_BALLS; i++) {
      const mesh = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.9 }));
      glow.scale.setScalar(2.6);
      const floorGlow = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, fog: false }));
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.scale.set(4.4, 4.4, 1);
      floorGlow.position.y = 0.04;
      mesh.visible = glow.visible = floorGlow.visible = false;
      scene.add(mesh, glow, floorGlow);
      this.list.push({
        i, on: false, attached: false, x: 0, z: 0, vx: 0, vz: 0, spd: 0, stall: 0, off: 0, born: 0,
        mesh, glow, floorGlow, clean: true,
      });
    }

    // 빛꼬리: 공마다 TL개의 위치를 기억하고, 한 장의 띠(리본)로 그려요. 전부 한 덩어리 도형이에요.
    this.hist = new Float32Array(MAX_BALLS * TL * 2);
    const verts = MAX_BALLS * TL * 2;
    this.pos = new Float32Array(verts * 3);
    this.col = new Float32Array(verts * 3);
    const idx = [];
    for (let b = 0; b < MAX_BALLS; b++) {
      for (let k = 0; k < TL - 1; k++) {
        const v0 = (b * TL + k) * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        idx.push(v0, v1, v2, v1, v3, v2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    this.ribbon = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    );
    this.ribbon.frustumCulled = false;
    scene.add(this.ribbon);
  }

  count() {
    let n = 0;
    for (const b of this.list) if (b.on) n++;
    return n;
  }

  spawn(x, z, vx, vz, attached = false) {
    const b = this.list.find((q) => !q.on);
    if (!b) return null;
    b.on = true;
    b.attached = attached;
    b.x = x;
    b.z = z;
    b.vx = vx;
    b.vz = vz;
    b.spd = Math.hypot(vx, vz);
    b.stall = 0;
    b.off = 0;
    b.born = 0;
    b.clean = false;
    b.mesh.visible = b.glow.visible = b.floorGlow.visible = true;
    const base = b.i * TL * 2;
    for (let k = 0; k < TL; k++) {
      this.hist[base + k * 2] = x;
      this.hist[base + k * 2 + 1] = z;
    }
    return b;
  }

  remove(b) {
    b.on = false;
    b.mesh.visible = b.glow.visible = b.floorGlow.visible = false;
  }

  clear() {
    for (const b of this.list) if (b.on) this.remove(b);
  }

  // 매 프레임 그림 갱신: tint(공 색), pierce(관통 중이면 더 크게 빛나요)
  updateVisuals(dt, tint, pierce, time) {
    tmpC.set(tint);
    const y = BALL.y;
    for (const b of this.list) {
      const base = b.i * TL * 2;
      const vbase = b.i * TL * 2 * 3;
      if (!b.on) {
        if (!b.clean) {
          // 꼬리를 지워요 (모양이 없는 삼각형으로)
          this.pos.fill(0, vbase, vbase + TL * 6);
          this.col.fill(0, vbase, vbase + TL * 6);
          b.clean = true;
        }
        continue;
      }
      b.born += dt;
      const pop = Math.min(1, b.born / 0.18);
      const sc = pop < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - pop, 3)) : 1;
      b.mesh.position.set(b.x, y, b.z);
      b.mesh.scale.setScalar(sc * (pierce ? 1.12 : 1));
      b.mesh.material.color.copy(tmpC).lerp(WHITE, 0.45);
      const pulse = 1 + 0.08 * Math.sin(time * 14 + b.i);
      b.glow.position.set(b.x, y, b.z);
      b.glow.scale.setScalar((pierce ? 3.5 : 2.6) * sc * pulse);
      b.glow.material.color.copy(tmpC);
      b.floorGlow.position.set(b.x, 0.04, b.z);
      b.floorGlow.scale.set(4.6 * sc, 4.6 * sc, 1);
      b.floorGlow.material.color.copy(tmpC);

      // 기록 한 칸씩 뒤로 밀고 맨 앞에 지금 위치
      const h = this.hist;
      h.copyWithin(base + 2, base, base + (TL - 1) * 2);
      h[base] = b.x;
      h[base + 1] = b.z;

      let pdx = 1;
      let pdz = 0;
      const wMul = pierce ? 1.35 : 1;
      for (let k = 0; k < TL; k++) {
        const ax = h[base + k * 2];
        const az = h[base + k * 2 + 1];
        const kn = Math.min(TL - 1, k + 1);
        let dx = ax - h[base + kn * 2];
        let dz = az - h[base + kn * 2 + 1];
        if (k === TL - 1) {
          dx = h[base + (k - 1) * 2] - ax;
          dz = h[base + (k - 1) * 2 + 1] - az;
        }
        const l = Math.hypot(dx, dz);
        if (l > 1e-5) {
          pdx = -dz / l;
          pdz = dx / l;
        }
        const f = 1 - k / (TL - 1);
        const w = TAIL_W * wMul * (0.25 + 0.75 * f) * sc;
        const v = vbase + k * 6;
        const P = this.pos;
        P[v] = ax + pdx * w;
        P[v + 1] = y;
        P[v + 2] = az + pdz * w;
        P[v + 3] = ax - pdx * w;
        P[v + 4] = y;
        P[v + 5] = az - pdz * w;
        const a = Math.pow(f, 1.6) * 0.85;
        const C = this.col;
        C[v] = C[v + 3] = tmpC.r * a;
        C[v + 1] = C[v + 4] = tmpC.g * a;
        C[v + 2] = C[v + 5] = tmpC.b * a;
      }
    }
    this.ribbon.geometry.attributes.position.needsUpdate = true;
    this.ribbon.geometry.attributes.color.needsUpdate = true;
  }
}
