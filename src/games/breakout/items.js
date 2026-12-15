// 떨어지는 아이템: 글자 아이콘 + 빛 + 반짝이는 알갱이. 패들로 받아요.
import * as THREE from 'three';
import { glowTex } from '../../core/effects.js';
import { letterTexture } from '../../core/util.js';
import { ITEMS, PADDLE, LOSE_Z } from './config.js';

const FALL_SPEED = 7.5;
const MAX_ITEMS = 12;
const rnd = (a, b) => a + Math.random() * (b - a);

export class Items {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.list = [];
    for (let i = 0; i < MAX_ITEMS; i++) {
      const icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, fog: false, depthWrite: false }));
      icon.visible = false;
      icon.renderOrder = 5;
      scene.add(icon);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 }));
      glow.visible = false;
      glow.renderOrder = 4;
      scene.add(glow);
      this.list.push({ on: false, type: 'M', x: 0, z: 0, t: 0, sp: 0, icon, glow });
    }
  }

  spawn(type, x, z) {
    const it = this.list.find((q) => !q.on);
    if (!it) return null;
    it.on = true;
    it.type = type;
    it.x = x;
    it.z = z;
    it.t = 0;
    it.sp = 0;
    it.icon.material.map = letterTexture(ITEMS[type].letter, ITEMS[type].color);
    it.icon.material.needsUpdate = true;
    it.icon.visible = true;
    it.glow.visible = true;
    it.glow.material.color.set(ITEMS[type].color);
    return it;
  }

  remove(it) {
    it.on = false;
    it.icon.visible = false;
    it.glow.visible = false;
  }

  // 모두 치워요(그 자리에 반짝임을 남기려면 burst=true)
  clear(burst = false) {
    for (const it of this.list) {
      if (!it.on) continue;
      if (burst) this.fx.burst(new THREE.Vector3(it.x, 0.9, it.z), 10, 5, ITEMS[it.type].color, 0.5);
      this.remove(it);
    }
  }

  count() {
    let n = 0;
    for (const it of this.list) if (it.on) n++;
    return n;
  }

  // paddle: { x, w } — 받으면 onCatch(item type)
  update(dt, paddle, canCatch, onCatch) {
    const D = PADDLE.depth;
    for (const it of this.list) {
      if (!it.on) continue;
      it.t += dt;
      it.z += FALL_SPEED * dt * (1 + 0.1 * Math.min(it.t, 2));
      const bob = 1 + 0.09 * Math.sin(it.t * 9);
      const icon = it.icon;
      icon.position.set(it.x, 0.95, it.z);
      icon.scale.set(1.9 * bob, 1.9 * bob, 1);
      it.glow.position.set(it.x, 0.9, it.z);
      it.glow.scale.setScalar(3.6 + 0.6 * Math.sin(it.t * 7));
      // 지나간 자리에 반짝이는 알갱이
      it.sp -= dt;
      if (it.sp <= 0) {
        it.sp = 0.05;
        this.fx.emit(it.x + rnd(-0.55, 0.55), 0.8 + rnd(-0.2, 0.3), it.z + rnd(-0.1, 0.5), rnd(-0.5, 0.5), rnd(0.8, 2.2), rnd(-0.5, 1.2), ITEMS[it.type].color, 0.55, 1.6);
      }
      // 패들에 닿았는지
      if (canCatch && it.z > PADDLE.z - D / 2 - 0.5 && it.z < PADDLE.z + D / 2 + 0.7 && Math.abs(it.x - paddle.x) < paddle.w / 2 + 0.55) {
        const type = it.type;
        this.remove(it);
        onCatch(type, it.x, it.z);
        continue;
      }
      if (it.z > LOSE_Z + 1.5) this.remove(it);
    }
  }
}
