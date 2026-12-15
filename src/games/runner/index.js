// 2번 게임: 3D 달리기 (NEON RUNNER)
import { createWorld } from './world.js';
import { createAssets } from './models.js';
import { createCharacter } from './character.js';
import { Game } from './game.js';
import { Effects } from '../../core/effects.js';

export const info = {
  id: 'runner',
  name: 'NEON RUNNER',
  genre: '달리기',
  color: '#ff7ad9',
  tagline: '네온 불빛 도로를 달리며 장애물을 피하고 코인을 모아요',
  music: 'runner',
  hud: { mid: 'DISTANCE', lives: 'heart' },
  controls: [
    { what: '차선 바꾸기', how: '왼쪽 · 오른쪽 길로 옮겨요', keys: ['←', '→', '|', 'A', 'D'] },
    { what: '점프', how: '낮은 장벽을 넘어요', keys: ['↑', '|', 'W', '|', 'Space'] },
    { what: '슬라이딩', how: '높은 게이트 밑을 지나가요', keys: ['↓', '|', 'S'] },
    { what: '일시정지 / 소리', how: 'P 멈춤 · M 소리 켜고 끄기', keys: ['P', '|', 'M'] },
  ],
  rules: [
    '목숨은 3개예요. 장애물에 부딪히면 하나씩 줄어요.',
    '1m마다 1점, 코인은 10점이에요. 달릴수록 점점 빨라지고 500m마다 풍경이 바뀌어요.',
    '지나갈 길은 늘 하나 이상 있어요. 공중에서 아래 키를 누르면 쭉 내려와요.',
  ],
  legend: [
    { color: '#ffa13a', name: '낮은 장벽', desc: '점프로 넘어가요' },
    { color: '#ff4fc3', name: '높은 게이트', desc: '아래로 슬라이딩해서 지나가요' },
    { color: '#ff3355', name: '키 큰 벽', desc: '넘을 수 없어요 · 차선을 바꿔요' },
    { color: '#62e6ff', name: '드론', desc: '차선을 가로질러 움직여요 · 타이밍을 맞춰요' },
    { color: '#ffd84d', name: '코인', points: '10점', desc: '장벽 위에 곡선으로 놓인 코인은 점프하며 먹어요' },
    { color: '#ff4d6d', name: '자석 (M)', desc: '8초 동안 코인이 끌려와요' },
    { color: '#4df0ff', name: '방어막 (S)', desc: '다음 한 번의 부딪힘을 막아 줘요' },
    { color: '#ffd84d', name: '점수 2배 (2)', desc: '10초 동안 코인 점수가 두 배예요' },
  ],
};

export function create(ctx) {
  const world = createWorld(ctx.renderer);
  const fx = new Effects(world.scene, world.camera, ctx.popLayer);
  const assets = createAssets();
  const character = createCharacter();
  const game = new Game({
    world,
    fx,
    ui: ctx.ui,
    audio: ctx.audio,
    assets,
    character,
    onFinish: (r) =>
      ctx.finish({
        score: r.score,
        sub: r.dist + 'm',
        stats: [
          { label: '거리', value: r.dist + 'm' },
          { label: '코인', value: r.coins },
        ],
      }),
  });

  return {
    id: info.id,
    info,
    debug: { game, world, fx, assets }, // 점검용(브라우저 콘솔에서 __arcade.game.debug 로 접근)
    resize: (w, h) => world.resize(w, h),
    idle: (dt) => game.idle(dt), // 메뉴/설명 화면 뒤에서 제자리 달리기
    start: () => game.start(),
    update: (dt) => game.update(dt),
    onKey: (code) => game.onKey(code),
    render: () => world.render(),
    leave: () => game.reset(),
  };
}
