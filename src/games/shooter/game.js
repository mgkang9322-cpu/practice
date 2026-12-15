// 게임 규칙: 내 비행기, 총알, 적과 보스, 아이템, 부딪힘 판정, 점수/목숨/레벨.
import * as THREE from 'three';
import { CFG } from './config.js';
import { THEMES } from './world.js';
import { createPlayerModel, createEnemyModel, createBossModel, disposeMats } from './models.js';
import { glowTex } from '../../core/effects.js';
import { letterTexture } from '../../core/util.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

const SPEED_X = 15;
const SPEED_Z = 11;
const INTRO = 1.3; // 시작할 때 비행기가 날아 들어오는 시간(초)
const MAX_LIVES = 5;
const MAX_BOMBS = 3;
const MISSILE_TIME = 12; // 미사일 아이템 지속 시간(초)
const COMBO_TIME = 2.5; // 이 시간 안에 또 잡아야 콤보가 이어져요
const BOSS_EVERY = 3; // 몇 레벨마다 보스가 나오는지
const BOSS_Z = -16; // 보스가 머무는 높이(z)
const BOSS_NAMES = ['철갑 요새', '폭풍 군함', '화염 거신', '성운 군주'];

// 적 종류: hp(맷집), r(부딪힘 반지름), score(점수), color(파편 색), size(폭발 크기), drop(아이템을 떨굴 확률)
const DEFS = {
  scout: { hp: 1, r: 1.15, score: 100, color: 0xff4d5e, size: 1.0, drop: 0.08 },
  zig: { hp: 2, r: 1.4, score: 200, color: 0xc27bff, size: 1.25, drop: 0.15 },
  circler: { hp: 4, r: 1.6, score: 300, color: 0x3df08f, size: 1.7, drop: 0.45 },
};

// 아이템 종류: 글자, 색, 이름
const ITEMS = {
  P: { letter: 'P', color: '#ffb347', hex: 0xffb347, name: 'POWER UP!' },
  M: { letter: 'M', color: '#ff6a6a', hex: 0xff6a6a, name: '미사일!' },
  S: { letter: 'S', color: '#62e6ff', hex: 0x62e6ff, name: '방어막!' },
  B: { letter: 'B', color: '#ffe14a', hex: 0xffe14a, name: '폭탄 +1' },
  H: { letter: '♥', color: '#ff7ad9', hex: 0xff7ad9, name: '목숨 +1' },
};
const itemSpriteMats = {};
const itemGlowMats = {};
for (const k of Object.keys(ITEMS)) {
  itemSpriteMats[k] = new THREE.SpriteMaterial({ map: letterTexture(ITEMS[k].letter, ITEMS[k].color), transparent: true, fog: false, depthWrite: false });
  itemGlowMats[k] = new THREE.SpriteMaterial({ map: glowTex, color: ITEMS[k].hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
}

// 총알 모양(모든 총알이 같이 써요)
const pbCoreGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6).rotateX(Math.PI / 2);
const pbCoreMat = new THREE.MeshBasicMaterial({ color: 0xc8fbff, fog: false });
const pbGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x4fd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const ebCoreGeo = new THREE.SphereGeometry(0.18, 8, 6);
const ebCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, fog: false });
const ebGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const msGeo = new THREE.ConeGeometry(0.14, 0.75, 8).rotateX(-Math.PI / 2);
const msMat = new THREE.MeshBasicMaterial({ color: 0xffd0a0, fog: false });
const msGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

// 발사 모양: 레벨이 오를수록 총알이 늘어나요. [옆으로 얼마나 떨어져서, 몇 라디안 기울여서]
const GUN = [
  [[-0.5, 0], [0.5, 0]],
  [[-0.75, -0.07], [-0.3, 0], [0.3, 0], [0.75, 0.07]],
  [[-1.0, -0.22], [-0.6, -0.1], [-0.2, 0], [0.2, 0], [0.6, 0.1], [1.0, 0.22]],
];

export class Game {
  constructor({ scene, fx, ui, audio, input, onGameOver, onTheme }) {
    this.fx = fx;
    this.ui = ui;
    this.audio = audio;
    this.sfx = audio.sfx;
    this.input = input;
    this.onGameOver = onGameOver;
    this.onTheme = onTheme || (() => {});
    this.tmp = new THREE.Vector3();

    this.root = new THREE.Group();
    scene.add(this.root);

    this.pm = createPlayerModel();
    this.playerRoot = new THREE.Group();
    this.playerRoot.add(this.pm.group);
    this.root.add(this.playerRoot);

    // 방어막: 비행기를 감싸는 빛나는 공
    this.shieldMat = new THREE.MeshBasicMaterial({ color: 0x62e6ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.shieldWire = new THREE.MeshBasicMaterial({ color: 0xbff4ff, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.shieldMesh = new THREE.Group();
    this.shieldMesh.add(new THREE.Mesh(new THREE.SphereGeometry(1.8, 20, 14), this.shieldMat), new THREE.Mesh(new THREE.IcosahedronGeometry(1.85, 1), this.shieldWire));
    this.shieldMesh.visible = false;
    this.playerRoot.add(this.shieldMesh);

    this.pb = Array.from({ length: 120 }, () => this.makeBullet(false)); // 내 총알
    this.eb = Array.from({ length: 280 }, () => this.makeBullet(true)); // 적 총알
    this.ms = Array.from({ length: 16 }, () => this.makeMissile()); // 유도 미사일
    this.enemies = [];
    this.items = [];
    this.boss = null;
    this.later = [];
    this.t = 0;
    this.reset();
  }

  // ------------------------------------------------------------ 준비/시작
  reset() {
    for (const e of [...this.enemies]) this.removeEnemy(e);
    for (const it of [...this.items]) this.removeItem(it);
    this.removeBoss();
    this.pb.forEach((b) => this.off(b));
    this.eb.forEach((b) => this.off(b));
    this.ms.forEach((m) => this.off(m));
    this.later.length = 0;
    this.score = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.lives = CFG.lives;
    this.level = 1;
    this.levelClock = 0;
    this.spawnT = 1.6;
    this.spawning = true;
    this.over = false;
    this.power = 1;
    this.missileT = 0;
    this.missileFire = 0;
    this.shield = false;
    this.bombs = 1;
    this.combo = 0;
    this.comboT = 0;
    this.mult = 1;
    this.dropPity = 0;
    this.bossPending = 0;
    this.themeIdx = 0;
    this.buffSig = '';
    this.buffClock = 0;
    this.p = {
      x: CFG.playerStart.x, z: CFG.playerStart.z, vx: 0, vz: 0,
      rollS: 0, pitchS: 0,
      alive: true, invuln: 0, fire: 0, intro: 0, spin: 0, trail: 0, deadT: 0,
    };
    this.playerRoot.visible = true;
    this.pm.group.visible = true;
    this.pm.group.rotation.set(0, 0, 0);
    this.shieldMesh.visible = false;
    this.ui.setScore(0);
    this.ui.setLives(this.lives, 'jet');
    this.ui.setMid('LEVEL', 1);
    this.ui.setBoss(null);
    this.audio.setLevel(1);
    this.onTheme(0);
    this.refreshBuffs(true);
  }

  start() {
    this.reset();
    this.p.intro = INTRO;
    this.p.z = 20;
    this.spawnT = 2.4;
  }

  makeBullet(enemy) {
    const g = new THREE.Group();
    const s = new THREE.Sprite(enemy ? ebGlowMat : pbGlowMat);
    s.scale.set(enemy ? 1.3 : 1.0, enemy ? 1.3 : 1.0, 1);
    g.add(new THREE.Mesh(enemy ? ebCoreGeo : pbCoreGeo, enemy ? ebCoreMat : pbCoreMat), s);
    g.visible = false;
    this.root.add(g);
    return { mesh: g, glow: s, on: false, x: 0, z: 0, vx: 0, vz: 0, t: 0 };
  }
  makeMissile() {
    const g = new THREE.Group();
    const s = new THREE.Sprite(msGlowMat);
    s.scale.set(1.5, 1.5, 1);
    g.add(new THREE.Mesh(msGeo, msMat), s);
    g.visible = false;
    this.root.add(g);
    return { mesh: g, on: false, x: 0, z: 0, vx: 0, vz: 0, t: 0, target: null, smoke: 0 };
  }
  take(pool) {
    const b = pool.find((o) => !o.on);
    if (b) {
      b.on = true;
      b.t = 0;
    }
    return b;
  }
  off(b) {
    b.on = false;
    b.mesh.visible = false;
  }

  // 잠시 뒤에 할 일을 맡겨 둬요
  after(sec, fn) {
    this.later.push({ t: sec, fn });
  }

  // ------------------------------------------------------------ 시작 화면에서
  updateTitle(dt) {
    this.t += dt;
    this.updatePlayerVisual(dt);
  }

  // ------------------------------------------------------------ 매 프레임
  update(dt) {
    const p = this.p;
    this.t += dt;
    const bossBusy = this.boss || this.bossPending > 0;
    if (p.alive && p.intro <= 0 && !bossBusy) {
      this.levelClock += dt;
      const lvl = 1 + Math.floor(this.levelClock / CFG.levelTime);
      if (lvl > this.level) this.levelUp(lvl);
    }
    for (let i = this.later.length - 1; i >= 0; i--) {
      const l = this.later[i];
      l.t -= dt;
      if (l.t <= 0) {
        this.later.splice(i, 1);
        l.fn();
      }
    }
    this.updateBossIntro(dt);
    this.updatePlayer(dt);
    this.updatePBullets(dt);
    this.updateMissiles(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateEBullets(dt);
    this.updateItems(dt);
    this.spawn(dt);
    this.collideBullets();
    if (p.alive) {
      this.collidePlayer();
      this.collectItems();
    }
    this.updateCombo(dt);
    this.updateShieldVisual(dt);
    this.refreshBuffs(false, dt);
    if (!p.alive) {
      p.deadT -= dt;
      if (p.deadT <= 0 && !this.over) {
        this.over = true;
        this.onGameOver({ score: this.score, level: this.level, kills: this.kills, bosses: this.bossKills });
      }
    }
  }

  levelUp(lvl) {
    this.level = lvl;
    this.ui.setMid('LEVEL', lvl);
    this.ui.banner('LEVEL ' + lvl);
    this.sfx.levelUp();
    this.audio.setLevel(lvl);

    // 3레벨마다 분위기(바다 → 도시 → 화산 → 우주)가 바뀌어요.
    const th = Math.floor((lvl - 1) / BOSS_EVERY) % THEMES.length;
    if (th !== this.themeIdx) {
      this.themeIdx = th;
      this.onTheme(th);
      this.ui.flash('#ffffff');
      this.after(1.0, () => this.p.alive && this.ui.banner(THEMES[th].name, '#9fe8ff'));
    }
    if (lvl % BOSS_EVERY === 0) this.bossPending = 4.8;
  }

  // ------------------------------------------------------------ 내 비행기
  updatePlayer(dt) {
    const p = this.p;
    if (p.alive) {
      if (p.intro > 0) {
        p.intro -= dt;
        const u = 1 - Math.max(0, p.intro) / INTRO;
        const e = 1 - Math.pow(1 - u, 3);
        p.z = 20 + (CFG.playerStart.z - 20) * e;
        p.vz = -(1 - u) * 14;
        p.vx = 0;
      } else {
        let ax = this.input.axisX();
        let az = this.input.axisZ();
        const len = Math.hypot(ax, az);
        if (len > 1) {
          ax /= len;
          az /= len;
        }
        const k = 1 - Math.exp(-dt * 12);
        p.vx += (ax * SPEED_X - p.vx) * k;
        p.vz += (az * SPEED_Z - p.vz) * k;
        p.x = clamp(p.x + p.vx * dt, CFG.bounds.xMin, CFG.bounds.xMax);
        p.z = clamp(p.z + p.vz * dt, CFG.bounds.zMin, CFG.bounds.zMax);
        p.fire -= dt;
        const firing = this.input.fire();
        if (firing && p.fire <= 0) {
          this.shoot();
          p.fire = CFG.fireInterval;
        }
        if (this.missileT > 0) {
          this.missileT -= dt;
          this.missileFire -= dt;
          if (firing && this.missileFire <= 0) {
            this.launchMissiles();
            this.missileFire = 0.6;
          }
        }
        if (p.invuln > 0) p.invuln -= dt;
      }
    }
    this.updatePlayerVisual(dt);
  }

  updatePlayerVisual(dt) {
    const p = this.p;
    const pm = this.pm;
    this.playerRoot.position.set(p.x, CFG.playerY + Math.sin(this.t * 3) * 0.07, p.z);

    // 방향을 틀 때 몸이 기울고(좌우), 앞뒤로 움직일 때 코가 살짝 숙여져요.
    const k = 1 - Math.exp(-dt * 10);
    p.rollS += (clamp(-p.vx * 0.045, -0.75, 0.75) - p.rollS) * k;
    p.pitchS += (clamp(p.vz * 0.014, -0.3, 0.3) - p.pitchS) * k;
    let spinAngle = 0;
    if (p.spin > 0) {
      p.spin -= dt;
      const u = 1 - Math.max(0, p.spin) / 0.9;
      spinAngle = (1 - Math.pow(1 - u, 3)) * Math.PI * 4; // 맞으면 빙글 두 바퀴
    }
    pm.group.rotation.z = p.rollS + spinAngle;
    pm.group.rotation.x = p.pitchS;

    // 엔진 불꽃은 늘 일렁이고, 가속할수록 길어져요.
    const thrust = p.intro > 0 ? 1.7 : 0.85 + clamp(-p.vz / SPEED_Z, 0, 1) * 0.5;
    const flick = 0.9 + Math.random() * 0.2;
    pm.flame.scale.set(flick, flick, thrust * (0.75 + Math.random() * 0.5));
    pm.lights.forEach((l, i) => (l.visible = (this.t * 2 + i * 0.5) % 1 < 0.5));

    // 무적 시간에는 깜빡여요.
    pm.group.visible = p.invuln > 0 && p.alive ? Math.floor(this.t * 16) % 2 === 0 : true;

    // 엔진에서 빛 알갱이가 뒤로 흘러가요.
    if (p.alive) {
      p.trail -= dt;
      if (p.trail <= 0) {
        p.trail = 0.028;
        this.fx.trail(p.x, CFG.playerY, p.z + 1.7, Math.max(0, p.vz) * 0.2);
      }
    }
  }

  shoot() {
    const p = this.p;
    const gun = GUN[this.power - 1];
    for (const [sx, ang] of gun) {
      const b = this.take(this.pb);
      if (!b) break;
      b.x = p.x + sx;
      b.z = p.z - 1.3;
      b.vx = Math.sin(ang) * CFG.bulletSpeed;
      b.vz = -Math.cos(ang) * CFG.bulletSpeed;
      b.mesh.position.set(b.x, CFG.playerY, b.z);
      b.mesh.rotation.y = -ang;
      b.mesh.visible = true;
    }
    this.sfx.shoot();
    this.tmp.set(p.x, CFG.playerY, p.z - 1.9);
    this.fx.burst(this.tmp, 3, 5, 0x9ff0ff, 0.15, { drag: 4 });
  }

  updatePBullets(dt) {
    for (const b of this.pb) {
      if (!b.on) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (b.z < CFG.bulletMinZ || Math.abs(b.x) > 40) {
        this.off(b);
        continue;
      }
      b.mesh.position.x = b.x;
      b.mesh.position.z = b.z;
    }
  }

  // ------------------------------------------------------------ 유도 미사일
  launchMissiles() {
    const p = this.p;
    for (const s of [-1, 1]) {
      const m = this.take(this.ms);
      if (!m) return;
      m.x = p.x + s * 1.0;
      m.z = p.z - 0.4;
      m.vx = s * 7;
      m.vz = -15;
      m.target = null;
      m.smoke = 0;
      m.mesh.position.set(m.x, CFG.playerY, m.z);
      m.mesh.visible = true;
    }
    this.sfx.missile();
  }

  // 가장 가까운 목표 찾기 (적, 보스)
  pickTarget(m) {
    let best = null;
    let bd = 1e9;
    const consider = (e) => {
      if (!e || e.z < -56 || e.z > m.z + 2) return;
      const d = (e.x - m.x) ** 2 + (e.z - m.z) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    };
    this.enemies.forEach(consider);
    if (this.boss && this.boss.state === 'fight') consider(this.boss);
    return best;
  }

  updateMissiles(dt) {
    for (const m of this.ms) {
      if (!m.on) continue;
      m.t += dt;
      if (!m.target || m.target.dead) m.target = this.pickTarget(m);
      let sp = Math.min(36, Math.hypot(m.vx, m.vz) + 60 * dt);
      if (m.target) {
        const dx = m.target.x - m.x;
        const dz = m.target.z - m.z;
        const d = Math.hypot(dx, dz) || 1;
        const k = Math.min(1, dt * 7);
        m.vx += (dx / d * sp - m.vx) * k;
        m.vz += (dz / d * sp - m.vz) * k;
      } else {
        m.vz += (-sp - m.vz) * Math.min(1, dt * 3);
        m.vx *= Math.exp(-dt * 2);
      }
      const h = Math.hypot(m.vx, m.vz) || 1;
      m.vx = (m.vx / h) * sp;
      m.vz = (m.vz / h) * sp;
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      if (m.z < CFG.bulletMinZ || m.z > 26 || Math.abs(m.x) > 40 || m.t > 4) {
        this.off(m);
        continue;
      }
      m.mesh.position.set(m.x, CFG.playerY, m.z);
      m.mesh.rotation.y = Math.atan2(-m.vx, -m.vz);
      m.smoke -= dt;
      if (m.smoke <= 0) {
        m.smoke = 0.03;
        this.fx.burst(this.tmp.set(m.x, CFG.playerY, m.z + 0.5), 1, 0.6, 0xffb070, 0.35, { drag: 3 });
      }
    }
  }

  // ------------------------------------------------------------ 적
  addEnemy(type, x, z, o = {}) {
    const def = DEFS[type];
    const m = createEnemyModel(type);
    const e = {
      type, def, root: m.root, mats: m.mats, spinners: m.spinners, flame: m.flame,
      x, z, vx: 0, hp: def.hp, r: def.r, t: 0, rollS: 0, flash: 0, pop: 0,
      fireT: rnd(1.2, 3), dead: false,
    };
    if (type === 'scout') {
      e.speed = 13;
      e.drift = rnd(-1.5, 1.5);
    } else if (type === 'zig') {
      e.speed = 9.5;
      e.amp = o.amp ?? 4.5;
      e.phase = o.phase ?? 0;
      e.freq = rnd(1.4, 1.9);
      e.baseX = x;
      e.x = x + Math.sin(e.phase) * e.amp;
    } else {
      // 회전기: 앞으로 내려오다가 제자리에서 원을 그리며 돌고, 다 돌면 지나가요.
      e.mode = 0;
      e.cx = rnd(-5, 5);
      e.R = rnd(4.5, 6.5);
      e.anchorZ = rnd(-20, -14);
      e.dir = Math.random() < 0.5 ? -1 : 1;
      e.a = 0;
      e.w = rnd(1.2, 1.6);
      e.orbitT = 0;
      e.orbitDur = rnd(5, 7);
      e.x = e.cx + e.R;
      e.fireT = 1.5;
    }
    m.root.position.set(e.x, CFG.playerY, e.z);
    this.root.add(m.root);
    this.enemies.push(e);
    return e;
  }

  removeEnemy(e) {
    const i = this.enemies.indexOf(e);
    if (i < 0) return;
    e.dead = true;
    this.enemies.splice(i, 1);
    this.root.remove(e.root);
    disposeMats(e.mats);
  }

  updateEnemies(dt) {
    const p = this.p;
    const L = this.level;
    const mult = Math.min(1.7, 1 + (L - 1) * 0.07);
    const fireMul = 1 / (1 + 0.06 * L);
    const bulletSpeed = Math.min(26, 16 + L * 0.9);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.t += dt;
      const prevX = e.x;

      if (e.type === 'scout') {
        e.z += e.speed * mult * dt;
        e.x += e.drift * dt;
        e.fireT -= dt;
        if (e.fireT <= 0 && e.z > -32 && e.z < p.z - 6 && p.alive) {
          this.enemyFire(e, 0, bulletSpeed, Math.random() < 0.6);
          e.fireT = rnd(2.2, 3.6) * fireMul;
        }
      } else if (e.type === 'zig') {
        e.z += e.speed * mult * dt;
        e.x = e.baseX + Math.sin(e.t * e.freq + e.phase) * e.amp;
        e.fireT -= dt;
        if (e.fireT <= 0 && e.z > -32 && e.z < p.z - 6 && p.alive) {
          this.enemyFire(e, 0, bulletSpeed, false);
          e.fireT = rnd(1.8, 2.6) * fireMul;
        }
      } else {
        if (e.mode === 0) {
          e.z += 15 * mult * dt;
          if (e.z >= e.anchorZ) {
            e.z = e.anchorZ;
            e.mode = 1;
          }
        } else if (e.mode === 1) {
          e.a += e.w * mult * dt;
          e.orbitT += dt;
          e.x = e.cx + Math.cos(e.a * e.dir) * e.R;
          e.z = e.anchorZ + Math.sin(e.a) * e.R * 0.55;
          e.fireT -= dt;
          if (e.fireT <= 0 && p.alive) {
            const spread = L >= 4 ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.3, 0, 0.3];
            spread.forEach((off) => this.enemyFire(e, off, bulletSpeed * 0.9, false));
            e.fireT = rnd(2.2, 3) * fireMul;
          }
          if (e.orbitT >= e.orbitDur) e.mode = 2;
        } else {
          e.z += 16 * mult * dt;
        }
      }

      e.vx = (e.x - prevX) / Math.max(dt, 1e-4);
      if (e.z > CFG.removeZ) {
        this.removeEnemy(e);
        continue;
      }
      this.updateEnemyVisual(e, dt);
    }
  }

  updateEnemyVisual(e, dt) {
    e.root.position.set(e.x, CFG.playerY + Math.sin(e.t * 4 + e.x) * 0.08, e.z);
    // 옆으로 움직이는 쪽으로 몸을 기울여요.
    e.rollS += (clamp(-e.vx * 0.06, -0.6, 0.6) - e.rollS) * Math.min(1, dt * 8);
    e.root.rotation.z = e.rollS;
    for (const s of e.spinners) s.obj.rotation.y += s.speed * dt;
    if (e.flame) e.flame.scale.set(0.9 + Math.random() * 0.2, 0.9 + Math.random() * 0.2, 0.7 + Math.random() * 0.6);

    // 맞으면 잠깐 하얗게 번쩍이고 통통 튀어요.
    if (e.pop > 0.001) e.pop *= Math.exp(-dt * 14);
    e.root.scale.setScalar(1 + e.pop);
    if (e.flash > 0) {
      e.flash -= dt;
      const on = e.flash > 0;
      for (const m of e.mats) {
        if (!m.userData.e) continue;
        m.emissive.setHex(on ? 0xffffff : m.userData.e[0]);
        m.emissiveIntensity = on ? 0.9 : m.userData.e[1];
      }
    }
  }

  enemyFire(e, off, speed, straight) {
    const a = (straight ? 0 : Math.atan2(this.p.x - e.x, this.p.z - e.z)) + off;
    this.fireAngle(e.x, e.z + 0.8, a, speed, true);
  }

  // 각도(0 = 곧장 아래, 화면 쪽)와 속도로 적 총알 한 발
  fireAngle(x, z, a, speed, sound = false) {
    const b = this.take(this.eb);
    if (!b) return;
    b.x = x;
    b.z = z;
    b.vx = Math.sin(a) * speed;
    b.vz = Math.cos(a) * speed;
    b.mesh.position.set(b.x, CFG.playerY, b.z);
    b.mesh.visible = true;
    if (sound) this.sfx.enemyShoot();
  }

  updateEBullets(dt) {
    for (const b of this.eb) {
      if (!b.on) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.t += dt;
      if (b.z > CFG.removeZ + 2 || b.z < -70 || Math.abs(b.x) > 40) {
        this.off(b);
        continue;
      }
      b.mesh.position.set(b.x, CFG.playerY, b.z);
      const s = 1.25 + Math.sin(b.t * 18) * 0.18; // 두근두근 커졌다 작아져요
      b.glow.scale.set(s, s, 1);
    }
  }

  // 적 총알을 모두 작은 불꽃으로 바꿔 없애요 (보스 단계가 바뀔 때, 폭탄을 쓸 때)
  clearEnemyBullets(sparks = true) {
    let n = 0;
    for (const b of this.eb) {
      if (!b.on) continue;
      if (sparks && n++ < 50) this.fx.sparks(this.tmp.set(b.x, CFG.playerY, b.z), 0xffb070);
      this.off(b);
    }
  }

  // ------------------------------------------------------------ 보스
  updateBossIntro(dt) {
    if (this.bossPending <= 0) return;
    const prev = this.bossPending;
    this.bossPending -= dt;
    if (prev > 2.8 && this.bossPending <= 2.8) {
      this.ui.banner('WARNING!', '#ff5050');
      this.sfx.bossWarn();
    }
    if (this.bossPending <= 0) {
      this.bossPending = 0;
      if (this.p.alive) this.spawnBoss();
    }
  }

  spawnBoss() {
    const tier = Math.max(1, Math.round(this.level / BOSS_EVERY));
    const m = createBossModel(tier);
    const maxHp = 320 + 160 * (tier - 1);
    this.boss = {
      tier, name: BOSS_NAMES[(tier - 1) % BOSS_NAMES.length], maxHp, hp: maxHp,
      root: m.root, mats: m.mats, spinners: m.spinners, flame: m.flame,
      x: 0, z: -74, vx: 0, t: 0, state: 'enter', phase: 0, flash: 0, pop: 0,
      fireT: 1.2, spin: 0, spiralT: 0, ringT: 3, burstLeft: 0, burstT: 0, deadT: 0, boomT: 0,
      hw: 5.6, hd: 3.1, dead: false, flashCd: 0,
    };
    this.root.add(m.root);
    m.root.position.set(0, CFG.playerY, this.boss.z);
    this.ui.setBoss({ name: this.boss.name, frac: 1 });
  }

  removeBoss() {
    const b = this.boss;
    if (!b) return;
    b.dead = true;
    this.root.remove(b.root);
    disposeMats(b.mats);
    this.boss = null;
  }

  updateBoss(dt) {
    const b = this.boss;
    if (!b) return;
    const p = this.p;
    b.t += dt;
    const prevX = b.x;

    if (b.state === 'enter') {
      b.z += 18 * dt;
      if (b.z >= BOSS_Z) {
        b.z = BOSS_Z;
        b.state = 'fight';
        this.fx.ring(this.tmp.set(b.x, CFG.playerY, b.z), 16, 0xff7a5a, 0.8);
        this.fx.addShake(0.5);
      }
    } else if (b.state === 'fight') {
      const frac = b.hp / b.maxHp;
      const phase = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
      if (phase !== b.phase) {
        b.phase = phase;
        b.fireT = 1.2;
        b.burstLeft = 0;
        b.ringT = 2.5;
        this.clearEnemyBullets();
        this.fx.explosion(this.tmp.set(b.x, CFG.playerY, b.z), 1.8, 0xff8a3d, 0xffd27a);
        this.fx.ring(this.tmp, 20, 0xffd27a, 0.9);
        this.fx.addShake(0.9);
        this.ui.banner(phase === 1 ? '화력 상승!' : '최후의 발악!', '#ff8a5a');
        this.sfx.bossWarn();
      }
      const sp = [0.45, 0.6, 0.78][phase] * (1 + 0.07 * (b.tier - 1));
      b.x = Math.sin(b.t * sp) * 6.5;
      b.z = BOSS_Z + Math.sin(b.t * sp * 1.3) * 2.0;
      if (p.alive && p.intro <= 0) this.bossFire(dt, phase);
    } else {
      // 쓰러지는 중: 연쇄 폭발
      b.deadT += dt;
      b.boomT -= dt;
      b.z += 1.6 * dt;
      if (b.boomT <= 0) {
        b.boomT = 0.11;
        const pos = this.tmp.set(b.x + rnd(-b.hw, b.hw), CFG.playerY + rnd(0, 1.5), b.z + rnd(-b.hd, b.hd));
        this.fx.explosion(pos, rnd(0.7, 1.4), 0xff8a3d, 0xffd27a);
        this.fx.addShake(0.35);
        this.sfx.explode(Math.random() < 0.4);
      }
      if (b.deadT >= 2.4) {
        this.finishBoss();
        return;
      }
    }

    b.vx = (b.x - prevX) / Math.max(dt, 1e-4);
    this.updateBossVisual(b, dt);
  }

  bossFire(dt, phase) {
    const b = this.boss;
    const p = this.p;
    const tier = b.tier;
    const rate = 1 + 0.1 * (tier - 1); // 단계가 오를수록 더 자주 쏴요
    const aim = (x, z) => Math.atan2(p.x - x, p.z - z);
    const mx = b.x;
    const mz = b.z + 3.0;

    if (phase === 0) {
      // 부채꼴로 퍼지는 탄막
      b.fireT -= dt * rate;
      if (b.fireT <= 0) {
        const a = aim(mx, mz);
        for (let i = -3; i <= 3; i++) this.fireAngle(mx, mz, a + i * 0.2, 13);
        this.sfx.enemyShoot();
        b.fireT = 1.5;
      }
    } else if (phase === 1) {
      // 양쪽 대포에서 좌우로 흔들리며 나오는 소용돌이 + 가끔 조준탄
      b.spin += dt * 2.2;
      b.spiralT -= dt * rate;
      if (b.spiralT <= 0) {
        b.spiralT = 0.1;
        const a = Math.sin(b.spin) * 1.15;
        this.fireAngle(mx - 4.0, mz, a, 10.5);
        this.fireAngle(mx + 4.0, mz, -a, 10.5);
      }
      b.fireT -= dt * rate;
      if (b.fireT <= 0) {
        const a = aim(mx, mz);
        for (let i = -1; i <= 1; i++) this.fireAngle(mx, mz, a + i * 0.16, 14);
        this.sfx.enemyShoot();
        b.fireT = 2.4;
      }
    } else {
      // 조준 3연발 + 둥근 고리 탄막 + 느린 소용돌이
      b.spin += dt * 1.6;
      b.spiralT -= dt * rate;
      if (b.spiralT <= 0) {
        b.spiralT = 0.2;
        this.fireAngle(mx - 4.0, mz, Math.sin(b.spin) * 1.1, 9.5);
        this.fireAngle(mx + 4.0, mz, -Math.sin(b.spin) * 1.1, 9.5);
      }
      b.fireT -= dt * rate;
      if (b.fireT <= 0 && b.burstLeft <= 0) {
        b.burstLeft = 3;
        b.burstT = 0;
        b.fireT = 1.8;
      }
      if (b.burstLeft > 0) {
        b.burstT -= dt;
        if (b.burstT <= 0) {
          b.burstLeft--;
          b.burstT = 0.16;
          const a = aim(mx, mz);
          this.fireAngle(mx, mz, a - 0.07, 15);
          this.fireAngle(mx, mz, a + 0.07, 15);
          this.sfx.enemyShoot();
        }
      }
      b.ringT -= dt * rate;
      if (b.ringT <= 0) {
        b.ringT = 3.4;
        const off = Math.random() * 6.28;
        for (let i = 0; i < 18; i++) this.fireAngle(mx, mz, off + (i / 18) * Math.PI * 2, 8.5);
        this.fx.ring(this.tmp.set(mx, CFG.playerY, mz), 5, 0xff9a5a, 0.5);
        this.sfx.bossWarn();
      }
    }
  }

  updateBossVisual(b, dt) {
    b.root.position.set(b.x, CFG.playerY + Math.sin(b.t * 2) * 0.12, b.z);
    b.root.rotation.z = b.state === 'dying' ? Math.sin(b.deadT * 9) * 0.12 : clamp(-b.vx * 0.03, -0.3, 0.3);
    for (const s of b.spinners) s.obj.rotation.y += s.speed * dt;
    b.flame.scale.set(0.9 + Math.random() * 0.2, 0.9 + Math.random() * 0.2, 0.7 + Math.random() * 0.6);
    if (b.pop > 0.001) b.pop *= Math.exp(-dt * 12);
    b.root.scale.setScalar(1 + b.pop);
    if (b.flash > 0) b.flash -= dt;
    if (b.flashCd > 0) b.flashCd -= dt;
    const on = b.flash > 0;
    for (const m of b.mats) {
      if (!m.userData.e) continue;
      m.emissive.setHex(on ? 0xff7a50 : m.userData.e[0]);
      m.emissiveIntensity = on ? 0.55 : m.userData.e[1];
    }
  }

  damageBoss(n, x, z) {
    const b = this.boss;
    if (!b || b.state !== 'fight') return;
    b.hp -= n;
    if (b.flashCd <= 0) {
      b.flash = 0.06; // 계속 맞아도 하얗게 뜨지 않게, 가끔씩만 번쩍여요
      b.flashCd = 0.22;
    }
    b.pop = 0.012;
    this.ui.setBoss({ name: b.name, frac: Math.max(0, b.hp / b.maxHp) });
    this.fx.sparks(this.tmp.set(x ?? b.x, CFG.playerY, (z ?? b.z) + 1.2));
    if (b.hp <= 0) {
      b.state = 'dying';
      b.deadT = 0;
      b.boomT = 0;
      this.clearEnemyBullets();
      this.fx.addShake(1.0);
      this.ui.banner('격추!', '#ffd27a');
    } else if (Math.random() < 0.15) {
      this.sfx.hit();
    }
  }

  finishBoss() {
    const b = this.boss;
    const pos = this.tmp.set(b.x, CFG.playerY, b.z);
    this.fx.explosion(pos, 3.4, 0xffb04a, b.mats[2].color.getHex());
    this.fx.ring(pos, 30, 0xfff0a0, 1.0);
    this.fx.addShake(1.6);
    this.ui.flash('#fff0c8');
    this.sfx.explode(true);
    this.sfx.win();
    const bonus = 3000 * b.tier;
    this.score += bonus;
    this.ui.setScore(this.score);
    this.fx.popup(pos, '+' + bonus, '#ffe08a');
    this.bossKills++;
    // 선물: 아이템 3개
    const x = b.x;
    const z = b.z;
    this.dropItem(x - 3, z, this.pickItemType(true));
    this.dropItem(x, z, this.pickItemType(true));
    this.dropItem(x + 3, z, this.pickItemType(true));
    this.removeBoss();
    this.ui.setBoss(null);
  }

  // ------------------------------------------------------------ 아이템
  pickItemType(bonus = false) {
    const w = {
      P: this.power < 3 ? 30 : 5,
      M: 16,
      S: this.shield ? 4 : 16,
      B: this.bombs < MAX_BOMBS ? 14 : 3,
      H: this.lives >= MAX_LIVES ? 0 : this.lives <= 1 ? 14 : bonus ? 8 : 5,
    };
    let r = Math.random() * Object.values(w).reduce((s, v) => s + v, 0);
    for (const k of Object.keys(w)) if ((r -= w[k]) <= 0) return k;
    return 'P';
  }

  dropItem(x, z, type) {
    const g = new THREE.Group();
    const glow = new THREE.Sprite(itemGlowMats[type]);
    glow.scale.set(3.2, 3.2, 1);
    const icon = new THREE.Sprite(itemSpriteMats[type]);
    icon.scale.set(1.7, 1.7, 1);
    g.add(glow, icon);
    g.position.set(x, CFG.playerY + 0.4, z);
    this.root.add(g);
    this.items.push({ type, mesh: g, glow, icon, x: clamp(x, -9.5, 9.5), z, t: 0, dead: false });
    this.sfx.itemDrop();
    this.fx.ring(this.tmp.set(x, CFG.playerY, z), 3, ITEMS[type].hex, 0.4);
  }

  removeItem(it) {
    const i = this.items.indexOf(it);
    if (i < 0) return;
    this.items.splice(i, 1);
    this.root.remove(it.mesh);
  }

  updateItems(dt) {
    const p = this.p;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      it.z += 6.5 * dt;
      it.x += Math.cos(it.t * 2.2) * 1.0 * dt;
      // 가까이 있으면 비행기 쪽으로 살짝 끌려와요
      if (p.alive) {
        const dx = p.x - it.x;
        const dz = p.z - it.z;
        const d = Math.hypot(dx, dz);
        if (d < 5) {
          const pull = (1 - d / 5) * 9 * dt;
          it.x += (dx / (d || 1)) * pull;
          it.z += (dz / (d || 1)) * pull;
        }
      }
      if (it.z > CFG.removeZ - 4) {
        this.removeItem(it);
        continue;
      }
      it.mesh.position.set(it.x, CFG.playerY + 0.4 + Math.sin(it.t * 4) * 0.22, it.z);
      const s = 3.0 + Math.sin(it.t * 6) * 0.4;
      it.glow.scale.set(s, s, 1);
      it.icon.material.rotation = Math.sin(it.t * 3) * 0.12;
    }
  }

  collectItems() {
    const p = this.p;
    if (p.intro > 0) return;
    for (const it of [...this.items]) {
      if (Math.hypot(it.x - p.x, it.z - p.z) < 1.8) this.pickup(it);
    }
  }

  pickup(it) {
    const meta = ITEMS[it.type];
    const pos = this.tmp.set(it.x, CFG.playerY, it.z);
    this.fx.burst(pos, 14, 7, meta.hex, 0.6, { drag: 3 });
    this.fx.ring(pos, 4, meta.hex, 0.45);
    this.fx.popup(pos, meta.name, meta.color);
    this.removeItem(it);
    switch (it.type) {
      case 'P':
        if (this.power < 3) {
          this.power++;
        } else {
          this.addScore(500, null, '#ffb347');
        }
        this.sfx.powerup();
        break;
      case 'M':
        this.missileT = MISSILE_TIME;
        this.missileFire = 0;
        this.sfx.powerup();
        break;
      case 'S':
        this.shield = true;
        this.sfx.shield();
        break;
      case 'B':
        if (this.bombs < MAX_BOMBS) this.bombs++;
        else this.addScore(500, null, '#ffe14a');
        this.sfx.powerup();
        break;
      case 'H':
        if (this.lives < MAX_LIVES) {
          this.lives++;
          this.ui.setLives(this.lives, 'jet');
        } else {
          this.addScore(1000, null, '#ff7ad9');
        }
        this.sfx.powerup();
        break;
    }
    this.refreshBuffs(true);
  }

  tryDrop(e) {
    this.dropPity++;
    if (Math.random() < e.def.drop || this.dropPity >= 14) {
      this.dropPity = 0;
      this.dropItem(e.x, e.z, this.pickItemType());
    }
  }

  // ------------------------------------------------------------ 폭탄
  bomb() {
    const p = this.p;
    if (!p.alive || p.intro > 0 || this.over || this.bombs <= 0) return;
    this.bombs--;
    const pos = this.tmp.set(p.x, CFG.playerY, p.z);
    this.fx.ring(pos, 46, 0xfff0a0, 1.0);
    this.fx.ring(pos, 30, 0xff9a5a, 0.8);
    this.fx.fireball(pos, 14, 0xffe08a, 0.6);
    this.fx.flash(pos, 6);
    this.fx.addShake(1.3);
    this.ui.flash('#fff6c8');
    this.sfx.bomb();
    this.clearEnemyBullets();
    for (const e of [...this.enemies]) {
      if (e.z > -58) {
        this.damage(e, 8);
      }
    }
    if (this.boss && this.boss.state === 'fight') this.damageBoss(45);
    p.invuln = Math.max(p.invuln, 0.8);
    this.refreshBuffs(true);
  }

  // ------------------------------------------------------------ 점수/콤보
  addScore(base, pos, color) {
    const pts = base * this.mult;
    this.score += pts;
    this.ui.setScore(this.score);
    if (pos) this.fx.popup(pos, '+' + pts, this.mult > 1 ? '#ff9af0' : color);
  }

  bumpCombo() {
    this.combo++;
    this.comboT = COMBO_TIME;
    const m = Math.min(5, 1 + Math.floor(this.combo / 4));
    if (m > this.mult) {
      this.mult = m;
      this.sfx.itemDrop();
      this.fx.popup(this.tmp.set(this.p.x, CFG.playerY, this.p.z - 2.5), 'COMBO ×' + m + '!', '#ff9af0');
    }
  }

  updateCombo(dt) {
    if (this.combo <= 0) return;
    this.comboT -= dt;
    if (this.comboT <= 0) {
      this.combo = 0;
      this.mult = 1;
    }
  }

  // ------------------------------------------------------------ 효과 표시줄
  refreshBuffs(force, dt = 0) {
    this.buffClock += dt;
    if (!force && this.buffClock < 0.1) return;
    this.buffClock = 0;
    const list = [];
    if (this.power > 1) list.push({ text: 'POWER Lv.' + this.power, color: '#ffb347' });
    if (this.missileT > 0) list.push({ text: '유도 미사일', frac: this.missileT / MISSILE_TIME, color: '#ff6a6a' });
    if (this.shield) list.push({ text: '방어막', color: '#62e6ff' });
    if (this.bombs > 0) list.push({ text: '폭탄 ×' + this.bombs + '  (B)', color: '#ffe14a' });
    if (this.mult > 1) list.push({ text: 'COMBO ×' + this.mult + '  ' + this.combo, frac: this.comboT / COMBO_TIME, color: '#ff9af0' });
    const sig = list.map((b) => b.text + Math.round((b.frac ?? 0) * 20)).join('|');
    if (sig !== this.buffSig) {
      this.buffSig = sig;
      this.ui.setBuffs(list);
    }
  }

  updateShieldVisual() {
    const on = this.shield && this.p.alive;
    this.shieldMesh.visible = on;
    if (!on) return;
    const s = 1 + Math.sin(this.t * 6) * 0.04;
    this.shieldMesh.scale.set(s, s, s);
    this.shieldMesh.rotation.y += 0.02;
    this.shieldMesh.rotation.x += 0.013;
    this.shieldMat.opacity = 0.16 + Math.sin(this.t * 5) * 0.05;
  }

  // ------------------------------------------------------------ 적이 나오는 순서
  spawn(dt) {
    if (!this.spawning) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    const L = this.level;
    const bossTime = this.boss || this.bossPending > 0;
    if (this.enemies.length >= (bossTime ? 5 : 12 + L * 2)) {
      this.spawnT = 0.4;
      return;
    }
    const circlers = this.enemies.filter((e) => e.type === 'circler').length;
    const opts = [['scout', 5], ['zig', 3]];
    if (!bossTime) {
      if (L >= 2) opts.push(['vee', 2]);
      if (L >= 3) opts.push(['line', 2], ['zigPair', 2]);
      if (circlers < (L >= 4 ? 3 : 2)) opts.push(['circler', L === 1 ? 0.8 : 1.5]);
    }

    let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
    let pick = opts[0][0];
    for (const [name, w] of opts) {
      if ((r -= w) <= 0) {
        pick = name;
        break;
      }
    }
    this.spawnPattern(pick);
    this.spawnT = Math.max(0.45, 1.5 - (L - 1) * 0.11) * rnd(0.8, 1.2) * (bossTime ? 2.4 : 1);
  }

  spawnPattern(name) {
    const Z = CFG.spawnZ;
    switch (name) {
      case 'scout':
        this.addEnemy('scout', rnd(-9, 9), Z);
        break;
      case 'zig':
        this.addEnemy('zig', rnd(-5, 5), Z, { amp: rnd(3.5, 5.5), phase: rnd(0, 6.28) });
        break;
      case 'vee': {
        const c = rnd(-6, 6);
        for (let i = -2; i <= 2; i++) this.addEnemy('scout', clamp(c + i * 2.3, -10.5, 10.5), Z - Math.abs(i) * 2.6);
        break;
      }
      case 'line': {
        const c = rnd(-4, 4);
        for (let i = 0; i < 4; i++) this.addEnemy('scout', clamp(c + (i - 1.5) * 3.4, -10.5, 10.5), Z - (i % 2) * 1.5);
        break;
      }
      case 'zigPair': {
        const bx = rnd(-2, 2);
        const ph = rnd(0, 6.28);
        this.addEnemy('zig', bx, Z, { amp: 4.5, phase: ph });
        this.addEnemy('zig', bx, Z - 4, { amp: 4.5, phase: ph + Math.PI });
        break;
      }
      case 'circler':
        this.addEnemy('circler', 0, Z);
        break;
    }
  }

  // ------------------------------------------------------------ 부딪힘
  // 보스(타원)에 점 (x,z)가 닿았는지
  hitsBoss(x, z, extra) {
    const b = this.boss;
    if (!b || b.state !== 'fight') return false;
    const dx = (x - b.x) / (b.hw + extra);
    const dz = (z - b.z) / (b.hd + extra);
    return dx * dx + dz * dz < 1;
  }

  collideBullets() {
    for (const b of this.pb) {
      if (!b.on) continue;
      if (this.hitsBoss(b.x, b.z, 0.3)) {
        this.off(b);
        this.damageBoss(1, b.x, b.z);
        continue;
      }
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.z < -52) continue; // 안개 속 너무 먼 적은 아직 맞지 않아요
        const dx = b.x - e.x;
        const dz = b.z - e.z;
        const rr = e.r + 0.3;
        if (dx * dx + dz * dz < rr * rr) {
          this.off(b);
          this.damage(e);
          break;
        }
      }
    }
    // 미사일
    for (const m of this.ms) {
      if (!m.on) continue;
      let hit = false;
      if (this.hitsBoss(m.x, m.z, 0.5)) {
        this.damageBoss(4, m.x, m.z);
        hit = true;
      } else {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          if (e.z < -52) continue;
          const rr = e.r + 0.5;
          if ((m.x - e.x) ** 2 + (m.z - e.z) ** 2 < rr * rr) {
            this.damage(e, 3);
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.fx.explosion(this.tmp.set(m.x, CFG.playerY, m.z), 0.7, 0xffa24a, 0xffd27a);
        this.off(m);
      }
    }
  }

  damage(e, n = 1) {
    if (e.dead) return;
    e.hp -= n;
    if (e.hp <= 0) {
      this.kill(e);
      return;
    }
    e.flash = 0.09;
    e.pop = 0.2;
    this.fx.sparks(this.tmp.set(e.x, CFG.playerY, e.z - 0.4));
    this.sfx.hit();
  }

  kill(e) {
    const pos = this.tmp.set(e.x, CFG.playerY, e.z);
    this.bumpCombo();
    this.kills++;
    this.addScore(e.def.score, pos, '#ffe08a');
    this.fx.explosion(pos, e.def.size, 0xff8a3d, e.def.color);
    this.fx.addShake(0.08 + 0.07 * e.def.size);
    this.sfx.explode(e.def.size > 1.5);
    this.tryDrop(e);
    this.removeEnemy(e);
  }

  collidePlayer() {
    const p = this.p;
    if (p.intro > 0 || p.invuln > 0) return;
    for (const b of this.eb) {
      if (!b.on) continue;
      const dx = b.x - p.x;
      const dz = b.z - p.z;
      if (dx * dx + dz * dz < 0.7 * 0.7) {
        this.off(b);
        this.hurt();
        return;
      }
    }
    for (const e of this.enemies) {
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const rr = e.r * 0.8 + 0.55;
      if (dx * dx + dz * dz < rr * rr) {
        this.kill(e); // 몸으로 부딪히면 적도 터지지만 내 목숨도 줄어요
        this.hurt();
        return;
      }
    }
    if (this.hitsBoss(p.x, p.z, 0.6)) this.hurt();
  }

  hurt() {
    const p = this.p;
    if (this.shield) {
      // 방어막이 대신 맞아 줘요
      this.shield = false;
      p.invuln = 1.2;
      this.sfx.shieldBreak();
      this.ui.flash('#9fe8ff');
      const pos = this.tmp.set(p.x, CFG.playerY, p.z);
      this.fx.ring(pos, 12, 0x9fe8ff, 0.6);
      this.fx.burst(pos, 22, 9, 0x9fe8ff, 0.7, { drag: 2.5 });
      this.fx.addShake(0.4);
      for (const b of this.eb) {
        if (b.on && Math.hypot(b.x - p.x, b.z - p.z) < 6) this.off(b);
      }
      this.refreshBuffs(true);
      return;
    }
    this.lives--;
    this.ui.setLives(this.lives, 'jet');
    this.ui.hitFlash();
    this.sfx.playerHit();
    this.combo = 0;
    this.mult = 1;
    if (this.lives <= 0) {
      this.die();
      return;
    }
    if (this.power > 1) this.power--; // 맞으면 화력이 한 단계 줄어요
    p.invuln = CFG.invulnTime;
    p.spin = 0.9;
    const pos = this.tmp.set(p.x, CFG.playerY, p.z);
    this.fx.explosion(pos, 0.9, 0xffaa44, 0xdfe9f5);
    this.fx.addShake(0.9);
    // 가까이 있는 적 총알은 같이 사라져요(연속으로 맞는 것을 막아요)
    for (const b of this.eb) {
      if (b.on && Math.hypot(b.x - p.x, b.z - p.z) < 7) {
        this.fx.sparks(this.tmp.set(b.x, CFG.playerY, b.z), 0xff9a5a);
        this.off(b);
      }
    }
    this.refreshBuffs(true);
  }

  die() {
    const p = this.p;
    p.alive = false;
    p.deadT = 1.8;
    this.spawning = false;
    this.playerRoot.visible = false;
    this.shield = false;
    this.missileT = 0;
    this.refreshBuffs(true);
    const pos = this.tmp.set(p.x, CFG.playerY, p.z);
    this.fx.explosion(pos, 2.4, 0xff9a3a, 0xdfe9f5);
    this.fx.ring(pos, 11, 0xffd27a, 0.9);
    this.fx.addShake(1.5);
    this.sfx.explode(true);
  }
}
