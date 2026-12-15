// 여러 게임이 같이 쓰는 작은 도구들.
import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rnd = (a, b) => a + Math.random() * (b - a);
export const lerp = (a, b, t) => a + (b - a) * t;
// 부드럽게 따라가기: cur가 target 쪽으로 rate 속도로 다가가요 (프레임 속도와 상관없이 같은 느낌)
export const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

// 아이템 아이콘: 동그란 판 위에 글자 하나(예: 'P', 'S', '♥')를 그린 그림
const letterCache = {};
export function letterTexture(letter, color = '#ffffff') {
  const key = letter + color;
  if (letterCache[key]) return letterCache[key];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,12,36,0.82)';
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 9;
  g.strokeStyle = color;
  g.stroke();
  g.fillStyle = color;
  g.font = '800 70px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(letter, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  letterCache[key] = t;
  return t;
}

// 항상 카메라를 바라보는 아이템 아이콘(스프라이트). size는 월드 단위 크기.
export function letterSprite(letter, color = '#ffffff', size = 1.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTexture(letter, color), transparent: true, fog: false, depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
}
