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

export function createSkeletonHands({ playerRig, onToggleScreen, onTogglePowers, onEmergencyAbort }) {
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.35, emissive: 0x0ea5e9, emissiveIntensity: 0.16 });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, roughness: 0.25, metalness: 0.6 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xc89643, roughness: 0.3, metalness: 0.85 });
  const ctrlBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
  const boneGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 1, 6);
  const jointGeo = new THREE.SphereGeometry(0.0068, 8, 8);
  let armBtnFace = null, armBtnRing = null, armBtnHit = null;
  let pwrBtnFace = null, pwrBtnRing = null, pwrBtnHit = null;
  let abortBtnHit = null;

  function makeArm(side) {
    const root = new THREE.Group(); root.visible = false; playerRig.add(root);
    const cuffAnchor = new THREE.Group();
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0045, 8, 18), cuffMat);
    cuff.position.set(0, 0, 0.04); cuffAnchor.add(cuff);

    const bg = new THREE.Group(); bg.position.set(0, 0.044, 0.09);
    bg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.040, 0.018, 16), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 })));
    if (side === 'left') {
      armBtnRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0045, 8, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      armBtnRing.rotation.x = Math.PI / 2; armBtnRing.position.y = 0.008; bg.add(armBtnRing);
      armBtnFace = new THREE.Mesh(new THREE.CircleGeometry(0.032, 18), new THREE.MeshBasicMaterial({ map: makePanelTex('MENU', 'TAP', '#38bdf8', '#07131f'), side: THREE.DoubleSide }));
      armBtnFace.rotation.x = -Math.PI / 2; armBtnFace.position.y = 0.011; bg.add(armBtnFace);
      armBtnHit = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
      armBtnHit.position.y = 0.012; armBtnHit.userData = { isArmToggle: true, isButton: true, onActivate: () => onToggleScreen?.() };
      bg.add(armBtnHit);
    } else {
      pwrBtnRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0045, 8, 20), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      pwrBtnRing.rotation.x = Math.PI / 2; pwrBtnRing.position.y = 0.008; bg.add(pwrBtnRing);
      pwrBtnFace = new THREE.Mesh(new THREE.CircleGeometry(0.032, 18), new THREE.MeshBasicMaterial({ map: makePanelTex('POWERS', 'ZERO-G', '#fde047', '#1a1105'), side: THREE.DoubleSide }));
      pwrBtnFace.rotation.x = -Math.PI / 2; pwrBtnFace.position.y = 0.011; bg.add(pwrBtnFace);
      pwrBtnHit = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
      pwrBtnHit.position.y = 0.012; pwrBtnHit.userData = { isPowersToggle: true, isButton: true, onActivate: () => onTogglePowers?.() };
      bg.add(pwrBtnHit);

      // Second Right-Arm Safety Button: EMERGENCY ABORT (All Powers OFF + Warp to Capaldi Room)
      const ab = new THREE.Group(); ab.position.set(0, 0.044, 0.178);
      ab.add(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.036, 0.018, 16), new THREE.MeshStandardMaterial({ color: 0x26080d, roughness: 0.35, metalness: 0.8 })));
      const abRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0048, 8, 20), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
      abRing.rotation.x = Math.PI / 2; abRing.position.y = 0.008; ab.add(abRing);
      const abFace = new THREE.Mesh(new THREE.CircleGeometry(0.028, 18), new THREE.MeshBasicMaterial({ map: makePanelTex('ABORT', 'TARDIS', '#f43f5e', '#1f050a'), side: THREE.DoubleSide }));
      abFace.rotation.x = -Math.PI / 2; abFace.position.y = 0.011; ab.add(abFace);
      abortBtnHit = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
      abortBtnHit.position.y = 0.012; abortBtnHit.userData = { isAbortBtn: true, isButton: true, onActivate: () => onEmergencyAbort?.() };
      ab.add(abortBtnHit); cuffAnchor.add(ab);
    }
    cuffAnchor.add(bg); root.add(cuffAnchor);

    const ctrlVisual = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.115, 10), ctrlBodyMat);
    handle.rotation.x = Math.PI / 2 + 0.32; handle.position.set(0, -0.025, 0.015); ctrlVisual.add(handle);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.030, 0.024, 16), ctrlBodyMat);
    head.position.set(0, 0.012, -0.035); ctrlVisual.add(head);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0038, 8, 20), new THREE.MeshBasicMaterial({ color: side === 'left' ? 0x38bdf8 : 0xfde047 }));
    glowRing.rotation.x = Math.PI / 2; glowRing.position.set(0, 0.024, -0.035); ctrlVisual.add(glowRing);
    const trigMesh = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.012), cuffMat);
    trigMesh.position.set(0, -0.012, -0.048); ctrlVisual.add(trigMesh);
    root.add(ctrlVisual);

    const handVisual = new THREE.Group();
    const jMesh = {}, jPos = {};
    JOINTS.forEach(n => {
      const m = new THREE.Mesh(jointGeo, n.endsWith('-tip') ? cuffMat : jointMat);
      m.scale.setScalar(n === 'wrist' ? 1.4 : (n.endsWith('-tip') ? 0.9 : 0.82));
      handVisual.add(m); jMesh[n] = m; jPos[n] = new THREE.Vector3();
    });
    const bMesh = PAIRS.map(() => { const m = new THREE.Mesh(boneGeo, boneMat); handVisual.add(m); return m; });
    root.add(handVisual);
    return { side, root, cuffAnchor, ctrlVisual, handVisual, trigMesh, jMesh, jPos, bMesh, tipWorld: new THREE.Vector3(), wristWorld: new THREE.Vector3(), active: false, mode: 'none', truePinch: false };
  }

  const arms = { left: makeArm('left'), right: makeArm('right') };
  const vTmp = new THREE.Vector3();
  function alignBones(arm) {
    for (let i = 0; i < PAIRS.length; i++) {
      const [a, b] = PAIRS[i], cyl = arm.bMesh[i];
      if (!arm.jMesh[a].visible || !arm.jMesh[b].visible) { cyl.visible = false; continue; }
      vTmp.subVectors(arm.jPos[b], arm.jPos[a]); const len = vTmp.length();
      if (len > 0.003 && len < 0.35) { cyl.visible = true; cyl.position.copy(arm.jPos[a]).addScaledVector(vTmp, 0.5); cyl.scale.set(1, len, 1); cyl.quaternion.setFromUnitVectors(UP_Y, vTmp.divideScalar(len)); }
      else cyl.visible = false;
    }
  }

  function update(session, grips, hands) {
    ['left', 'right'].forEach(side => {
      const arm = arms[side]; let src = null;
      if (session) { for (const s of session.inputSources) { if (s.handedness === side) { src = s; break; } } }
      if (!src) { arm.root.visible = false; arm.active = false; arm.mode = 'none'; arm.truePinch = false; return; }
      if (src.hand) {
        const hand = hands.find(h => h.userData.connected && h.userData.side === side), j = hand?.joints, w = j?.['wrist'];
        if (!w || !w.visible || w.position.lengthSq() < 0.00001) { arm.root.visible = false; arm.active = false; arm.truePinch = false; return; }
        arm.root.visible = true; arm.active = true; arm.mode = 'hand'; arm.ctrlVisual.visible = false; arm.handVisual.visible = true;
        arm.cuffAnchor.position.copy(w.position); arm.cuffAnchor.quaternion.copy(w.quaternion);
        JOINTS.forEach(n => { const jt = j[n]; if (jt && jt.visible && jt.position.lengthSq() > 0.00001) { arm.jPos[n].copy(jt.position); arm.jMesh[n].position.copy(jt.position); arm.jMesh[n].visible = true; } else arm.jMesh[n].visible = false; });
        alignBones(arm);
        arm.jMesh['index-finger-tip'].getWorldPosition(arm.tipWorld); arm.jMesh['wrist'].getWorldPosition(arm.wristWorld);
        const th = j['thumb-tip'], idx = j['index-finger-tip'];
        arm.truePinch = !!(th && idx && th.visible && idx.visible && th.position.distanceTo(idx.position) < 0.019);
      } else {
        const grip = grips.find(g => g.userData.connected && g.userData.side === side);
        if (!grip || grip.position.lengthSq() < 0.00001) { arm.root.visible = false; arm.active = false; return; }
        arm.root.visible = true; arm.active = true; arm.mode = 'controller'; arm.truePinch = true;
        arm.ctrlVisual.visible = true; arm.handVisual.visible = false;
        arm.ctrlVisual.position.copy(grip.position); arm.ctrlVisual.quaternion.copy(grip.quaternion);
        arm.cuffAnchor.position.copy(grip.position); arm.cuffAnchor.quaternion.copy(grip.quaternion);
        arm.trigMesh.position.z = -0.048 + (src.gamepad?.buttons?.[0]?.value || 0) * 0.012;
        arm.ctrlVisual.getWorldPosition(arm.wristWorld);
        arm.tipWorld.set(0, 0.012, -0.065).applyQuaternion(grip.quaternion).add(grip.position); playerRig.localToWorld(arm.tipWorld);
      }
    });
  }

  function setScreenOpenVisual(isOpen) {
    if (armBtnRing) armBtnRing.material.color.setHex(isOpen ? 0xfbbf24 : 0x38bdf8);
    if (armBtnFace) { armBtnFace.material.map?.dispose(); armBtnFace.material.map = makePanelTex(isOpen ? 'CLOSE' : 'MENU', isOpen ? 'SCREEN' : 'OPEN', isOpen ? '#fbbf24' : '#38bdf8', '#07131f'); armBtnFace.material.needsUpdate = true; }
  }
  function setPowersOpenVisual(isOpen) {
    if (pwrBtnRing) pwrBtnRing.material.color.setHex(isOpen ? 0xc084fc : 0xfde047);
    if (pwrBtnFace) { pwrBtnFace.material.map?.dispose(); pwrBtnFace.material.map = makePanelTex(isOpen ? 'CLOSE' : 'POWERS', isOpen ? 'POWERS' : 'ZERO-G', isOpen ? '#c084fc' : '#fde047', '#1a1105'); pwrBtnFace.material.needsUpdate = true; }
  }

  return {
    arms, update, setScreenOpenVisual, setPowersOpenVisual,
    isTruePinch: (side) => !!arms[side]?.truePinch,
    isHandRaised: (side, headY) => !!(arms[side]?.active && (arms[side].mode === 'controller' || arms[side].wristWorld.y > headY - 0.36)),
    getArmButtonHit: () => (arms.left.active && armBtnHit ? [armBtnHit] : []),
    getPowersButtonHit: () => (arms.right.active ? [pwrBtnHit, abortBtnHit].filter(Boolean) : []),
    getRightTipWorld: () => (arms.right.active ? arms.right.tipWorld : null),
    getLeftTipWorld: () => (arms.left.active ? arms.left.tipWorld : null),
    getLeftBtnWorld: (out) => (arms.left.active && armBtnHit ? armBtnHit.getWorldPosition(out) : null),
    getRightBtnWorld: (out) => (arms.right.active && pwrBtnHit ? pwrBtnHit.getWorldPosition(out) : null),
    getRightAbortBtnWorld: (out) => (arms.right.active && abortBtnHit ? abortBtnHit.getWorldPosition(out) : null)
  };
}