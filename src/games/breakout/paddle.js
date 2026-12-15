// 패들: 네온 막대. 가장자리는 동그랗고 공이 닿는 앞면이 환하게 빛나요. 부드럽게 가감속하며 움직여요.
import * as THREE from 'three';
import { glowTex } from '../../core/effects.js';
import { FIELD, PADDLE } from './config.js';
import { clamp, damp } from '../../core/util.js';

const MINT = new THREE.Color(0x7dffb2);
const WHITE = new THREE.Color(0xffffff);

export class Paddle {
  constructor(scene) {
    this.x = 0;
    this.vx = 0;
    this.w = PADDLE.baseW;
    this.kick = 0; // 공을 받은 순간 뒤로 살짝 밀렸다 돌아와요
    this.flash = 0;
    const g = new THREE.Group();
    this.group = g;
    const D = PADDLE.depth;
    const H = 0.5;
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x1b2a36, emissive: 0x2a8c66, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.35 });
    this.capMat = new THREE.MeshStandardMaterial({ color: 0x23394a, emissive: 0x7dffb2, emissiveIntensity: 0.8, metalness: 0.5, roughness: 0.3 });
    this.faceMat = new THREE.MeshBasicMaterial({ color: 0xbfffe0, fog: false });
    this.topMat = new THREE.MeshBasicMaterial({ color: 0x7dffb2 });
    this.body = new THREE.Mesh(new THREE.BoxGeometry(1, H, D), this.bodyMat);
    this.capL = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, H, 22), this.capMat);
    this.capR = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, H, 22), this.capMat);
    this.face = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 0.08), this.faceMat);
    this.face.position.set(0, 0.12, -D / 2 - 0.01);
    this.top = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 0.2), this.topMat);
    this.top.position.set(0, H / 2 + 0.01, 0);
    this.under = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: glowTex, color: 0x7dffb2, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    this.under.rotation.x = -Math.PI / 2;
    this.under.position.y = -H / 2 + 0.04;
    g.add(this.body, this.capL, this.capR, this.face, this.top, this.under);
    g.position.set(0, H / 2, PADDLE.z);
    scene.add(g);
    this.layout();
  }

  reset() {
    this.x = 0;
    this.vx = 0;
    this.w = PADDLE.baseW;
    this.kick = 0;
    this.flash = 0;
    this.layout();
  }

  // 폭에 맞춰 부품 위치/크기 맞추기
  layout() {
    const inner = Math.max(0.05, this.w - PADDLE.depth);
    this.body.scale.x = inner;
    this.face.scale.x = inner;
    this.top.scale.x = inner;
    this.capL.position.x = -inner / 2;
    this.capR.position.x = inner / 2;
    this.under.scale.set(this.w + 2.8, 3.6, 1);
  }

  // axis: -1~1 (왼쪽/오른쪽), targetW: 목표 폭, blink: 곧 끝나는 효과 표시
  update(dt, axis, targetW, blink = false, time = 0) {
    const target = axis * PADDLE.maxSpeed;
    this.vx = damp(this.vx, target, axis === 0 ? 14 : 10, dt);
    if (Math.abs(this.vx) < 0.02 && axis === 0) this.vx = 0;
    this.w = damp(this.w, targetW, 9, dt);
    if (Math.abs(this.w - targetW) < 0.004) this.w = targetW;
    this.x += this.vx * dt;
    const lim = FIELD.xMax - this.w / 2;
    if (this.x > lim) {
      this.x = lim;
      if (this.vx > 0) this.vx = 0;
    } else if (this.x < -lim) {
      this.x = -lim;
      if (this.vx < 0) this.vx = 0;
    }
    this.kick *= Math.exp(-dt * 13);
    this.flash *= Math.exp(-dt * 7);
    this.layout();
    this.group.position.x = this.x;
    this.group.position.z = PADDLE.z + 0.3 * this.kick;
    this.group.rotation.z = clamp(-this.vx * 0.005, -0.12, 0.12); // 움직이는 쪽으로 살짝 기울어요
    const f = this.flash;
    const bl = blink ? 0.5 + 0.5 * Math.sin(time * 18) : 0;
    this.capMat.emissiveIntensity = 0.8 + f * 1.4 + bl * 1.2;
    this.bodyMat.emissiveIntensity = 0.6 + f * 1.0;
    this.faceMat.color.copy(MINT).lerp(WHITE, 0.55 + 0.45 * f);
    this.under.material.opacity = 0.5 + f * 0.4;
  }
}
