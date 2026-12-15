// 500m마다 순환하는 세 구간의 색과 분위기: 도시 → 숲 → 네온 터널
import { CFG } from './config.js';

export const ZONES = [
  {
    name: '도시 구간',
    banner: '#ff7ad9',
    fog: 0xa23f86, near: 40, far: 185,
    top: 0x14083a, mid: 0x6b2a94,
    hemiSky: 0xffb4d6, hemiGround: 0x3a1a66, hemiI: 1.7,
    dir: 0xffd2b8, dirI: 2.3,
    ground: 0x1c0d3a, grid: 0xff4fc3, gridA: 0.5,
    edge: 0xff4fc3, edge2: 0x62e6ff,
    amb: 0xffb36b, dust: 0xb85a98,
    sun: 1, moon: 0, skyline: 1, mount: 0, stars: 0.6,
  },
  {
    name: '숲 구간',
    banner: '#7dff9a',
    fog: 0x1f8a66, near: 30, far: 165,
    top: 0x041b2a, mid: 0x0f5a52,
    hemiSky: 0xc0ffd8, hemiGround: 0x16402e, hemiI: 1.8,
    dir: 0xe6ffd0, dirI: 2.1,
    ground: 0x0e3a2a, grid: 0x3fe08a, gridA: 0.28,
    edge: 0x7dff9a, edge2: 0xffe36a,
    amb: 0xc8ff7a, dust: 0x6fbf88,
    sun: 0, moon: 1, skyline: 0, mount: 1, stars: 0.8,
  },
  {
    name: '네온 터널 구간',
    banner: '#62e6ff',
    fog: 0x0a0c2e, near: 20, far: 140,
    top: 0x02030f, mid: 0x0b0b3a,
    hemiSky: 0x70e0ff, hemiGround: 0x3a1a6a, hemiI: 1.4,
    dir: 0xff80e0, dirI: 1.9,
    ground: 0x05061a, grid: 0x2ff3ff, gridA: 0.7,
    edge: 0x2ff3ff, edge2: 0xff3df0,
    amb: 0x62e6ff, dust: 0x4fb8c8,
    sun: 0, moon: 0, skyline: 0, mount: 0, stars: 1,
  },
];

export const zoneAt = (d) => Math.floor(Math.max(0, d) / CFG.zoneDist) % ZONES.length;
