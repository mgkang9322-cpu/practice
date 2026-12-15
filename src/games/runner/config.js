// NEON RUNNER에서 쓰는 숫자들. 밸런스를 바꾸고 싶으면 여기부터 고치세요.
export const CFG = {
  lives: 3,
  laneW: 3.0, // 차선 하나의 폭 (차선 가운데 x = -3, 0, 3)
  v0: 16, // 처음 달리는 속도(단위/초)
  vMax: 40, // 가장 빠른 속도
  vRamp: 1500, // 이 거리(m)쯤에서 속도 증가폭의 63%에 도달
  levelDist: 300, // 몇 m마다 레벨이 오르는지
  zoneDist: 500, // 구간(도시/숲/터널)이 바뀌는 거리
  invuln: 1.8, // 부딪힌 뒤 무적 시간(초)
  jumpV: 12.6, // 점프 처음 속도
  gravity: 36,
  fallV: 26, // 공중에서 ↓를 눌렀을 때 내리꽂는 속도
  slideTime: 0.72,
  ahead: 150, // 이만큼 앞에서 물체가 나타나요(안개 속)
  behind: 14, // 이만큼 지나가면 치워요
  magnetTime: 8,
  doubleTime: 10,
};

// 거리(m)에 따른 달리기 속도: 처음 16 → 최대 40 으로 점점 빨라져요
export const speedAt = (d) => CFG.v0 + (CFG.vMax - CFG.v0) * (1 - Math.exp(-d / CFG.vRamp));
export const levelAt = (d) => 1 + Math.floor(d / CFG.levelDist);
export const laneX = (lane) => (lane - 1) * CFG.laneW;
