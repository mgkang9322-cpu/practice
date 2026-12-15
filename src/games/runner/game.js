// 달리기 규칙: 차선 바꾸기/점프/슬라이딩, 장애물과 부딪힘, 코인과 아이템, 속도/레벨/점수, 목숨과 게임오버.
// 모든 물체는 "세계 좌표 c"(출발점에서의 거리)로 기억하고, 화면 위치는 z = (내 거리) - c 로 계산해요.
// (달리는 사람은 항상 z=0 에 있고, 세상이 뒤로 흘러가요.)
import * as THREE from 'three';
import { CFG, speedAt, levelAt, laneX } from './config.js';
import { ZONES, zoneAt } from './zones.js';
import { OBS, ITEMS } from './models.js';
import { Spawner } from './spawner.js';
import { clamp, damp, rnd } from '../../core/util.js';
import { glowTex } from '../../core/effects.js';

const COIN_MAX = 170;
const IDLE_SPEED = 13;
const PLAYER_HALF = 0.36; // 내 몸 가로 반폭
const TWO_PI = Math.PI * 2;
const PINK = 0xff6fd0;
const CYAN = 0x7ff0ff;
const TRAIL_PINK = 0xb83fa0;
const TRAIL_CYAN = 0x3fa0b8;

export class Game {
  constructor({ world, fx, ui, audio, assets, character, onFinish }) {
    this.world = world;
    this.fx = fx;
    this.ui = ui;
    this.audio = audio;
    this.sfx = audio.sfx;
    this.assets = assets;
    this.char = character;
    this.onFinish = onFinish;
    this.scene = world.scene;
    this.v = new THREE.Vector3();
    this.dummy = new THREE.Object3D();
    this.god = false; // 점검용: true면 부딪혀도 목숨이 줄지 않아요

    // ---- 장애물 풀
    this.pools = { barrier: [], gate: [], wall: [], drone: [] };
    const sizes = { barrier: 22, gate: 16, wall: 24, drone: 5 };
    for (const type of Object.keys(this.pools)) {
      for (let i = 0; i < sizes[type]; i++) {
        const m = assets.makeObstacle(type);
        m.group.visible = false;
        this.scene.add(m.group);
        this.pools[type].push({ ...m, type, on: false, c: 0, x: 0, t: 0, lastZ: 0, ph: 0, w: 0, amp: 4.1 });
      }
    }
    this.obs = [];

    // ---- 코인 (한 번에 그리는 InstancedMesh + 반짝이는 빛 알갱이)
    this.coinMesh = new THREE.InstancedMesh(assets.coinGeo, assets.coinMat, COIN_MAX);
    this.coinMesh.frustumCulled = false;
    this.scene.add(this.coinMesh);
    this.coins = Array.from({ length: COIN_MAX }, () => ({ on: false, x: 0, y: 0, c: 0, ph: 0, pull: false, px: 0, py: 0, pz: 0 }));
    this.glowPos = new Float32Array(COIN_MAX * 3);
    this.glowCol = new Float32Array(COIN_MAX * 3);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3).setUsage(THREE.DynamicDrawUsage));
    gg.setAttribute('color', new THREE.BufferAttribute(this.glowCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.glowGeo = gg;
    this.glowMat = new THREE.PointsMaterial({ size: 1.9, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.glow = new THREE.Points(gg, this.glowMat);
    this.glow.frustumCulled = false;
    this.scene.add(this.glow);
    this.zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

    // ---- 아이템 풀
    this.itemPool = [];
    for (const type of Object.keys(ITEMS)) {
      for (let i = 0; i < 2; i++) {
        const m = assets.makeItem(type);
        m.group.visible = false;
        this.scene.add(m.group);
        this.itemPool.push({ ...m, type, on: false, c: 0, x: 0, ph: rnd(0, 6.28) });
      }
    }
    this.items = [];

    // ---- 러너 + 그림자 + 효과 장식
    this.root = this.char.group;
    this.scene.add(this.root);
    const sc = document.createElement('canvas');
    sc.width = sc.height = 64;
    const sg = sc.getContext('2d');
    const gr = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = gr;
    sg.fillRect(0, 0, 64, 64);
    this.shadowTex = new THREE.CanvasTexture(sc);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false });
    this.shadowGeo = new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    this.scene.add(this.shadow);

    this.bubbleGeo = new THREE.SphereGeometry(1.15, 18, 12);
    this.bubbleMat = new THREE.MeshBasicMaterial({ color: 0x4df0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.wireMat = new THREE.MeshBasicMaterial({ color: 0x9ff6ff, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.bubble = new THREE.Group();
    this.bubble.add(new THREE.Mesh(this.bubbleGeo, this.bubbleMat), new THREE.Mesh(this.bubbleGeo, this.wireMat));
    this.bubble.visible = false;
    this.scene.add(this.bubble);
    this.magRingGeo = new THREE.TorusGeometry(1.25, 0.05, 6, 36).rotateX(Math.PI / 2);
    this.magRingMat = new THREE.MeshBasicMaterial({ color: 0xff5a7d, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.magRing = new THREE.Mesh(this.magRingGeo, this.magRingMat);
    this.magRing.visible = false;
    this.scene.add(this.magRing);

    this.spawner = new Spawner(this);
    this.t = 0;
    this.camX = 0;
    this.camY = 3.7;
    this.reset();
  }

  // ------------------------------------------------------------ 새로 시작
  reset() {
    for (const o of [...this.obs]) this.freeObstacle(o);
    for (const c of this.coins) c.on = false;
    for (const i of [...this.items]) this.freeItem(i);
    this.state = 'idle'; // 'idle'(시작 전) | 'run' | 'dead'
    this.finished = false;
    this.dist = 0;
    this.speed = IDLE_SPEED;
    this.level = 1;
    this.lives = CFG.lives;
    this.bonus = 0; // 코인으로 얻은 점수
    this.coinCount = 0;
    this.ramp = 1;
    this.deadT = 0;
    this.lastScore = -1;
    this.lastMeters = -1;
    this.popT = 0;
    this.coinSfxT = 0;
    this.dustT = 0;
    this.trailT = 0;
    this.sparkT = 0;
    this.buffSig = '';
    this.buffT = 0;
    this.buffs = { magnet: 0, shield: false, double: 0 };
    this.camDip = 0;
    this.camPunch = 0;
    this.p = {
      lane: 1, x: 0, vx: 0, y: 0, vy: 0, grounded: true,
      slideT: 0, slideQ: false, jumpBuf: 0, invuln: 0, stumble: 0, squash: 0, dead: 0,
    };
    this.world.reset(0);
    this.zoneLook = zoneAt(45);
    this.spawner.reset();
    this.root.visible = true;
    this.bubble.visible = false;
    this.magRing.visible = false;
    this.char.animate(0.016, { speed: IDLE_SPEED, grounded: true, vy: 0, sliding: false, t: this.t });
  }

  start() {
    this.reset();
    this.state = 'run';
    this.ramp = 0;
    this.speed = CFG.v0 * 0.5;
    const ui = this.ui;
    ui.setScore(0);
    ui.setMid('DISTANCE', '0m');
    ui.setLives(this.lives, 'heart');
    ui.setBuffs([]);
    this.audio.setLevel(1);
    ui.banner(ZONES[0].name, ZONES[0].banner);
  }

  // ------------------------------------------------------------ 풀 다루기
  addObstacle(type, lane, c) {
    const it = this.pools[type].find((o) => !o.on);
    if (!it) return null;
    it.on = true;
    it.c = c;
    it.x = laneX(lane);
    it.t = 0;
    it.lastZ = this.dist - c;
    it.group.visible = true;
    it.group.position.set(it.x, 0, it.lastZ);
    this.obs.push(it);
    return it;
  }
  addDrone(c, phase, period) {
    const it = this.addObstacle('drone', 1, c);
    if (!it) return;
    it.ph = phase;
    it.w = TWO_PI / period;
    it.amp = 4.1;
    it.x = Math.sin(phase) * it.amp;
  }
  freeObstacle(o) {
    o.on = false;
    o.group.visible = false;
    const i = this.obs.indexOf(o);
    if (i >= 0) this.obs.splice(i, 1);
  }
  addCoin(x, y, c) {
    const k = this.coins.find((o) => !o.on);
    if (!k) return;
    k.on = true;
    k.x = x;
    k.y = y;
    k.c = c;
    k.ph = rnd(0, 6.28);
    k.pull = false;
  }
  addItem(type, lane, c) {
    const it = this.itemPool.find((o) => !o.on && o.type === type);
    if (!it) return;
    it.on = true;
    it.c = c;
    it.x = laneX(lane);
    it.group.visible = true;
    this.items.push(it);
  }
  freeItem(it) {
    it.on = false;
    it.group.visible = false;
    const i = this.items.indexOf(it);
    if (i >= 0) this.items.splice(i, 1);
  }

  // ------------------------------------------------------------ 키 입력
  onKey(code) {
    if (this.state !== 'run') return;
    if (code === 'ArrowLeft' || code === 'KeyA') this.changeLane(-1);
    else if (code === 'ArrowRight' || code === 'KeyD') this.changeLane(1);
    else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') this.jump();
    else if (code === 'ArrowDown' || code === 'KeyS') this.slide();
  }

  changeLane(d) {
    const p = this.p;
    const next = clamp(p.lane + d, 0, 2);
    if (next === p.lane) return;
    p.lane = next;
    this.sfx.lane();
    const fx = this.fx;
    for (let i = 0; i < 6; i++) fx.emit(p.x, p.y + 0.9, 0.2, -d * rnd(1, 4) , rnd(-1, 2), this.speed * rnd(0.3, 0.7), i % 2 ? PINK : CYAN, 0.3, 2);
  }

  jump() {
    const p = this.p;
    if (p.grounded) {
      p.vy = CFG.jumpV;
      p.grounded = false;
      p.slideT = 0;
      p.slideQ = false;
      p.squash = 0.24;
      this.sfx.jump();
      this.fx.burst(this.v.set(p.x, 0.1, 0.2), 6, 4, this.world.dustColor(), 0.3, { drag: 3, up: 1 });
    } else p.jumpBuf = 0.15;
  }

  slide() {
    const p = this.p;
    if (p.grounded) {
      if (p.slideT <= 0) this.sfx.slide();
      p.slideT = CFG.slideTime;
    } else {
      p.vy = Math.min(p.vy, -CFG.fallV); // 공중에서 누르면 쭉 내리꽂고, 내려서 바로 미끄러져요
      p.slideQ = true;
    }
  }

  land(impact) {
    const p = this.p;
    if (impact > 5) this.sfx.land();
    p.squash = clamp(impact / 38, 0.12, 0.34);
    this.camDip = clamp(impact / 60, 0.1, 0.4);
    this.fx.burst(this.v.set(p.x, 0.08, 0.2), 9, 5, this.world.dustColor(), 0.4, { drag: 2.5, up: 1.2 });
    if (this.state !== 'run') return;
    if (p.jumpBuf > 0) {
      p.jumpBuf = 0;
      this.jump();
    } else if (p.slideQ) {
      p.slideQ = false;
      p.slideT = CFG.slideTime;
      this.sfx.slide();
    }
  }

  // ------------------------------------------------------------ 시작 화면에서
  idle(dt) {
    if (this.state !== 'idle') this.reset();
    this.t += dt;
    this.speed = IDLE_SPEED;
    this.dist += IDLE_SPEED * dt;
    if (this.dist > 400) {
      this.world.rebase(400);
      this.dist -= 400;
    }
    this.checkZone(false);
    this.stepPlayer(dt, false);
    this.runnerEffects(dt);
    this.finishFrame(dt);
  }

  // ------------------------------------------------------------ 매 프레임
  update(dt) {
    this.t += dt;
    if (this.state === 'run') this.runStep(dt);
    else if (this.state === 'dead') this.deadStep(dt);
    else {
      this.speed = damp(this.speed, 0, 4, dt);
      this.dist += this.speed * dt;
    }
    this.finishFrame(dt);
  }

  runStep(dt) {
    const p = this.p;
    // 속도: 거리가 늘수록 빨라지고, 부딪히면 잠깐 느려져요
    this.ramp = Math.min(1, this.ramp + dt / 1.0);
    const e = this.ramp * this.ramp * (3 - 2 * this.ramp);
    p.stumble = Math.max(0, p.stumble - dt / 0.9);
    this.speed = speedAt(this.dist) * (0.5 + 0.5 * e) * (1 - 0.45 * p.stumble * p.stumble);
    this.dist += this.speed * dt;

    // 레벨과 구간
    const lv = levelAt(this.dist);
    if (lv > this.level) {
      this.level = lv;
      this.ui.banner('LEVEL ' + lv, '#ffe36a');
      this.sfx.levelUp();
      this.audio.setLevel(lv);
    }
    this.checkZone(true);

    this.spawner.update(this.dist);
    this.stepPlayer(dt, true);
    this.updateObstacles(dt, true);
    this.updateCoins(dt, true);
    this.updateItems(dt, true);
    this.updateBuffs(dt);
    this.runnerEffects(dt);

    // 점수/거리 표시
    const m = Math.floor(this.dist);
    if (m !== this.lastMeters) {
      this.lastMeters = m;
      this.ui.setMid('DISTANCE', m + 'm');
    }
    this.syncScore();
  }

  deadStep(dt) {
    this.deadT += dt;
    this.p.dead = clamp(this.deadT / 0.5, 0, 1);
    this.speed = damp(this.speed, 0, 3.2, dt);
    this.dist += this.speed * dt;
    this.stepPlayer(dt, false);
    this.updateObstacles(dt, false);
    this.updateCoins(dt, false);
    this.updateItems(dt, false);
    this.p.stumble = 0;
    this.camPunch = damp(this.camPunch, 1.6, 2, dt);
    if (this.deadT > 1.35 && !this.finished) {
      this.finished = true;
      this.onFinish({ score: this.getScore(), dist: Math.floor(this.dist), coins: this.coinCount });
    }
  }

  getScore() {
    return Math.floor(this.dist) + this.bonus;
  }
  syncScore() {
    const s = this.getScore();
    if (s !== this.lastScore) {
      this.lastScore = s;
      this.ui.setScore(s);
    }
  }

  checkZone(announce) {
    const z = zoneAt(this.dist + 45);
    if (z === this.zoneLook) return;
    this.zoneLook = z;
    this.world.setZone(z, 2.0);
    if (announce) {
      this.ui.banner(ZONES[z].name, ZONES[z].banner);
      this.sfx.whoosh();
    }
  }

  // 화면 그리기 준비(카메라, 세상 흐르기, 효과)
  finishFrame(dt) {
    this.world.update(dt, this.speed, this.dist);
    this.fx.update(dt);
    this.updateCamera(dt);
  }

  // ------------------------------------------------------------ 달리는 사람
  stepPlayer(dt, controllable) {
    const p = this.p;
    // 옆으로 부드럽게 미끄러져요
    const tx = laneX(p.lane);
    const px = p.x;
    p.x = damp(p.x, tx, 17, dt);
    if (Math.abs(tx - p.x) < 0.004) p.x = tx;
    p.vx = dt > 0 ? (p.x - px) / dt : 0;

    // 점프/중력
    if (!p.grounded) {
      p.vy -= CFG.gravity * dt;
      p.y += p.vy * dt;
      if (p.jumpBuf > 0) p.jumpBuf -= dt;
      if (p.y <= 0) {
        const impact = -p.vy;
        p.y = 0;
        p.vy = 0;
        p.grounded = true;
        this.land(impact);
      }
    } else if (p.slideT > 0) p.slideT -= dt;

    if (p.invuln > 0) p.invuln -= dt;
    const target = p.grounded ? 0 : -0.12 * clamp(p.vy / CFG.jumpV, -1, 1);
    p.squash = damp(p.squash, target, p.grounded ? 14 : 12, dt);

    // 모습
    const sliding = p.grounded && p.slideT > 0;
    this.root.position.set(p.x, p.y, 0);
    this.char.animate(dt, {
      speed: this.state === 'dead' ? this.speed * 0.5 : this.speed,
      grounded: p.grounded,
      vy: p.vy,
      sliding,
      roll: clamp(-p.vx * 0.032, -0.45, 0.45),
      yaw: clamp(-p.vx * 0.022, -0.32, 0.32),
      squash: p.squash,
      stumble: p.stumble,
      dead: p.dead,
      t: this.t,
    });
    this.root.visible = p.invuln > 0 && this.state === 'run' ? Math.floor(this.t * 16) % 2 === 0 : true;

    // 그림자와 방어막/자석 장식
    const sh = 1 / (1 + p.y * 0.4);
    this.shadow.position.set(p.x, 0.05, 0);
    this.shadow.scale.setScalar(sh * 1.15);
    this.shadowMat.opacity = 0.85 * sh;
    this.bubble.visible = this.buffs.shield && this.state !== 'dead';
    if (this.bubble.visible) {
      const k = 1 + Math.sin(this.t * 6) * 0.04;
      this.bubble.position.set(p.x, p.y + 0.95, 0);
      this.bubble.scale.set(k, k * 1.1, k);
      this.bubble.rotation.y += dt * 1.2;
    }
    this.magRing.visible = this.buffs.magnet > 0 && this.state !== 'dead';
    if (this.magRing.visible) {
      const blink = this.buffs.magnet < 1.5 ? (Math.floor(this.t * 10) % 2 ? 0.25 : 0.8) : 0.75;
      this.magRingMat.opacity = blink;
      const k = 1 + 0.18 * Math.sin(this.t * 8);
      this.magRing.position.set(p.x, p.y + 0.9, 0);
      this.magRing.scale.set(k, 1, k);
      this.magRing.rotation.y += dt * 3;
    }
  }

  // 발밑 먼지, 등 뒤 빛줄기, 슬라이딩 불꽃 알갱이
  runnerEffects(dt) {
    const p = this.p;
    const fx = this.fx;
    if (this.state === 'dead') return;
    const spd = this.speed;
    this.trailT -= dt;
    if (this.trailT <= 0) {
      this.trailT = 0.06;
      const sliding = p.grounded && p.slideT > 0;
      fx.emit(p.x + rnd(-0.08, 0.08), p.y + (sliding ? 0.35 : 1.15), 0.8, rnd(-0.3, 0.3), rnd(-0.2, 0.4), spd * 0.3, Math.random() < 0.5 ? TRAIL_PINK : TRAIL_CYAN, 0.5, 1.2);
    }
    if (p.grounded) {
      this.dustT -= dt;
      if (this.dustT <= 0) {
        this.dustT = 0.08;
        fx.emit(p.x + rnd(-0.25, 0.25), 0.1, 0.3, rnd(-1, 1), rnd(0.5, 2.2), spd * rnd(0.35, 0.8), this.world.dustColor(), 0.42, 1.4);
      }
      if (p.slideT > 0) {
        this.sparkT -= dt;
        if (this.sparkT <= 0) {
          this.sparkT = 0.02;
          fx.emit(p.x + rnd(-0.2, 0.2), 0.12, 0.1, rnd(-2, 2), rnd(1.5, 4.5), spd * rnd(0.4, 0.9), Math.random() < 0.6 ? 0xffa23a : 0xfff2a8, 0.32, 1.6);
        }
      }
    }
    if (this.buffs.double > 0 && Math.random() < dt * 22) {
      fx.emit(p.x + rnd(-0.5, 0.5), p.y + rnd(0.4, 2.0), rnd(-0.3, 0.5), rnd(-0.5, 0.5), rnd(0.5, 1.8), spd * 0.4, 0xffd84d, 0.5, 1.5);
    }
  }

  // ------------------------------------------------------------ 장애물
  updateObstacles(dt, collide) {
    const p = this.p;
    const dist = this.dist;
    const hh = p.grounded && p.slideT > 0 ? 0.72 : 1.75;
    const y0 = p.y + 0.1;
    const y1 = p.y + hh - 0.05;
    for (let i = this.obs.length - 1; i >= 0; i--) {
      const o = this.obs[i];
      const z = dist - o.c;
      o.t += dt;
      if (o.type === 'drone') {
        o.x = Math.sin(o.t * o.w + o.ph) * o.amp;
        o.rotors.rotation.y += dt * 30;
        o.body.position.y = 0.88 + Math.sin(o.t * 3 + o.ph) * 0.1;
        o.body.rotation.z = Math.cos(o.t * o.w + o.ph) * 0.35; // 가는 쪽으로 기울어요
      }
      o.group.position.set(o.x, 0, z);
      if (z > CFG.behind) {
        this.freeObstacle(o);
        continue;
      }
      if (collide && p.invuln <= 0) {
        const def = OBS[o.type];
        const lo = Math.min(z, o.lastZ) - def.d / 2;
        const hi = Math.max(z, o.lastZ) + def.d / 2;
        if (hi > -0.4 && lo < 0.4 && Math.abs(o.x - p.x) < def.w / 2 + PLAYER_HALF && y0 < def.y1 && y1 > def.y0) {
          this.hit(o);
        }
      }
      o.lastZ = z;
    }
  }

  hit(o) {
    const p = this.p;
    const def = OBS[o.type];
    const fx = this.fx;
    const pos = this.v.set(o.x, Math.min(def.y1, 1.2), o.group.position.z);
    fx.explosion(pos, def.size, def.color, def.debris);
    this.freeObstacle(o);
    if (this.god) return;
    if (this.buffs.shield) {
      // 방어막이 대신 맞고 깨져요
      this.buffs.shield = false;
      p.invuln = 1.0;
      this.sfx.shieldBreak();
      fx.ring(this.v.set(p.x, 0.3, 0), 6, 0x4df0ff, 0.6);
      fx.burst(this.v.set(p.x, p.y + 0.9, 0), 26, 9, 0x4df0ff, 0.6, { drag: 2 });
      fx.addShake(0.45);
      this.syncBuffs(true);
      return;
    }
    this.lives--;
    this.ui.setLives(this.lives, 'heart');
    this.ui.hitFlash();
    this.sfx.playerHit();
    fx.addShake(1.0);
    this.camPunch = -0.5;
    p.stumble = 1;
    p.invuln = CFG.invuln;
    if (this.lives <= 0) this.die();
  }

  die() {
    const p = this.p;
    this.state = 'dead';
    this.deadT = 0;
    p.invuln = 0;
    p.slideT = 0;
    this.buffs.shield = false;
    this.buffs.magnet = 0;
    this.buffs.double = 0;
    this.syncBuffs(true);
    const fx = this.fx;
    fx.explosion(this.v.set(p.x, p.y + 0.9, 0), 1.8, 0xff4fc3, 0x62e6ff);
    fx.ring(this.v.set(p.x, 0.3, 0), 10, 0xffd27a, 0.8);
    fx.addShake(1.5);
    this.syncScore();
  }

  // ------------------------------------------------------------ 코인
  updateCoins(dt, collect) {
    const p = this.p;
    const dist = this.dist;
    const hh = p.grounded && p.slideT > 0 ? 0.72 : 1.75;
    const magnet = this.buffs.magnet > 0 && collect;
    const d = this.dummy;
    const glowPos = this.glowPos;
    const glowCol = this.glowCol;
    const k = 1 - Math.exp(-9 * dt);
    for (let i = 0; i < COIN_MAX; i++) {
      const c = this.coins[i];
      if (!c.on) {
        this.coinMesh.setMatrixAt(i, this.zeroMat);
        glowPos[i * 3 + 1] = -999;
        continue;
      }
      let x = c.x;
      let y = c.y;
      let z;
      let zPrev;
      if (c.pull) {
        zPrev = c.pz;
        c.pz += this.speed * dt;
        const ty = p.y + 0.9;
        c.px += (p.x - c.px) * k;
        c.py += (ty - c.py) * k;
        c.pz += (0 - c.pz) * k;
        x = c.px;
        y = c.py;
        z = c.pz;
      } else {
        z = dist - c.c;
        zPrev = z - this.speed * dt;
        if (z > CFG.behind) {
          c.on = false;
          continue;
        }
        if (magnet && z > -20 && z < 3 && Math.abs(c.x - p.x) < 8) {
          c.pull = true;
          c.px = c.x;
          c.py = c.y;
          c.pz = z;
        }
      }
      // 먹기
      if (collect) {
        let got = false;
        if (c.pull) got = (x - p.x) ** 2 + (y - (p.y + 0.9)) ** 2 + z * z < 1.5;
        else got = Math.abs(x - p.x) < 0.95 && Math.max(z, zPrev) > -0.55 && Math.min(z, zPrev) < 0.55 && y > p.y - 0.15 && y < p.y + hh + 0.45;
        if (got) {
          this.collectCoin(c, x, y, z);
          this.coinMesh.setMatrixAt(i, this.zeroMat);
          glowPos[i * 3 + 1] = -999;
          continue;
        }
      }
      d.position.set(x, y, z);
      d.rotation.set(0, this.t * 5 + c.ph, 0);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.coinMesh.setMatrixAt(i, d.matrix);
      const tw = 0.55 + 0.45 * Math.sin(this.t * 7 + c.ph * 3);
      glowPos[i * 3] = x;
      glowPos[i * 3 + 1] = y;
      glowPos[i * 3 + 2] = z + 0.1;
      glowCol[i * 3] = 1.0 * tw;
      glowCol[i * 3 + 1] = 0.78 * tw;
      glowCol[i * 3 + 2] = 0.25 * tw;
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
    this.glowGeo.attributes.position.needsUpdate = true;
    this.glowGeo.attributes.color.needsUpdate = true;
  }

  collectCoin(c, x, y, z) {
    c.on = false;
    const pts = this.buffs.double > 0 ? 20 : 10;
    this.bonus += pts;
    this.coinCount++;
    const pos = this.v.set(x, y, z);
    this.fx.burst(pos, 7, 5, 0xffe36a, 0.4, { drag: 3 });
    this.fx.fireball(pos, 1.1, 0xffd84d, 0.18);
    if (this.t > this.popT) {
      this.popT = this.t + 0.16;
      this.fx.popup(pos, '+' + pts, this.buffs.double > 0 ? '#ffd84d' : '#ffe9a0');
    }
    if (this.t > this.coinSfxT) {
      this.coinSfxT = this.t + 0.06;
      this.sfx.coin();
    }
    this.syncScore();
  }

  // ------------------------------------------------------------ 아이템
  updateItems(dt, collect) {
    const p = this.p;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const z = this.dist - it.c;
      if (z > CFG.behind) {
        this.freeItem(it);
        continue;
      }
      const bob = Math.sin(this.t * 3 + it.ph) * 0.18;
      it.group.position.set(it.x, 1.25 + bob, z);
      it.spin.rotation.y += dt * 2.4;
      it.spin.rotation.x = Math.sin(this.t * 1.7 + it.ph) * 0.3;
      it.ring.rotation.z += dt * 1.6;
      it.halo.material.opacity = 0.4 + 0.2 * Math.sin(this.t * 5 + it.ph);
      if (collect) {
        const zPrev = z - this.speed * dt;
        if (Math.abs(it.x - p.x) < 1.25 && Math.max(z, zPrev) > -1.1 && Math.min(z, zPrev) < 1.1 && p.y < 2.4) {
          this.pickItem(it);
        }
      }
    }
  }

  pickItem(it) {
    const type = it.type;
    const def = ITEMS[type];
    const pos = this.v.set(it.x, 1.3, 0);
    this.fx.ring(this.v.set(it.x, 0.3, 0), 5, def.hex, 0.5);
    this.fx.burst(pos, 22, 8, def.hex, 0.6, { drag: 2 });
    this.fx.popup(pos, def.name, def.color);
    this.freeItem(it);
    if (type === 'magnet') {
      this.buffs.magnet = CFG.magnetTime;
      this.sfx.powerup();
    } else if (type === 'shield') {
      this.buffs.shield = true;
      this.sfx.shield();
    } else {
      this.buffs.double = CFG.doubleTime;
      this.sfx.powerup();
    }
    this.syncBuffs(true);
  }

  updateBuffs(dt) {
    const b = this.buffs;
    if (b.magnet > 0) b.magnet = Math.max(0, b.magnet - dt);
    if (b.double > 0) b.double = Math.max(0, b.double - dt);
    this.syncBuffs(false);
  }

  // 왼쪽 아래 효과 표시줄 (바뀔 때만 다시 그려요)
  syncBuffs(force) {
    const b = this.buffs;
    const list = [];
    if (b.magnet > 0) list.push({ text: '자석', frac: b.magnet / CFG.magnetTime, color: '#ff7a95' });
    if (b.shield) list.push({ text: '방어막', color: '#4df0ff' });
    if (b.double > 0) list.push({ text: '점수 2배', frac: b.double / CFG.doubleTime, color: '#ffd84d' });
    const sig = list.map((o) => o.text + (o.frac != null ? Math.round(o.frac * 40) : '')).join('|');
    if (force || sig !== this.buffSig) {
      this.buffSig = sig;
      this.ui.setBuffs(list);
    }
  }

  // ------------------------------------------------------------ 카메라
  updateCamera(dt) {
    const p = this.p;
    const cam = this.world.camera;
    const sp = clamp((this.speed - 12) / 28, 0, 1);
    const targetX = p.x * 0.62;
    this.camX = damp(this.camX, targetX, 7, dt);
    this.camY = damp(this.camY, 3.7 + p.y * 0.3, 6, dt);
    this.camDip = damp(this.camDip, 0, 9, dt);
    if (this.state !== 'dead') this.camPunch = damp(this.camPunch, 0, 5, dt);
    const sk = this.fx.getShake();
    cam.position.set(this.camX + sk.x, this.camY - this.camDip + sk.y, 6.4 + this.camPunch + sk.z);
    cam.lookAt(p.x * 0.38, 1.3 + p.y * 0.25, -15);
    cam.rotateZ((targetX - this.camX) * 0.03 + sk.x * 0.05);
    this.world.setFov(sp);
  }
}
