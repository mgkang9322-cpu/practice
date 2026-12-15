// 1번 게임: 비행기 슈팅 (SKY FIGHTER)
import { CFG } from './config.js';
import { createWorld } from './world.js';
import { Game } from './game.js';
import { Effects } from '../../core/effects.js';

export const info = {
  id: 'shooter',
  name: 'SKY FIGHTER',
  genre: '슈팅',
  color: '#62e6ff',
  tagline: '하늘을 날며 적을 물리치세요',
  music: 'shooter',
  hud: { mid: 'LEVEL', lives: 'jet' },
  controls: [
    { what: '이동', how: '비행기를 움직여요', keys: ['←', '↑', '↓', '→', '|', 'W', 'A', 'S', 'D'] },
    { what: '발사', how: '누르고 있으면 계속 나가요', keys: ['Space'] },
    { what: '폭탄', how: '화면의 적 총알을 지우고 적에게 큰 피해를 줘요', keys: ['B'] },
    { what: '일시정지', how: '다시 누르면 계속해요', keys: ['P', '|', 'Esc'] },
    { what: '소리 켜기/끄기', how: '배경음과 효과음', keys: ['M'] },
  ],
  rules: [
    '목숨은 3개예요. 적이나 적의 총알에 닿으면 하나씩 줄어요. (방어막이 있으면 대신 막아 줘요)',
    '3레벨마다 보스가 나타나요. 체력이 줄면 공격이 거세지니 조심하세요. 쓰러뜨리면 큰 점수와 아이템 선물이 있어요.',
    '적을 연달아 쓰러뜨리면 콤보가 쌓여서 점수가 최대 5배까지 올라요. 맞으면 콤보가 끊겨요.',
    '레벨이 오를수록 적이 많아지고 빨라지고, 배경 분위기도 바뀌어요.',
  ],
  legend: [
    { color: '#ff4d5e', name: '정찰기', points: '100점', desc: '곧게 날아와요' },
    { color: '#c27bff', name: '지그재그기', points: '200점', desc: '좌우로 흔들리며 와요 · 2번 맞혀야 해요' },
    { color: '#3df08f', name: '회전기', points: '300점', desc: '제자리에서 원을 돌며 쏴요 · 4번 맞혀야 해요' },
    { color: '#ffb347', name: 'P 파워', desc: '총알이 늘어나요 (최대 3단계)' },
    { color: '#ff6a6a', name: 'M 미사일', desc: '12초 동안 적을 쫓아가는 미사일이 같이 나가요' },
    { color: '#62e6ff', name: 'S 방어막', desc: '한 번 맞는 것을 막아 줘요' },
    { color: '#ffe14a', name: 'B 폭탄', desc: '모아 두었다가 B 키로 써요 (최대 3개)' },
    { color: '#ff7ad9', name: '♥ 목숨', desc: '목숨이 하나 늘어요 (최대 5개)' },
  ],
};

export function create(ctx) {
  const world = createWorld(ctx.renderer);
  const fx = new Effects(world.scene, world.camera, ctx.popLayer);
  const game = new Game({
    scene: world.scene,
    fx,
    ui: ctx.ui,
    audio: ctx.audio,
    input: ctx.input,
    onTheme: (i) => world.setTheme(i),
    onGameOver: (r) =>
      ctx.finish({
        score: r.score,
        sub: 'LV ' + r.level,
        stats: [
          { label: 'LEVEL', value: r.level },
          { label: '격추', value: r.kills },
          { label: '보스', value: r.bosses },
        ],
      }),
  });

  return {
    id: info.id,
    info,
    debug: { game, fx, world }, // 점검용(브라우저 콘솔에서 __arcade.game.debug 로 접근)
    resize: (w, h) => world.resize(w, h),
    // 메뉴/설명 화면 뒤에서 천천히 움직이는 모습
    idle(dt) {
      world.update(dt, CFG.scrollSpeed * 0.5);
      game.updateTitle(dt);
      fx.update(dt);
      world.updateCamera(dt, game.p.x, fx.getShake());
    },
    start() {
      game.start();
    },
    onKey(code) {
      if (code === 'KeyB') game.bomb();
    },
    update(dt) {
      const boost = game.p.intro > 0 ? 1.7 : 1; // 시작할 때 속도감 UP
      const slow = game.over ? 0.6 : 1;
      world.update(dt, CFG.scrollSpeed * (1 + 0.03 * (game.level - 1)) * boost * slow);
      game.update(dt);
      fx.update(dt);
      world.updateCamera(dt, game.p.x, fx.getShake());
    },
    render: () => world.render(),
    leave() {
      game.reset();
    },
  };
}
