// 3D 무대: 카메라, 조명, 네온 격자 바닥, 빛나는 벽(레일), 멀리 보이는 별과 도는 도형들.
import * as THREE from 'three';
import { glowTex } from '../../core/effects.js';
import { FIELD } from './config.js';

const BG = 0x050813;
const rnd = (a, b) => a + Math.random() * (b - a);
const CAM_POS = new THREE.Vector3(0, 24, 17);
const CAM_TARGET = new THREE.Vector3(0, 0, -6);

// 어두운 바닥 위에 은은한 네온 격자를 그린 그림 (4x4 칸 크기, 이어 붙여도 자연스러워요)
function gridTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#04100f';
  g.fillRect(0, 0, S, S);
  const line = (p, vertical, width, color) => {
    g.fillStyle = color;
    if (vertical) g.fillRect(p - width / 2, 0, width, S);
    else g.fillRect(0, p - width / 2, S, width);
  };
  for (const [p, glow, core, a] of [
    [0, 12, 3, 1],
    [S / 2, 8, 2, 0.55],
  ]) {
    for (const v of [true, false]) {
      line(p, v, glow, `rgba(60,255,190,${0.07 * a})`);
      line(p, v, core, `rgba(110,255,210,${0.42 * a})`);
      if (p === 0) line(S, v, glow, `rgba(60,255,190,${0.07 * a})`); // 이어 붙일 때 끊기지 않게
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 아래는 진하고 위로 갈수록 투명해지는 빛 그림 (빛나는 벽, 지평선 빛)
function fadeTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.4)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 55, 175);

  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.5, 500);
  camera.position.copy(CAM_POS);
  camera.lookAt(CAM_TARGET);

  // ---- 조명
  scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x16222a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(-8, 22, 12);
  scene.add(sun);
  const ballLight = new THREE.PointLight(0x9dffd0, 0, 20, 1.4); // 공을 따라다니며 주변 벽돌을 밝혀요
  scene.add(ballLight);

  // ---- 바닥
  const gt = gridTexture();
  gt.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const fieldW = FIELD.xMax - FIELD.xMin;
  const fieldD = FIELD.zMax - FIELD.zMin;
  const fieldCz = (FIELD.zMax + FIELD.zMin) / 2;
  gt.repeat.set(fieldW / 4, fieldD / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(fieldW, fieldD), new THREE.MeshBasicMaterial({ map: gt }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, fieldCz);
  scene.add(floor);

  // 판 아래 두께: 허공에 떠 있는 판처럼 보여요
  const railT = 0.6;
  const slabGeo = new THREE.BoxGeometry(fieldW + railT * 2 + 0.6, 1.4, fieldD + railT + 0.6);
  const slab = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({ color: 0x0a141c, emissive: 0x0b3a36, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.5 }));
  slab.position.set(0, -0.78, fieldCz - railT / 2);
  scene.add(slab);
  const slabEdge = new THREE.LineSegments(new THREE.EdgesGeometry(slabGeo), new THREE.LineBasicMaterial({ color: 0x3affc8, transparent: true, opacity: 0.8 }));
  slabEdge.position.copy(slab.position);
  scene.add(slabEdge);
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(fieldW * 3.2, fieldD * 2.3),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0x28d8b0, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(0, -4, fieldCz);
  scene.add(halo);

  // 아주 아래쪽에 깔린 희미한 격자 (카메라가 움직일 때 깊이감을 줘요)
  const gt2 = gt.clone();
  gt2.needsUpdate = true;
  gt2.repeat.set(60, 60);
  gt2.anisotropy = gt.anisotropy;
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshBasicMaterial({ map: gt2, color: 0x2c5c76 }));
  deep.rotation.x = -Math.PI / 2;
  deep.position.set(0, -75, -60);
  scene.add(deep);

  // ---- 빛나는 벽(레일)
  const fadeTex = fadeTexture();
  const walls = []; // 부딪히면 번쩍이는 벽 빛
  function addRail(color, cx, cz, w, d, wallRotY, wallW, wallX, wallZ, key) {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x0c1722, emissive: color, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.35 });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, d), railMat);
    rail.position.set(cx, 0.35, cz);
    scene.add(rail);
    const tube = new THREE.Mesh(
      new THREE.BoxGeometry(w > d ? w : 0.16, 0.06, w > d ? 0.16 : d),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55) })
    );
    tube.position.set(cx, 0.73, cz);
    scene.add(tube);
    const wallMat = new THREE.MeshBasicMaterial({ map: fadeTex, color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(wallW, 3.2), wallMat);
    wall.rotation.y = wallRotY;
    wall.position.set(wallX, 0.75 + 1.6, wallZ);
    scene.add(wall);
    walls.push({ key, mat: wallMat, flash: 0, base: 0.3 });
  }
  const len = fieldD + railT;
  addRail(0x4de1ff, FIELD.xMin - railT / 2, fieldCz - railT / 2, railT, len, Math.PI / 2, fieldD, FIELD.xMin, fieldCz, 'L');
  addRail(0xff6fd8, FIELD.xMax + railT / 2, fieldCz - railT / 2, railT, len, Math.PI / 2, fieldD, FIELD.xMax, fieldCz, 'R');
  addRail(0x7dffb2, 0, FIELD.zMin - railT / 2, fieldW + railT * 2, railT, 0, fieldW, 0, FIELD.zMin, 'B');

  // ---- 멀리(판 아래쪽 허공): 별, 천천히 도는 와이어프레임 도형
  const STARS = 700;
  const sp = new Float32Array(STARS * 3);
  const sc = new Float32Array(STARS * 3);
  const tint = [new THREE.Color(0xffffff), new THREE.Color(0xaad8ff), new THREE.Color(0xffc2f0), new THREE.Color(0xc8ffe0)];
  for (let i = 0; i < STARS; i++) {
    sp[i * 3] = rnd(-170, 170);
    sp[i * 3 + 1] = rnd(-130, -6);
    sp[i * 3 + 2] = rnd(-190, 60);
    const c = tint[i % tint.length];
    const k = rnd(0.35, 1);
    sc[i * 3] = c.r * k;
    sc[i * 3 + 1] = c.g * k;
    sc[i * 3 + 2] = c.b * k;
  }
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sgeo.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(
    sgeo,
    new THREE.PointsMaterial({ size: 1.8, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false })
  );
  stars.frustumCulled = false;
  scene.add(stars);

  const polys = [];
  const shapes = [
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.OctahedronGeometry(1, 0),
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.TetrahedronGeometry(1.2, 0),
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.BoxGeometry(1.4, 1.4, 1.4),
  ];
  const edgeGeos = shapes.map((g) => new THREE.EdgesGeometry(g, 15));
  const places = [
    // x, y, z, 크기, 색
    [-30, -16, -16, 5.5, 0x4de1ff],
    [32, -20, -30, 7, 0xff6fd8],
    [-14, -34, -60, 12, 0x7dffb2],
    [-56, -26, -44, 9, 0xa77bff],
    [54, -28, -6, 8, 0xffb347],
    [-26, -12, 8, 3.2, 0xff6fd8],
    [27, -11, 10, 3.6, 0x4de1ff],
    [16, -38, -76, 11, 0xa77bff],
    [-60, -44, -100, 16, 0xffe14d],
    [42, -50, -64, 14, 0x4de1ff],
    [2, -60, -120, 22, 0xff6fd8],
  ];
  places.forEach(([x, y, z, s, color], i) => {
    const m = new THREE.LineSegments(edgeGeos[i % edgeGeos.length], new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    m.position.set(x, y, z);
    m.scale.setScalar(s);
    m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    scene.add(m);
    polys.push({ m, base: y, ph: rnd(0, 6), ax: rnd(-0.35, 0.35), ay: rnd(0.1, 0.4), az: rnd(-0.3, 0.3) });
  });

  // ---- 카메라 (화면 크기에 맞춰 판 전체가 보이게 거리를 잡아요)
  const fitPos = CAM_POS.clone();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  function fit() {
    const base = CAM_POS.clone().sub(CAM_TARGET);
    for (let s = 0.3; s < 3.5; s += 0.02) {
      fitPos.copy(CAM_TARGET).addScaledVector(base, s);
      camera.position.copy(fitPos);
      camera.lookAt(CAM_TARGET);
      camera.updateMatrixWorld(true);
      p1.set(FIELD.xMin - 1.0, 0, 2.8).project(camera); // 앞쪽 왼쪽 모서리 (패들 바로 아래까지는 보여야 해요)
      p2.set(FIELD.xMax + 1.0, 0, 2.8).project(camera);
      p3.set(0, 2.2, FIELD.zMin - 0.6).project(camera); // 뒤쪽 벽 위
      if (Math.abs(p1.x) <= 0.94 && Math.abs(p2.x) <= 0.94 && p1.y >= -0.86 && p3.y <= 0.84) break;
    }
  }
  function resize(w = innerWidth, h = innerHeight) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fit();
  }
  resize();

  let camX = 0;
  function updateCamera(dt, px, shake) {
    camX += (px * 0.1 - camX) * (1 - Math.exp(-dt * 3));
    camera.position.set(fitPos.x + camX + shake.x, fitPos.y + shake.y, fitPos.z + shake.z);
    camera.lookAt(CAM_TARGET.x + camX * 0.4, CAM_TARGET.y, CAM_TARGET.z);
  }

  let t = 0;
  function update(dt) {
    t += dt;
    gt.offset.y += dt * 0.03; // 격자가 천천히 이쪽(플레이어 쪽)으로 흘러와요
    gt2.offset.y -= dt * 0.012;
    stars.rotation.y += dt * 0.004;
    for (const p of polys) {
      p.m.rotation.x += p.ax * dt;
      p.m.rotation.y += p.ay * dt;
      p.m.rotation.z += p.az * dt;
      p.m.position.y = p.base + Math.sin(t * 0.3 + p.ph) * 1.2;
    }
    for (const w of walls) {
      if (w.flash > 0.002) w.flash *= Math.exp(-dt * 5);
      else w.flash = 0;
      w.mat.opacity = w.base + w.flash * 0.55;
    }
  }

  return {
    scene,
    camera,
    ballLight,
    update,
    updateCamera,
    resize,
    flashWall(key) {
      const w = walls.find((q) => q.key === key);
      if (w) w.flash = 1;
    },
    render: () => renderer.render(scene, camera),
  };
}
