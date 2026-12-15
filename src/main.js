// 시작점: 게임 고르기 → 조작법 화면 → 플레이 → (일시정지) → 게임오버 흐름과 반복 루프를 관리해요.
// 게임을 새로 만들 때 지켜야 할 약속은 src/games/README.md 에 적어 두었어요.
import * as THREE from 'three';
import { input } from './core/input.js';
import { ui } from './core/ui.js';
import * as audio from './core/audio.js';
import { loadScores, saveScore, bestScore } from './core/storage.js';

// games: [{ info, create(ctx) }] — 화면에 나오는 순서대로
export function boot(games) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.getElementById('stage').appendChild(renderer.domElement);

  const ctx = { renderer, ui, audio, input, popLayer: document.getElementById('popLayer'), finish };
  const slots = games.map((g) => ({ info: g.info, create: g.create, game: null }));

  let idx = 0; // 지금 고른(또는 하고 있는) 게임
  let state = 'menu'; // 'menu' | 'title' | 'playing' | 'paused' | 'gameover'
  let gameoverAt = 0;

  // 게임은 처음 필요할 때 만들어요(시작이 빨라지게)
  function cur() {
    const s = slots[idx];
    if (!s.game) {
      s.game = s.create(ctx);
      s.game.resize(innerWidth, innerHeight);
    }
    return s.game;
  }

  // ------------------------------------------------------------ 화면 바꾸기
  function refreshMenu() {
    ui.renderMenu(slots.map((s) => ({ info: s.info, best: bestScore(s.info.id) })), idx, openTitle);
  }

  function openMenu() {
    audio.stopMusic();
    for (const id of ['title', 'gameover', 'pause']) ui.hide(id);
    ui.hud(false);
    state = 'menu';
    refreshMenu();
    ui.show('menu');
    cur();
  }

  function select(i) {
    idx = (i + slots.length) % slots.length;
    audio.sfx.select();
    refreshMenu();
    cur();
  }

  function openTitle(i) {
    idx = i;
    audio.sfx.confirm();
    ui.hide('menu');
    state = 'title';
    cur();
    ui.showTitle(slots[idx].info, bestScore(slots[idx].info.id));
  }

  function startGame() {
    const info = slots[idx].info;
    const g = cur();
    audio.initAudio();
    audio.sfx.start();
    audio.startMusic(info.music || info.id);
    audio.setLevel(1);
    for (const id of ['title', 'gameover', 'pause']) ui.hide(id);
    ui.resetHud(info);
    ui.setBest(bestScore(info.id));
    ui.hud(true);
    g.start();
    state = 'playing';
  }

  function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    ui.show('pause');
    audio.pauseAudio();
    input.clear();
  }

  function resume() {
    if (state !== 'paused') return;
    state = 'playing';
    ui.hide('pause');
    audio.resumeAudio();
    input.clear();
  }

  function toMenu() {
    audio.resumeAudio();
    const g = slots[idx].game;
    if (g && g.leave) g.leave();
    openMenu();
  }

  // 게임이 끝났다고 알려 올 때: { score, win, sub, stats:[{label,value}] }
  function finish(info) {
    if (state === 'gameover') return;
    const id = slots[idx].info.id;
    state = 'gameover';
    gameoverAt = performance.now();
    audio.stopMusic();
    if (info.win) audio.sfx.win();
    else audio.sfx.gameOver();
    let list = loadScores(id);
    let rank = -1;
    if (info.score > 0) ({ list, rank } = saveScore(id, { score: info.score, ts: Date.now(), sub: info.sub || '' }));
    ui.hud(false);
    ui.showGameOver({ score: info.score, win: !!info.win, stats: info.stats || [], list, rank });
  }

  // ------------------------------------------------------------ 키 입력
  const IGNORE_START = /^(Shift|Control|Alt|Meta)(Left|Right)$|^(CapsLock|Tab|NumLock|ContextMenu|F\d+)$/;
  const DIGIT = /^(Digit|Numpad)([1-9])$/;

  input.setOnPress((code, e) => {
    if (!/^(Shift|Control|Alt|Meta)/.test(code)) audio.initAudio(); // 키를 누른 순간부터 소리를 낼 수 있어요
    if (code === 'KeyM') {
      ui.setMute(audio.toggleMute());
      return;
    }
    if (state === 'menu') {
      const m = DIGIT.exec(code);
      if (m && Number(m[2]) <= slots.length) openTitle(Number(m[2]) - 1);
      else if (code === 'ArrowLeft' || code === 'KeyA') select(idx - 1);
      else if (code === 'ArrowRight' || code === 'KeyD') select(idx + 1);
      else if (code === 'Enter' || code === 'Space') openTitle(idx);
    } else if (state === 'title') {
      if (code === 'Escape') openMenu();
      else if (!IGNORE_START.test(code) && !e.ctrlKey && !e.metaKey && !e.altKey) startGame();
    } else if (state === 'playing') {
      if (code === 'KeyP' || code === 'Escape') pause();
      else {
        const g = slots[idx].game;
        if (g && g.onKey) g.onKey(code);
      }
    } else if (state === 'paused') {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter' || code === 'Space') resume();
      else if (code === 'KeyQ') toMenu();
    } else if (state === 'gameover') {
      if (performance.now() - gameoverAt < 900) return; // 연타하다가 바로 다시 시작되는 것을 막아요
      if (code === 'Enter' || code === 'Space') startGame();
      else if (code === 'Escape') toMenu();
    }
  });

  // 다른 창으로 가면 자동으로 일시정지
  addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => document.hidden && pause());
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    slots.forEach((s) => s.game && s.game.resize(innerWidth, innerHeight));
  });

  // ------------------------------------------------------------ 반복 루프
  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    const g = cur();
    if (state === 'playing' || state === 'gameover') g.update(dt);
    else if (state === 'menu' || state === 'title') g.idle(dt);
    g.render();
  });

  // ------------------------------------------------------------ 처음 화면
  ui.setMute(audio.isMuted());
  openMenu();

  // 개발용 바로가기: ?game=runner (설명 화면으로) / ?game=runner&go=1 (바로 시작)
  const q = new URLSearchParams(location.search);
  const gi = slots.findIndex((s) => s.info.id === q.get('game'));
  if (gi >= 0) {
    openTitle(gi);
    if (q.get('go')) startGame();
  }

  // 개발/점검용 손잡이 (브라우저 콘솔에서 __arcade 로 접근)
  window.__arcade = {
    ctx,
    slots,
    get game() {
      return slots[idx].game;
    },
    get state() {
      return state;
    },
  };
}
