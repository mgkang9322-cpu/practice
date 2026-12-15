// 게임 전체에서 쓰는 숫자들. 밸런스를 바꾸고 싶으면 여기부터 고치세요.
export const CFG = {
  // 비행기가 움직일 수 있는 범위 (x: 좌우, z: 앞뒤. z가 작을수록 화면 위쪽)
  bounds: { xMin: -10, xMax: 10, zMin: -4, zMax: 8.5 },
  playerStart: { x: 0, z: 7.5 },
  playerY: 1,

  spawnZ: -58, // 적이 나타나는 먼 곳
  removeZ: 24, // 이 선을 넘어가면 적/총알을 치워요
  lives: 3,
  invulnTime: 2.2, // 맞은 뒤 무적 시간(초)

  fireInterval: 0.14, // 총알 발사 간격(초)
  bulletSpeed: 58,
  bulletMinZ: -64,

  scrollSpeed: 18, // 배경이 흘러오는 속도
  levelTime: 20, // 몇 초마다 레벨이 오르는지
};
