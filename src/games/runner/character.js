// 러너 캐릭터: 기본 도형을 이어 붙인 로우폴리 모양과 달리기/점프/슬라이딩/휘청임 동작.
// 앞쪽이 -Z 방향이고, 발바닥이 y=0 이에요.
import * as THREE from 'three';
import { glowTex } from '../../core/effects.js';
import { damp, clamp } from '../../core/util.js';

const HIP_Y = 0.965; // 서 있을 때 엉덩이 높이(모델 안쪽 단위)
const MODEL_SCALE = 0.9;

const easeOut = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);

export function createCharacter() {
  const mats = [];
  const geos = [];
  const std = (color, o = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.5, ...o });
    mats.push(m);
    return m;
  };
  const basic = (color, o = {}) => {
    const m = new THREE.MeshBasicMaterial({ color, ...o });
    mats.push(m);
    return m;
  };
  const mesh = (geo, mat) => {
    geos.push(geo);
    return new THREE.Mesh(geo, mat);
  };
  const cyl = (rt, rb, h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  const suit = std(0x232a66, { emissive: 0x0b1040, emissiveIntensity: 0.8 });
  const armor = std(0x5a63e8, { emissive: 0x1d2690, emissiveIntensity: 0.6, metalness: 0.45 });
  const dark = std(0x141735, { emissive: 0x05061a, emissiveIntensity: 0.6 });
  const helmet = std(0xe9edff, { metalness: 0.15, roughness: 0.35, emissive: 0x303a70, emissiveIntensity: 0.4 });
  const pink = basic(0xff4fc3);
  const cyan = basic(0x62e6ff);

  // 바깥 그룹(위치) > 모델(크기) > rig(찌그러짐/기울기) > hips(엉덩이)
  const group = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(MODEL_SCALE);
  group.add(model);
  const rig = new THREE.Group();
  model.add(rig);
  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  rig.add(hips);

  // ---- 골반/허리띠
  hips.add(mesh(box(0.4, 0.2, 0.27), dark));
  const belt = mesh(box(0.43, 0.05, 0.3), pink);
  belt.position.y = 0.09;
  hips.add(belt);

  // ---- 다리 (허벅지 > 정강이 > 발)
  function makeLeg(side) {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.13, -0.04, 0);
    const tm = mesh(cyl(0.1, 0.078, 0.44), suit);
    tm.position.y = -0.22;
    const shin = new THREE.Group();
    shin.position.y = -0.44;
    const sm = mesh(cyl(0.078, 0.06, 0.42), dark);
    sm.position.y = -0.21;
    const band = mesh(cyl(0.088, 0.088, 0.045), pink);
    band.position.y = -0.1;
    const foot = mesh(box(0.15, 0.09, 0.3), armor);
    foot.position.set(0, -0.42, -0.05);
    const sole = mesh(box(0.16, 0.03, 0.32), cyan);
    sole.position.set(0, -0.475, -0.05);
    shin.add(sm, band, foot, sole);
    thigh.add(tm, shin);
    hips.add(thigh);
    return { thigh, shin };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---- 윗몸 (몸통, 머리, 팔, 등 뒤 부품)
  const upper = new THREE.Group();
  upper.position.y = 0.04;
  hips.add(upper);
  const torso = mesh(box(0.48, 0.52, 0.28), armor);
  torso.position.y = 0.3;
  const waist = mesh(box(0.4, 0.14, 0.26), suit);
  waist.position.y = 0.07;
  const chest = mesh(box(0.36, 0.05, 0.02), cyan);
  chest.position.set(0, 0.45, -0.145);
  const logo = mesh(new THREE.OctahedronGeometry(0.06), pink);
  logo.scale.z = 0.3;
  logo.position.set(0, 0.32, -0.15);
  upper.add(torso, waist, chest, logo);

  const head = new THREE.Group();
  head.position.y = 0.8;
  upper.add(head);
  const hm = mesh(new THREE.IcosahedronGeometry(0.18, 0), helmet);
  hm.scale.set(1, 1.04, 1.1);
  const visor = mesh(box(0.27, 0.085, 0.09), cyan);
  visor.position.set(0, 0.01, -0.155);
  const earL = mesh(cyl(0.07, 0.07, 0.05), pink);
  earL.rotation.z = Math.PI / 2;
  earL.position.set(-0.18, 0, 0.01);
  const earR = earL.clone();
  earR.position.x = 0.18;
  const fin = mesh(box(0.03, 0.16, 0.18), pink);
  fin.position.set(0, 0.17, 0.06);
  fin.rotation.x = 0.5;
  head.add(hm, visor, earL, earR, fin);

  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.31, 0.53, 0);
    const pad = mesh(box(0.17, 0.1, 0.2), armor);
    pad.position.set(side * 0.01, 0.02, 0);
    const um = mesh(cyl(0.068, 0.055, 0.3), suit);
    um.position.y = -0.15;
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    const fm = mesh(cyl(0.056, 0.048, 0.28), armor);
    fm.position.y = -0.14;
    const glove = mesh(new THREE.IcosahedronGeometry(0.075, 0), pink);
    glove.position.y = -0.3;
    elbow.add(fm, glove);
    sh.add(pad, um, elbow);
    upper.add(sh);
    return { sh, elbow };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // 등 뒤 발광 부품: 짐 + 빛나는 줄 + 번쩍이는 빛
  const pack = new THREE.Group();
  pack.position.set(0, 0.33, 0.22);
  const pm = mesh(box(0.32, 0.42, 0.14), dark);
  const barA = mesh(box(0.05, 0.32, 0.03), pink);
  barA.position.set(-0.08, 0, 0.085);
  const barB = barA.clone();
  barB.position.x = 0.08;
  const nubA = mesh(cyl(0.04, 0.05, 0.12), cyan);
  nubA.position.set(-0.09, 0.27, 0);
  const nubB = nubA.clone();
  nubB.position.x = 0.09;
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff4fc3, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  mats.push(glowMat);
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(0.7, 0.7, 1);
  glow.position.set(0, 0.02, 0.18);
  pack.add(pm, barA, barB, nubA, nubB, glow);
  upper.add(pack);

  // ---- 동작 ----
  const a = { air: 0, slide: 0, stumbleSmooth: 0 };
  const me = {
    group,
    rig,
    mats,
    phase: 0,
    glow,
    // s: { speed, grounded, vy, sliding, roll, yaw, squash, stumble(0~1), dead(0~1), t }
    animate(dt, s) {
      me.phase += dt * (5 + s.speed * 0.33);
      const ph = me.phase;
      a.air = damp(a.air, s.grounded ? 0 : 1, 22, dt);
      a.slide = damp(a.slide, s.sliding ? 1 : 0, 20, dt);
      const wS = a.slide;
      const wA = a.air * (1 - wS);
      const wR = Math.max(0, 1 - wS - wA);
      const sn = Math.sin(ph);
      const cs = Math.cos(ph);
      const sp = clamp((s.speed - 16) / 24, 0, 1);

      // 달리기 자세
      const rTL = sn * 0.95;
      const rTR = -sn * 0.95;
      const rSL = -(0.25 + 0.95 * Math.max(0, Math.cos(ph + 0.5)));
      const rSR = -(0.25 + 0.95 * Math.max(0, Math.cos(ph + Math.PI + 0.5)));
      const rAL = -sn * 1.0;
      const rAR = sn * 1.0;
      const rEl = 1.2 + 0.2 * sn;
      const rEr = 1.2 - 0.2 * sn;

      // 공중 자세(올라갈 때는 한 다리를 앞으로 내밀고 팔을 번쩍, 내려올 때는 다리를 벌려요)
      const f = clamp(0.5 + s.vy / 24, 0, 1);
      const aTL = 0.5 + 0.7 * f;
      const aSL = -0.2 - 0.25 * f;
      const aTR = 0.05 - 0.4 * f;
      const aSR = -0.3 - 1.0 * f;
      const aAL = 1.5 + 0.8 * f;
      const aAR = 1.3 + 0.7 * f;
      const aEl = 0.5;

      // 슬라이딩 자세
      const sTL = 0.0;
      const sSL = -0.15;
      const sTR = 0.18;
      const sSR = -0.55;
      const sAL = 0.7;
      const sAR = 1.0;
      const sEl = 0.4;

      let tL = rTL * wR + aTL * wA + sTL * wS;
      let tR = rTR * wR + aTR * wA + sTR * wS;
      let kL = rSL * wR + aSL * wA + sSL * wS;
      let kR = rSR * wR + aSR * wA + sSR * wS;
      let uL = rAL * wR + aAL * wA + sAL * wS;
      let uR = rAR * wR + aAR * wA + sAR * wS;
      let eL = rEl * wR + aEl * wA + sEl * wS;
      let eR = rEr * wR + aEl * wA + sEl * wS;

      // 휘청임: 팔이 휘젓고 윗몸이 앞으로 쏠려요
      const st = s.stumble || 0;
      a.stumbleSmooth = damp(a.stumbleSmooth, st, 30, dt);
      const stw = a.stumbleSmooth;
      if (stw > 0.001) {
        uL += Math.sin(s.t * 17) * 1.6 * stw;
        uR += Math.cos(s.t * 15) * 1.6 * stw;
        tL += Math.sin(s.t * 13) * 0.35 * stw;
        tR -= Math.sin(s.t * 13) * 0.35 * stw;
      }

      // 쓰러짐
      const d = s.dead || 0;
      if (d > 0) {
        const k = easeOut(d);
        tL = 0.5 * k + tL * (1 - k);
        tR = -0.3 * k + tR * (1 - k);
        kL = -0.3 * k + kL * (1 - k);
        kR = -0.6 * k + kR * (1 - k);
        uL = -1.0 * k + uL * (1 - k);
        uR = 1.4 * k + uR * (1 - k);
      }

      legL.thigh.rotation.x = tL;
      legR.thigh.rotation.x = tR;
      legL.shin.rotation.x = kL;
      legR.shin.rotation.x = kR;
      armL.sh.rotation.x = uL;
      armR.sh.rotation.x = uR;
      armL.sh.rotation.z = -0.08 - wA * 0.25;
      armR.sh.rotation.z = 0.08 + wA * 0.25;
      armL.elbow.rotation.x = eL;
      armR.elbow.rotation.x = eR;

      // 윗몸 기울기와 엉덩이 높이
      const lean = -(0.18 + 0.12 * sp) * wR - 0.06 * wA - 0.7 * stw;
      upper.rotation.x = lean;
      upper.rotation.z = Math.sin(ph) * 0.05 * wR;
      head.rotation.x = -lean * 0.9 - 1.0 * wS + 0.05 * Math.sin(ph * 2) * wR;
      const bob = Math.abs(sn) * 0.065 * wR;
      hips.position.y = (HIP_Y + bob) * (1 - wS) + 0.34 * wS;
      hips.rotation.x = 1.4 * wS;
      hips.rotation.z = sn * 0.035 * wR;

      // 찌그러짐(착지/점프 직전은 납작, 점프 중은 길쭉), 차선 바꿀 때 기울기
      const sq = s.squash || 0;
      rig.scale.set(1 + sq * 0.45, 1 - sq, 1 + sq * 0.45);
      rig.rotation.z = (s.roll || 0) + Math.sin(s.t * 21) * 0.22 * stw;
      rig.rotation.y = s.yaw || 0;
      rig.rotation.x = d > 0 ? -easeOut(d) * 1.45 : 0;
      rig.position.y = d > 0 ? easeOut(d) * 0.3 : 0;

      // 등 뒤 불빛이 숨 쉬듯 반짝여요
      glow.material.opacity = 0.3 + 0.15 * Math.sin(s.t * 9) + sp * 0.12;
      glow.scale.setScalar(0.62 + sp * 0.22 + 0.05 * Math.sin(s.t * 14));
    },
    dispose() {
      mats.forEach((m) => m.dispose());
      geos.forEach((g) => g.dispose());
    },
  };
  return me;
}
