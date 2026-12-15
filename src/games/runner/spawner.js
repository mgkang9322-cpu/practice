// 장애물/코인/아이템이 나오는 순서를 정해요.
// 규칙: 한 줄(가로 세 칸)에는 반드시 "지나갈 수 있는 길"이 하나는 있어야 해요.
//  - 비어 있거나, 낮은 장벽(점프), 높은 게이트(슬라이딩)가 있는 칸은 지나갈 수 있어요.
//  - 키 큰 벽(차선 바꾸기)은 막힌 칸이라 한 줄에 최대 두 칸까지만 놓아요.
// 물체의 위치는 "세계 좌표 c"(출발점에서 얼마나 먼 곳인지, m)로 적어요. 클수록 멀리 있어요.
import { CFG, speedAt, levelAt, laneX } from './config.js';
import { clamp, rnd } from '../../core/util.js';

const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
function pickW(list) {
  let r = Math.random() * list.reduce((s, o) => s + o[1], 0);
  for (const [v, w] of list) if ((r -= w) <= 0) return v;
  return list[0][0];
}

export class Spawner {
  constructor(game) {
    this.g = game;
    this.reset();
  }

  reset() {
    this.nextC = 80; // 첫 장애물은 80m 앞에서
    this.last = '';
    this.nextItem = 320 + rnd(0, 120);
    this.spd = CFG.v0;
    this.L = 1;
  }

  update(dist) {
    let guard = 0;
    while (this.nextC < dist + CFG.ahead && guard++ < 8) this.generate();
  }

  u(sec) {
    return sec * this.spd;
  }

  generate() {
    const c0 = this.nextC;
    const L = levelAt(c0);
    this.L = L;
    this.spd = speedAt(c0);
    this.rowSec = clamp(1.5 - 0.06 * (L - 1), 0.95, 1.5); // 한 묶음 안에서 줄과 줄 사이 시간(초)
    this.gapSec = clamp(2.3 - 0.14 * (L - 1), 1.0, 2.3); // 묶음과 묶음 사이 쉬는 시간(초)

    const list = [['single', Math.max(2, 7 - L * 0.5)]];
    if (L >= 2) list.push(['pair', 4], ['barrierRun', 3]);
    if (L >= 3) list.push(['slalom', 3], ['drone', 3]);
    if (L >= 4) list.push(['slideJump', 3], ['mixed', 3]);
    if (L >= 5) list.push(['wave', 2]);
    if (L >= 7) list.push(['gauntlet', 2]);
    const fresh = list.filter(([n]) => n !== this.last);
    const name = pickW(fresh.length ? fresh : list);
    this.last = name;

    const end = this[name](c0);
    const gap = this.u(this.gapSec);
    this.filler(end + this.u(0.3), end + gap - this.u(0.2));
    this.nextC = end + gap;
  }

  // ------------------------------------------------------------ 도우미
  put(type, lane, c) {
    this.g.addObstacle(type, lane, c);
  }
  coin(lane, c, y = 1.0) {
    this.g.addCoin(laneX(lane), y, c);
  }
  line(lane, c, n, sp = 2.2, y = 1.0) {
    for (let i = 0; i < n; i++) this.coin(lane, c + i * sp, y);
  }
  // 점프 곡선을 그리는 코인 줄: 장벽 위에서 가장 높아요
  arc(lane, cc, n = 7) {
    const half = clamp(this.spd * 0.34, 4.5, 11.5);
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1;
      this.coin(lane, cc + u * half, 1.0 + 1.6 * (1 - u * u));
    }
  }
  // 장애물 한 칸에 어울리는 코인 놓기
  lure(type, lane, c) {
    if (type === 'barrier') this.arc(lane, c);
    else if (type === 'gate') this.line(lane, c - 4.4, 5, 2.2, 0.5); // 게이트 밑을 미끄러지며 먹어요
  }

  // ------------------------------------------------------------ 묶음(패턴) — 끝나는 위치 c 를 돌려줘요
  single(c0) {
    const type = pickW([['barrier', 3], ['gate', 2], ['wall', 2]]);
    const lane = ri(0, 2);
    this.put(type, lane, c0);
    if (type === 'wall') this.line(lane === 1 ? pick([0, 2]) : 1, c0 - 4, 5, 2.2);
    else this.lure(type, lane, c0);
    return c0 + 2;
  }

  pair(c0) {
    const s = ri(0, 2);
    const others = [0, 1, 2].filter((l) => l !== s);
    const w = this.L >= 3 ? [['barrier', 3], ['gate', 2], ['wall', 3]] : [['barrier', 2], ['gate', 1], ['wall', 3]];
    const types = others.map(() => pickW(w));
    others.forEach((l, i) => this.put(types[i], l, c0));
    this.line(s, c0 - 6, 7, 2.0);
    others.forEach((l, i) => types[i] !== 'wall' && Math.random() < 0.6 && this.lure(types[i], l, c0));
    return c0 + 3;
  }

  barrierRun(c0) {
    const n = this.L >= 6 ? 4 : 3;
    const sp = this.u(Math.max(1.05, this.rowSec * 0.9 + 0.2));
    const lane = ri(0, 2);
    for (let i = 0; i < n; i++) {
      const c = c0 + i * sp;
      for (let l = 0; l < 3; l++) this.put('barrier', l, c);
      this.arc(lane, c, 5);
    }
    return c0 + (n - 1) * sp + 2;
  }

  slalom(c0) {
    const n = 3 + (this.L >= 6 ? 1 : 0) + (this.L >= 9 ? 1 : 0);
    const sp = this.u(this.rowSec * 1.05);
    let s = ri(0, 2);
    for (let i = 0; i < n; i++) {
      const c = c0 + i * sp;
      for (let l = 0; l < 3; l++) if (l !== s) this.put('wall', l, c);
      this.line(s, c - 2.2, 3);
      s = s === 0 ? 1 : s === 2 ? 1 : pick([0, 2]);
    }
    return c0 + (n - 1) * sp + 2;
  }

  drone(c0) {
    const P = clamp(3.4 - 0.12 * (this.L - 3), 2.0, 3.4);
    this.g.addDrone(c0, rnd(0, 6.28), P);
    this.line(ri(0, 2), c0 - 5, 5, 2.4);
    let end = c0 + 2;
    if (this.L >= 6) {
      const c1 = c0 + this.u(1.4);
      this.g.addDrone(c1, rnd(0, 6.28), P * 1.1);
      end = c1 + 2;
    }
    return end;
  }

  slideJump(c0) {
    const sp = this.u(this.rowSec * 1.1);
    const full = this.L >= 5;
    const safe = ri(0, 2);
    const first = Math.random() < 0.5 ? 'gate' : 'barrier';
    const second = first === 'gate' ? 'barrier' : 'gate';
    [first, second].forEach((type, i) => {
      const c = c0 + i * sp;
      const lane = pick([0, 1, 2].filter((l) => full || l !== safe));
      for (let l = 0; l < 3; l++) if (full || l !== safe) this.put(type, l, c);
      this.lure(type, lane, c);
    });
    if (!full) this.line(safe, c0 - 4, 6, 2.4);
    return c0 + sp + 2;
  }

  mixed(c0) {
    const s = ri(0, 2);
    const others = [0, 1, 2].filter((l) => l !== s);
    if (Math.random() < 0.5) others.reverse();
    const t2 = pick(['barrier', 'gate']);
    this.put('wall', others[0], c0);
    this.put(t2, others[1], c0);
    this.lure(t2, others[1], c0);
    const sc = pickW([[null, 2], ['barrier', 1], ['gate', 1]]);
    if (sc) {
      this.put(sc, s, c0);
      this.lure(sc, s, c0);
    } else this.line(s, c0 - 5, 6);
    return c0 + 3;
  }

  wave(c0) {
    const sp = this.u(this.rowSec * 1.05);
    const n = this.L >= 9 ? 4 : 3;
    let s = ri(0, 2);
    for (let i = 0; i < n; i++) {
      const c = c0 + i * sp;
      for (let l = 0; l < 3; l++) if (l !== s) this.put('wall', l, c);
      this.line(s, c - 2.2, 3);
      s = pick([0, 1, 2].filter((x) => x !== s && (Math.abs(x - s) === 1 || this.L >= 8)));
    }
    return c0 + (n - 1) * sp + 2;
  }

  gauntlet(c0) {
    this.g.addDrone(c0, rnd(0, 6.28), 2.4);
    return this.mixed(c0 + this.u(1.5));
  }

  // ------------------------------------------------------------ 쉬는 구간: 코인 줄, 지그재그, 점프 곡선, 아이템
  filler(a, b) {
    const len = b - a;
    if (len < 10) return;
    if (a > this.nextItem) {
      this.nextItem = a + rnd(500, 900);
      const lane = ri(0, 2);
      const type = pickW([['shield', 4], ['magnet', 3], ['double', 3]]);
      const ic = a + len * 0.45;
      this.g.addItem(type, lane, ic);
      const n = Math.floor((b - 2 - (ic + 2.5)) / 2.2) + 1; // 아이템 쪽으로 이어지는 코인 줄
      if (n > 0) this.line(lane, ic + 2.5, Math.min(n, 8));
      return;
    }
    const kind = pickW([['none', 1.2], ['line', 3.5], ['zig', 2.5], ['arc', 2], ['triple', 2]]);
    if (kind === 'line') {
      const n = clamp(Math.floor((len - 4) / 2.2), 3, 10);
      this.line(ri(0, 2), a + 2, n);
    } else if (kind === 'zig') {
      let lane = ri(0, 2);
      let k = 0;
      for (let c = a + 2; c < b - 2 && k < 18; c += 2.2, k++) {
        this.coin(lane, c);
        if (k % 3 === 2) lane = lane === 0 ? 1 : lane === 2 ? 1 : pick([0, 2]);
      }
    } else if (kind === 'arc') {
      const half = clamp(this.spd * 0.34, 4.5, 11.5);
      if (len > half * 2 + 6) this.arc(ri(0, 2), (a + b) / 2, 7);
      else this.line(ri(0, 2), a + 2, 4);
    } else if (kind === 'triple') {
      const mid = (a + b) / 2;
      for (let r = 0; r < 2; r++) for (let l = 0; l < 3; l++) this.coin(l, mid + r * 2.4);
    }
  }
}
