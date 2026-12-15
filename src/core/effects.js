// 움직임 효과 모음: 폭발 불꽃, 파편, 충격파, 번쩍이는 빛, 화면 흔들림, 점수 글자.
import * as THREE from 'three';

const MAXP = 2400;
const rnd = (a, b) => a + Math.random() * (b - a);
const tmpC = new THREE.Color();
const tmpV = new THREE.Vector3();

// 부드럽게 빛나는 동그란 점 그림 (불꽃/총알 빛에 같이 써요)
export const glowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

export class Effects {
  constructor(scene, camera, popLayer) {
    this.scene = scene;
    this.camera = camera;
    this.popLayer = popLayer;
    this.shake = 0;
    this.lightI = 0;

    // 번쩍이는 빛 (폭발 순간 주변이 환해져요)
    this.light = new THREE.PointLight(0xffa860, 0, 70, 1.6);
    scene.add(this.light);

    // ---- 작은 빛 알갱이들 ----
    const N = MAXP;
    this.N = N;
    this.pos = new Float32Array(N * 3);
    this.col = new Float32Array(N * 3);
    this.vel = new Float32Array(N * 3);
    this.base = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.max = new Float32Array(N);
    this.drag = new Float32Array(N);
    this.cursor = 0;
    for (let i = 0; i < N; i++) this.pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 0.85,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    // ---- 커다란 불덩이(퍼지며 사라지는 빛) ----
    this.fireballs = [];
    for (let i = 0; i < 20; i++) {
      const m = new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      this.fireballs.push({ s, t: 0, dur: 1, size: 1, on: false });
    }

    // ---- 충격파 고리 ----
    const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
    this.rings = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const r = new THREE.Mesh(ringGeo, m);
      r.rotation.x = -Math.PI / 2;
      r.visible = false;
      scene.add(r);
      this.rings.push({ r, t: 0, dur: 0.55, size: 1, on: false });
    }

    // ---- 부서지는 파편 ----
    const dGeo = [new THREE.TetrahedronGeometry(0.3), new THREE.BoxGeometry(0.42, 0.1, 0.26)];
    this.debris = [];
    for (let i = 0; i < 72; i++) {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.5, emissive: 0x000000 });
      const mesh = new THREE.Mesh(dGeo[i % 2], m);
      mesh.visible = false;
      scene.add(mesh);
      this.debris.push({ mesh, v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0, max: 1, on: false });
    }
  }

  // ---------------------------------------------------------- 알갱이
  emit(x, y, z, vx, vy, vz, hex, life, drag = 1.5) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.N;
    const k = i * 3;
    tmpC.set(hex);
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
    this.vel[k] = vx;
    this.vel[k + 1] = vy;
    this.vel[k + 2] = vz;
    this.base[k] = tmpC.r;
    this.base[k + 1] = tmpC.g;
    this.base[k + 2] = tmpC.b;
    this.life[i] = this.max[i] = life;
    this.drag[i] = drag;
  }

  // 한 점에서 사방으로 튀는 알갱이
  burst(p, n, speed, hex, life = 0.6, { drag = 2, up = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const z = rnd(-1, 1);
      const a = rnd(0, Math.PI * 2);
      const r = Math.sqrt(1 - z * z);
      const sp = speed * rnd(0.25, 1);
      this.emit(p.x, p.y, p.z, r * Math.cos(a) * sp, z * sp * 0.6 + up, r * Math.sin(a) * sp, hex, life * rnd(0.6, 1.1), drag);
    }
  }

  // 비행기 엔진 꼬리 불꽃
  trail(x, y, z, vz = 0) {
    this.emit(x + rnd(-0.12, 0.12), y, z, rnd(-0.6, 0.6), rnd(-0.3, 0.3), 7 + vz + rnd(0, 3), Math.random() < 0.5 ? 0x6fd8ff : 0xbfeaff, 0.38, 1.2);
  }

  // ---------------------------------------------------------- 큰 효과들
  fireball(p, size, hex, dur = 0.45) {
    const f = this.fireballs.find((o) => !o.on);
    if (!f) return;
    f.on = true;
    f.t = 0;
    f.dur = dur;
    f.size = size;
    f.s.position.copy(p);
    f.s.material.color.set(hex);
    f.s.visible = true;
  }

  ring(p, size, hex, dur = 0.55) {
    const o = this.rings.find((q) => !q.on);
    if (!o) return;
    o.on = true;
    o.t = 0;
    o.dur = dur;
    o.size = size;
    o.r.position.set(p.x, p.y, p.z);
    o.r.material.color.set(hex);
    o.r.visible = true;
  }

  scatterDebris(p, n, hex, size = 1) {
    for (let i = 0; i < n; i++) {
      const d = this.debris.find((q) => !q.on);
      if (!d) return;
      d.on = true;
      d.max = d.life = rnd(0.8, 1.5);
      d.mesh.position.copy(p);
      d.mesh.visible = true;
      d.mesh.material.color.set(hex);
      d.mesh.material.emissive.set(hex).multiplyScalar(0.35);
      const a = rnd(0, Math.PI * 2);
      const sp = rnd(4, 11) * Math.min(1.5, size);
      d.v.set(Math.cos(a) * sp, rnd(3, 9), Math.sin(a) * sp);
      d.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
      d.mesh.scale.setScalar(rnd(0.7, 1.3) * Math.min(1.4, size));
    }
  }

  flash(p, intensity) {
    this.light.position.set(p.x, p.y + 3, p.z);
    this.lightI = Math.max(this.lightI, intensity);
  }

  addShake(v) {
    this.shake = Math.min(1.6, this.shake + v);
  }

  // 폭발 한 방: 불꽃 알갱이 + 불덩이 + 충격파 + 파편 + 섬광 + 화면 흔들림은 호출하는 쪽에서
  explosion(p, size = 1, hex = 0xff8a3d, debrisHex = hex) {
    this.burst(p, Math.round(34 * size), 11 * size, 0xffd27a, 0.55, { drag: 2.2 });
    this.burst(p, Math.round(26 * size), 7 * size, hex, 0.85, { drag: 1.6 });
    this.fireball(p, 4.4 * size, 0xffb35a, 0.42);
    this.fireball(p, 2.4 * size, 0xffffff, 0.22);
    this.ring(p, 5.5 * size, hex);
    this.scatterDebris(p, Math.round(5 * size) + 2, debrisHex, size);
    this.flash(p, 160 * size);
  }

  // 총알이 적에게 맞았을 때 튀는 작은 불꽃
  sparks(p, hex = 0xfff2a8) {
    this.burst(p, 8, 7, hex, 0.3, { drag: 3 });
    this.fireball(p, 1.3, hex, 0.16);
  }

  // 점수 글자가 떠오르는 효과
  popup(p, text, color = '#ffe08a') {
    const v = tmpV.copy(p).project(this.camera);
    const d = document.createElement('div');
    d.className = 'pop';
    d.textContent = text;
    d.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px';
    d.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px';
    d.style.color = color;
    this.popLayer.appendChild(d);
    d.addEventListener('animationend', () => d.remove());
  }

  // 이번 프레임의 화면 흔들림 크기
  getShake() {
    const s = this.shake;
    return { x: (Math.random() - 0.5) * s * 0.9, y: (Math.random() - 0.5) * s * 0.6, z: (Math.random() - 0.5) * s * 0.4 };
  }

  // ---------------------------------------------------------- 매 프레임
  update(dt) {
    // 알갱이
    const { pos, vel, col, base, life, max, drag, N } = this;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      const k = i * 3;
      life[i] -= dt;
      if (life[i] <= 0) {
        pos[k + 1] = -999;
        col[k] = col[k + 1] = col[k + 2] = 0;
        continue;
      }
      const d = Math.exp(-drag[i] * dt);
      vel[k] *= d;
      vel[k + 1] *= d;
      vel[k + 2] *= d;
      pos[k] += vel[k] * dt;
      pos[k + 1] += vel[k + 1] * dt;
      pos[k + 2] += vel[k + 2] * dt;
      const f = life[i] / max[i];
      col[k] = base[k] * f;
      col[k + 1] = base[k + 1] * f;
      col[k + 2] = base[k + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;

    // 불덩이
    for (const f of this.fireballs) {
      if (!f.on) continue;
      f.t += dt;
      const p = f.t / f.dur;
      if (p >= 1) {
        f.on = false;
        f.s.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - p, 3);
      f.s.scale.setScalar(f.size * (0.3 + 0.9 * e));
      f.s.material.opacity = Math.pow(1 - p, 1.4);
    }

    // 충격파
    for (const o of this.rings) {
      if (!o.on) continue;
      o.t += dt;
      const p = o.t / o.dur;
      if (p >= 1) {
        o.on = false;
        o.r.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - p, 2.5);
      o.r.scale.setScalar(o.size * (0.2 + 0.8 * e));
      o.r.material.opacity = (1 - p) * 0.9;
    }

    // 파편
    for (const d of this.debris) {
      if (!d.on) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.on = false;
        d.mesh.visible = false;
        continue;
      }
      d.v.y -= 16 * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      d.mesh.rotation.x += d.w.x * dt;
      d.mesh.rotation.y += d.w.y * dt;
      d.mesh.rotation.z += d.w.z * dt;
      const f = d.life / d.max;
      d.mesh.scale.multiplyScalar(f < 0.35 ? 1 - dt * 3 : 1);
    }

    // 섬광, 흔들림은 점점 잦아들어요
    this.lightI *= Math.exp(-dt * 9);
    this.light.intensity = this.lightI < 0.5 ? 0 : this.lightI;
    this.shake *= Math.exp(-dt * 6);
    if (this.shake < 0.003) this.shake = 0;
  }
}
