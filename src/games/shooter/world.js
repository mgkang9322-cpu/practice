// 화면(3D 무대): 카메라, 조명, 흘러가는 바닥/구름, 속도감을 주는 빛줄기. 단계마다 분위기(테마)가 바뀌어요.
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);
const GROUND_Y = -9;
const TILE = 40; // 바닥 그림 한 장이 차지하는 가로세로 길이(월드 단위)
const CAM = { x: 0, y: 13, z: 16.5 };
const LOOK = new THREE.Vector3(0, 0, -6);
const S = 512; // 바닥 그림 크기(픽셀)

// 단계별 분위기. 순서대로 돌아가요.
export const THEMES = [
  { name: '노을 바다', fog: 0x2b2a5e, sky: ['#050820', '#1a1f4d', '#2b2a5e'], hemi: [0xbfd9ff, 0x1a2a4a], sun: 0xfff0dd, streak: 0x9fc8ff, cloud: [0xe6edff, 0x20284a, 0.62] },
  { name: '밤의 도시', fog: 0x0a0e2a, sky: ['#02030c', '#080c26', '#0a0e2a'], hemi: [0x8fa4ff, 0x0a1030], sun: 0xaabbff, streak: 0xffe9a8, cloud: [0x7a88c8, 0x0a0f30, 0.45] },
  { name: '불타는 화산', fog: 0x3a1410, sky: ['#1a0606', '#4a1a10', '#3a1410'], hemi: [0xffb08a, 0x2a0a05], sun: 0xff9a60, streak: 0xffa060, cloud: [0x4a3a38, 0x501a08, 0.7] },
  { name: '우주 성운', fog: 0x0b0620, sky: ['#020010', '#12063a', '#0b0620'], hemi: [0xb8a0ff, 0x100830], sun: 0xd0c0ff, streak: 0xffffff, cloud: [0xb08aff, 0x301070, 0.4] },
];

function skyTexture([top, mid, bot]) {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top);
  gr.addColorStop(0.55, mid);
  gr.addColorStop(1, bot);
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 사방이 이어지는(타일) 그림을 그리는 도구들
function painter() {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const wrap = (x, y, fn) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(x + ox, y + oy);
  };
  const soft = (x, y, r, c0, c1) =>
    wrap(x, y, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, c0);
      gr.addColorStop(1, c1);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    });
  const disc = (x, y, r, color) =>
    wrap(x, y, (px, py) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    });
  return { c, g, wrap, soft, disc };
}

// ① 노을 바다: 바다 + 섬 + 구름
function oceanGround() {
  const { c, g, soft, disc } = painter();
  g.fillStyle = '#17456b';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) soft(rnd(0, S), rnd(0, S), rnd(30, 90), 'rgba(80,165,215,0.16)', 'rgba(80,165,215,0)');
  for (let k = 0; k < 4; k++) {
    const cx = rnd(0, S);
    const cy = rnd(0, S);
    const blobs = [];
    for (let j = 0; j < 7; j++) {
      const a = rnd(0, Math.PI * 2);
      const d = rnd(0, 40);
      blobs.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, rnd(14, 30)]);
    }
    blobs.forEach(([x, y, r]) => disc(x, y, r + 16, 'rgba(110,215,220,0.30)'));
    blobs.forEach(([x, y, r]) => disc(x, y, r + 4, '#d8c58f'));
    blobs.forEach(([x, y, r]) => disc(x, y, r, '#3f8a4f'));
    for (let j = 0; j < 9; j++) {
      const [x, y, r] = blobs[j % blobs.length];
      disc(x + rnd(-r, r) * 0.6, y + rnd(-r, r) * 0.6, rnd(3, 6), '#2c6a3c');
    }
  }
  for (let i = 0; i < 12; i++) soft(rnd(0, S), rnd(0, S), rnd(50, 110), 'rgba(255,255,255,0.30)', 'rgba(255,255,255,0)');
  return c;
}

// ② 밤의 도시: 어두운 땅 위에 불빛이 가득한 도시
function cityGround() {
  const { c, g, soft, disc } = painter();
  g.fillStyle = '#0a1030';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) soft(rnd(0, S), rnd(0, S), rnd(40, 90), 'rgba(40,60,130,0.2)', 'rgba(40,60,130,0)');
  // 도로
  g.strokeStyle = 'rgba(255,200,120,0.14)';
  g.lineWidth = 2;
  for (let p = 0; p <= S; p += 64) {
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
  }
  g.strokeStyle = 'rgba(255,170,80,0.34)';
  g.lineWidth = 5;
  for (const p of [128, 320]) {
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p + 64); g.lineTo(S, p + 64); g.stroke();
  }
  // 건물 불빛
  const cols = ['#ffd27a', '#ffb347', '#fff2c0', '#9fd0ff'];
  for (let cx = 0; cx < 8; cx++)
    for (let cy = 0; cy < 8; cy++) {
      if (Math.random() < 0.25) continue;
      const n = Math.floor(rnd(6, 16));
      for (let i = 0; i < n; i++) disc(cx * 64 + rnd(6, 58), cy * 64 + rnd(6, 58), rnd(0.8, 1.8), cols[Math.floor(Math.random() * cols.length)]);
    }
  for (let i = 0; i < 26; i++) soft(rnd(0, S), rnd(0, S), 7, 'rgba(255,200,120,0.35)', 'rgba(255,200,120,0)');
  return c;
}

// ③ 불타는 화산: 검은 바위 땅 사이로 용암이 흘러요
function lavaGround() {
  const { c, g, wrap, soft } = painter();
  g.fillStyle = '#1a0a0c';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 50; i++) soft(rnd(0, S), rnd(0, S), rnd(30, 80), 'rgba(90,40,25,0.3)', 'rgba(90,40,25,0)');
  for (let k = 0; k < 14; k++) {
    let x = rnd(0, S);
    let y = rnd(0, S);
    let a = rnd(0, Math.PI * 2);
    const pts = [[x, y]];
    for (let j = 0; j < 30; j++) {
      a += rnd(-0.6, 0.6);
      x += Math.cos(a) * 14;
      y += Math.sin(a) * 14;
      pts.push([x, y]);
    }
    const w = rnd(4, 8);
    wrap(0, 0, (ox, oy) => {
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
      g.shadowBlur = 14;
      g.shadowColor = '#ff5a00';
      g.strokeStyle = '#ff7a1a';
      g.lineWidth = w;
      g.lineJoin = g.lineCap = 'round';
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = '#ffd27a';
      g.lineWidth = 2;
      g.stroke();
    });
  }
  for (let i = 0; i < 8; i++) soft(rnd(0, S), rnd(0, S), rnd(20, 40), 'rgba(255,190,80,0.9)', 'rgba(255,90,0,0)');
  return c;
}

// ④ 우주 성운: 보랏빛 구름과 별
function nebulaGround() {
  const { c, g, soft, disc } = painter();
  g.fillStyle = '#070320';
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  const cols = ['rgba(120,60,220,', 'rgba(60,90,230,', 'rgba(210,60,190,', 'rgba(40,190,200,'];
  for (let i = 0; i < 34; i++) {
    const col = cols[Math.floor(Math.random() * cols.length)];
    soft(rnd(0, S), rnd(0, S), rnd(60, 140), col + rnd(0.12, 0.26) + ')', col + '0)');
  }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 280; i++) disc(rnd(0, S), rnd(0, S), rnd(0.5, 1.6), `rgba(255,255,255,${rnd(0.4, 1)})`);
  return c;
}

const GROUND_MAKERS = [oceanGround, cityGround, lavaGround, nebulaGround];

export function createWorld(renderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(THEMES[0].fog, 40, 115);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 300);
  camera.position.set(CAM.x, CAM.y, CAM.z);
  camera.lookAt(LOOK);

  // 조명
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x1a2a4a, 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0dd, 2.6);
  sun.position.set(-8, 20, 10);
  scene.add(sun);

  // 바닥 (테마마다 그림이 달라요. 처음 쓸 때 만들어요)
  const groundTex = [];
  const skyTex = [];
  function groundFor(i) {
    if (!groundTex[i]) {
      const t = new THREE.CanvasTexture(GROUND_MAKERS[i]());
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(8, 8);
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      groundTex[i] = t;
    }
    return groundTex[i];
  }
  const groundMat = new THREE.MeshBasicMaterial({ map: groundFor(0) });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, GROUND_Y, -90);
  scene.add(ground);

  // 구름 (비행기 아래쪽에서 뒤로 흘러가요. renderOrder를 낮춰서 가장 먼저 그려요. 그래야 총알/적이 가려지지 않아요.)
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xe6edff, emissive: 0x20284a, transparent: true, opacity: 0.62, depthWrite: false });
  const puff = new THREE.SphereGeometry(1, 10, 8);
  const clouds = [];
  for (let i = 0; i < 20; i++) {
    const grp = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 3);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const s = rnd(1.4, 3);
      m.scale.set(s * 1.4, s * 0.5, s);
      m.position.set((j - n / 2) * 2.2 + rnd(-0.5, 0.5), rnd(0, 0.5), rnd(-1, 1));
      m.renderOrder = -10;
      grp.add(m);
    }
    grp.position.set(rnd(-45, 45), rnd(-6.5, -4), rnd(-130, 14));
    scene.add(grp);
    clouds.push(grp);
  }

  // 속도감을 주는 가느다란 빛줄기
  const STREAKS = 80;
  const streakMat = new THREE.MeshBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const streakMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), streakMat, STREAKS);
  streakMesh.frustumCulled = false;
  scene.add(streakMesh);
  const streaks = Array.from({ length: STREAKS }, () => ({ x: rnd(-32, 32), y: rnd(-2, 3), z: rnd(-110, 25), len: rnd(3, 9), k: rnd(1.8, 3.4) }));
  const dummy = new THREE.Object3D();

  // ---- 분위기 바꾸기 (단계가 바뀔 때) ----
  let scroll = 0;
  let themeIdx = -1;
  function setTheme(i) {
    if (i === themeIdx) return;
    themeIdx = i;
    const T = THEMES[i];
    scene.fog.color.setHex(T.fog);
    skyTex[i] ??= skyTexture(T.sky);
    scene.background = skyTex[i];
    const tex = groundFor(i);
    tex.offset.y = scroll;
    groundMat.map = tex;
    groundMat.needsUpdate = true;
    hemi.color.setHex(T.hemi[0]);
    hemi.groundColor.setHex(T.hemi[1]);
    sun.color.setHex(T.sun);
    streakMat.color.setHex(T.streak);
    cloudMat.color.setHex(T.cloud[0]);
    cloudMat.emissive.setHex(T.cloud[1]);
    cloudMat.opacity = T.cloud[2];
  }
  setTheme(0);

  function update(dt, speed) {
    scroll += (speed / TILE) * dt; // 바닥이 화면 아래쪽으로 흘러와요
    groundTex[themeIdx].offset.y = scroll;
    for (const c of clouds) {
      c.position.z += speed * dt;
      if (c.position.z > 16) {
        c.position.z -= 150;
        c.position.x = rnd(-45, 45);
      }
    }
    streaks.forEach((s, i) => {
      s.z += speed * s.k * dt;
      if (s.z - s.len / 2 > 25) {
        s.z = -110;
        s.x = rnd(-32, 32);
        s.y = rnd(-2, 3);
      }
      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.set(0.04, 0.04, s.len);
      dummy.updateMatrix();
      streakMesh.setMatrixAt(i, dummy.matrix);
    });
    streakMesh.instanceMatrix.needsUpdate = true;
  }

  // 카메라: 비행기를 살짝 따라가고, 방향을 틀 때 조금 기울고, 폭발하면 흔들려요.
  let camX = 0;
  let roll = 0;
  function updateCamera(dt, px, shake) {
    const k = 1 - Math.exp(-dt * 4);
    const targetX = px * 0.32;
    camX += (targetX - camX) * k;
    camera.position.set(camX + shake.x, CAM.y + shake.y, CAM.z + shake.z);
    camera.lookAt(px * 0.5, 0, LOOK.z);
    roll += ((targetX - camX) * 0.045 - roll) * k;
    camera.rotateZ(roll);
  }

  // 화면 크기가 달라져도 좌우 폭이 잘리지 않게 시야각을 조절해요.
  function resize(w = innerWidth, h = innerHeight) {
    camera.aspect = w / h;
    camera.fov = Math.max(50, (2 * Math.atan(0.7 / camera.aspect) * 180) / Math.PI);
    camera.updateProjectionMatrix();
  }
  resize();

  return { renderer, scene, camera, update, updateCamera, resize, setTheme, render: () => renderer.render(scene, camera) };
}
