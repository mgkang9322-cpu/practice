# 게임 만드는 약속

이 폴더(`src/games/<id>/`)에는 게임이 하나씩 들어 있고, 메뉴·소리·점수 저장·일시정지 같은 공통 기능은 `src/core/`와 `src/main.js`가 맡아요.
새 게임은 아래 약속만 지키면 메뉴에 바로 붙어요. (`src/entry.js`의 목록에 한 줄 추가)

## 1. 파일 모양

`src/games/<id>/index.js` 는 반드시 아래 두 가지를 내보내요. 다른 파일은 같은 폴더 안에 자유롭게 나눠도 돼요.

```js
export const info = { ... };
export function create(ctx) { ...; return game; }
```

### info (메뉴/설명 화면에 쓰여요)

| 이름 | 설명 |
|---|---|
| `id` | 영문 소문자 이름. 폴더 이름과 같게 (`'runner'`) |
| `name` | 화면에 보이는 제목 (`'NEON RUNNER'`) |
| `genre` | 메뉴 카드의 작은 꼬리표 (`'달리기'`) |
| `color` | 대표 색 (`'#ff7ad9'`) |
| `tagline` | 한 줄 소개 (메뉴 카드와 설명 화면에 나와요) |
| `music` | 배경음 이름: `'shooter'` \| `'runner'` \| `'breakout'` |
| `hud` | `{ mid: 'DISTANCE', lives: 'heart' }` 가운데 칸 이름, 목숨 아이콘(`'jet'` \| `'heart'` \| `'ball'`) |
| `controls` | 조작법 목록 `[{ what:'이동', how:'차선을 바꿔요', keys:['←','→','\|','A','D'] }]` — `keys` 의 `'\|'` 는 "또는" 글자 |
| `rules` | 규칙 문장 목록 (문장은 따뜻한 존댓말 `~해요` 체) |
| `legend` | (선택) 적/아이템 설명 `[{ color, name, points?, desc }]` |

### ctx (게임에게 주어지는 도구)

- `ctx.renderer` — 모두가 같이 쓰는 THREE.WebGLRenderer. 크기는 건드리지 말고 `render()`에서 `ctx.renderer.render(scene, camera)`만 불러요.
- `ctx.popLayer` — 점수 글자가 떠오르는 HTML 칸 (`new Effects(scene, camera, ctx.popLayer)`에 넘겨요)
- `ctx.input` — `axisX()`(-1~1), `axisZ()`(위쪽 키 = -1), `fire()`(Space 누르는 중), `isDown('KeyB')`
- `ctx.ui` — 화면 정보 (아래 표)
- `ctx.audio` — `sfx.<이름>()`, `setLevel(n)`, 그리고 직접 소리를 만드는 `tone()`, `noise()`, `now()`
- `ctx.finish({ score, win?, sub?, stats? })` — 게임이 끝났다고 알려요 (아래 4번)

### ctx.ui

| 함수 | 하는 일 |
|---|---|
| `setScore(n)` | 왼쪽 위 점수 |
| `setMid(label, value)` | 가운데 칸. 예: `setMid('DISTANCE', '350m')` |
| `setLives(n, icon)` | 오른쪽 위 목숨. 예: `setLives(3, 'heart')` |
| `setBuffs([{text, frac?, color?}])` | 왼쪽 아래 효과 표시줄. `frac`은 남은 시간 비율(0~1). 빈 배열이면 숨김 |
| `setBoss({name, frac}) / setBoss(null)` | 보스 체력바 |
| `banner(text, color?)` | 가운데에 커다랗게 떴다 사라지는 글자 |
| `hitFlash()` | 화면 가장자리가 붉게 번쩍 (맞았을 때) |
| `flash(color)` | 화면 전체가 한 번 번쩍 |

### 게임 객체 (`create`가 돌려주는 것)

```js
{
  id, info,
  resize(w, h),      // 화면 크기가 바뀔 때. 카메라 aspect 갱신
  idle(dt),          // 메뉴/설명 화면 뒤에서 매 프레임 — 장면이 살아 움직이게(시작 전 모습)
  start(),           // 새 판 시작: 지난 판의 물체를 전부 치우고 처음 상태로
  update(dt),        // 플레이 중 매 프레임 (dt: 초, 최대 1/30)
  onKey(code),       // (선택) 키가 새로 눌린 순간 (예: 'ArrowUp'). 플레이 중에만 불려요
  render(),          // ctx.renderer.render(scene, camera)
  leave(),           // (선택) 메뉴로 나갈 때
  debug,             // (선택) 점검용으로 내부 물체를 담아 둔 객체
}
```

- 게임오버/클리어 뒤에도 `update(dt)`는 계속 불려요(폭발 같은 마무리 연출용). `finish()`를 부른 뒤에는 조작을 무시하고, 새 판은 `start()`로 다시 와요.
- `finish()`는 한 판에 한 번만 불러요. 마지막 연출(폭발 등)을 보여 주고 싶으면 1~2초 뒤에 불러요.

## 2. 공통 도구 (고치지 말고 가져다 쓰기)

- `core/effects.js` — `new Effects(scene, camera, ctx.popLayer)`: `burst(pos,n,speed,hex,life)`, `explosion(pos,size,hex,debrisHex)`, `sparks(pos,hex)`, `scatterDebris(pos,n,hex,size)`, `ring(pos,size,hex)`, `fireball(pos,size,hex)`, `flash(pos,intensity)`, `addShake(v)`, `getShake()`(카메라에 더해 흔들기), `popup(pos,'+100','#ffe08a')`, `trail(x,y,z)`, 그리고 **매 프레임 `update(dt)`** 를 꼭 불러야 해요. `glowTex`(부드러운 빛 점 그림)도 내보내요.
- `core/util.js` — `clamp`, `rnd`, `lerp`, `damp`, 아이템 아이콘 `letterSprite('P', '#ffb347', 1.6)`
- 효과음(`ctx.audio.sfx`): `select confirm start levelUp powerup gameOver win playerHit explode(big) bomb shield shieldBreak whoosh itemDrop bossWarn shoot missile enemyShoot hit coin jump land slide lane brick(n) brickBreak steel bounce wall launch loseBall`
  - 없는 소리가 필요하면 `ctx.audio.tone({type,f0,f1,dur,gain})` / `noise({...})` 로 게임 폴더 안에서 직접 만들어요.
  - 곡이 점점 빨라지게 하려면 `ctx.audio.setLevel(레벨)` (1부터).

## 3. 만드는 규칙

- 3D는 Three.js(`import * as THREE from 'three'`, r0.187). **그림/소리/글꼴 파일 없이** 기본 도형, 캔버스로 그린 그림, 코드로 만든 소리만 써요. 인터넷에서 가져오는 것도 없어요.
- 화면에 보이는 글은 모두 한국어, 따뜻한 존댓말(`~해요`).
- 60프레임을 지키도록 물체는 미리 만들어 두고 돌려쓰고(풀링), 없앨 때는 직접 만든 재질(material)을 `dispose()` 해요.
- 게임 폴더 밖(`core/`, `main.js`, `index.html`, 다른 게임)은 고치지 않아요. 바꿔야 할 게 있으면 최종 보고에 적어요.
- 시간은 항상 `dt`로 계산해요(프레임이 느려져도 같은 속도).

## 4. 끝났다고 알리기

```js
ctx.finish({
  score: 1234,
  win: false,                                   // 끝까지 깼으면 true ("ALL CLEAR!")
  sub: '350m',                                  // 점수판 한 줄에 붙는 짧은 글
  stats: [{ label: '거리', value: '350m' }, { label: '코인', value: 12 }],  // 게임오버 창의 작은 숫자들
});
```

점수 저장(게임별 상위 5개)과 게임오버 창은 `main.js`가 알아서 해요.

## 5. 만들면서 시험하기

- 다른 게임과 섞이지 않게 **내 게임만** 따로 빌드해요: `npm run build:runner` / `npm run build:breakout` / `npm run build:shooter` (결과: `out/<이름>.js`). `npm run build`(전체)는 마지막에 한 사람만 해요.
- 간이 서버가 `http://localhost:8123/` 에서 돌고 있어요(이미 켜져 있으니 다시 켜지 않아요). 내 게임만 보려면:
  - 설명 화면부터: `http://localhost:8123/?b=runner&game=runner`
  - 바로 시작: `http://localhost:8123/?b=runner&game=runner&go=1`
- 브라우저 창이 가려져 있으면 애니메이션(rAF)이 멈춰요. 그럴 땐 `javascript_tool`로 직접 한 칸씩 돌려요:
  `__arcade.game.update(1/60)` 를 여러 번 부르고 `__arcade.game.render()` 한 번 부른 뒤 스크린샷. `__arcade.game.debug` 로 내부 상태를 볼 수 있게 해 두면 편해요.
- 키 입력은 `window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowLeft'}))` 처럼 흉내 내요(keyup도 같이).
- 오래 돌려도 오류가 없는지(예: 5000번 update), 게임오버(`finish`)까지 가는지, 시작 → 끝 → 다시 시작이 되는지, 콘솔 오류가 없는지 꼭 확인해요.
