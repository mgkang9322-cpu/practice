// 벽돌깨기(NEON BREAKER) 설정값: 판 크기, 속도, 벽돌 색, 아이템 종류, 스테이지 배치.
// 3D 좌표는 판 위에서 볼 때 x = 좌우, z = 앞뒤(뒤쪽 벽이 -z, 패들이 +z 쪽), y = 위쪽이에요.

export const FIELD = {
  xMin: -11,
  xMax: 11,
  zMin: -22, // 뒤쪽 벽 안쪽
  zMax: 4.2, // 판 바닥이 끝나는 앞쪽
  cols: 11,
  cw: 2, // 벽돌 한 칸 가로
  cd: 1.1, // 벽돌 한 칸 세로(앞뒤)
  row0z: -18.6, // 맨 뒤 줄 벽돌 중심의 z
  maxRows: 11,
};

export const BRICK = { w: 1.84, h: 0.8, d: 0.94 }; // 눈에 보이는(그리고 부딪히는) 벽돌 크기
export const PADDLE = { z: 1.2, depth: 0.9, baseW: 4.2, wideW: 6.6, maxSpeed: 28 };
export const BALL = { r: 0.4, y: 0.46, minVzRatio: 0.3 };
export const LOSE_Z = 3.5; // 공 중심이 이 선을 넘으면 놓친 거예요
export const BASE_SPEED = [16, 17, 18, 19, 20]; // 스테이지별 공 속도(1초에 가는 거리)
export const SPEED_BONUS_MAX = 0.2; // 벽돌을 깰수록 최대 20%까지 빨라져요
export const MAX_BALLS = 36;
export const MAX_LIVES = 5;

// 일반 벽돌 줄 색 ('1'~'6')
export const ROW_COLORS = {
  1: 0xff6fb5, // 분홍
  2: 0xff9f43, // 주황
  3: 0xffe14d, // 노랑
  4: 0x4dff9a, // 초록
  5: 0x4dd8ff, // 하늘
  6: 0xa77bff, // 보라
};

// 튼튼한 벽돌: 남은 체력에 따라 색이 달라져요
export const TOUGH_HP = {
  3: { body: 0x3f6fb5, glow: 0x4aa3ff }, // 파란 금속색
  2: { body: 0xb08a3c, glow: 0xffb23d }, // 호박색
  1: { body: 0xb0483a, glow: 0xff5238 }, // 붉게 달아오름
};
export const BOOM_COLOR = 0xff3322;
export const STEEL_COLOR = 0x9aa4b5;

// 배치 글자: . 빈칸 / 1~6 일반(줄 색) / T 튼튼(3번) / t 튼튼(2번) / E 폭발 / I 아이템(?) / # 강철
export const STAGES = [
  // 1단계: 기본 줄
  [
    '11111111111',
    '22222I22222',
    '33333333333',
    '4I4444444I4',
    '55555555555',
  ],
  // 2단계: 다이아몬드
  [
    '.....1.....',
    '....222....',
    '...33I33...',
    '..4444444..',
    '.555555555.',
    '66666I66666',
    '.555555555.',
    '..4444444..',
    '...33I33...',
    '....222....',
    '.....1.....',
  ],
  // 3단계: 강철 기둥 + 튼튼한 벽돌
  [
    'ttttttttttt',
    '11#22#33#44',
    '55#TT#TT#55',
    '66#I6#6I#66',
    '55#TT#TT#55',
    '11#I2#3I#44',
    't.#..#..#.t',
    '..#..#..#..',
  ],
  // 4단계: 하트 + 폭발 벽돌
  [
    '.111...111.',
    '11E11.11E11',
    '12222I22221',
    '12222E22221',
    '.12I222I21.',
    '..122E221..',
    '...12E21...',
    '....111....',
    '.....1.....',
  ],
  // 5단계: 빽빽한 최종 단계
  [
    '#TtTtTtTtT#',
    '12E34I43E21',
    '5T6T5T5T6T5',
    'E1234I4321E',
    '6#5T4I4T5#6',
    'T5E4T3T4E5T',
    '26I6T6T6I62',
    '1E2E3E3E2E1',
    '#4#5#6#5#4#',
    't1t2t3t4t5t',
  ],
];

// 잘못된 배치 글자를 미리 잡아내요(개발 중 실수 방지)
for (const rows of STAGES) {
  if (rows.length > FIELD.maxRows) throw new Error('breakout: 줄이 너무 많아요');
  for (const row of rows) if (row.length !== FIELD.cols) throw new Error('breakout: 한 줄은 11칸이어야 해요: ' + row);
}

export const ITEMS = {
  M: { letter: 'M', color: '#ff6ad5', name: '멀티볼', weight: 30 },
  W: { letter: 'W', color: '#62e6ff', name: '패들 확대', weight: 26, dur: 15 },
  P: { letter: 'P', color: '#ffb347', name: '관통 공', weight: 18, dur: 10 },
  S: { letter: 'S', color: '#8ab4ff', name: '느린 공', weight: 18, dur: 10 },
  L: { letter: '♥', color: '#ff5d73', name: '생명 +1', weight: 5 },
};
