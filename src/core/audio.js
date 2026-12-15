// 소리: 소리 파일 없이 브라우저가 직접 만들어 내는 효과음과 배경음.
// (브라우저 규칙상 키를 한 번 누른 뒤에야 소리를 낼 수 있어서, initAudio()는 첫 키 입력 때 불러요.)
let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuf = null;
let muted = false;

let track = 'shooter';
let boost = 0; // 레벨이 오를수록 곡이 빨라지는 정도
let musicOn = false;
let timer = null;
let nextT = 0;
let step = 0;

const rnd = (a, b) => a + Math.random() * (b - a);

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); // 소리가 겹쳐도 찢어지지 않게 눌러 줘요
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(comp);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.8;
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.3;
  musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02);
  return muted;
}
export const isMuted = () => muted;
export function pauseAudio() {
  if (ctx && ctx.state === 'running') ctx.suspend();
}
export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
// 지금 시각(초). 효과음을 약간 뒤로 미루고 싶을 때: tone({ ..., t: now() + 0.1 })
export const now = () => (ctx ? ctx.currentTime : 0);

// ---- 소리 재료 (게임에서 새 효과음을 만들 때 직접 써도 돼요) ----
// 음: type(파형) f0→f1(음높이 변화) dur(길이) gain(크기) t(시작 시각) lp(저음만 통과시키는 필터)
export function tone({ type = 'square', f0 = 440, f1 = null, dur = 0.1, gain = 0.1, t = null, bus = null, lp = 0, attack = 0.004 }) {
  if (!ctx) return;
  const s = t ?? ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, s);
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), s + dur);
  g.gain.setValueAtTime(0.0001, s);
  g.gain.exponentialRampToValueAtTime(gain, s + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  let node = o;
  if (lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(bus || sfxBus);
  o.start(s);
  o.stop(s + dur + 0.03);
}

// 잡음(바람/폭발 소리): type(필터 종류) f0→f1(필터 주파수 변화)
export function noise({ dur = 0.3, gain = 0.3, f0 = 2000, f1 = 200, q = 1, type = 'lowpass', t = null, bus = null }) {
  if (!ctx) return;
  const s = t ?? ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, s);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, s);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus || sfxBus);
  src.start(s, Math.random() * 0.5);
  src.stop(s + dur + 0.03);
}

// 음을 차례로 울리는 짧은 멜로디
function arp(freqs, { type = 'triangle', gap = 0.085, dur = 0.22, gain = 0.14, lp = 0 } = {}) {
  if (!ctx) return;
  freqs.forEach((f, i) => tone({ type, f0: f, dur, gain, lp, t: ctx.currentTime + i * gap }));
}

// ---- 효과음 모음 ----
export const sfx = {
  // 공통 / 메뉴
  select() {
    tone({ type: 'square', f0: 720, f1: 900, dur: 0.05, gain: 0.05 });
  },
  confirm() {
    arp([523.25, 783.99], { type: 'square', gap: 0.06, dur: 0.1, gain: 0.07 });
  },
  start() {
    tone({ type: 'sine', f0: 180, f1: 1000, dur: 0.55, gain: 0.16 });
    noise({ dur: 0.5, gain: 0.14, f0: 400, f1: 6000, type: 'bandpass', q: 0.8 });
  },
  levelUp() {
    arp([523.25, 659.25, 783.99, 1046.5]);
  },
  powerup() {
    arp([659.25, 783.99, 987.77, 1318.5], { type: 'square', gap: 0.05, dur: 0.14, gain: 0.07 });
  },
  gameOver() {
    if (!ctx) return;
    [392, 329.63, 261.63, 196].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.5, gain: 0.09, lp: 1500, t: ctx.currentTime + 0.2 + i * 0.26 }));
    noise({ dur: 1.2, gain: 0.25, f0: 500, f1: 50 });
  },
  win() {
    arp([523.25, 659.25, 783.99, 1046.5, 1318.5, 1568], { type: 'square', gap: 0.11, dur: 0.3, gain: 0.08 });
    if (ctx) tone({ type: 'triangle', f0: 523.25, dur: 1.2, gain: 0.15, t: ctx.currentTime + 0.7 });
  },
  playerHit() {
    noise({ dur: 0.7, gain: 0.5, f0: 3000, f1: 60 });
    tone({ type: 'sawtooth', f0: 230, f1: 40, dur: 0.6, gain: 0.22, lp: 900 });
  },
  explode(big = false) {
    noise({ dur: big ? 0.95 : 0.5, gain: big ? 0.55 : 0.38, f0: big ? 2600 : 1900, f1: 70 });
    tone({ type: 'sine', f0: big ? 120 : 150, f1: 34, dur: big ? 0.8 : 0.42, gain: big ? 0.6 : 0.45 });
  },
  bomb() {
    noise({ dur: 1.1, gain: 0.6, f0: 3000, f1: 40 });
    tone({ type: 'sine', f0: 90, f1: 25, dur: 1.0, gain: 0.6 });
  },
  shield() {
    tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.3, gain: 0.12 });
    noise({ dur: 0.15, gain: 0.1, f0: 6000, f1: 3000, type: 'highpass' });
  },
  shieldBreak() {
    noise({ dur: 0.35, gain: 0.3, f0: 4000, f1: 600, type: 'bandpass', q: 0.8 });
    tone({ type: 'square', f0: 900, f1: 200, dur: 0.25, gain: 0.1 });
  },
  whoosh() {
    noise({ dur: 0.25, gain: 0.1, f0: 400, f1: 2500, type: 'bandpass', q: 0.9 });
  },
  itemDrop() {
    tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.1, gain: 0.08 });
  },
  bossWarn() {
    if (!ctx) return;
    for (let i = 0; i < 6; i++) tone({ type: 'square', f0: i % 2 ? 330 : 440, dur: 0.22, gain: 0.1, lp: 1400, t: ctx.currentTime + i * 0.25 });
  },

  // 비행기 슈팅
  shoot() {
    tone({ type: 'square', f0: rnd(950, 1100), f1: 380, dur: 0.07, gain: 0.04 });
  },
  missile() {
    noise({ dur: 0.2, gain: 0.07, f0: 2500, f1: 800, type: 'bandpass', q: 0.8 });
    tone({ type: 'sawtooth', f0: 600, f1: 300, dur: 0.18, gain: 0.04, lp: 1500 });
  },
  enemyShoot() {
    tone({ type: 'sawtooth', f0: 340, f1: 150, dur: 0.12, gain: 0.03, lp: 1800 });
  },
  hit() {
    tone({ type: 'triangle', f0: 300, f1: 120, dur: 0.07, gain: 0.1 });
    noise({ dur: 0.05, gain: 0.12, f0: 6000, f1: 3000, type: 'highpass' });
  },

  // 달리기
  coin() {
    tone({ type: 'square', f0: 988, dur: 0.07, gain: 0.06 });
    if (ctx) tone({ type: 'square', f0: 1318.5, dur: 0.14, gain: 0.06, t: ctx.currentTime + 0.06 });
  },
  jump() {
    tone({ type: 'sine', f0: 260, f1: 620, dur: 0.18, gain: 0.12 });
  },
  land() {
    noise({ dur: 0.12, gain: 0.2, f0: 500, f1: 100 });
    tone({ type: 'sine', f0: 120, f1: 60, dur: 0.12, gain: 0.2 });
  },
  slide() {
    noise({ dur: 0.35, gain: 0.12, f0: 1500, f1: 500, type: 'bandpass', q: 0.8 });
  },
  lane() {
    noise({ dur: 0.12, gain: 0.06, f0: 1200, f1: 2400, type: 'bandpass', q: 1.2 });
  },

  // 벽돌깨기 (n: 연속으로 깰수록 음이 한 칸씩 올라가요)
  brick(n = 0) {
    tone({ type: 'triangle', f0: 330 * Math.pow(2, Math.min(n, 12) / 12), dur: 0.09, gain: 0.13 });
    noise({ dur: 0.04, gain: 0.08, f0: 6000, f1: 3000, type: 'highpass' });
  },
  brickBreak() {
    noise({ dur: 0.22, gain: 0.25, f0: 5000, f1: 1200, type: 'highpass' });
    tone({ type: 'square', f0: 700, f1: 200, dur: 0.15, gain: 0.07 });
  },
  steel() {
    tone({ type: 'square', f0: 1800, f1: 1500, dur: 0.05, gain: 0.05 });
    noise({ dur: 0.04, gain: 0.08, f0: 8000, f1: 5000, type: 'highpass' });
  },
  bounce() {
    tone({ type: 'sine', f0: 200, f1: 420, dur: 0.09, gain: 0.16 });
  },
  wall() {
    tone({ type: 'sine', f0: 310, f1: 250, dur: 0.05, gain: 0.08 });
  },
  launch() {
    tone({ type: 'sawtooth', f0: 200, f1: 800, dur: 0.15, gain: 0.06, lp: 2000 });
  },
  loseBall() {
    tone({ type: 'sawtooth', f0: 400, f1: 60, dur: 0.5, gain: 0.15, lp: 1200 });
    noise({ dur: 0.3, gain: 0.15, f0: 1500, f1: 100 });
  },
};

// ---- 배경음 (짧은 곡을 계속 반복) ----
// chords: 4마디 코드. root는 베이스보다 한 옥타브 아래 음, tones는 아르페지오 음 3개.
const TRACKS = {
  shooter: {
    tempo: 126,
    chords: [
      { root: 55, tones: [440, 523.25, 659.25] }, // Am
      { root: 43.65, tones: [349.23, 440, 523.25] }, // F
      { root: 65.41, tones: [523.25, 659.25, 783.99] }, // C
      { root: 49, tones: [392, 493.88, 587.33] }, // G
    ],
    arp: [0, 1, 2, 1, 0, 2, 1, 2], arpEvery: 1, arpWave: 'square', arpGain: 0.03,
    bassWave: 'sawtooth', bassGain: 0.16, bassLp: 520,
    kick: (i) => i % 4 === 0, snare: (i) => i === 4 || i === 12, hat: (i) => i % 4 === 2,
    bassOn: (i) => i % 2 === 0, bassOct: (i) => (i === 6 || i === 14 ? 2 : 1),
  },
  runner: {
    tempo: 140,
    chords: [
      { root: 36.71, tones: [587.33, 698.46, 880] }, // Dm
      { root: 29.14, tones: [466.16, 587.33, 698.46] }, // Bb
      { root: 43.65, tones: [523.25, 698.46, 880] }, // F
      { root: 32.7, tones: [523.25, 659.25, 783.99] }, // C
    ],
    arp: [0, 2, 1, 2, 0, 2, 1, 2], arpEvery: 1, arpWave: 'square', arpGain: 0.026,
    bassWave: 'sawtooth', bassGain: 0.17, bassLp: 600,
    kick: (i) => i % 4 === 0, snare: (i) => i === 4 || i === 12, hat: (i) => i % 2 === 1,
    bassOn: (i) => i % 2 === 0, bassOct: (i) => (i % 8 === 6 ? 2 : 1),
  },
  breakout: {
    tempo: 104,
    chords: [
      { root: 41.2, tones: [329.63, 392, 493.88] }, // Em
      { root: 32.7, tones: [261.63, 329.63, 392] }, // C
      { root: 49, tones: [392, 493.88, 587.33] }, // G
      { root: 36.71, tones: [293.66, 369.99, 440] }, // D
    ],
    arp: [0, 1, 2, 1, 2, 1, 0, 1], arpEvery: 2, arpWave: 'triangle', arpGain: 0.07,
    bassWave: 'sawtooth', bassGain: 0.15, bassLp: 450,
    kick: (i) => i === 0 || i === 8 || i === 10, snare: (i) => i === 4 || i === 12, hat: (i) => i % 4 === 2,
    bassOn: (i) => i % 4 === 0 || i === 6 || i === 14, bassOct: () => 1,
  },
};
const bpm = () => (TRACKS[track] || TRACKS.shooter).tempo + boost;

function playStep(s, t) {
  const T = TRACKS[track] || TRACKS.shooter;
  const ch = T.chords[Math.floor(s / 16) % T.chords.length];
  const i = s % 16;
  const sd = 60 / bpm() / 4;
  if (T.kick(i)) tone({ type: 'sine', f0: 140, f1: 42, dur: 0.16, gain: 0.55, t, bus: musicBus });
  if (T.snare(i)) noise({ dur: 0.13, gain: 0.3, f0: 3500, f1: 1200, type: 'bandpass', q: 0.7, t, bus: musicBus });
  if (T.hat(i)) noise({ dur: 0.04, gain: 0.1, f0: 8000, f1: 6000, type: 'highpass', t, bus: musicBus });
  if (T.bassOn(i)) tone({ type: T.bassWave, f0: ch.root * 2 * T.bassOct(i), dur: sd * 1.8, gain: T.bassGain, lp: T.bassLp, t, bus: musicBus });
  if (i % T.arpEvery === 0) {
    const n = ch.tones[T.arp[Math.floor(i / T.arpEvery) % T.arp.length]];
    tone({ type: T.arpWave, f0: n, dur: sd * T.arpEvery * 0.85, gain: T.arpGain, t, bus: musicBus });
  }
}

function scheduler() {
  if (!ctx) return;
  while (nextT < ctx.currentTime + 0.14) {
    playStep(step, nextT);
    nextT += 60 / bpm() / 4;
    step++;
  }
}

// id: 'shooter' | 'runner' | 'breakout'
export function startMusic(id = 'shooter') {
  if (!ctx) return;
  stopMusic();
  track = TRACKS[id] ? id : 'shooter';
  boost = 0;
  musicOn = true;
  step = 0;
  nextT = ctx.currentTime + 0.08;
  timer = setInterval(scheduler, 30);
}
export function stopMusic() {
  musicOn = false;
  clearInterval(timer);
}
// 레벨/속도가 오를수록 곡이 조금씩 빨라져요. (level 1부터)
export function setLevel(level) {
  boost = Math.min(Math.max(level - 1, 0), 8) * 4;
}
