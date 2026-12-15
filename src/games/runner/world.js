// 달리기 무대: 하늘/멀리 보이는 배경, 3차선 도로, 양옆 장식(도시 빌딩 / 숲 나무 / 네온 터널 링),
// 속도선, 떠다니는 빛 알갱이, 구간이 바뀔 때 부드럽게 변하는 안개/하늘 색.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTex } from '../../core/effects.js';
import { rnd } from '../../core/util.js';
import { CFG } from './config.js';
import { ZONES, zoneAt } from './zones.js';

const ROAD_W = CFG.laneW * 3 + 0.6; // 도로 폭
const ROAD_HALF = ROAD_W / 2;
const ROAD_TILE = 12; // 도로 그림 한 장이 차지하는 길이
const GRID_TILE = 6;
const AHEAD = CFG.ahead;
const BEHIND = CFG.behind;
const WHITE = new THREE.Color(0xffffff);

const COLOR_KEYS = ['fog', 'top', 'mid', 'hemiSky', 'hemiGround', 'dir', 'ground', 'grid', 'edge', 'edge2', 'amb', 'dust'];
const NUM_KEYS = ['near', 'far', 'hemiI', 'dirI', 'gridA', 'sun', 'moon', 'skyline', 'mount', 'stars'];

function toEnv(z) {
  const e = {};
  COLOR_KEYS.forEach((k) => (e[k] = new THREE.Color(z[k])));
  NUM_KEYS.forEach((k) => (e[k] = z[k]));
  return e;
}
function copyEnv(dst, src) {
  COLOR_KEYS.forEach((k) => dst[k].copy(src[k]));
  NUM_KEYS.forEach((k) => (dst[k] = src[k]));
}
function lerpEnv(out, a, b, t) {
  COLOR_KEYS.forEach((k) => out[k].lerpColors(a[k], b[k], t));
  NUM_KEYS.forEach((k) => (out[k] = a[k] + (b[k] - a[k]) * t));
}

function canvasTex(w, h, draw, { repeat = false, anis = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anis;
  if (repeat) t.wrapT = THREE.RepeatWrapping;
  return t;
}

function paint(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// ---------------------------------------------------------------- 그림들
function roadTexture(anis) {
  return canvasTex(
    256,
    512,
    (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, '#15122e');
      gr.addColorStop(0.5, '#1b1838');
      gr.addColorStop(1, '#15122e');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      // 가는 알갱이
      for (let i = 0; i < 700; i++) {
        g.fillStyle = `rgba(190,170,255,${Math.random() * 0.07})`;
        g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
      }
      // 차선 띠(살짝 밝게)
      for (const cx of [W * 0.5 - (CFG.laneW / ROAD_W) * W, W * 0.5, W * 0.5 + (CFG.laneW / ROAD_W) * W]) {
        const lg = g.createLinearGradient(cx - 40, 0, cx + 40, 0);
        lg.addColorStop(0, 'rgba(120,110,255,0)');
        lg.addColorStop(0.5, 'rgba(120,110,255,0.07)');
        lg.addColorStop(1, 'rgba(120,110,255,0)');
        g.fillStyle = lg;
        g.fillRect(cx - 40, 0, 80, H);
      }
      // 가장자리 선
      g.fillStyle = 'rgba(255,230,250,0.85)';
      const ex = (CFG.laneW * 1.5) / ROAD_W;
      g.fillRect(W * (0.5 - ex) - 4, 0, 8, H);
      g.fillRect(W * (0.5 + ex) - 4, 0, 8, H);
      // 점선 차선
      g.fillStyle = '#cfe9ff';
      const dx = (CFG.laneW * 0.5) / ROAD_W;
      for (const sx of [-1, 1]) {
        const x = W * (0.5 + sx * dx);
        g.fillRect(x - 5, 0, 10, 171);
        g.fillRect(x - 5, 256, 10, 171);
      }
      // 가로로 흐르는 얇은 밝은 줄(속도감)
      g.fillStyle = 'rgba(160,150,255,0.10)';
      g.fillRect(0, 0, W, 3);
      g.fillRect(0, 256, W, 3);
    },
    { repeat: true, anis }
  );
}

function gridTexture(anis) {
  return canvasTex(
    64,
    64,
    (g) => {
      g.clearRect(0, 0, 64, 64);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 64, 3);
      g.fillRect(0, 0, 3, 64);
    },
    { repeat: true, anis }
  );
}

// 건물 벽면(불 켜진 창문)
function facadeTexture(w, h, anis) {
  const k = 12;
  const cw = Math.max(32, Math.round(w * k));
  const ch = Math.round(h * k);
  const pal = ['#ffd98a', '#ffd98a', '#ffb36b', '#7fe9ff', '#ff7ad9', '#fff4d0'];
  return canvasTex(
    cw,
    ch,
    (g) => {
      const gr = g.createLinearGradient(0, 0, 0, ch);
      gr.addColorStop(0, '#1a0d3b');
      gr.addColorStop(1, '#3a1a66');
      g.fillStyle = gr;
      g.fillRect(0, 0, cw, ch);
      for (let cy = 1.2 * k; cy < ch - 1.5 * k; cy += 2.3 * k) {
        for (let cx = 0.45 * k; cx < cw - 1.0 * k; cx += 1.6 * k) {
          if (Math.random() < 0.52) {
            g.fillStyle = pal[(Math.random() * pal.length) | 0];
            g.globalAlpha = 0.65 + Math.random() * 0.35;
          } else {
            g.fillStyle = '#0e0828';
            g.globalAlpha = 0.7;
          }
          g.fillRect(cx, cy, 0.9 * k, 1.35 * k);
        }
      }
      g.globalAlpha = 1;
      // 네온 띠
      if (Math.random() < 0.55) {
        g.fillStyle = Math.random() < 0.5 ? '#ff4fc3' : '#62e6ff';
        g.fillRect(0, ch * (0.2 + Math.random() * 0.6), cw, 4);
      }
    },
    { anis }
  );
}

function sunTexture() {
  return canvasTex(256, 256, (g) => {
    const glow = g.createRadialGradient(128, 128, 40, 128, 128, 128);
    glow.addColorStop(0, 'rgba(255,120,170,0.55)');
    glow.addColorStop(1, 'rgba(255,120,170,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 256, 256);
    const gr = g.createLinearGradient(0, 44, 0, 212);
    gr.addColorStop(0, '#fff1a6');
    gr.addColorStop(0.5, '#ff9a6b');
    gr.addColorStop(1, '#ff3fa0');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(128, 128, 84, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) g.fillRect(40, 140 + i * 13, 176, 2 + i * 1.6);
  });
}

function moonTexture() {
  return canvasTex(256, 256, (g) => {
    const glow = g.createRadialGradient(128, 128, 50, 128, 128, 128);
    glow.addColorStop(0, 'rgba(190,255,225,0.5)');
    glow.addColorStop(1, 'rgba(190,255,225,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 256, 256);
    const gr = g.createRadialGradient(110, 108, 10, 128, 128, 70);
    gr.addColorStop(0, '#f4fff9');
    gr.addColorStop(1, '#a8f0cc');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(128, 128, 66, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(80,170,140,0.25)';
    for (const [x, y, r] of [[105, 110, 12], [150, 100, 8], [140, 150, 14], [98, 150, 7]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function mountainTexture() {
  return canvasTex(2048, 256, (g, W, H) => {
    const layer = (color, base, amp, f1, f2, seed) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) {
        const y = base - amp * (0.55 + 0.3 * Math.sin(x * f1 + seed) + 0.25 * Math.sin(x * f2 + seed * 2.1) + 0.12 * Math.sin(x * 0.045 + seed * 3));
        g.lineTo(x, y);
      }
      g.lineTo(W, H);
      g.closePath();
      g.fill();
    };
    layer('#0f6a5e', 210, 150, 0.0061, 0.017, 1.2);
    layer('#0a4a46', 230, 110, 0.0093, 0.029, 4.1);
    layer('#062f33', 250, 70, 0.013, 0.041, 7.7);
  });
}

function skylineTexture() {
  return canvasTex(2048, 256, (g, W, H) => {
    const layer = (color, maxH, wmin, wmax, winAlpha) => {
      let x = -20;
      while (x < W) {
        const w = wmin + Math.random() * (wmax - wmin);
        const h = 30 + Math.random() * maxH;
        g.fillStyle = color;
        g.fillRect(x, H - h, w, h);
        if (winAlpha > 0) {
          for (let wy = H - h + 8; wy < H - 6; wy += 11) {
            for (let wx = x + 5; wx < x + w - 6; wx += 9) {
              if (Math.random() < 0.28) {
                g.fillStyle = ['#ffd98a', '#7fe9ff', '#ff7ad9'][(Math.random() * 3) | 0];
                g.globalAlpha = winAlpha * (0.5 + Math.random() * 0.5);
                g.fillRect(wx, wy, 4, 6);
                g.globalAlpha = 1;
              }
            }
          }
        }
        x += w + Math.random() * 6;
      }
    };
    layer('#3b1a66', 130, 24, 56, 0);
    layer('#25104a', 170, 26, 64, 0.9);
  });
}

// ---------------------------------------------------------------- 무대
export function createWorld(renderer) {
  const anis = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 40, 180);
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.3, 430);
  camera.position.set(0, 4.3, 7.6);

  const disposables = [];
  const keep = (o) => (disposables.push(o), o);

  // ---- 조명
  const hemi = new THREE.HemisphereLight(0xffffff, 0x333355, 1.5);
  const dirLight = new THREE.DirectionalLight(0xffffff, 2);
  dirLight.position.set(-4, 10, 9);
  scene.add(hemi, dirLight);

  // ---- 하늘 (카메라를 따라다니는 큰 공)
  const domeU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() } };
  const dome = new THREE.Mesh(
    keep(new THREE.SphereGeometry(380, 24, 14)),
    keep(
      new THREE.ShaderMaterial({
        uniforms: domeU,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP;
          void main(){
            float h = clamp(normalize(vP).y, 0.0, 1.0);
            vec3 c = mix(hor, mid, smoothstep(0.0, 0.2, h));
            c = mix(c, top, smoothstep(0.16, 0.7, h));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    )
  );
  dome.renderOrder = -100;
  dome.frustumCulled = false;
  scene.add(dome);

  // ---- 멀리 보이는 배경(해, 달, 산, 스카이라인, 별): 카메라와 같이 움직여서 항상 아득히 멀어요
  const backdrop = new THREE.Group();
  scene.add(backdrop);
  const bdMat = (map, o = {}) =>
    keep(new THREE.MeshBasicMaterial({ map: keep(map), transparent: true, depthWrite: false, fog: false, ...o }));
  const sunMat = bdMat(sunTexture());
  const sunMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(190, 190)), sunMat);
  sunMesh.position.set(0, 36, -330);
  sunMesh.renderOrder = 1;
  const moonMat = bdMat(moonTexture());
  const moonMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(130, 130)), moonMat);
  moonMesh.position.set(-90, 52, -330);
  moonMesh.renderOrder = 1;
  const mountMat = bdMat(mountainTexture());
  const mountMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1500, 190)), mountMat);
  mountMesh.position.set(0, 6, -325);
  mountMesh.renderOrder = 2;
  const skyMat = bdMat(skylineTexture());
  const skyMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1500, 190)), skyMat);
  skyMesh.position.set(0, 6, -325);
  skyMesh.renderOrder = 2;
  const starCount = 320;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.08 + Math.pow(Math.random(), 0.8) * 1.2;
    const r = 340;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
    starPos[i * 3 + 1] = Math.sin(e) * r;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  const starGeo = keep(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  backdrop.add(stars, sunMesh, moonMesh, mountMesh, skyMesh);

  // ---- 땅 (도로 바깥): 바탕색 + 흘러오는 격자
  const groundMat = keep(new THREE.MeshBasicMaterial({ color: 0x222244 }));
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(760, 440)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.08, -170);
  scene.add(ground);
  const gridTex = keep(gridTexture(anis));
  gridTex.repeat.set(760 / GRID_TILE, 440 / GRID_TILE);
  const gridMat = keep(new THREE.MeshBasicMaterial({ map: gridTex, color: 0xff4fc3, transparent: true, opacity: 0.5, depthWrite: false }));
  const grid = new THREE.Mesh(ground.geometry, gridMat);
  grid.rotation.x = -Math.PI / 2;
  grid.position.set(0, -0.07, -170);
  scene.add(grid);

  // ---- 도로
  const roadTex = keep(roadTexture(anis));
  roadTex.repeat.set(1, 280 / ROAD_TILE);
  const roadMat = keep(new THREE.MeshBasicMaterial({ map: roadTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const road = new THREE.Mesh(keep(new THREE.PlaneGeometry(ROAD_W, 280)), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -120);
  scene.add(road);

  // 도로 옆 네온 띠
  const edgeMat = keep(new THREE.MeshBasicMaterial({ color: 0xff4fc3 }));
  const edgeGlowMat = keep(new THREE.MeshBasicMaterial({ color: 0xff4fc3, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  const edgeGeo = keep(new THREE.BoxGeometry(0.22, 0.18, 280));
  const edgeGlowGeo = keep(new THREE.BoxGeometry(0.9, 0.5, 280));
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(edgeGeo, edgeMat);
    e.position.set(s * (ROAD_HALF + 0.12), 0.09, -120);
    const eg = new THREE.Mesh(edgeGlowGeo, edgeGlowMat);
    eg.position.set(s * (ROAD_HALF + 0.12), 0.2, -120);
    scene.add(e, eg);
  }

  // ---- 속도선
  const SL = 90;
  const lineMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const lineMesh = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), lineMat, SL);
  lineMesh.frustumCulled = false;
  scene.add(lineMesh);
  const lines = Array.from({ length: SL }, () => ({ x: 0, y: 0, z: 0, len: 1, k: 1 }));
  const respawnLine = (l, far) => {
    const s = Math.random() < 0.5 ? -1 : 1;
    l.x = s * rnd(ROAD_HALF + 0.8, 22);
    l.y = rnd(0.2, 10);
    l.z = far ? -rnd(100, 150) : rnd(-140, 12);
    l.len = rnd(6, 18);
    l.k = rnd(1.1, 1.9);
  };
  lines.forEach((l) => respawnLine(l, false));
  const dummy = new THREE.Object3D();

  // ---- 떠다니는 빛 알갱이(불똥/반딧불/푸른 입자)
  const AMB = 170;
  const ambPos = new Float32Array(AMB * 3);
  const ambData = Array.from({ length: AMB }, () => ({ x: 0, y: 0, z: 0, ph: rnd(0, 6.28), s: rnd(0.4, 1.2) }));
  const ambReset = (d, far) => {
    d.x = (Math.random() < 0.5 ? -1 : 1) * rnd(2.5, 18);
    d.y = rnd(0.3, 7);
    d.z = far ? -rnd(110, 150) : rnd(-140, 12);
  };
  ambData.forEach((d) => ambReset(d, false));
  const ambGeo = keep(new THREE.BufferGeometry());
  ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3).setUsage(THREE.DynamicDrawUsage));
  const ambMat = keep(new THREE.PointsMaterial({ size: 0.42, map: glowTex, color: 0xffb36b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const ambient = new THREE.Points(ambGeo, ambMat);
  ambient.frustumCulled = false;
  scene.add(ambient);

  // ---------------------------------------------------------------- 양옆 장식 풀(pool)
  const all = []; // 모든 장식 조각 {obj, c(세계 좌표), on}
  const makePool = (n, make) => {
    const arr = [];
    for (let i = 0; i < n; i++) {
      const obj = make(i);
      obj.visible = false;
      scene.add(obj);
      const it = { obj, c: 0, on: false };
      arr.push(it);
      all.push(it);
    }
    return arr;
  };
  const take = (pool) => pool.find((o) => !o.on) || null;
  const put = (it, c) => {
    it.c = c;
    it.on = true;
    it.obj.visible = true;
  };

  // -- 도시 빌딩
  const buildArch = (specs) =>
    specs.map(([w, h]) => {
      const tex = keep(facadeTexture(w, h, anis));
      const side = keep(new THREE.MeshBasicMaterial({ map: tex }));
      return { w, h, geo: keep(new THREE.BoxGeometry(w, h, w)), mat: side };
    });
  const archNear = buildArch([[5, 12], [6, 18], [7, 24], [6, 30], [8, 16], [5, 22], [7, 14]]);
  const archFar = buildArch([[9, 40], [10, 52], [12, 34], [8, 60], [11, 46]]);
  const signMats = [0xff4fc3, 0x62e6ff, 0xffe36a, 0x7dff9a].map((c) => keep(new THREE.MeshBasicMaterial({ color: c })));
  const signGeo = keep(new THREE.BoxGeometry(0.32, 1, 0.32));
  const makeBuilding = () => {
    const m = new THREE.Mesh(archNear[0].geo, archNear[0].mat);
    const sign = new THREE.Mesh(signGeo, signMats[0]);
    m.add(sign);
    m.userData.sign = sign;
    return m;
  };
  const buildNear = [-1, 1].map(() => makePool(30, makeBuilding));
  const buildFar = [-1, 1].map(() => makePool(24, makeBuilding));
  const sideIdx = (s) => (s < 0 ? 0 : 1);
  function placeBuilding(pool, specs, side, c, xMin, xRange) {
    const it = take(pool);
    const arch = specs[(Math.random() * specs.length) | 0];
    if (it) {
      const m = it.obj;
      m.geometry = arch.geo;
      m.material = arch.mat;
      const cc = c + arch.w / 2;
      m.position.set(side * (xMin + arch.w / 2 + Math.random() * xRange), arch.h / 2 - 0.1, 0);
      const sg = m.userData.sign;
      sg.material = signMats[(Math.random() * signMats.length) | 0];
      sg.scale.y = rnd(1.5, Math.min(7, arch.h * 0.45));
      sg.position.set(-side * (arch.w / 2 + 0.1), rnd(-arch.h * 0.15, arch.h * 0.3), rnd(-arch.w * 0.3, arch.w * 0.3));
      put(it, cc);
    }
    return arch.w;
  }

  // -- 숲 나무 (색을 입힌 한 덩어리 모양으로 합쳐서 가볍게)
  const trunkGeo = (hex) => paint(new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6).translate(0, 0.8, 0), hex);
  const cone = (r, h, y, hex) => paint(new THREE.ConeGeometry(r, h, 7).translate(0, y, 0), hex);
  const treeMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x0a3022, emissiveIntensity: 1 }));
  const crystalMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x28b878, emissiveIntensity: 0.9 }));
  const mk = (parts) => keep(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))));
  const treeVariants = [
    { geo: mk([trunkGeo(0x4a3a30), cone(1.7, 2.4, 2.4, 0x2fa36b), cone(1.3, 2.2, 3.7, 0x37b878), cone(0.85, 2.0, 4.9, 0x44cf88)]), mat: treeMat },
    { geo: mk([trunkGeo(0x40342c), cone(1.9, 2.6, 2.5, 0x1f8a5a), cone(1.45, 2.3, 3.9, 0x279f68), cone(0.95, 2.1, 5.2, 0x33b678)]), mat: treeMat },
    { geo: mk([trunkGeo(0x4a3a30), paint(new THREE.IcosahedronGeometry(1.5, 0).scale(1, 1.2, 1).translate(0, 3.2, 0), 0x57d68b), paint(new THREE.IcosahedronGeometry(1.0, 0).translate(0.9, 2.4, 0.4), 0x3ab89c)]), mat: treeMat },
    { geo: mk([trunkGeo(0x30302c), paint(new THREE.OctahedronGeometry(1, 0).scale(0.9, 2.8, 0.9).translate(0, 3.6, 0), 0x8dffd8), paint(new THREE.OctahedronGeometry(0.6, 0).scale(0.8, 2, 0.8).translate(0.9, 2.6, 0.3), 0x5df0c0)]), mat: crystalMat },
  ];
  const treeNear = [-1, 1].map(() => makePool(46, () => new THREE.Mesh(treeVariants[0].geo, treeMat)));
  const treeFar = [-1, 1].map(() => makePool(30, () => new THREE.Mesh(treeVariants[0].geo, treeMat)));
  function placeTree(pool, side, c, xMin, xMax, sMin, sMax) {
    const it = take(pool);
    if (!it) return;
    const v = treeVariants[Math.random() < 0.18 ? 3 : (Math.random() * 3) | 0];
    const m = it.obj;
    m.geometry = v.geo;
    m.material = v.mat;
    const s = rnd(sMin, sMax);
    m.scale.set(s, s * rnd(0.9, 1.35), s);
    m.rotation.y = rnd(0, 6.28);
    m.position.set(side * rnd(xMin, xMax), -0.05, 0);
    put(it, c);
  }

  // -- 터널의 빛 기둥
  const pylonGeo = keep(new THREE.CylinderGeometry(0.28, 0.34, 1, 6).translate(0, 0.5, 0));
  const pylonMats = [0x2ff3ff, 0xff3df0, 0x8a5cff].map((c) => keep(new THREE.MeshBasicMaterial({ color: c })));
  const pylons = [-1, 1].map(() =>
    makePool(32, () => {
      const m = new THREE.Mesh(pylonGeo, pylonMats[0]);
      return m;
    })
  );

  // -- 터널 링
  const ringGeo = keep(new THREE.TorusGeometry(7.0, 0.2, 6, 44, Math.PI + 0.3));
  const haloGeo = keep(new THREE.TorusGeometry(7.0, 0.62, 6, 44, Math.PI + 0.3));
  const ringMats = [0x2ff3ff, 0xff3df0].map((c) => keep(new THREE.MeshBasicMaterial({ color: c })));
  const haloMats = [0x2ff3ff, 0xff3df0].map((c) => keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })));
  const rings = makePool(14, () => {
    const g = new THREE.Group();
    const r = new THREE.Mesh(ringGeo, ringMats[0]);
    const h = new THREE.Mesh(haloGeo, haloMats[0]);
    r.rotation.z = -0.15;
    h.rotation.z = -0.15;
    g.add(r, h);
    g.userData = { r, h };
    return g;
  });
  let ringCount = 0;

  // -- 길가 불빛 기둥
  const postGeo = keep(new THREE.BoxGeometry(0.16, 1.3, 0.16).translate(0, 0.65, 0));
  const postMat = keep(new THREE.MeshBasicMaterial({ color: 0x62e6ff }));
  const postCapGeo = keep(new THREE.BoxGeometry(0.34, 0.14, 0.34));
  const posts = [-1, 1].map(() =>
    makePool(20, () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(postGeo, postMat));
      const cap = new THREE.Mesh(postCapGeo, postMat);
      cap.position.y = 1.36;
      g.add(cap);
      return g;
    })
  );

  // ---------------------------------------------------------------- 장식이 나오는 순서
  // 각 줄(stream)은 세계 좌표 cur 를 따라 앞으로 나아가며, 그 좌표가 속한 구간에 맞는 물체를 놓아요.
  const streams = [];
  for (const side of [-1, 1]) {
    const si = sideIdx(side);
    streams.push({
      cur: 0,
      spawn(c) {
        const z = zoneAt(c);
        if (z === 0) return placeBuilding(buildNear[si], archNear, side, c, 7.4, 3.5) + rnd(1.2, 4);
        if (z === 1) {
          placeTree(treeNear[si], side, c, 6.8, 13, 0.9, 1.5);
          return rnd(3.2, 6.5);
        }
        return 14;
      },
    });
    streams.push({
      cur: 0,
      spawn(c) {
        const z = zoneAt(c);
        if (z === 0) return placeBuilding(buildFar[si], archFar, side, c, 19, 16) + rnd(2, 8);
        if (z === 1) {
          placeTree(treeFar[si], side, c, 15, 34, 1.6, 2.8);
          return rnd(5, 10);
        }
        const it = take(pylons[si]);
        if (it) {
          const h = rnd(8, 44);
          it.obj.material = pylonMats[(Math.random() * pylonMats.length) | 0];
          it.obj.scale.set(rnd(0.8, 1.8), h, rnd(0.8, 1.8));
          it.obj.position.set(side * rnd(11, 42), -0.05, 0);
          put(it, c);
        }
        return rnd(4, 9);
      },
    });
    streams.push({
      cur: 0,
      spawn(c) {
        const it = take(posts[si]);
        if (it) {
          it.obj.position.set(side * (ROAD_HALF + 1.2), 0, 0);
          put(it, c);
        }
        return 12;
      },
    });
  }
  streams.push({
    cur: 0,
    spawn(c) {
      if (zoneAt(c) === 2) {
        const it = take(rings);
        if (it) {
          const k = ringCount++ % 2;
          it.obj.userData.r.material = ringMats[k];
          it.obj.userData.h.material = haloMats[k];
          it.obj.position.set(0, 0, 0);
          put(it, c);
        }
      }
      return 16;
    },
  });

  function resetDecor(dist) {
    for (const it of all) {
      it.on = false;
      it.obj.visible = false;
    }
    for (const s of streams) s.cur = dist - 10;
    ringCount = 0;
  }

  function updateDecor(dist) {
    for (const s of streams) {
      let guard = 0;
      while (s.cur < dist + AHEAD && guard++ < 40) s.cur += Math.max(0.5, s.spawn(s.cur));
    }
    for (const it of all) {
      if (!it.on) continue;
      const z = dist - it.c;
      if (z > BEHIND) {
        it.on = false;
        it.obj.visible = false;
      } else it.obj.position.z = z;
    }
  }

  // ---------------------------------------------------------------- 구간 색 바꾸기
  const envZ = ZONES.map(toEnv);
  const env = toEnv(ZONES[0]);
  const envFrom = toEnv(ZONES[0]);
  let envTo = envZ[0];
  let envT = 1;
  let envDur = 2;

  function applyEnv() {
    scene.fog.color.copy(env.fog);
    scene.fog.near = env.near;
    scene.fog.far = env.far;
    scene.background.copy(env.fog);
    domeU.top.value.copy(env.top);
    domeU.mid.value.copy(env.mid);
    domeU.hor.value.copy(env.fog);
    hemi.color.copy(env.hemiSky);
    hemi.groundColor.copy(env.hemiGround);
    hemi.intensity = env.hemiI;
    dirLight.color.copy(env.dir);
    dirLight.intensity = env.dirI;
    groundMat.color.copy(env.ground);
    gridMat.color.copy(env.grid);
    gridMat.opacity = env.gridA;
    edgeMat.color.copy(env.edge);
    edgeGlowMat.color.copy(env.edge);
    postMat.color.copy(env.edge2);
    ambMat.color.copy(env.amb);
    lineMat.color.copy(env.edge2).lerp(WHITE, 0.45);
    sunMat.opacity = env.sun;
    sunMesh.visible = env.sun > 0.01;
    moonMat.opacity = env.moon;
    moonMesh.visible = env.moon > 0.01;
    mountMat.opacity = env.mount;
    mountMesh.visible = env.mount > 0.01;
    skyMat.opacity = env.skyline;
    skyMesh.visible = env.skyline > 0.01;
    starMat.opacity = env.stars;
  }
  applyEnv();

  function setZone(i, dur = 2) {
    if (dur <= 0) {
      copyEnv(env, envZ[i]);
      envTo = envZ[i];
      envT = 1;
      applyEnv();
      return;
    }
    copyEnv(envFrom, env);
    envTo = envZ[i];
    envT = 0;
    envDur = dur;
  }

  // ---------------------------------------------------------------- 매 프레임
  let t = 0;
  function update(dt, speed, dist) {
    t += dt;
    if (envT < 1) {
      envT = Math.min(1, envT + dt / envDur);
      lerpEnv(env, envFrom, envTo, envT * envT * (3 - 2 * envT));
      applyEnv();
    }
    roadTex.offset.y = (roadTex.offset.y + (speed / ROAD_TILE) * dt) % 1;
    gridTex.offset.y = (gridTex.offset.y + (speed / GRID_TILE) * dt) % 1;
    updateDecor(dist);

    // 속도선: 빠를수록 길고 진해져요
    const sp = Math.min(1, Math.max(0, (speed - 10) / 30));
    lineMat.opacity = 0.08 + 0.42 * sp;
    for (let i = 0; i < SL; i++) {
      const l = lines[i];
      l.z += speed * l.k * dt;
      if (l.z - l.len / 2 > 14) respawnLine(l, true);
      dummy.position.set(l.x, l.y, l.z);
      dummy.scale.set(0.05, 0.05, l.len * (0.4 + sp * 0.9));
      dummy.updateMatrix();
      lineMesh.setMatrixAt(i, dummy.matrix);
    }
    lineMesh.instanceMatrix.needsUpdate = true;

    // 빛 알갱이
    for (let i = 0; i < AMB; i++) {
      const d = ambData[i];
      d.z += speed * dt;
      if (d.z > 14) ambReset(d, true);
      ambPos[i * 3] = d.x + Math.sin(t * d.s + d.ph) * 0.4;
      ambPos[i * 3 + 1] = d.y + Math.sin(t * d.s * 1.3 + d.ph) * 0.35;
      ambPos[i * 3 + 2] = d.z;
    }
    ambGeo.attributes.position.needsUpdate = true;

    // 먼 배경은 카메라를 따라다녀요
    dome.position.copy(camera.position);
    backdrop.position.copy(camera.position);
    stars.rotation.y += dt * 0.004;
  }

  function reset(dist = 0) {
    setZone(zoneAt(dist), 0);
    resetDecor(dist);
    roadTex.offset.y = 0;
    updateDecor(dist);
  }

  // 시작 화면에서 오래 달리다 보면 좌표가 커지니, 좌표를 통째로 당겨 와요(장면은 그대로)
  function rebase(delta) {
    for (const it of all) it.c -= delta;
    for (const s of streams) s.cur -= delta;
  }

  // 화면 비율에 맞춰 시야각 정하기 (빠를수록 넓어져요)
  let aspect = innerWidth / innerHeight;
  function resize(w, h) {
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  function setFov(speedFrac) {
    const base = 62 + 22 * speedFrac;
    const need = (2 * Math.atan(0.85 / aspect) * 180) / Math.PI;
    const fov = Math.min(110, Math.max(base, need));
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  return {
    scene,
    camera,
    update,
    reset,
    rebase,
    setZone,
    resize,
    setFov,
    dustColor: () => env.dust.getHex(),
    ambColor: () => env.amb.getHex(),
    edgeColor: () => env.edge.getHex(),
    render: () => renderer.render(scene, camera),
    dispose() {
      disposables.forEach((o) => o.dispose && o.dispose());
    },
  };
}
