// 비행기와 적의 3D 모양. 별도 그림 파일 없이 기본 도형을 조립해서 만들어요.
// 모든 모양은 "앞쪽이 -Z 방향"으로 만들어 두었어요. (적은 바깥에서 180도 돌려 놓아요)
import * as THREE from 'three';

const cache = {};
const G = (key, make) => (cache[key] ??= make());

// 앞쪽(+y)으로 뾰족한 삼각 날개를 납작하게 눕힌 모양
function wingGeo(span, rootHalf, frontY, rearRootY, tipFrontY, tipRearY, depth) {
  const s = new THREE.Shape();
  s.moveTo(-rootHalf, frontY);
  s.lineTo(rootHalf, frontY);
  s.lineTo(span, tipFrontY);
  s.lineTo(span, tipRearY);
  s.lineTo(rootHalf, rearRootY);
  s.lineTo(-rootHalf, rearRootY);
  s.lineTo(-span, tipRearY);
  s.lineTo(-span, tipFrontY);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); // 모양의 위쪽(+y)이 -Z(앞)로, 두께는 +Y(위)로
  g.translate(0, -depth / 2, 0);
  return g;
}

function std(list, color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.38, ...o });
  m.userData.e = [m.emissive.getHex(), m.emissiveIntensity]; // 번쩍임 뒤 원래대로 돌리기 위해 기억
  list.push(m);
  return m;
}
function basic(list, color, o = {}) {
  const m = new THREE.MeshBasicMaterial({ color, ...o });
  list.push(m);
  return m;
}
const glowMat = (list, color, opacity) =>
  basic(list, color, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

export function disposeMats(mats) {
  mats.forEach((m) => m.dispose());
}

// ---------------------------------------------------------------- 내 비행기
export function createPlayerModel() {
  const mats = [];
  const g = new THREE.Group();
  const white = std(mats, 0xe8eef7, { metalness: 0.5, roughness: 0.3 });
  const blue = std(mats, 0x2f7bff, { metalness: 0.4, roughness: 0.4, emissive: 0x0b2a66, emissiveIntensity: 0.6 });
  const dark = std(mats, 0x2a3140, { metalness: 0.7, roughness: 0.4 });
  const glass = std(mats, 0x7fe8ff, { metalness: 0.9, roughness: 0.1, emissive: 0x1b9ccf, emissiveIntensity: 0.9 });

  const nose = new THREE.Mesh(G('pNose', () => new THREE.ConeGeometry(0.3, 1.3, 14)), white);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.15;
  const body = new THREE.Mesh(G('pBody', () => new THREE.CylinderGeometry(0.3, 0.38, 1.7, 14)), white);
  body.rotation.x = -Math.PI / 2;
  body.position.z = 0.35;
  const wing = new THREE.Mesh(G('pWing', () => wingGeo(1.9, 0.3, 0.2, -1.0, -0.7, -1.2, 0.1)), white);
  wing.position.set(0, 0, 0.3);
  const stripe = new THREE.Mesh(G('pStripe', () => wingGeo(1.55, 0.3, -0.35, -0.95, -0.9, -1.1, 0.12)), blue);
  stripe.position.set(0, 0.005, 0.3);
  g.add(nose, body, wing, stripe);

  const tipGeo = G('pTip', () => new THREE.BoxGeometry(0.2, 0.12, 0.55));
  const finGeo = G('pFin', () => new THREE.BoxGeometry(0.05, 0.55, 0.55));
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(tipGeo, blue);
    tip.position.set(s * 1.9, 0, 1.25);
    const fin = new THREE.Mesh(finGeo, blue);
    fin.position.set(s * 0.3, 0.4, 0.85);
    fin.rotation.z = -s * 0.3;
    g.add(tip, fin);
  }

  const cockpit = new THREE.Mesh(G('pCock', () => new THREE.SphereGeometry(0.26, 14, 10)), glass);
  cockpit.scale.set(0.8, 0.7, 1.7);
  cockpit.position.set(0, 0.28, -0.4);
  const nozzle = new THREE.Mesh(G('pNoz', () => new THREE.CylinderGeometry(0.22, 0.26, 0.35, 12)), dark);
  nozzle.rotation.x = -Math.PI / 2;
  nozzle.position.z = 1.3;
  g.add(cockpit, nozzle);

  // 엔진 불꽃: 뒤쪽으로 뾰족한 원뿔 두 겹
  const flame = new THREE.Group();
  flame.position.z = 1.42;
  const outer = new THREE.Mesh(G('pFlameO', () => new THREE.ConeGeometry(0.26, 1.6, 12)), glowMat(mats, 0x4fc3ff, 0.75));
  const inner = new THREE.Mesh(G('pFlameI', () => new THREE.ConeGeometry(0.13, 1.1, 10)), glowMat(mats, 0xffffff, 0.9));
  outer.rotation.x = Math.PI / 2;
  outer.position.z = 0.8;
  inner.rotation.x = Math.PI / 2;
  inner.position.z = 0.55;
  flame.add(outer, inner);
  g.add(flame);

  // 날개 끝 깜빡이 (왼쪽 빨강, 오른쪽 초록)
  const lights = [];
  const lg = G('pLamp', () => new THREE.SphereGeometry(0.09, 8, 6));
  [[-1, 0xff3b3b], [1, 0x3bff6a]].forEach(([s, c]) => {
    const l = new THREE.Mesh(lg, basic(mats, c, { fog: false }));
    l.position.set(s * 1.95, 0.08, 1.0);
    g.add(l);
    lights.push(l);
  });

  return { group: g, flame, lights, mats };
}

// ---------------------------------------------------------------- 적
// type: 'scout'(정찰기, 직선) | 'zig'(지그재그기) | 'circler'(회전기, 원을 그림)
export function createEnemyModel(type) {
  const mats = [];
  const model = new THREE.Group();
  const spinners = []; // 계속 빙글 도는 부품들
  let flame = null;

  if (type === 'scout') {
    const hull = std(mats, 0xd7263d, { emissive: 0x5a0a14, emissiveIntensity: 0.7 });
    const dark = std(mats, 0x7d1626, { emissive: 0x2a0509, emissiveIntensity: 0.5 });
    const body = new THREE.Mesh(G('sBody', () => new THREE.ConeGeometry(0.42, 1.9, 10)), hull);
    body.rotation.x = -Math.PI / 2;
    const wing = new THREE.Mesh(G('sWing', () => wingGeo(1.45, 0.25, 0.1, -0.8, -0.45, -0.95, 0.09)), dark);
    wing.position.z = 0.35;
    const eye = new THREE.Mesh(G('sEye', () => new THREE.SphereGeometry(0.2, 10, 8)), basic(mats, 0xffc36b, { fog: false }));
    eye.position.set(0, 0.28, -0.1);
    flame = new THREE.Mesh(G('sFlame', () => new THREE.ConeGeometry(0.2, 0.9, 8)), glowMat(mats, 0xff9a3c, 0.8));
    flame.rotation.x = Math.PI / 2;
    flame.position.z = 1.35;
    model.add(body, wing, eye, flame);
  } else if (type === 'zig') {
    const hull = std(mats, 0x7b3fe4, { emissive: 0x2a1066, emissiveIntensity: 0.8 });
    const domeM = std(mats, 0xff5fd2, { emissive: 0xff2fb8, emissiveIntensity: 0.9 });
    const disc = new THREE.Mesh(G('zDisc', () => new THREE.SphereGeometry(1, 20, 12)), hull);
    disc.scale.set(1.15, 0.3, 1.15);
    const dome = new THREE.Mesh(G('zDome', () => new THREE.SphereGeometry(0.5, 14, 10)), domeM);
    dome.position.y = 0.16;
    const ring = new THREE.Group();
    const torus = new THREE.Mesh(G('zTorus', () => new THREE.TorusGeometry(1.2, 0.06, 8, 32)), basic(mats, 0xff9af0, { fog: false }));
    torus.rotation.x = Math.PI / 2;
    ring.add(torus);
    const lampGeo = G('zLamp', () => new THREE.SphereGeometry(0.11, 8, 6));
    const lampMat = basic(mats, 0xffe08a, { fog: false });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const l = new THREE.Mesh(lampGeo, lampMat);
      l.position.set(Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2);
      ring.add(l);
    }
    model.add(disc, dome, ring);
    spinners.push({ obj: ring, speed: 4.5 });
  } else {
    const hull = std(mats, 0x1fbf75, { emissive: 0x0b5a36, emissiveIntensity: 0.9, flatShading: true });
    const arm = std(mats, 0x2d8f5b, { emissive: 0x0a3a24, emissiveIntensity: 0.5 });
    const core = new THREE.Mesh(G('cCore', () => new THREE.IcosahedronGeometry(0.7, 0)), hull);
    const rotor = new THREE.Group();
    const armGeo = G('cArm', () => new THREE.BoxGeometry(2.8, 0.14, 0.34));
    const tipGeo = G('cTip', () => new THREE.SphereGeometry(0.2, 8, 6));
    const tipMat = basic(mats, 0xfff07a, { fog: false });
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(armGeo, arm);
      a.rotation.y = (i * Math.PI) / 3;
      rotor.add(a);
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(tipGeo, tipMat);
        t.position.set(Math.cos(a.rotation.y) * 1.4 * s, 0, -Math.sin(a.rotation.y) * 1.4 * s);
        rotor.add(t);
      }
    }
    const eye = new THREE.Mesh(G('cEye', () => new THREE.SphereGeometry(0.22, 10, 8)), basic(mats, 0xff4d4d, { fog: false }));
    eye.position.set(0, 0.15, -0.6);
    model.add(core, rotor, eye);
    spinners.push({ obj: rotor, speed: 5.5 });
  }

  model.rotation.y = Math.PI; // 적은 화면 아래(+Z) 쪽을 바라봐요
  model.scale.setScalar(1.25); // 멀리서도 잘 보이게 조금 키워요
  const root = new THREE.Group();
  root.add(model);
  return { root, model, mats, spinners, flame };
}

// ---------------------------------------------------------------- 보스(큰 요새)
// tier: 1부터. 단계(색깔)가 올라갈 때마다 다른 색의 새 보스가 나와요.
const BOSS_PAL = [
  { hull: 0x56627a, accent: 0xff4d5e, glow: 0xff9a5a },
  { hull: 0x3a4478, accent: 0x62e6ff, glow: 0x9ff0ff },
  { hull: 0x6a3d2e, accent: 0xffa23a, glow: 0xffd27a },
  { hull: 0x4a2f80, accent: 0xff7ad9, glow: 0xe0b8ff },
];
export function createBossModel(tier) {
  const mats = [];
  const pal = BOSS_PAL[(tier - 1) % BOSS_PAL.length];
  const model = new THREE.Group();
  const spinners = [];

  const hull = std(mats, pal.hull, { metalness: 0.6, roughness: 0.4, flatShading: true });
  const dark = std(mats, 0x1c2230, { metalness: 0.7, roughness: 0.45 });
  const accent = std(mats, pal.accent, { emissive: pal.accent, emissiveIntensity: 0.55 });
  const coreM = std(mats, pal.glow, { emissive: pal.glow, emissiveIntensity: 1.3, metalness: 0.2, roughness: 0.3 });

  // 몸통과 윗 갑판
  const body = new THREE.Mesh(G('bBody', () => new THREE.CylinderGeometry(2.6, 3.4, 1.1, 8)), hull);
  const deck = new THREE.Mesh(G('bDeck', () => new THREE.CylinderGeometry(1.5, 2.0, 0.7, 8)), dark);
  deck.position.y = 0.8;
  // 앞쪽(-Z)에서 번쩍이는 핵
  const core = new THREE.Mesh(G('bCore', () => new THREE.SphereGeometry(0.95, 18, 12)), coreM);
  core.position.set(0, 0.95, -0.9);
  model.add(body, deck, core);

  // 뒤로 젖혀진 큰 날개와 가장자리 장식
  const wing = new THREE.Mesh(G('bWing', () => wingGeo(5.4, 2.0, 0.8, -2.4, -0.6, -2.2, 0.4)), hull);
  wing.position.set(0, -0.05, 0.4);
  const trim = new THREE.Mesh(G('bTrim', () => wingGeo(5.0, 1.8, 0.5, 0.3, -0.9, -1.2, 0.46)), accent);
  trim.position.set(0, -0.05, 0.1);
  model.add(wing, trim);

  // 대포 4개
  const canGeo = G('bCan', () => new THREE.CylinderGeometry(0.2, 0.28, 1.5, 10).rotateX(Math.PI / 2));
  for (const x of [-4.2, -2.3, 2.3, 4.2]) {
    const c = new THREE.Mesh(canGeo, dark);
    c.position.set(x, 0.35, -1.0 - (Math.abs(x) > 3 ? 0 : 0.5));
    model.add(c);
  }

  // 위에서 도는 고리 두 개
  const lampGeo = G('bLamp', () => new THREE.SphereGeometry(0.13, 8, 6));
  const lampMat = basic(mats, pal.glow, { fog: false });
  [[2.2, 0.08, 1.35, 1.8], [1.5, 0.06, 1.7, -2.6]].forEach(([R, tube, y, speed], k) => {
    const ring = new THREE.Group();
    const torus = new THREE.Mesh(
      G('bTorus' + k, () => new THREE.TorusGeometry(R, tube, 8, 36)),
      basic(mats, pal.accent, { fog: false })
    );
    torus.rotation.x = Math.PI / 2;
    ring.add(torus);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const l = new THREE.Mesh(lampGeo, lampMat);
      l.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
      ring.add(l);
    }
    ring.position.y = y;
    model.add(ring);
    spinners.push({ obj: ring, speed });
  });

  // 엔진 불꽃 3개
  const flame = new THREE.Group();
  const fGeo = G('bFlame', () => new THREE.ConeGeometry(0.4, 1.8, 10));
  const fMat = glowMat(mats, pal.glow, 0.8);
  for (const x of [-1.6, 0, 1.6]) {
    const f = new THREE.Mesh(fGeo, fMat);
    f.rotation.x = Math.PI / 2;
    f.position.set(x, 0.1, 3.2);
    flame.add(f);
  }
  model.add(flame);

  model.rotation.y = Math.PI; // 화면 아래(+Z) 쪽을 바라봐요
  model.scale.setScalar(1.3); // 크게!
  const root = new THREE.Group();
  root.add(model);
  return { root, model, mats, spinners, flame, core };
}
