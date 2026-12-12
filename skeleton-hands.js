import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';

const UP_Y = new THREE.Vector3(0, 1, 0);
const PAIRS = [
  ['wrist','thumb-metacarpal'],['thumb-metacarpal','thumb-phalanx-proximal'],['thumb-phalanx-proximal','thumb-phalanx-distal'],['thumb-phalanx-distal','thumb-tip'],
  ['wrist','index-finger-metacarpal'],['index-finger-metacarpal','index-finger-phalanx-proximal'],['index-finger-phalanx-proximal','index-finger-phalanx-intermediate'],['index-finger-phalanx-intermediate','index-finger-phalanx-distal'],['index-finger-phalanx-distal','index-finger-tip'],
  ['wrist','middle-finger-metacarpal'],['middle-finger-metacarpal','middle-finger-phalanx-proximal'],['middle-finger-phalanx-proximal','middle-finger-phalanx-intermediate'],['middle-finger-phalanx-intermediate','middle-finger-phalanx-distal'],['middle-finger-phalanx-distal','middle-finger-tip'],
  ['wrist','ring-finger-metacarpal'],['ring-finger-metacarpal','ring-finger-phalanx-proximal'],['ring-finger-phalanx-proximal','ring-finger-phalanx-intermediate'],['ring-finger-phalanx-intermediate','ring-finger-phalanx-distal'],['ring-finger-phalanx-distal','ring-finger-tip'],
  ['wrist','pinky-finger-metacarpal'],['pinky-finger-metacarpal','pinky-finger-phalanx-proximal'],['pinky-finger-phalanx-proximal','pinky-finger-phalanx-intermediate'],['pinky-finger-phalanx-intermediate','pinky-finger-phalanx-distal'],['pinky-finger-phalanx-distal','pinky-finger-tip']
];
const JOINTS = [...new Set(PAIRS.flat())];

export function createSkeletonHands({ playerRig, onToggleScreen }) {
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.35, emissive: 0x0ea5e9, emissiveIntensity: 0.18 });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.6 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xc89643, roughness: 0.3, metalness: 0.85 });
  const boneGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 1, 6);
  const jointGeo = new THREE.SphereGeometry(0.0072, 8, 8);
  let armBtnFace = null, armBtnRing = null, armBtnHit = null;

  function makeArm(side) {
    const root = new THREE.Group(); root.visible = false; playerRig.add(root);
    const forearm = new THREE.Group();
    const rBone = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.25, 8), boneMat);
    rBone.rotation.x = Math.PI / 2; rBone.position.set(side === 'left' ? 0.016 : -0.016, 0, 0.13);
    const uBone = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.25, 8), boneMat);
    uBone.rotation.x = Math.PI / 2; uBone.position.set(side === 'left' ? -0.016 : 0.016, -0.004, 0.13);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0045, 8, 18), cuffMat); cuff.position.set(0, 0, 0.025);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), jointMat); elbow.position.set(0, -0.002, 0.26);
    forearm.add(rBone, uBone, cuff, elbow); root.add(forearm);

    if (side === 'left') {
      const bg = new THREE.Group(); bg.position.set(0, 0.044, 0.115);
      bg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 })));
      armBtnRing = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.005, 8, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      armBtnRing.rotation.x = Math.PI / 2; armBtnRing.position.y = 0.009; bg.add(armBtnRing);
      armBtnFace = new THREE.Mesh(new THREE.CircleGeometry(0.034, 18), new THREE.MeshBasicMaterial({ map: makePanelTex('MENU', 'TAP', '#38bdf8', '#07131f'), side: THREE.DoubleSide }));
      armBtnFace.rotation.x = -Math.PI / 2; armBtnFace.position.y = 0.012; bg.add(armBtnFace);
      armBtnHit = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
      armBtnHit.position.y = 0.015; armBtnHit.userData = { isArmToggle: true, isButton: true, onActivate: () => onToggleScreen?.() };
      bg.add(armBtnHit); forearm.add(bg);
    }
    const jMesh = {}, jPos = {};
    JOINTS.forEach(n => {
      const m = new THREE.Mesh(jointGeo, n.endsWith('-tip') ? cuffMat : jointMat);
      m.scale.setScalar(n === 'wrist' ? 1.5 : (n.endsWith('-tip') ? 0.95 : 0.85));
      root.add(m); jMesh[n] = m; jPos[n] = new THREE.Vector3();
    });
    const bMesh = PAIRS.map(() => { const m = new THREE.Mesh(boneGeo, boneMat); root.add(m); return m; });
    return { side, root, forearm, jMesh, jPos, bMesh, tipWorld: new THREE.Vector3(), active: false };
  }

  const arms = { left: makeArm('left'), right: makeArm('right') };
  const vTmp = new THREE.Vector3(), pLoc = new THREE.Vector3();

  function poseFromController(arm, grip, trig, sqz) {
    const s = arm.side === 'left' ? 1 : -1, bp = grip.position, bq = grip.quaternion;
    arm.forearm.position.copy(bp); arm.forearm.quaternion.copy(bq);
    const put = (n, x, y, z) => { pLoc.set(x, y, z).applyQuaternion(bq).add(bp); arm.jPos[n].copy(pLoc); arm.jMesh[n].position.copy(pLoc); arm.jMesh[n].visible = true; };
    put('wrist', 0, 0, 0);
    put('thumb-metacarpal', s * 0.026, -0.008, -0.028); put('thumb-phalanx-proximal', s * 0.044, -0.004, -0.056);
    put('thumb-phalanx-distal', s * 0.052, 0.002, -0.082); put('thumb-tip', s * 0.054, 0.005, -0.102);
    [{ p: 'index-finger', x: s * 0.024, l: 0.028, c: trig * 0.9 }, { p: 'middle-finger', x: s * 0.006, l: 0.031, c: sqz * 0.95 }, { p: 'ring-finger', x: s * -0.012, l: 0.029, c: sqz * 0.95 }, { p: 'pinky-finger', x: s * -0.028, l: 0.023, c: sqz * 0.95 }].forEach(f => {
      const c = f.c;
      put(f.p + '-metacarpal', f.x * 0.85, 0.004, -0.048); put(f.p + '-phalanx-proximal', f.x, 0.006, -0.088);
      const y1 = 0.004 - c * 0.024, z1 = -0.088 - f.l * (1 - c * 0.35); put(f.p + '-phalanx-intermediate', f.x, y1, z1);
      const y2 = y1 - c * 0.028, z2 = z1 - f.l * 0.85 * (1 - c * 0.65); put(f.p + '-phalanx-distal', f.x, y2, z2);
      put(f.p + '-tip', f.x, y2 - c * 0.018, z2 - f.l * 0.72 * (1 - c * 0.82));
    });
  }

  function alignBones(arm) {
    for (let i = 0; i < PAIRS.length; i++) {
      const [a, b] = PAIRS[i], cyl = arm.bMesh[i];
      if (!arm.jMesh[a].visible || !arm.jMesh[b].visible) { cyl.visible = false; continue; }
      vTmp.subVectors(arm.jPos[b], arm.jPos[a]); const len = vTmp.length();
      if (len > 0.003 && len < 0.35) {
        cyl.visible = true; cyl.position.copy(arm.jPos[a]).addScaledVector(vTmp, 0.5);
        cyl.scale.set(1, len, 1); cyl.quaternion.setFromUnitVectors(UP_Y, vTmp.divideScalar(len));
      } else cyl.visible = false;
    }
  }

  function update(session, grips, hands) {
    ['left', 'right'].forEach(side => {
      const arm = arms[side]; let src = null;
      if (session) { for (const s of session.inputSources) { if (s.handedness === side) { src = s; break; } } }
      if (!src) { arm.root.visible = false; arm.active = false; return; }
      if (src.hand) {
        const hand = hands.find(h => h.userData.connected && h.userData.side === side), j = hand?.joints, w = j?.['wrist'];
        if (!w || !w.visible || w.position.lengthSq() < 0.00001) { arm.root.visible = false; arm.active = false; return; }
        arm.root.visible = true; arm.active = true;
        arm.forearm.position.copy(w.position); arm.forearm.quaternion.copy(w.quaternion);
        JOINTS.forEach(n => { const jt = j[n]; if (jt && jt.visible && jt.position.lengthSq() > 0.00001) { arm.jPos[n].copy(jt.position); arm.jMesh[n].position.copy(jt.position); arm.jMesh[n].visible = true; } else arm.jMesh[n].visible = false; });
        alignBones(arm); arm.jMesh['index-finger-tip'].getWorldPosition(arm.tipWorld);
      } else {
        const grip = grips.find(g => g.userData.connected && g.userData.side === side);
        if (!grip || grip.position.lengthSq() < 0.00001) { arm.root.visible = false; arm.active = false; return; }
        arm.root.visible = true; arm.active = true;
        poseFromController(arm, grip, src.gamepad?.buttons?.[0]?.value || 0, src.gamepad?.buttons?.[1]?.value || 0);
        alignBones(arm); arm.jMesh['index-finger-tip'].getWorldPosition(arm.tipWorld);
      }
    });
  }

  function setScreenOpenVisual(isOpen) {
    if (armBtnRing) armBtnRing.material.color.setHex(isOpen ? 0xfbbf24 : 0x38bdf8);
    if (armBtnFace) { armBtnFace.material.map?.dispose(); armBtnFace.material.map = makePanelTex(isOpen ? 'CLOSE' : 'MENU', isOpen ? 'SCREEN' : 'OPEN', isOpen ? '#fbbf24' : '#38bdf8', '#07131f'); armBtnFace.material.needsUpdate = true; }
  }
  return {
    arms, update, setScreenOpenVisual,
    getArmButtonHit: () => (arms.left.active && armBtnHit ? [armBtnHit] : []),
    getRightTipWorld: () => (arms.right.active ? arms.right.tipWorld : null),
    getLeftBtnWorld: (out) => (arms.left.active && armBtnHit ? armBtnHit.getWorldPosition(out) : null)
  };
}