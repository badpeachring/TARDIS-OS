import * as THREE from 'three';

const POWER_META = [
  ['thrusters', '1. PALM THRUSTERS', 'TRIGGER / JETS',   '#fbbf24'],
  ['grapple',   '4. GRAPPLE WEBS',    'GRIP -> REEL',     '#22d3ee'],
  ['slingshot', '5. SLINGSHOT',       'BOTH TRIGGERS',    '#f97316'],
  ['wallGrab',  '8. WALL PUSH-OFF',   'GRIP NEAR WALL',   '#a78bfa'],
  ['swim',      '9. SPACE SWIM',      'PADDLE ARMS',      '#38bdf8'],
  ['glider',    '10. WINGSUIT GLIDE', 'SPREAD ARMS',      '#34d399'],
  ['airBrake',  '11. AIR-BRAKE',      'HANDS TOGETHER',   '#fb7185'],
  ['crossbow',  '12. BLINK CROSSBOW', '3D BOW + TRIG',    '#fde047'],
  ['gravOrb',   '14. GRAVITY ORB',    'CURVE FLIGHT',     '#c084fc'],
  ['magBoots',  '15. MAG BOOTS',      'SNAP TO FLOORS',   '#4ade80']
];

function buildCrossbowMesh() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.9 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const boltGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  // Stock & rail
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.36), dark).translateZ(-0.10));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.34), gold).translateY(0.035).translateZ(-0.11));
  // Handle
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.045), dark);
  grip.position.set(0, -0.06, 0.03); grip.rotation.x = 0.28; g.add(grip);
  // Swept obsidian & gold bow limbs
  [-1, 1].forEach(s => {
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.038), dark);
    limb.position.set(s * 0.13, 0.025, -0.22); limb.rotation.y = -s * 0.34; g.add(limb);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), glow);
    tip.position.set(s * 0.24, 0.025, -0.18); g.add(tip);
  });
  // Glowing energy bowstring
  const strGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.24, 0.025, -0.18), new THREE.Vector3(0, 0.025, -0.04), new THREE.Vector3(0.24, 0.025, -0.18)]);
  g.add(new THREE.Line(strGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
  // Loaded luminous blink bolt
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.28, 6), boltGlow);
  bolt.rotation.x = Math.PI / 2; bolt.position.set(0, 0.044, -0.17); g.add(bolt);
  g.visible = false;
  return g;
}

export function createZeroGSystem({ scene, playerRig, camera, onSound, onStatus }) {
  const powers = {
    thrusters: true, grapple: true, slingshot: true, wallGrab: true,
    swim: false, glider: false, airBrake: true, crossbow: false, gravOrb: false, magBoots: false
  };
  let pureDrift = true; // True 0.0G inertia vs gentle comfort dampening
  const velocity = new THREE.Vector3();
  let activeSpace = false;

  // === FLOATING RIGHT-ARM POWERS CONSOLE ===
  const cw = 1024, ch = 760, pw = 0.72, ph = 0.53;
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const panelTex = new THREE.CanvasTexture(canvas); panelTex.colorSpace = THREE.SRGBColorSpace; panelTex.anisotropy = 4; panelTex.userData = { shared: true };
  const panelGroup = new THREE.Group(); panelGroup.visible = false;
  panelGroup.add(new THREE.Mesh(new THREE.BoxGeometry(pw + 0.03, ph + 0.03, 0.014), new THREE.MeshStandardMaterial({ color: 0x0b0e17, roughness: 0.35, metalness: 0.85 })).translateZ(-0.01));
  panelGroup.add(new THREE.Mesh(new THREE.BoxGeometry(pw + 0.044, ph + 0.044, 0.01), new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.9 })).translateZ(-0.014));
  const panelScreen = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: panelTex, transparent: true, opacity: 0.97, side: THREE.DoubleSide }));
  panelScreen.position.z = 0.004; panelGroup.add(panelScreen); scene.add(panelGroup);
  const regions = [];
  panelScreen.userData = {
    isUiPanel: true, width: pw, height: ph,
    handleUv: (uv) => {
      const px = uv.x * cw, py = (1 - uv.y) * ch;
      for (let i = regions.length - 1; i >= 0; i--) { const r = regions[i]; if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) { r.fn(); return true; } }
      return false;
    }
  };

  function drawBtn(x, y, w, h, label, sub, accent, active, fn) {
    ctx.save(); ctx.fillStyle = active ? accent : 'rgba(15, 20, 32, 0.94)'; ctx.strokeStyle = accent; ctx.lineWidth = active ? 5 : 3;
    ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, 12); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = active ? '#09090b' : '#f8fafc'; ctx.font = '900 21px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, sub ? y + h * 0.36 : y + h * 0.52);
    if (sub) { ctx.fillStyle = active ? '#18181b' : accent; ctx.font = 'bold 15px monospace'; ctx.fillText(sub, x + w / 2, y + h * 0.72); }
    ctx.restore(); if (fn) regions.push({ x, y, w, h, fn });
  }

  function drawPowersPanel() {
    regions.length = 0;
    ctx.fillStyle = 'rgba(8, 11, 20, 0.97)'; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#14111d'; ctx.fillRect(0, 0, cw, 76);
    ctx.fillStyle = '#fde047'; ctx.font = '900 26px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('ZERO-G POWERS CONSOLE', 24, 46);
    drawBtn(606, 12, 194, 52, 'FULL STOP', '', '#fb7185', false, () => { fullStop(); drawPowersPanel(); });
    drawBtn(812, 12, 190, 52, 'CLOSE [A]', '', '#f43f5e', false, () => hidePowersPanel());

    POWER_META.forEach(([key, lbl, sub, col], i) => {
      const c = i % 2, r = Math.floor(i / 2), on = !!powers[key];
      drawBtn(22 + c * 496, 92 + r * 98, 482, 86, lbl, (on ? 'ON • ' : 'OFF • ') + sub, col, on, () => togglePower(key));
    });

    drawBtn(22, 590, 236, 86, pureDrift ? 'DRIFT: 0G' : 'DRIFT: SOFT', 'TAP TO FLIP', '#38bdf8', pureDrift, () => { pureDrift = !pureDrift; onSound?.(540, 0.06); drawPowersPanel(); });
    drawBtn(270, 590, 236, 86, gravOrb.active ? 'CLEAR ORB' : 'THROW ORB', 'GRAVITY WELL', '#c084fc', gravOrb.active, () => {
      if (gravOrb.active) clearGravOrb();
      else { const p = new THREE.Vector3(), d = new THREE.Vector3(); camera.getWorldPosition(p); camera.getWorldDirection(d); throwGravOrb(p, d); }
      drawPowersPanel();
    });
    drawBtn(518, 590, 236, 86, 'ALL OFF', 'CLEAR POWERS', '#f43f5e', false, () => { Object.keys(powers).forEach(k => { powers[k] = false; }); fullStop(); onSound?.(280, 0.08); drawPowersPanel(); });
    drawBtn(766, 590, 236, 86, 'RESET SPAWN', 'PLAZA + 1:1', '#fbbf24', false, () => { fullStop(); playerRig.scale.setScalar(1); playerRig.position.set(0, 0.38, 21.5); onSound?.(680, 0.08); onStatus?.('Returned to TARDIS Plaza'); });

    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, ch - 66, cw, 66);
    ctx.fillStyle = '#bae6fd'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'left';
    ctx.fillText('SPEED: ' + velocity.length().toFixed(1) + ' m/s  |  ALT: ' + playerRig.position.y.toFixed(1) + 'm  |  GRAVITY: ' + (powers.magBoots ? 'MAG-BOOTS' : '0.00 G'), 22, ch - 26);
    panelTex.needsUpdate = true;
  }

  function summonPowersPanel(headPos, headDir) {
    const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize();
    panelGroup.position.set(headPos.x + f.x * 0.88, Math.max(0.8, headPos.y - 0.06), headPos.z + f.z * 0.88);
    panelGroup.lookAt(headPos.x, headPos.y - 0.02, headPos.z);
    panelGroup.visible = true; drawPowersPanel(); onSound?.(720, 0.07);
  }
  function hidePowersPanel() { panelGroup.visible = false; }
  function togglePowersPanel(headPos, headDir) { if (panelGroup.visible) { hidePowersPanel(); onSound?.(420, 0.06); } else summonPowersPanel(headPos, headDir); }

  // === 3D VISUAL PROPS FOR POWERS ===
  const crossbow = buildCrossbowMesh(); scene.add(crossbow);
  const blinkMarker = new THREE.Group(); blinkMarker.visible = false;
  const bmRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 24), new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })); bmRing.rotation.x = -Math.PI / 2; blinkMarker.add(bmRing);
  blinkMarker.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 })).translateY(0.9));
  scene.add(blinkMarker);

  const grappleGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const grappleLine = new THREE.Line(grappleGeo, new THREE.LineBasicMaterial({ color: 0x22d3ee })); grappleLine.visible = false; scene.add(grappleLine);

  const slingGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const slingLine = new THREE.Line(slingGeo, new THREE.LineBasicMaterial({ color: 0xf97316 })); slingLine.visible = false; scene.add(slingLine);
  const slingOrb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfde047 })); slingOrb.visible = false; scene.add(slingOrb);

  const gravOrbGroup = new THREE.Group(); gravOrbGroup.visible = false;
  gravOrbGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), new THREE.MeshBasicMaterial({ color: 0x1e0b36 })));
  const gravRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: 0xc084fc })); gravRing.rotation.x = Math.PI / 2; gravOrbGroup.add(gravRing);
  scene.add(gravOrbGroup);
  const gravOrb = { active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3() };

  const coneGeo = new THREE.ConeGeometry(0.045, 0.24, 8); coneGeo.rotateX(-Math.PI / 2);
  const jetCones = {
    left: new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })), 
    right: new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78 }))
  };
  jetCones.left.visible = false; jetCones.right.visible = false; scene.add(jetCones.left, jetCones.right);

  // === RUNTIME STATE ===
  const grapple = { active: false, side: null, anchor: new THREE.Vector3(), lastDist: 0, ctrl: null };
  const slingshot = { active: false, anchor: new THREE.Vector3() };
  const wallGrab = { active: false, side: null, grabPos: new THREE.Vector3(), lastHand: new THREE.Vector3(), handVel: new THREE.Vector3() };
  const prevHandPos = { left: new THREE.Vector3(), right: new THREE.Vector3(), hasL: false, hasR: false };
  const triggerDown = { left: false, right: false };
  const gripLatched = { left: false, right: false };
  let lastBlinkTarget = new THREE.Vector3(), hasBlinkTarget = false, lastUiTick = 0;

  function fullStop() {
    velocity.set(0, 0, 0);
    grapple.active = false; grappleLine.visible = false;
    slingshot.active = false; slingLine.visible = false; slingOrb.visible = false;
    wallGrab.active = false;
    onSound?.(320, 0.08); onStatus?.('Air-Brake: 0.0 m/s');
  }
  function disableAllPowers() {
    Object.keys(powers).forEach(k => { powers[k] = false; });
    clearGravOrb(); fullStop(); hideAllVisuals(); hidePowersPanel(); drawPowersPanel();
  }
  function togglePower(key) {
    if (!(key in powers)) return;
    powers[key] = !powers[key];
    if (key === 'magBoots' && powers.magBoots) velocity.set(0, 0, 0);
    if (key === 'crossbow' && !powers.crossbow) { crossbow.visible = false; blinkMarker.visible = false; }
    if (key === 'gravOrb' && !powers.gravOrb) clearGravOrb();
    onSound?.(powers[key] ? 740 : 380, 0.06);
    onStatus?.(key.toUpperCase() + ': ' + (powers[key] ? 'ON' : 'OFF'));
    drawPowersPanel();
  }
  function throwGravOrb(origin, dir) {
    powers.gravOrb = true;
    gravOrb.active = true;
    gravOrb.pos.copy(origin).addScaledVector(dir, 2.2);
    gravOrb.vel.copy(dir).multiplyScalar(14);
    gravOrbGroup.position.copy(gravOrb.pos);
    gravOrbGroup.visible = true;
    onSound?.(640, 0.12); onStatus?.('Gravity Well Orb Deployed!');
  }
  function clearGravOrb() { gravOrb.active = false; gravOrbGroup.visible = false; onSound?.(300, 0.08); }

  function hideAllVisuals() {
    crossbow.visible = false; blinkMarker.visible = false;
    grappleLine.visible = false; slingLine.visible = false; slingOrb.visible = false;
    jetCones.left.visible = false; jetCones.right.visible = false;
    gravOrbGroup.visible = false;
  }

  function onSelectStart(ctrl, raycaster, env, roomGroup) {
    if (!activeSpace) return false;
    const side = ctrl.userData.side;
    triggerDown[side] = true;
    // #5 Dual-Hand Slingshot triggers if BOTH triggers are held
    if (powers.slingshot && triggerDown.left && triggerDown.right) {
      slingshot.active = true;
      slingshot.anchor.copy(raycaster.ray.origin);
      slingOrb.position.copy(slingshot.anchor); slingOrb.visible = true; slingLine.visible = true;
      onSound?.(520, 0.08); onStatus?.('Slingshot Locked — Pull & Release!');
      return true;
    }
    // #12 Blink Crossbow fires from right hand
    if (powers.crossbow && side === 'right' && hasBlinkTarget) {
      playerRig.position.copy(lastBlinkTarget);
      velocity.multiplyScalar(0.25);
      onSound?.(880, 0.11); onStatus?.('Crossbow Blink!');
      return true;
    }
    return false;
  }
  function onSelectEnd(ctrl) {
    const side = ctrl.userData.side;
    triggerDown[side] = false;
    if (slingshot.active && (!triggerDown.left || !triggerDown.right)) {
      const handPos = new THREE.Vector3(); ctrl.getWorldPosition(handPos);
      const launchVec = slingshot.anchor.clone().sub(handPos);
      if (launchVec.length() > 0.12) {
        velocity.addScaledVector(launchVec, 24);
        onSound?.(820, 0.12); onStatus?.('Slingshot Launch!');
      }
      slingshot.active = false; slingLine.visible = false; slingOrb.visible = false;
    }
  }

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), qTmp = new THREE.Quaternion(), mTmp = new THREE.Matrix4();
  const lPos = new THREE.Vector3(), rPos = new THREE.Vector3(), fwd = new THREE.Vector3(), rightV = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0);

  function update({ now, dt, isXR, env, roomGroup, session, controllers, skeletonHands, raycaster, headW, seatedBoost }) {
    activeSpace = !!(env && env.isFreeRoamSpace);
    if (!activeSpace) { hideAllVisuals(); velocity.set(0, 0, 0); return; }
    if (!isXR) { crossbow.visible = false; blinkMarker.visible = false; jetCones.left.visible = false; jetCones.right.visible = false; return; }

    const lCtrl = controllers.find(c => c.userData.connected && c.userData.side === 'left');
    const rCtrl = controllers.find(c => c.userData.connected && c.userData.side === 'right');
    if (lCtrl) lCtrl.getWorldPosition(lPos); if (rCtrl) rCtrl.getWorldPosition(rPos);

    // Track hand velocities for #8 Wall Push-Off and #9 Space Swimming
    const lVel = new THREE.Vector3(), rVel = new THREE.Vector3();
    if (lCtrl && prevHandPos.hasL && dt > 0.001) lVel.subVectors(lPos, prevHandPos.left).divideScalar(dt);
    if (rCtrl && prevHandPos.hasR && dt > 0.001) rVel.subVectors(rPos, prevHandPos.right).divideScalar(dt);
    if (lCtrl) { prevHandPos.left.copy(lPos); prevHandPos.hasL = true; }
    if (rCtrl) { prevHandPos.right.copy(rPos); prevHandPos.hasR = true; }

    // Read controller grip & trigger values
    let lGrip = false, rGrip = false, lTrig = triggerDown.left, rTrig = triggerDown.right;
    if (session) {
      for (const src of session.inputSources) {
        if (src.hand || !src.gamepad) continue;
        const btns = src.gamepad.buttons;
        if (src.handedness === 'left') { lTrig = lTrig || (btns[0]?.value > 0.55); lGrip = (btns[1]?.value > 0.55); }
        if (src.handedness === 'right') { rTrig = rTrig || (btns[0]?.value > 0.55); rGrip = (btns[1]?.value > 0.55); }
      }
    }

    // #12 Blink Crossbow Visual & Target Preview
    crossbow.visible = !!(powers.crossbow && rCtrl);
    hasBlinkTarget = false;
    if (crossbow.visible && rCtrl) {
      rCtrl.getWorldPosition(v1); rCtrl.getWorldQuaternion(qTmp);
      crossbow.position.copy(v1); crossbow.quaternion.copy(qTmp);
      mTmp.identity().extractRotation(rCtrl.matrixWorld);
      v2.set(0, 0, -1).applyMatrix4(mTmp).normalize();
      raycaster.ray.origin.copy(v1); raycaster.ray.direction.copy(v2);
      const hits = raycaster.intersectObjects([roomGroup], true).filter(h => h.object.isMesh && h.distance > 1.5 && h.distance < 135);
      if (hits.length) lastBlinkTarget.copy(hits[0].point).addScaledVector(v2, -1.2);
      else lastBlinkTarget.copy(v1).addScaledVector(v2, 34);
      blinkMarker.position.copy(lastBlinkTarget); blinkMarker.visible = true; bmRing.rotation.z += dt * 2.5;
      hasBlinkTarget = true;
    } else blinkMarker.visible = false;

    // #4 Grapple Webs & #8 Wall Grab on Grip Press
    [['left', lCtrl, lGrip, lPos, lVel], ['right', rCtrl, rGrip, rPos, rVel]].forEach(([side, ctrl, gDown, hPos, hVel]) => {
      if (!ctrl) return;
      if (gDown && !gripLatched[side]) {
        // First check #8 Wall Grab if near any surface
        let grabbedWall = false;
        if (powers.wallGrab) {
          for (const dir of [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)]) {
            raycaster.ray.origin.copy(hPos); raycaster.ray.direction.copy(dir);
            const wh = raycaster.intersectObjects([roomGroup], true).filter(h => h.object.isMesh && h.distance < 1.1);
            if (wh.length) {
              wallGrab.active = true; wallGrab.side = side; wallGrab.grabPos.copy(hPos);
              velocity.set(0, 0, 0); grabbedWall = true; onSound?.(420, 0.05); break;
            }
          }
        }
        // Otherwise fire #4 Grapple Web
        if (!grabbedWall && powers.grapple) {
          mTmp.identity().extractRotation(ctrl.matrixWorld);
          raycaster.ray.origin.copy(hPos); raycaster.ray.direction.set(0, 0, -1).applyMatrix4(mTmp).normalize();
          const gh = raycaster.intersectObjects([roomGroup], true).filter(h => h.object.isMesh && h.distance > 1.5 && h.distance < 185);
          if (gh.length) {
            grapple.active = true; grapple.side = side; grapple.ctrl = ctrl; grapple.anchor.copy(gh[0].point);
            grapple.lastDist = hPos.distanceTo(grapple.anchor); grappleLine.visible = true;
            onSound?.(760, 0.09); onStatus?.('Web Attached! Pull to reel');
          }
        }
        // Or flick right grip to toss #14 Gravity Well Orb if nothing hit
        if (!grabbedWall && !grapple.active && powers.gravOrb && side === 'right') {
          mTmp.identity().extractRotation(ctrl.matrixWorld);
          v2.set(0, 0, -1).applyMatrix4(mTmp).normalize();
          throwGravOrb(hPos, v2);
        }
      }
      if (!gDown && gripLatched[side]) {
        if (wallGrab.active && wallGrab.side === side) {
          wallGrab.active = false;
          velocity.copy(hVel).multiplyScalar(-1.55);
          onSound?.(620, 0.07); onStatus?.('Wall Push-Off!');
        }
        if (grapple.active && grapple.side === side) { grapple.active = false; grappleLine.visible = false; }
      }
      gripLatched[side] = gDown;
    });

    // Active #8 Wall Grab hold
    if (wallGrab.active) {
      const curH = wallGrab.side === 'left' ? lPos : rPos;
      playerRig.position.addScaledVector(wallGrab.grabPos.clone().sub(curH), 0.35);
      velocity.set(0, 0, 0);
    }

    // Active #4 Grapple Web reel & swing physics
    if (grapple.active && grapple.ctrl) {
      const curH = grapple.side === 'left' ? lPos : rPos;
      grappleGeo.setFromPoints([curH, grapple.anchor]);
      const toAnchor = grapple.anchor.clone().sub(curH), dist = toAnchor.length();
      if (dist > 1.2) {
        toAnchor.divideScalar(dist);
        const pullSpeed = Math.max(0, dist - grapple.lastDist);
        velocity.addScaledVector(toAnchor, (11.5 + pullSpeed * 28) * dt);
      } else { grapple.active = false; grappleLine.visible = false; }
      grapple.lastDist = dist;
    }

    // Active #5 Slingshot bowstring visual
    if (slingshot.active && rCtrl) {
      slingGeo.setFromPoints([slingshot.anchor, rPos]);
    }

    // #1 Iron Man Palm Thrusters (when not using Crossbow/Slingshot and not in Mag-Boots)
    jetCones.left.visible = false; jetCones.right.visible = false;
    if (powers.thrusters && !slingshot.active && !wallGrab.active) {
      [['left', lCtrl, lTrig], ['right', rCtrl, rTrig && !powers.crossbow]].forEach(([side, ctrl, active]) => {
        if (!ctrl || !active || panelGroup.visible) return;
        ctrl.getWorldPosition(v1); ctrl.getWorldQuaternion(qTmp);
        mTmp.identity().extractRotation(ctrl.matrixWorld);
        // Thrust fires opposite to palm/controller forward direction
        v2.set(0, 0, 1).applyMatrix4(mTmp).normalize();
        velocity.addScaledVector(v2, 18.5 * playerRig.scale.x * dt);
        const cone = jetCones[side]; cone.position.copy(v1); cone.quaternion.copy(qTmp); cone.visible = true;
      });
    }

    // #9 Zero-G Space Swimming (arm strokes push you opposite to hand motion)
    if (powers.swim && !wallGrab.active && !powers.magBoots) {
      camera.getWorldDirection(fwd);
      [lVel, rVel].forEach(hv => {
        const backDot = hv.dot(fwd);
        if (backDot < -0.55) velocity.addScaledVector(hv, -1.65 * dt);
      });
    }

    // #10 Wingsuit / Glider Arms (spread hands > 1.05m while moving to carve & bank)
    if (powers.glider && lCtrl && rCtrl && velocity.length() > 2.2) {
      if (lPos.distanceTo(rPos) > 1.05) {
        camera.getWorldDirection(fwd);
        const spd = velocity.length();
        velocity.lerp(fwd.clone().multiplyScalar(spd), Math.min(1, dt * 2.4));
      }
    }

    // #11 Dual-Palm Air-Brake (hands close together in front of chest)
    if (powers.airBrake && lCtrl && rCtrl && !slingshot.active) {
      if (lPos.distanceTo(rPos) < 0.34 && lPos.y > headW.y - 0.35 && rPos.y > headW.y - 0.35 && velocity.length() > 0.25) {
        velocity.multiplyScalar(Math.pow(0.06, dt));
      }
    }

    // #14 Gravity Well Orb update & orbital pull
    if (gravOrb.active) {
      gravOrb.pos.addScaledVector(gravOrb.vel, dt);
      gravOrb.vel.multiplyScalar(Math.pow(0.25, dt));
      gravOrbGroup.position.copy(gravOrb.pos); gravRing.rotation.z += dt * 3.0;
      const toOrb = gravOrb.pos.clone().sub(playerRig.position), d = toOrb.length();
      if (d > 2.2 && d < 65) {
        toOrb.divideScalar(d);
        velocity.addScaledVector(toOrb, (140 / (d + 4)) * dt);
      }
    }

    // Left Thumbstick 6-DOF Zero-G Jet Assist (or Mag-Boots Walking)
    if (session) {
      for (const src of session.inputSources) {
        if (src.hand || !src.gamepad?.axes) continue;
        const gp = src.gamepad, ax = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0), ay = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] || 0);
        if (src.handedness === 'left' && (Math.abs(ax) > 0.18 || Math.abs(ay) > 0.18)) {
          camera.getWorldDirection(fwd);
          if (powers.magBoots) { fwd.y = 0; if (fwd.lengthSq() > 0.0001) fwd.normalize(); }
          rightV.crossVectors(fwd, upY).normalize();
          if (powers.magBoots) {
            const spd = 6.5 * dt;
            playerRig.position.x += (fwd.x * -ay + rightV.x * ax) * spd;
            playerRig.position.z += (fwd.z * -ay + rightV.z * ax) * spd;
          } else {
            velocity.addScaledVector(fwd, -ay * 11.5 * dt);
            velocity.addScaledVector(rightV, ax * 10.0 * dt);
          }
        }
      }
    }

    // Apply True 0.0G Velocity & Damping (scaled cleanly when shrunk!)
    const maxSpd = 58 * playerRig.scale.x;
    if (velocity.length() > maxSpd) velocity.setLength(maxSpd);
    playerRig.position.addScaledVector(velocity, dt);
    velocity.multiplyScalar(pureDrift ? Math.pow(0.93, dt) : Math.pow(0.45, dt));
    if (velocity.lengthSq() < 0.0002) velocity.set(0, 0, 0);

    // #15 Magnetic Boots Floor Lock (or soft floor collision in 0G)
    if (env.floorMeshes?.length) {
      raycaster.ray.origin.set(playerRig.position.x, playerRig.position.y + 1.4, playerRig.position.z);
      raycaster.ray.direction.set(0, -1, 0);
      const dn = raycaster.intersectObjects(env.floorMeshes, false);
      if (dn.length) {
        const floorY = dn[0].point.y + seatedBoost;
        if (powers.magBoots && dn[0].distance < 3.6) {
          playerRig.position.y += (floorY - playerRig.position.y) * Math.min(1, dt * 12);
          if (velocity.y < 0) velocity.y = 0;
        } else if (playerRig.position.y < floorY && dn[0].distance < 2.2) {
          playerRig.position.y = floorY;
          if (velocity.y < 0) velocity.y *= -0.15;
        }
      }
    }

    // Soft Outer Space Boundary (640m mega-sector radius; bypass inside deep secret pockets)
    if (playerRig.position.y > -280) {
      const distFromOrigin = playerRig.position.length();
      if (distFromOrigin > 640) {
        v3.copy(playerRig.position).normalize();
        playerRig.position.copy(v3).multiplyScalar(640);
        velocity.addScaledVector(v3, -6 * dt);
      }
    }

    if (panelGroup.visible && now - lastUiTick > 400) { lastUiTick = now; drawPowersPanel(); }
  }

  return {
    powers, velocity, panelGroup, panelScreen,
    summonPowersPanel, hidePowersPanel, togglePowersPanel,
    isPanelOpen: () => panelGroup.visible,
    fullStop, disableAllPowers, togglePower, throwGravOrb, clearGravOrb,
    onSelectStart, onSelectEnd, update, hideAllVisuals
  };
}