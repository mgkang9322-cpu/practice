// 벽돌깨기 규칙과 흐름: 공 물리, 벽돌 깨기/폭발/아이템, 콤보와 점수, 스테이지 진행, 목숨.
import * as THREE from 'three';
import { clamp, rnd, damp } from '../../core/util.js';
import { FIELD, BRICK, PADDLE, BALL, LOSE_Z, BASE_SPEED, SPEED_BONUS_MAX, MAX_BALLS, MAX_LIVES, STAGES, ITEMS } from './config.js';
import { BrickField } from './bricks.js';
import { Balls } from './balls.js';
import { Items } from './items.js';
import { Paddle } from './paddle.js';

const STAGE_COUNT = STAGES.length;
const SLOW_MUL = 0.65; // 느린 공 효과
const PIERCE_DMG = 2; // 관통 공이 벽돌에 주는 피해
const BLAST_DMG = 2; // 폭발이 주변 벽돌에 주는 피해
const BLAST_DELAY = 0.1; // 연쇄 폭발이 이어지는 간격
const MIN_STEP = 0.16; // 공이 한 번에 움직이는 최대 거리(벽돌을 뚫고 지나가지 않게 쪼개요)
const ATTACH_Z = PADDLE.z - PADDLE.depth / 2 - BALL.r - 0.03;
const MINT = 0x7dffb2;

const hex6 = (c) => '#' + c.getHexString();

export class Game {
  constructor({ scene, world, fx, ui, audio, input, onFinish }) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.ui = ui;
    this.audio = audio;
    this.input = input;
    this.onFinish = onFinish;

    this.field = new BrickField(scene);
    this.balls = new Balls(scene);
    this.items = new Items(scene, fx);
    this.paddle = new Paddle(scene);
    this.blasts = [];
    this.steelQueue = [];
    this.cand = [];
    this.nbr = [];
    this.tmp = new THREE.Vector3();
    this.tmpC = new THREE.Color();

    // 발사 전 공 앞쪽에 깜빡이는 화살표
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.55);
    sh.lineTo(0.5, -0.2);
    sh.lineTo(0, -0.02);
    sh.lineTo(-0.5, -0.2);
    sh.closePath();
    const ag = new THREE.ShapeGeometry(sh);
    this.arrow = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.3;
      m.position.z = -i * 0.8;
      this.arrow.add(m);
    }
    this.arrow.visible = false;
    scene.add(this.arrow);

    // 점검/자동 시험용 (debug 에서 켜요)
    this.autoPilot = false;
    this.missRate = 0;
    this.aiBall = null;
    this.aiOff = 0;
    this.aiMiss = false;

    this.isBlocked = (k) => this.ballInside(k);
    this.mode = 'demo'; // 'demo'(메뉴 뒤에서 혼자 노는 모습) | 'play'
    this.time = 0;
    this.sfxBudget = 6;
    this.resetState();
    this.loadStage(1);
  }

  // ---------------------------------------------------------------- 상태
  resetState() {
    this.phase = 'play'; // 'play' | 'clear' | 'dead' | 'over' | 'won'
    this.phaseT = 0;
    this.stage = 1;
    this.score = 0;
    this.lives = 3;
    this.kills = 0;
    this.combo = 0;
    this.bonus = 0; // 벽돌을 깰수록 쌓이는 공 속도 보너스
    this.wideT = 0;
    this.pierceT = 0;
    this.slowT = 0;
    this.blasts.length = 0;
    this.steelQueue.length = 0;
    this.steelT = 0;
    this.finished = false;
    this.waitT = 0;
    this.hudSig = '';
    this.fireT = 0;
    this.popT = 0;
    this.aiBall = null;
  }

  start() {
    this.mode = 'play';
    this.resetState();
    this.paddle.reset();
    this.fx.shake = 0;
    this.ui.setScore(0);
    this.ui.setLives(this.lives, 'ball');
    this.loadStage(1);
  }

  leave() {
    this.mode = 'demo';
    this.resetState();
    this.paddle.reset();
    this.loadStage(1);
  }

  loadStage(n) {
    this.stage = n;
    this.balls.clear();
    this.items.clear();
    this.blasts.length = 0;
    this.steelQueue.length = 0;
    this.field.build(STAGES[n - 1]);
    this.combo = 0;
    this.bonus = 0;
    this.phase = 'play';
    this.phaseT = 0;
    this.attachBall();
    if (this.mode === 'play') {
      this.ui.setMid('STAGE', `${n}/${STAGE_COUNT}`);
      this.ui.banner(`STAGE ${n}`);
      this.audio.setLevel(n);
      this.hudBuffs(true);
    }
  }

  attachBall() {
    const b = this.balls.spawn(this.paddle.x, ATTACH_Z, 0, 0, true);
    if (!b) return null;
    b.off = 0;
    this.waitT = 0;
    this.tmp.set(this.paddle.x, 0.2, PADDLE.z - 0.4);
    this.fx.ring(this.tmp, 3.2, MINT, 0.5);
    return b;
  }

  ballSpeed() {
    return BASE_SPEED[this.stage - 1] * (1 + this.bonus) * (this.slowT > 0 ? SLOW_MUL : 1);
  }

  launch(b) {
    const sp = this.ballSpeed();
    const a = clamp(this.paddle.vx * 0.012, -0.4, 0.4) + rnd(-0.12, 0.12);
    b.attached = false;
    b.spd = sp;
    b.vx = Math.sin(a) * sp;
    b.vz = -Math.cos(a) * sp;
    b.stall = 0;
    this.snd('launch');
  }

  onKey(code) {
    if (code !== 'Space' || this.mode !== 'play' || this.phase !== 'play' || this.finished) return;
    for (const b of this.balls.list) {
      if (b.on && b.attached) {
        this.launch(b);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- 소리/흔들림 (메뉴 뒤 데모에서는 조용히)
  snd(name, a) {
    if (this.mode !== 'play' || this.sfxBudget <= 0) return;
    this.sfxBudget--;
    const f = this.audio.sfx[name];
    if (f) f(a);
  }
  sndNow(name, a) {
    if (this.mode !== 'play') return;
    const f = this.audio.sfx[name];
    if (f) f(a);
  }
  shake(v) {
    if (this.mode === 'play') this.fx.addShake(v);
  }

  // ---------------------------------------------------------------- 매 프레임
  idle(dt) {
    this.step(dt);
  }
  update(dt) {
    this.step(dt);
  }

  step(dt) {
    this.time += dt;
    this.sfxBudget = 6;
    const demo = this.mode === 'demo';
    const canPlay = this.phase === 'play' && !this.finished;

    // 패들
    let axis = 0;
    if (demo || this.autoPilot) axis = this.aiAxis();
    else if (!this.finished && (this.phase === 'play' || this.phase === 'clear' || this.phase === 'dead')) axis = this.input.axisX();
    this.paddle.update(dt, axis, this.wideT > 0 ? PADDLE.wideW : PADDLE.baseW, this.wideT > 0 && this.wideT < 3, this.time);

    this.phaseT += dt;
    switch (this.phase) {
      case 'play':
        this.playStep(dt);
        break;
      case 'clear':
        this.clearStep(dt);
        break;
      case 'dead':
        if (this.phaseT > (demo ? 0.5 : 0.9)) {
          this.phase = 'play';
          this.phaseT = 0;
          this.attachBall();
        }
        break;
      case 'over':
        if (this.phaseT > 1.7 && !this.finished) this.finishGame(false);
        break;
      case 'won':
        if (!this.finished) this.fireworks(dt);
        if (this.phaseT > 2.8 && !this.finished) this.finishGame(true);
        break;
    }

    this.field.update(dt, this.isBlocked);
    this.updateBlasts(dt);
    this.items.update(dt, this.paddle, canPlay && !demo, (t) => this.catchItem(t));

    // 그림 갱신
    const pierce = this.pierceT > 0;
    const tint = pierce ? 0xffb347 : this.slowT > 0 ? 0x8ab4ff : 0xb8ffe0;
    this.balls.updateVisuals(dt, tint, pierce, this.time);
    this.updateBallLight(tint);
    this.updateArrow();
    this.hudBuffs(false);
  }

  playStep(dt) {
    const demo = this.mode === 'demo';
    const target = this.ballSpeed();
    let attached = null;
    let flying = 0;
    for (const b of this.balls.list) {
      if (!b.on) continue;
      if (b.attached) {
        attached = b;
        b.x = this.paddle.x + b.off;
        b.z = ATTACH_Z;
        continue;
      }
      flying++;
      this.moveBall(b, dt, target);
    }

    if (attached) {
      this.waitT += dt;
      if ((demo || this.autoPilot) && this.waitT > (demo ? 1.0 : 0.4)) this.launch(attached);
    } else {
      this.waitT = 0;
    }

    // 효과 시간은 공이 날아다니는 동안만 줄어들어요
    if (flying > 0) {
      this.wideT = Math.max(0, this.wideT - dt);
      this.pierceT = Math.max(0, this.pierceT - dt);
      this.slowT = Math.max(0, this.slowT - dt);
    }

    // 마지막 벽돌을 깬 순간 공을 놓쳤더라도 클리어가 먼저예요
    if (this.field.remaining <= 0 && this.blasts.length === 0) {
      this.beginClear();
      return;
    }
    if (this.balls.count() === 0) this.lifeLost();
  }

  // 이 벽돌 자리에 공이 겹쳐 있나요? (벽돌이 공 위로 내려앉아 공이 박히는 일을 막아요)
  ballInside(k) {
    const mx = BRICK.w / 2 + BALL.r;
    const mz = BRICK.d / 2 + BALL.r;
    for (const b of this.balls.list) {
      if (b.on && !b.attached && Math.abs(b.x - k.x) < mx && Math.abs(b.z - k.z) < mz) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- 공 물리
  moveBall(b, dt, target) {
    b.spd = damp(b.spd, target, 5, dt);
    let cur = Math.hypot(b.vx, b.vz);
    if (cur < 1e-6) {
      b.vx = 0;
      b.vz = -1;
      cur = 1;
    }
    const k = b.spd / cur;
    b.vx *= k;
    b.vz *= k;
    const n = Math.max(1, Math.ceil((b.spd * dt) / MIN_STEP));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.stepBall(b, h);
      if (!b.on) return;
    }
    b.stall += dt;
    if (b.z > LOSE_Z) this.dropBall(b);
  }

  stepBall(b, h) {
    const R = BALL.r;
    b.x += b.vx * h;
    b.z += b.vz * h;
    if (b.x < FIELD.xMin + R) {
      b.x = FIELD.xMin + R;
      if (b.vx < 0) {
        b.vx = -b.vx;
        this.wallHit(b, 'L');
      }
    } else if (b.x > FIELD.xMax - R) {
      b.x = FIELD.xMax - R;
      if (b.vx > 0) {
        b.vx = -b.vx;
        this.wallHit(b, 'R');
      }
    }
    if (b.z < FIELD.zMin + R) {
      b.z = FIELD.zMin + R;
      if (b.vz < 0) {
        b.vz = -b.vz;
        this.wallHit(b, 'B');
      }
    }
    this.collideBricks(b);
    this.collidePaddle(b);
  }

  // 공이 너무 가로로만 움직이지 않게: 세로 속도의 최소 비율을 지켜요
  fixVel(b) {
    const sp = Math.hypot(b.vx, b.vz) || 1;
    const minV = sp * BALL.minVzRatio;
    if (Math.abs(b.vz) < minV) {
      const sz = b.vz === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(b.vz);
      const sx = b.vx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(b.vx);
      b.vz = sz * minV;
      b.vx = sx * Math.sqrt(Math.max(0, sp * sp - minV * minV));
    }
  }

  wallHit(b, side) {
    this.world.flashWall(side);
    this.snd('wall');
    this.tmp.set(b.x, 0.5, b.z);
    this.fx.burst(this.tmp, 5, 4, 0xbfffe0, 0.3, { drag: 3 });
    if (b.stall > 10) {
      // 혹시 같은 길만 오가고 있으면 각도를 살짝 흔들어 줘요
      const a = rnd(-0.3, 0.3);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const vx = b.vx * ca - b.vz * sa;
      b.vz = b.vx * sa + b.vz * ca;
      b.vx = vx;
      b.stall = 6;
    }
    this.fixVel(b);
  }

  collideBricks(b) {
    const R = BALL.r;
    const list = this.field.near(b.x, b.z, R, this.cand);
    if (!list.length) return;
    const pierce = this.pierceT > 0;
    const hx = BRICK.w / 2;
    const hz = BRICK.d / 2;
    let best = null;
    let bpen = 0;
    let bnx = 0;
    let bnz = 0;
    for (let i = 0; i < list.length; i++) {
      const k = list[i];
      if (!k.alive) continue;
      const dx = b.x - k.x;
      const dz = b.z - k.z;
      const ex = dx - clamp(dx, -hx, hx);
      const ez = dz - clamp(dz, -hz, hz);
      const d2 = ex * ex + ez * ez;
      if (d2 >= R * R) continue;
      let nx;
      let nz;
      let pen;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        nx = ex / d;
        nz = ez / d;
        pen = R - d;
      } else {
        // 공 중심이 벽돌 안으로 들어온 경우: 가장 얕게 박힌 쪽으로 밀어내요
        const px = hx - Math.abs(dx);
        const pz = hz - Math.abs(dz);
        if (px < pz) {
          nx = dx < 0 ? -1 : 1;
          nz = 0;
          pen = px + R;
        } else {
          nx = 0;
          nz = dz < 0 ? -1 : 1;
          pen = pz + R;
        }
      }
      if (pierce && k.kind !== 'steel') {
        // 관통: 튕기지 않고 지나가며 피해만 줘요
        if (k.pcd <= 0) {
          k.pcd = 0.2;
          b.stall = 0;
          this.hitBrick(k, PIERCE_DMG, nx, nz);
        }
        continue;
      }
      if (pen > bpen) {
        bpen = pen;
        best = k;
        bnx = nx;
        bnz = nz;
      }
    }
    if (!best) return;
    b.x += bnx * (bpen + 0.002);
    b.z += bnz * (bpen + 0.002);
    const vn = b.vx * bnx + b.vz * bnz;
    if (vn < 0) {
      b.vx -= 2 * vn * bnx;
      b.vz -= 2 * vn * bnz;
      if (best.kind !== 'steel') b.stall = 0;
      this.fixVel(b);
      this.hitBrick(best, 1, bnx, bnz);
    }
  }

  collidePaddle(b) {
    if (b.vz <= 0) return;
    const R = BALL.r;
    const pd = this.paddle;
    const top = PADDLE.z - PADDLE.depth / 2; // 공이 닿는 앞면
    const bottom = PADDLE.z + PADDLE.depth / 2;
    const hw = pd.w / 2;
    if (b.z + R < top || b.z - R > bottom) return;
    if (Math.abs(b.x - pd.x) > hw + R * 0.7) return;
    if (b.z <= top + 0.18) {
      // 맞은 위치가 가장자리일수록 비스듬히 튕겨요
      const off = clamp((b.x - pd.x) / hw, -1, 1);
      const ang = clamp(off * 1.05 + clamp(pd.vx * 0.01, -0.25, 0.25), -1.15, 1.15);
      const sp = Math.hypot(b.vx, b.vz);
      b.vx = Math.sin(ang) * sp;
      b.vz = -Math.cos(ang) * sp;
      b.z = top - R - 0.001;
      b.stall = 0;
      this.combo = 0;
      pd.kick = 1;
      pd.flash = 1;
      this.snd('bounce');
      this.tmp.set(b.x, 0.12, top);
      this.fx.ring(this.tmp, 3.6, MINT, 0.5);
      this.fx.burst(this.tmp, 7, 6, 0xbfffe0, 0.35, { drag: 3 });
      this.hudBuffs(false);
    } else {
      // 이미 옆으로 지나친 공: 옆으로 밀어내요
      const s = b.x >= pd.x ? 1 : -1;
      b.x = pd.x + s * (hw + R + 0.01);
      b.vx = s * Math.abs(b.vx || 1);
    }
  }

  dropBall(b) {
    this.tmp.set(clamp(b.x, FIELD.xMin, FIELD.xMax), 0.5, LOSE_Z);
    this.fx.burst(this.tmp, 14, 8, 0xb8ffe0, 0.6, { drag: 2 });
    this.balls.remove(b);
    if (this.balls.count() === 0 && this.mode === 'play') this.sndNow('loseBall');
  }

  lifeLost() {
    this.combo = 0;
    this.bonus = 0;
    if (this.mode === 'demo') {
      this.phase = 'dead';
      this.phaseT = 0;
      return;
    }
    this.lives = Math.max(0, this.lives - 1);
    this.ui.setLives(this.lives, 'ball');
    this.ui.hitFlash();
    this.shake(0.9);
    this.items.clear(true);
    this.wideT = this.pierceT = this.slowT = 0;
    this.hudBuffs(true);
    this.phaseT = 0;
    if (this.lives <= 0) {
      this.phase = 'over';
      this.tmp.set(this.paddle.x, 0.4, PADDLE.z);
      this.fx.explosion(this.tmp, 1.1, MINT, 0x2a8c66);
      this.sndNow('explode', true);
      this.ui.banner('GAME OVER', '#ff6b6b');
    } else {
      this.phase = 'dead';
    }
  }

  // ---------------------------------------------------------------- 벽돌 맞기/깨기
  hitBrick(k, dmg, nx, nz) {
    const res = this.field.hit(k, dmg, nx, nz);
    this.tmp.set(k.x - nx * 0.4, 0.55, k.z - nz * 0.4);
    if (res === 'steel') {
      this.snd('steel');
      this.fx.burst(this.tmp, 7, 7, 0xdfe8ff, 0.28, { drag: 3 });
    } else if (res === 'hurt') {
      this.snd('brickBreak');
      this.fx.burst(this.tmp, 8, 6, k.glowMat.color, 0.35, { drag: 3 });
      this.fx.scatterDebris(this.tmp, 1, k.glowMat.color, 0.7);
    } else {
      this.destroyBrick(k);
    }
  }

  destroyBrick(k) {
    this.field.kill(k);
    this.kills++;
    this.combo++;
    this.bonus = Math.min(SPEED_BONUS_MAX, this.bonus + 0.004);
    const mult = Math.min(5, 1 + Math.floor(this.combo / 4));
    const pts = k.score * mult;
    this.score += pts;
    const color = k.kind === 'normal' ? k.color : k.glowMat.color;
    this.tmpC.copy(color);
    this.tmp.set(k.x, 0.55, k.z);
    this.fx.scatterDebris(this.tmp, 4, this.tmpC, 1);
    this.fx.sparks(this.tmp, this.tmpC);
    this.fx.burst(this.tmp, 10, 7, this.tmpC, 0.5, { drag: 2.5 });
    if (this.mode === 'play') {
      this.ui.setScore(this.score);
      if (this.time >= this.popT) {
        this.popT = this.time + 0.08; // 한꺼번에 많이 깨져도 글자가 겹쳐 쌓이지 않게
        this.fx.popup(this.tmp, '+' + pts + (mult > 1 ? ' ×' + mult : ''), hex6(this.tmpC));
      }
    }
    this.shake(0.05);
    this.snd('brick', Math.min(this.combo - 1, 12));
    if (k.kind === 'tough') this.snd('brickBreak');
    if (k.kind === 'boom') this.blasts.push({ c: k.c, r: k.r, x: k.x, z: k.z, t: BLAST_DELAY });
    if (k.kind === 'item') this.dropItem(k);
    this.hudBuffs(false);
  }

  updateBlasts(dt) {
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const q = this.blasts[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.blasts.splice(i, 1);
      this.fireBlast(q);
    }
  }

  // 폭발 벽돌이 터질 때: 충격파 + 주변 3x3 벽돌에 피해 (옆 폭발 벽돌은 이어서 터져요)
  fireBlast(q) {
    this.tmp.set(q.x, 0.6, q.z);
    this.snd('explode', false);
    this.fx.explosion(this.tmp, 0.75, 0xff4a2a, 0xff8a3d);
    this.fx.ring(this.tmp, 7.5, 0xff9a60, 0.5);
    this.shake(0.3);
    const list = this.field.neighbors(q, this.nbr);
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o.alive) continue;
      let dx = o.x - q.x;
      let dz = o.z - q.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      if (o.kind === 'steel') {
        o.sq = 1;
        o.flash = 1;
        o.hnx = dx;
        o.hnz = dz;
        continue;
      }
      const res = this.field.hit(o, BLAST_DMG, dx, dz);
      if (res === 'dead') this.destroyBrick(o);
      else {
        this.tmp.set(o.x, 0.5, o.z);
        this.fx.burst(this.tmp, 8, 6, o.glowMat.color, 0.4, { drag: 3 });
      }
    }
  }

  // ---------------------------------------------------------------- 아이템
  dropItem(k) {
    if (this.mode !== 'play') return;
    let total = 0;
    const pool = [];
    for (const key of Object.keys(ITEMS)) {
      if (key === 'L' && this.lives >= MAX_LIVES) continue;
      if (key === 'M' && this.balls.count() >= MAX_BALLS - 3) continue;
      pool.push(key);
      total += ITEMS[key].weight;
    }
    let r = Math.random() * total;
    let type = pool[0];
    for (const key of pool) {
      r -= ITEMS[key].weight;
      if (r <= 0) {
        type = key;
        break;
      }
    }
    if (this.items.spawn(type, k.x, k.z)) this.snd('itemDrop');
  }

  catchItem(type) {
    const def = ITEMS[type];
    this.tmp.set(this.paddle.x, 0.4, PADDLE.z);
    this.fx.ring(this.tmp, 5.2, def.color, 0.55);
    this.fx.burst(this.tmp, 18, 10, def.color, 0.7, { drag: 2 });
    this.fx.popup(this.tmp, def.name + '!', def.color);
    this.sndNow('powerup');
    this.paddle.flash = 1;
    if (type === 'M') this.multiBall();
    else if (type === 'W') this.wideT = def.dur;
    else if (type === 'P') this.pierceT = def.dur;
    else if (type === 'S') this.slowT = def.dur;
    else if (type === 'L') {
      this.lives = Math.min(MAX_LIVES, this.lives + 1);
      this.ui.setLives(this.lives, 'ball');
      this.ui.flash('#ff5d73');
    }
    this.hudBuffs(true);
  }

  // 날고 있는 공 하나당 3개로 나뉘어요
  multiBall() {
    const src = this.balls.list.filter((b) => b.on && !b.attached);
    for (const b of src) {
      for (const sgn of [-1, 1]) {
        const a = sgn * rnd(0.35, 0.6);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nb = this.balls.spawn(b.x, b.z, b.vx * ca - b.vz * sa, b.vx * sa + b.vz * ca);
        if (!nb) return;
        nb.spd = b.spd;
        this.fixVel(nb);
      }
    }
  }

  // ---------------------------------------------------------------- 스테이지 클리어
  beginClear() {
    this.phase = 'clear';
    this.phaseT = 0;
    // 날고 있던 공/아이템은 빛으로 흩어져요
    for (const b of this.balls.list) {
      if (!b.on) continue;
      this.tmp.set(b.x, 0.5, b.z);
      this.fx.burst(this.tmp, 12, 7, 0xb8ffe0, 0.6, { drag: 2 });
      this.balls.remove(b);
    }
    this.items.clear(true);
    this.field.steelBricks(this.steelQueue);
    this.steelT = 0.2;
    if (this.mode === 'play') {
      const last = this.stage === STAGE_COUNT;
      this.sndNow('levelUp');
      this.ui.flash('#7dffb2');
      this.ui.banner(last ? 'ALL CLEAR!' : 'STAGE CLEAR!', '#7dffb2');
    }
  }

  clearStep(dt) {
    // 남은 강철 벽돌이 하나씩 부서져요
    this.steelT -= dt;
    while (this.steelQueue.length && this.steelT <= 0) {
      const k = this.steelQueue.pop();
      if (k.alive) {
        this.field.kill(k);
        this.tmp.set(k.x, 0.5, k.z);
        this.tmpC.setHex(0xcfe0ff);
        this.fx.scatterDebris(this.tmp, 3, this.tmpC, 1);
        this.fx.burst(this.tmp, 12, 8, this.tmpC, 0.5, { drag: 2 });
        this.fx.ring(this.tmp, 3, 0xcfe0ff, 0.4);
        this.snd('brickBreak');
      }
      this.steelT += 0.09;
    }
    if (this.phaseT < 1.9 || this.steelQueue.length) return;
    if (this.mode === 'demo') {
      this.loadStage(1);
    } else if (this.stage < STAGE_COUNT) {
      this.loadStage(this.stage + 1);
    } else {
      this.winBonus();
    }
  }

  // 마지막 단계까지 깼을 때: 남은 목숨 × 1000점
  winBonus() {
    this.bonusPts = this.lives * 1000;
    this.score += this.bonusPts;
    this.ui.setScore(this.score);
    this.tmp.set(this.paddle.x, 0.6, PADDLE.z - 2);
    this.fx.popup(this.tmp, `남은 목숨 보너스 +${this.bonusPts}`, '#ffe08a');
    this.phase = 'won';
    this.phaseT = 0;
    this.fireT = 0;
  }

  fireworks(dt) {
    this.fireT -= dt;
    if (this.fireT > 0) return;
    this.fireT = 0.22;
    const cols = [0xff6fb5, 0xffe14d, 0x4dff9a, 0x4dd8ff, 0xa77bff, 0xff9f43];
    this.tmp.set(rnd(FIELD.xMin + 2, FIELD.xMax - 2), rnd(0.5, 3), rnd(-18, -4));
    const c = cols[Math.floor(Math.random() * cols.length)];
    this.fx.explosion(this.tmp, 0.9, c, c);
    this.snd('explode', false);
  }

  finishGame(win) {
    this.finished = true;
    this.onFinish({
      score: this.score,
      win,
      sub: win ? 'CLEAR' : 'ST ' + this.stage,
      stats: [
        { label: 'STAGE', value: `${this.stage}/${STAGE_COUNT}` },
        { label: '벽돌', value: this.kills },
      ],
    });
  }

  // ---------------------------------------------------------------- 화면 표시
  hudBuffs(force) {
    if (this.mode !== 'play') return;
    const list = [];
    if (this.phase === 'play' && this.waitT > 0.8 && !this.autoPilot) list.push({ text: 'Space 로 공을 발사해요', color: '#7dffb2' });
    if (this.combo >= 2) {
      const mult = Math.min(5, 1 + Math.floor(this.combo / 4));
      list.push({ text: `콤보 ${this.combo}  ×${mult}`, frac: mult >= 5 ? 1 : (this.combo % 4) / 4, color: '#ffe08a' });
    }
    if (this.wideT > 0) list.push({ text: '패들 확대', frac: this.wideT / ITEMS.W.dur, color: ITEMS.W.color });
    if (this.pierceT > 0) list.push({ text: '관통 공', frac: this.pierceT / ITEMS.P.dur, color: ITEMS.P.color });
    if (this.slowT > 0) list.push({ text: '느린 공', frac: this.slowT / ITEMS.S.dur, color: ITEMS.S.color });
    const sig = list.map((x) => x.text + ':' + (x.frac == null ? '' : Math.round(x.frac * 30))).join('|');
    if (force || sig !== this.hudSig) {
      this.hudSig = sig;
      this.ui.setBuffs(list);
    }
  }

  updateBallLight(tint) {
    const L = this.world.ballLight;
    let lead = null;
    for (const b of this.balls.list) {
      if (b.on && (!lead || (!b.attached && lead.attached))) lead = b;
    }
    if (!lead) {
      L.intensity = 0;
      return;
    }
    L.position.set(lead.x, 2.4, lead.z);
    L.color.set(tint);
    L.intensity = 38;
  }

  updateArrow() {
    let att = null;
    if (this.mode === 'play' && this.phase === 'play') for (const b of this.balls.list) if (b.on && b.attached) att = b;
    this.arrow.visible = !!att;
    if (!att) return;
    const t = this.time;
    this.arrow.position.set(att.x, 0, att.z - 1.2 - 0.25 * Math.sin(t * 6));
    this.arrow.children.forEach((m, i) => {
      m.material.opacity = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 6 - i * 1.4));
    });
  }

  // ---------------------------------------------------------------- 자동 조작 (메뉴 뒤 데모, 점검용)
  predictX(b) {
    const R = BALL.r;
    const t = (PADDLE.z - PADDLE.depth / 2 - R - b.z) / b.vz;
    const lo = FIELD.xMin + R;
    const W = FIELD.xMax - R - lo;
    let x = (b.x + b.vx * t - lo) % (2 * W);
    if (x < 0) x += 2 * W;
    if (x > W) x = 2 * W - x;
    return lo + x;
  }

  aiAxis() {
    const p = this.paddle;
    let tx = 0;
    let low = null;
    let any = null;
    for (const b of this.balls.list) {
      if (!b.on || b.attached) continue;
      any = any || b;
      if (b.vz > 0 && (!low || b.z > low.z)) low = b;
    }
    if (low) {
      if (this.aiBall !== low) {
        this.aiBall = low;
        this.aiOff = rnd(-0.6, 0.6);
        this.aiMiss = Math.random() < this.missRate;
      }
      const px = this.predictX(low);
      tx = this.aiMiss ? px + (px > 0 ? -1 : 1) * (p.w / 2 + 1.3) : px + this.aiOff * (p.w / 2);
    } else {
      this.aiBall = null;
      tx = any ? any.x * 0.7 : 0;
    }
    return clamp((tx - p.x) * 3, -1, 1);
  }

  // ---------------------------------------------------------------- 점검용
  // 깨야 할 벽돌을 효과 없이 모두 치워서 바로 스테이지 클리어로 넘겨요
  debugClearBricks() {
    for (const k of this.field.pool) if (k.alive && k.kind !== 'steel') this.field.kill(k);
  }
  debugGoto(n) {
    this.loadStage(clamp(n, 1, STAGE_COUNT));
  }
  debugGive(type) {
    this.catchItem(type);
  }
}
