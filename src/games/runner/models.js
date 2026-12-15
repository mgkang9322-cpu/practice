// 장애물, 코인, 아이템의 3D 모양. 그림 파일 없이 기본 도형과 캔버스 그림으로 만들어요.
// 앞(달려가는 방향)이 -Z, 달리는 사람이 보는 쪽 면이 +Z 예요.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTex } from '../../core/effects.js';
import { letterSprite } from '../../core/util.js';

// 부딪힘 상자 크기(w: 가로, d: 앞뒤 깊이, y0~y1: 높이 범위)와 부서질 때 색
export const OBS = {
  barrier: { w: 2.6, d: 0.8, y0: 0, y1: 0.95, color: 0xffa13a, debris: 0xffc21a, size: 0.9 }, // 낮은 장벽: 점프
  gate: { w: 2.9, d: 0.5, y0: 1.0, y1: 2.7, color: 0xff4fc3, debris: 0xff7ad9, size: 1.0 }, // 높은 게이트: 슬라이딩
  wall: { w: 2.7, d: 0.9, y0: 0, y1: 3.4, color: 0xff3355, debris: 0xff5577, size: 1.3 }, // 키 큰 벽: 차선 바꾸기
  drone: { w: 1.8, d: 1.5, y0: 0.3, y1: 1.5, color: 0x62e6ff, debris: 0xcfeaff, size: 0.9 }, // 드론: 타이밍
};

export const ITEMS = {
  magnet: { letter: 'M', color: '#ff4d6d', hex: 0xff4d6d, name: '자석' },
  shield: { letter: 'S', color: '#4df0ff', hex: 0x4df0ff, name: '방어막' },
  double: { letter: '2', color: '#ffd84d', hex: 0xffd84d, name: '점수 2배' },
};

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 위치를 옮긴 상자 모양(여러 개를 한 덩어리로 합칠 때)
function bx(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

export function createAssets() {
  const mats = [];
  const geos = [];
  const texs = [];
  const track = (arr, o) => (arr.push(o), o);
  const G = (g) => track(geos, g);
  const lambert = (o) => track(mats, new THREE.MeshLambertMaterial(o));
  const basic = (o) => track(mats, new THREE.MeshBasicMaterial(o));
  const T = (t) => track(texs, t);
  const glowBasic = (color, opacity) =>
    basic({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });

  // ------------------------------------------------------------ 그림
  const hazardTex = T(
    canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#17171f';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffb21f';
      for (let x = -h; x < w + h; x += 48) {
        g.beginPath();
        g.moveTo(x, h);
        g.lineTo(x + 24, h);
        g.lineTo(x + 24 + h, 0);
        g.lineTo(x + h, 0);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = '#ff8a1f';
      g.lineWidth = 8;
      g.strokeRect(0, 0, w, h);
    })
  );
  const chevronTex = T(
    canvasTex(256, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#2a0f45');
      gr.addColorStop(1, '#13061f');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const cx = 56 + i * 72;
        g.lineWidth = 15;
        g.strokeStyle = '#ff4fc3';
        g.beginPath();
        g.moveTo(cx - 28, 30);
        g.lineTo(cx, 60);
        g.lineTo(cx + 28, 30);
        g.stroke();
        g.strokeStyle = '#ffd0f0';
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(cx - 28, 66);
        g.lineTo(cx, 96);
        g.lineTo(cx + 28, 66);
        g.stroke();
      }
      g.strokeStyle = '#ff4fc3';
      g.lineWidth = 8;
      g.strokeRect(0, 0, w, h);
    })
  );
  const wallTex = T(
    canvasTex(256, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#3a0b1d');
      gr.addColorStop(1, '#1a0510');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,51,85,0.18)';
      g.lineWidth = 2;
      for (let y = 16; y < h; y += 16) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.lineWidth = 16;
      g.strokeStyle = '#ff3355';
      g.beginPath();
      g.moveTo(52, 70);
      g.lineTo(w - 52, h - 70);
      g.moveTo(w - 52, 70);
      g.lineTo(52, h - 70);
      g.stroke();
      g.lineWidth = 10;
      g.strokeStyle = '#ff9aa8';
      g.beginPath();
      g.moveTo(52, 70);
      g.lineTo(w - 52, h - 70);
      g.moveTo(w - 52, 70);
      g.lineTo(52, h - 70);
      g.stroke();
      g.strokeStyle = '#ff3355';
      g.lineWidth = 14;
      g.strokeRect(0, 0, w, h);
    })
  );

  // ------------------------------------------------------------ 재료
  const hazardMat = lambert({ map: hazardTex, emissive: 0xffffff, emissiveMap: hazardTex, emissiveIntensity: 0.5 });
  const darkMat = lambert({ color: 0x20202c, emissive: 0x0a0a12 });
  const orangeNeon = basic({ color: 0xffa13a });
  const orangeGlow = glowBasic(0xffa13a, 0.3);
  const chevronMat = lambert({ map: chevronTex, emissive: 0xffffff, emissiveMap: chevronTex, emissiveIntensity: 0.65 });
  const pinkNeon = basic({ color: 0xff4fc3 });
  const pinkGlow = glowBasic(0xff4fc3, 0.3);
  const wallMat = lambert({ map: wallTex, emissive: 0xffffff, emissiveMap: wallTex, emissiveIntensity: 0.6 });
  const redNeon = basic({ color: 0xff3355 });
  const redGlow = glowBasic(0xff3355, 0.28);
  const droneBodyMat = lambert({ color: 0xdff2ff, emissive: 0x3a90b8, emissiveIntensity: 1.0 });
  const droneDarkMat = lambert({ color: 0x25334a, emissive: 0x0a1a30 });
  const cyanNeon = basic({ color: 0x62e6ff });
  const magentaNeon = basic({ color: 0xff4fc3 });
  const droneGlow = glowBasic(0x62e6ff, 0.35);
  const shadowTex = T(
    canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(98,230,255,0.85)');
      gr.addColorStop(0.55, 'rgba(98,230,255,0.25)');
      gr.addColorStop(1, 'rgba(98,230,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    })
  );
  const droneShadowMat = basic({ map: shadowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  // 합쳐 둔 장식 모양(같은 모양을 여러 번 쓰므로 한 번만 만들어요)
  const barrierBodyGeo = G(mergeGeometries([bx(2.6, 0.75, 0.72, 0, 0.4, 0), bx(0.22, 0.4, 0.9, -1.15, 0.2, 0), bx(0.22, 0.4, 0.9, 1.15, 0.2, 0), bx(0.14, 1.5, 0.14, -1.3, 0.75, 0), bx(0.14, 1.5, 0.14, 1.3, 0.75, 0)]));
  const barrierNeonGeo = G(mergeGeometries([bx(2.7, 0.12, 0.8, 0, 0.9, 0), bx(0.26, 0.2, 0.26, -1.3, 1.55, 0), bx(0.26, 0.2, 0.26, 1.3, 1.55, 0)]));
  const barrierGlowGeo = G(mergeGeometries([bx(3.0, 0.4, 1.2, 0, 0.9, 0), bx(0.7, 0.6, 0.7, -1.3, 1.55, 0), bx(0.7, 0.6, 0.7, 1.3, 1.55, 0)]));
  const gatePostsGeo = G(mergeGeometries([bx(0.2, 2.7, 0.34, -1.38, 1.35, 0), bx(0.2, 2.7, 0.34, 1.38, 1.35, 0)]));
  const gateHeadGeo = G(bx(2.9, 1.5, 0.42, 0, 1.78, 0));
  const gateNeonGeo = G(mergeGeometries([bx(2.95, 0.1, 0.5, 0, 1.03, 0), bx(0.06, 2.6, 0.06, -1.38, 1.3, 0.2), bx(0.06, 2.6, 0.06, 1.38, 1.3, 0.2)]));
  const gateGlowGeo = G(bx(3.1, 0.4, 0.9, 0, 1.03, 0));
  const wallGeo = G(bx(2.7, 3.4, 0.9, 0, 1.7, 0));
  const wallFrameGeo = G(
    mergeGeometries([
      bx(0.12, 3.5, 0.12, -1.35, 1.75, 0.44),
      bx(0.12, 3.5, 0.12, 1.35, 1.75, 0.44),
      bx(2.82, 0.12, 0.12, 0, 3.42, 0.44),
      bx(2.82, 0.12, 0.12, 0, 0.04, 0.44),
    ])
  );
  const wallGlowGeo = G(bx(3.0, 3.7, 0.4, 0, 1.75, 0.3));
  const droneBodyGeo = G(new THREE.IcosahedronGeometry(0.55, 1));
  const droneEyeGeo = G(new THREE.SphereGeometry(0.16, 10, 8));
  const droneArmGeo = G(mergeGeometries([bx(1.5, 0.07, 0.09, 0, 0, 0), bx(0.09, 0.07, 1.5, 0, 0, 0)]));
  const droneRotorGeo = G(new THREE.TorusGeometry(0.34, 0.035, 5, 16).rotateX(Math.PI / 2));
  const droneShadowGeo = G(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2));
  const glowSpriteMat = (hex, op = 1) => track(mats, new THREE.SpriteMaterial({ map: glowTex, color: hex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  const droneSpriteMat = glowSpriteMat(0xff4fc3, 0.9);

  const M = (geo, mat) => new THREE.Mesh(geo, mat);

  // ------------------------------------------------------------ 장애물
  const makers = {
    barrier() {
      const g = new THREE.Group();
      g.add(M(barrierBodyGeo, hazardMat), M(barrierNeonGeo, orangeNeon), M(barrierGlowGeo, orangeGlow));
      return { group: g };
    },
    gate() {
      const g = new THREE.Group();
      g.add(M(gatePostsGeo, darkMat), M(gateHeadGeo, chevronMat), M(gateNeonGeo, pinkNeon), M(gateGlowGeo, pinkGlow));
      return { group: g };
    },
    wall() {
      const g = new THREE.Group();
      g.add(M(wallGeo, wallMat), M(wallFrameGeo, redNeon), M(wallGlowGeo, redGlow));
      return { group: g };
    },
    drone() {
      const g = new THREE.Group();
      const body = new THREE.Group();
      const hull = M(droneBodyGeo, droneBodyMat);
      hull.scale.set(1.25, 0.62, 1.25);
      const arms = M(droneArmGeo, droneDarkMat);
      const rotors = new THREE.Group();
      for (const [x, z] of [[-0.75, 0], [0.75, 0], [0, -0.75], [0, 0.75]]) {
        const r = M(droneRotorGeo, cyanNeon);
        r.position.set(x, 0.07, z);
        rotors.add(r);
      }
      const eye = M(droneEyeGeo, magentaNeon);
      eye.position.set(0, 0.02, 0.62);
      const belly = new THREE.Sprite(droneSpriteMat);
      belly.scale.set(1.4, 1.4, 1);
      belly.position.set(0, -0.3, 0);
      const halo = new THREE.Sprite(glowSpriteMat(0x62e6ff, 0.5));
      halo.scale.set(2.6, 2.6, 1);
      body.add(hull, arms, rotors, eye, belly, halo);
      body.scale.setScalar(1.3);
      body.position.y = 0.88;
      g.add(body);
      const shadow = M(droneShadowGeo, droneShadowMat);
      shadow.position.y = 0.04;
      g.add(shadow);
      return { group: g, body, rotors };
    },
  };

  // ------------------------------------------------------------ 코인
  const coinGeo = (() => {
    const rim = new THREE.CylinderGeometry(0.5, 0.5, 0.14, 18).rotateX(Math.PI / 2);
    const mid = new THREE.CylinderGeometry(0.33, 0.33, 0.2, 18).rotateX(Math.PI / 2);
    const paint = (g, hex) => {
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
    };
    return G(mergeGeometries([paint(rim, 0xffb21a), paint(mid, 0xfff0a0)]));
  })();
  const coinMat = track(mats, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.28, emissive: 0xff9a1a, emissiveIntensity: 0.7 }));

  // ------------------------------------------------------------ 아이템 (떠서 도는 3D 모양 + 글자 스프라이트)
  const itemMakers = {
    magnet(def) {
      const mat = track(mats, new THREE.MeshStandardMaterial({ color: def.hex, metalness: 0.5, roughness: 0.35, emissive: def.hex, emissiveIntensity: 0.55 }));
      const tipMat = track(mats, new THREE.MeshStandardMaterial({ color: 0xe8f0ff, metalness: 0.6, roughness: 0.3, emissive: 0x6688cc, emissiveIntensity: 0.4 }));
      const g = new THREE.Group();
      const arc = M(G(new THREE.TorusGeometry(0.36, 0.13, 8, 16, Math.PI)), mat);
      arc.position.y = -0.05;
      const tipL = M(G(new THREE.BoxGeometry(0.26, 0.22, 0.26)), tipMat);
      tipL.position.set(-0.36, -0.12, 0);
      const tipR = tipL.clone();
      tipR.position.x = 0.36;
      g.add(arc, tipL, tipR);
      return g;
    },
    shield(def) {
      const mat = track(mats, new THREE.MeshStandardMaterial({ color: def.hex, metalness: 0.4, roughness: 0.3, emissive: def.hex, emissiveIntensity: 0.65, flatShading: true }));
      const g = new THREE.Group();
      const core = M(G(new THREE.OctahedronGeometry(0.46)), mat);
      core.scale.set(1, 1.25, 0.7);
      const bubble = M(G(new THREE.SphereGeometry(0.72, 14, 10)), glowBasic(def.hex, 0.16));
      g.add(core, bubble);
      return g;
    },
    double(def) {
      const mat = track(mats, new THREE.MeshStandardMaterial({ color: def.hex, metalness: 0.7, roughness: 0.25, emissive: 0xffa300, emissiveIntensity: 0.6, flatShading: true }));
      const g = new THREE.Group();
      const core = M(G(new THREE.DodecahedronGeometry(0.46)), mat);
      const core2 = M(G(new THREE.OctahedronGeometry(0.68)), glowBasic(def.hex, 0.14));
      g.add(core, core2);
      return g;
    },
  };
  const ringGeo = G(new THREE.TorusGeometry(0.88, 0.045, 6, 30));
  const ringMats = {};
  for (const k of Object.keys(ITEMS)) ringMats[k] = glowBasic(ITEMS[k].hex, 0.8);
  const haloMats = {};
  for (const k of Object.keys(ITEMS)) haloMats[k] = glowSpriteMat(ITEMS[k].hex, 0.55);

  function makeItem(type) {
    const def = ITEMS[type];
    const root = new THREE.Group();
    const spin = new THREE.Group();
    const shape = itemMakers[type](def);
    spin.add(shape);
    const ring = M(ringGeo, ringMats[type]);
    ring.rotation.x = 1.1;
    const halo = new THREE.Sprite(haloMats[type]);
    halo.scale.set(2.8, 2.8, 1);
    const label = letterSprite(def.letter, def.color, 1.1);
    label.position.set(0, 1.25, 0);
    track(mats, label.material);
    root.add(halo, spin, ring, label);
    root.scale.setScalar(1.3);
    return { group: root, spin, ring, halo, label };
  }

  return {
    OBS,
    ITEMS,
    makeObstacle: (type) => makers[type](),
    makeItem,
    coinGeo,
    coinMat,
    dispose() {
      mats.forEach((m) => m.dispose());
      geos.forEach((g) => g.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
