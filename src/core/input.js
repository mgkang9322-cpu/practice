// 키보드 입력. 눌린 키를 기억해 두고, 게임이 매 프레임 물어봐요.
const MOVE = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};
const BLOCK = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

const down = new Set();
let onPress = () => {};

addEventListener('keydown', (e) => {
  if (BLOCK.has(e.code)) e.preventDefault(); // 화살표/스페이스로 화면이 스크롤되는 것을 막아요
  if (e.repeat) return;
  down.add(e.code);
  onPress(e.code, e);
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());

const any = (codes) => codes.some((c) => down.has(c));

export const input = {
  // 키가 "새로 눌린 순간"마다 불리는 함수 하나를 등록해요(main.js가 써요). 게임은 onKey(code)로 받아요.
  setOnPress(fn) {
    onPress = fn;
  },
  clear() {
    down.clear();
  },
  isDown: (code) => down.has(code), // 예: input.isDown('KeyB')
  axisX: () => (any(MOVE.right) ? 1 : 0) - (any(MOVE.left) ? 1 : 0),
  // 위쪽 키 = 앞으로(화면 위) = z가 줄어드는 방향
  axisZ: () => (any(MOVE.down) ? 1 : 0) - (any(MOVE.up) ? 1 : 0),
  fire: () => down.has('Space'),
};
