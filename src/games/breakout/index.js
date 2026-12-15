// 3번 게임: 3D 벽돌깨기 (NEON BREAKER)
import { Effects } from '../../core/effects.js';
import { createWorld } from './world.js';
import { Game } from './game.js';

export const info = {
  id: 'breakout',
  name: 'NEON BREAKER',
  genre: '벽돌깨기',
  color: '#7dffb2',
  tagline: '네온 빛 속에서 공을 튕겨 벽돌을 모두 깨요',
  music: 'breakout',
  hud: { mid: 'STAGE', lives: 'ball' },
  controls: [
    { what: '패들 이동', how: '공을 받아 올려요', keys: ['←', '→', '|', 'A', 'D'] },
    { what: '공 발사', how: '공이 패들에 붙어 있을 때 쏴요', keys: ['Space'] },
    { what: '일시정지', how: '다시 누르면 계속해요', keys: ['P', '|', 'Esc'] },
    { what: '소리 켜기/끄기', how: '배경음과 효과음', keys: ['M'] },
  ],
  rules: [
    '목숨은 3개예요. 공이 모두 빠지면 하나씩 줄어요.',
    '패들 가장자리로 받을수록 공이 비스듬히 튕겨요.',
    '패들에 닿지 않고 이어서 깰수록 점수 배수가 올라요 (최대 5배).',
    '5단계를 모두 깨면 남은 목숨 하나당 1000점을 더해요.',
  ],
  legend: [
    { color: '#ff6fb5', name: '일반 벽돌', points: '100점', desc: '한 번에 깨져요' },
    { color: '#4aa3ff', name: '튼튼한 벽돌', points: '200~300점', desc: '2~3번 맞혀요 · 색이 변해요' },
    { color: '#ff3322', name: '폭발 벽돌', points: '150점', desc: '주변 벽돌까지 터져요' },
    { color: '#ffd84d', name: '? 아이템 벽돌', points: '150점', desc: '깨면 아이템이 나와요' },
    { color: '#c3ccda', name: '강철 벽돌', desc: '부서지지 않아요' },
    { color: '#ff6ad5', name: 'M 멀티볼', desc: '공이 3개로 나뉘어요' },
    { color: '#62e6ff', name: 'W 패들 확대', desc: '15초 동안 길어져요' },
    { color: '#ffb347', name: 'P 관통 공', desc: '10초 동안 뚫고 가요' },
    { color: '#8ab4ff', name: 'S 느린 공', desc: '10초 동안 느려져요' },
    { color: '#ff5d73', name: '♥ 생명', desc: '목숨 +1 (최대 5개)' },
  ],
};

export function create(ctx) {
  const world = createWorld(ctx.renderer);
  const fx = new Effects(world.scene, world.camera, ctx.popLayer);
  const game = new Game({
    scene: world.scene,
    world,
    fx,
    ui: ctx.ui,
    audio: ctx.audio,
    input: ctx.input,
    onFinish: (r) => ctx.finish(r),
  });

  const frame = (dt) => {
    fx.update(dt);
    world.update(dt);
    world.updateCamera(dt, game.paddle.x, fx.getShake());
  };

  return {
    id: info.id,
    info,
    // 점검용 (브라우저 콘솔에서 __arcade.game.debug 로 접근)
    debug: {
      game,
      fx,
      world,
      get state() {
        return {
          mode: game.mode,
          phase: game.phase,
          stage: game.stage,
          score: game.score,
          lives: game.lives,
          kills: game.kills,
          combo: game.combo,
          remaining: game.field.remaining,
          balls: game.balls.count(),
          items: game.items.count(),
          finished: game.finished,
          wideT: game.wideT,
          pierceT: game.pierceT,
          slowT: game.slowT,
        };
      },
      // 자동 조작: 패들이 공을 따라다녀요. missRate(0~1)는 일부러 놓치는 비율
      auto(on = true, missRate = 0) {
        game.autoPilot = on;
        game.missRate = missRate;
      },
      // 한 칸씩 돌리기: n번 update 하고 마지막에 한 번 그려요
      run(n = 60, dt = 1 / 60) {
        for (let i = 0; i < n; i++) {
          game.update(dt);
          frame(dt);
        }
        ctx.renderer.render(world.scene, world.camera);
      },
      skipStage: () => game.debugClearBricks(),
      goto: (n) => game.debugGoto(n),
      give: (type) => game.debugGive(type),
      launch() {
        game.onKey('Space');
      },
    },
    resize: (w, h) => world.resize(w, h),
    // 메뉴/설명 화면 뒤에서 공이 혼자 튕기며 노는 모습
    idle(dt) {
      game.idle(dt);
      frame(dt);
    },
    start() {
      game.start();
    },
    update(dt) {
      game.update(dt);
      frame(dt);
    },
    onKey(code) {
      game.onKey(code);
    },
    render: () => world.render(),
    leave() {
      game.leave();
    },
  };
}
