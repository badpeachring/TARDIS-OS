import * as THREE from 'three';

function buildCrossbowMesh() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.9 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const boltGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.36), dark).translateZ(-0.10));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.34), gold).translateY(0.035).translateZ(-0.11));
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.045), dark);
  grip.position.set(0, -0.06, 0.03); grip.rotation.x = 0.28; g.add(grip);
  [-1, 1].forEach(s => {
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.038), dark);
    limb.position.set(s * 0.13, 0.025, -0.22); limb.rotation.y = -s * 0.34; g.add(limb);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), glow);
    tip.position.set(s * 0.24, 0.025, -0.18); g.add(tip);
  });
  const strGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.24, 0.025, -0.18), new THREE.Vector3(0, 0.025, -0.04), new THREE.Vector3(0.24, 0.025, -0.18)]);
  g.add(new THREE.Line(strGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.28, 6), boltGlow);
  bolt.rotation.x = Math.PI / 2; bolt.position.set(0, 0.044, -0.17); g.add(bolt);
  g.visible = false;
  return g;
}

function buildThrusterPlume() {
  const g = new THREE.Group();
  const outerGeo = new THREE.ConeGeometry(0.068, 0.56, 10, 1, true);
  outerGeo.rotateX(-Math.PI / 2); outerGeo.translate(0, 0, -0.28);
  const outerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const outer = new THREE.Mesh(outerGeo, outerMat);
  const coreGeo = new THREE.ConeGeometry(0.034, 0.34, 8);
  coreGeo.rotateX(-Math.PI / 2); coreGeo.translate(0, 0, -0.17);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(coreGeo, coreMat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 6, 16), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
  g.add(outer, core, ring); g.visible = false;
  return { group: g, outer, outerMat, core, coreMat, ring };
}

export function createZeroGSystem({ scene, playerRig, camera, onSound, onStatus, onToggleShrink, getAudioCtx, ensureAudio }) {
  const POWER_LEVELS = [14, 24, 38];
  const POWER_NAMES = ['LOW (CRUISE)', 'MED (STANDARD)', 'HIGH (ROCKET)'];
  const powers = { thrusters: true, crossbow: false, magBoots: false };
  let flightMode = 'glide'; // 'glide' | 'pure' | 'mag'
  let powerIdx = 1;
  let jetAudioOn = true;
  const velocity = new THREE.Vector3();
  let activeSpace = false;

  // === LIVE PROCEDURAL JET-THRUSTER AUDIO ENGINE ===
  let jetGain = null, jetFilter = null, jetOsc = null, jetOscGain = null;
  function ensureJetAudio() {
    if (jetGain) return true;
    try {
      ensureAudio?.();
      const ctx = getAudioCtx?.(); if (!ctx) return false;
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      jetFilter = ctx.createBiquadFilter(); jetFilter.type = 'bandpass'; jetFilter.Q.value = 1.4; jetFilter.frequency.value = 340;
      jetGain = ctx.createGain(); jetGain.gain.value = 0.0001;
      noise.connect(jetFilter); jetFilter.connect(jetGain); jetGain.connect(ctx.destination); noise.start();
      jetOsc = ctx.createOscillator(); jetOsc.type = 'sawtooth'; jetOsc.frequency.value = 72;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      jetOscGain = ctx.createGain(); jetOscGain.gain.value = 0.0001;
      jetOsc.connect(lp); lp.connect(jetOscGain); jetOscGain.connect(ctx.destination); jetOsc.start();
      return true;
    } catch { return false; }
  }
  function updateJetAudio(throttleSum, boostActive) {
    if (!jetAudioOn || throttleSum < 0.02) {
      if (jetGain) { const ctx = getAudioCtx?.(); if (ctx) { jetGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06); jetOscGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06); } }
      return;
    }
    if (!ensureJetAudio()) return;
    try {
      const ctx = getAudioCtx?.(); if (!ctx) return;
      const t = Math.min(2, throttleSum), b = boostActive ? 1.55 : 1.0;
      jetFilter.frequency.setTargetAtTime(280 + t * 440 * b, ctx.currentTime, 0.04);
      jetGain.gain.setTargetAtTime(Math.min(0.16, 0.03 + t * 0.055 * b), ctx.currentTime, 0.04);
      jetOsc.frequency.setTargetAtTime(68 + t * 46 * b, ctx.currentTime, 0.05);
      jetOscGain.gain.setTargetAtTime(Math.min(0.045, 0.008 + t * 0.016 * b), ctx.currentTime, 0.05);
    } catch {}
  }

  // === FLOATING RIGHT-ARM FLIGHT SUIT CONSOLE ===
  const cw = 1024, ch = 680, pw = 0.72, ph = 0.48;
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
    ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, 14); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = active ? '#09090b' : '#f8fafc'; ctx.font = '900 23px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, sub ? y + h * 0.37 : y + h * 0.52);
    if (sub) { ctx.fillStyle = active ? '#18181b' : accent; ctx.font = 'bold 16px monospace'; ctx.fillText(sub, x + w / 2, y + h * 0.72); }
    ctx.restore(); if (fn) regions.push({ x, y, w, h, fn });
  }

  function drawPowersPanel() {
    regions.length = 0;
    const isShrunk = playerRig.scale.x < 0.5;
    ctx.fillStyle = 'rgba(8, 11, 20, 0.97)'; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#14111d'; ctx.fillRect(0, 0, cw, 78);
    ctx.fillStyle = '#fde047'; ctx.font = '900 26px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('ZERO-G THRUSTER FLIGHT SUIT', 24, 47);
    drawBtn(606, 12, 194, 54, 'FULL STOP', '', '#fb7185', false, () => { fullStop(); drawPowersPanel(); });
    drawBtn(812, 12, 190, 54, 'CLOSE [A]', '', '#f43f5e', false, () => hidePowersPanel());

    // Row 1: Core Thruster Master Switch & Power Level
    drawBtn(22, 98, 480, 118, 'PLASMA THRUSTERS', powers.thrusters ? 'ON • TRIGGER TO FIRE • GRIP = BOOST' : 'OFF • TAP TO ENABLE', '#38bdf8', powers.thrusters, () => {
      powers.thrusters = !powers.thrusters; onSound?.(powers.thrusters ? 760 : 340, 0.07); drawPowersPanel();
    });
    drawBtn(522, 98, 480, 118, 'THRUST POWER', POWER_NAMES[powerIdx], '#fbbf24', true, () => {
      powerIdx = (powerIdx + 1) % POWER_LEVELS.length; onSound?.(520 + powerIdx * 120, 0.06); drawPowersPanel();
    });

    // Row 2: 3 Clean Flight Modes (Glide 0G | Pure 0G | Mag-Boots)
    drawBtn(22,  234, 316, 112, 'GLIDE (0G)', 'SILKY ASSIST DRIFT', '#34d399', flightMode === 'glide', () => {
      flightMode = 'glide'; powers.magBoots = false; onSound?.(640, 0.06); drawPowersPanel();
    });
    drawBtn(354, 234, 316, 112, 'PURE 0G', 'INFINITE SPACE DRIFT', '#22d3ee', flightMode === 'pure', () => {
      flightMode = 'pure'; powers.magBoots = false; onSound?.(720, 0.06); drawPowersPanel();
    });
    drawBtn(686, 234, 316, 112, 'MAG-BOOTS', 'SNAP TO FLOORS', '#a78bfa', flightMode === 'mag', () => {
      flightMode = 'mag'; powers.magBoots = true; velocity.set(0, 0, 0); onSound?.(520, 0.06); drawPowersPanel();
    });

    // Row 3: Shrink Ray, Optional Blink Crossbow & Jet Audio
    drawBtn(22,  364, 316, 112, isShrunk ? 'GROW 100%' : 'SHRINK 14%', 'MICRO EXPLORATION', '#c084fc', isShrunk, () => { onToggleShrink?.(); drawPowersPanel(); });
    drawBtn(354, 364, 316, 112, 'BLINK CROSSBOW', powers.crossbow ? 'EQUIPPED (RIGHT)' : 'OFF • OPTIONAL GUN', '#fde047', powers.crossbow, () => {
      powers.crossbow = !powers.crossbow; if (!powers.crossbow) { crossbow.visible = false; blinkMarker.visible = false; } onSound?.(680, 0.06); drawPowersPanel();
    });
    drawBtn(686, 364, 316, 112, 'JET SOUND', jetAudioOn ? 'ON • LIVE AUDIO' : 'MUTED', '#38bdf8', jetAudioOn, () => {
      jetAudioOn = !jetAudioOn; if (!jetAudioOn) updateJetAudio(0, false); onSound?.(540, 0.05); drawPowersPanel();
    });

    // Row 4: Quick Actions
    drawBtn(22,  496, 480, 96, 'AIR-BRAKE (BOTH GRIPS OR [B])', 'INSTANT ZERO VELOCITY', '#fb7185', false, () => { fullStop(); drawPowersPanel(); });
    drawBtn(522, 496, 480, 96, 'WARP TO TARDIS PLAZA', 'RESET 100% + HOME', '#fbbf24', false, () => { fullStop(); playerRig.scale.setScalar(1); playerRig.position.set(0, 0.38, 21.5); onSound?.(680, 0.08); onStatus?.('Returned to TARDIS Plaza'); drawPowersPanel(); });

    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, ch - 68, cw, 68);
    ctx.fillStyle = '#bae6fd'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'left';
    ctx.fillText('SPD: ' + velocity.length().toFixed(1) + ' m/s  |  ALT: ' + playerRig.position.y.toFixed(1) + 'm  |  SIZE: ' + Math.round(playerRig.scale.x * 100) + '%  |  ' + flightMode.toUpperCase(), 22, ch - 26);
    panelTex.needsUpdate = true;
  }

  function summonPowersPanel(headPos, headDir, sc = 1) {
    const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize();
    panelGroup.scale.setScalar(sc);
    const py = sc < 0.5 ? (headPos.y - 0.04 * sc) : Math.max(0.8, headPos.y - 0.06);
    panelGroup.position.set(headPos.x + f.x * 0.88 * sc, py, headPos.z + f.z * 0.88 * sc);
    panelGroup.lookAt(headPos.x, headPos.y - 0.02 * sc, headPos.z);
    panelGroup.visible = true; drawPowersPanel(); onSound?.(720, 0.07);
  }
  function hidePowersPanel() { panelGroup.visible = false; }
  function togglePowersPanel(headPos, headDir, sc = 1) { if (panelGroup.visible) { hidePowersPanel(); onSound?.(420, 0.06); } else summonPowersPanel(headPos, headDir, sc); }

  // === THRUSTER PLUMES, WORLD-SPACE EXHAUST SPARKS & OPTIONAL BLINK CROSSBOW ===
  const plumes = { left: buildThrusterPlume(), right: buildThrusterPlume() };
  scene.add(plumes.left.group, plumes.right.group);

  const SPARK_MAX = 64;
  const sparkPos = new Float32Array(SPARK_MAX * 3), sparkCol = new Float32Array(SPARK_MAX * 3);
  const sparks = Array.from({ length: SPARK_MAX }, () => ({ life: 0, vel: new THREE.Vector3(), pos: new THREE.Vector3(0, -9999, 0) }));
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat); sparkPoints.frustumCulled = false; scene.add(sparkPoints);
  let sparkCursor = 0;
  const cSparkTmp = new THREE.Color();
  function emitSpark(origin, exhaustDir, boost, sc) {
    const sp = sparks[sparkCursor]; sparkCursor = (sparkCursor + 1) % SPARK_MAX;
    sp.life = 0.24 + Math.random() * 0.20;
    sp.pos.copy(origin).addScaledVector(exhaustDir, 0.08 * sc);
    sp.vel.copy(exhaustDir).multiplyScalar((5.5 + Math.random() * 4.5) * (boost ? 1.7 : 1.0) * sc);
    sp.vel.x += (Math.random() - 0.5) * 1.1 * sc; sp.vel.y += (Math.random() - 0.5) * 1.1 * sc; sp.vel.z += (Math.random() - 0.5) * 1.1 * sc;
    cSparkTmp.setHex(boost ? (Math.random() > 0.4 ? 0xfde047 : 0xf97316) : (Math.random() > 0.35 ? 0x38bdf8 : 0xe0f2fe));
    sparkCol[sparkCursor * 3] = cSparkTmp.r; sparkCol[sparkCursor * 3 + 1] = cSparkTmp.g; sparkCol[sparkCursor * 3 + 2] = cSparkTmp.b;
  }

  const crossbow = buildCrossbowMesh(); scene.add(crossbow);
  const blinkMarker = new THREE.Group(); blinkMarker.visible = false;
  const bmRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 24), new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })); bmRing.rotation.x = -Math.PI / 2; blinkMarker.add(bmRing);
  blinkMarker.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 })).translateY(0.9));
  scene.add(blinkMarker);

  const blockedSide = { left: false, right: false };
  const triggerDown = { left: false, right: false };
  let lastBlinkTarget = new THREE.Vector3(), hasBlinkTarget = false, lastUiTick = 0, lastHapticAt = 0, brakeLatched = false;

  function blockTriggerUntilRelease(side) { if (side) blockedSide[side] = true; }
  function fullStop() {
    velocity.set(0, 0, 0);
    updateJetAudio(0, false);
    onSound?.(280, 0.08, 'triangle'); onStatus?.('Air-Brake: 0.0 m/s');
  }
  function disableAllPowers() {
    powers.thrusters = false; powers.crossbow = false; powers.magBoots = false;
    fullStop(); hideAllVisuals(); hidePowersPanel(); drawPowersPanel();
  }
  function hideAllVisuals() {
    plumes.left.group.visible = false; plumes.right.group.visible = false;
    crossbow.visible = false; blinkMarker.visible = false;
    updateJetAudio(0, false);
  }

  function onSelectStart(ctrl) {
    if (!activeSpace) return false;
    const side = ctrl.userData.side;
    triggerDown[side] = true;
    if (powers.crossbow && side === 'right' && hasBlinkTarget) {
      playerRig.position.copy(lastBlinkTarget);
      velocity.multiplyScalar(0.2);
      blockedSide.right = true;
      onSound?.(880, 0.11); onStatus?.('Crossbow Blink!');
      return true;
    }
    return false;
  }
  function onSelectEnd(ctrl) {
    const side = ctrl.userData.side;
    triggerDown[side] = false;
    blockedSide[side] = false;
  }

  const v1 = new THREE.Vector3(), aimDir = new THREE.Vector3(), v3 = new THREE.Vector3(), qTmp = new THREE.Quaternion(), mTmp = new THREE.Matrix4();
  const fwd = new THREE.Vector3(), rightV = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0);

  function update({ now, dt, isXR, env, roomGroup, session, controllers, skeletonHands, raycaster, seatedBoost }) {
    activeSpace = !!(env && env.isFreeRoamSpace);
    if (!activeSpace) { hideAllVisuals(); velocity.set(0, 0, 0); return; }
    if (!isXR) { hideAllVisuals(); return; }

    const sc = playerRig.scale.x;
    sparkMat.size = Math.max(0.03, 0.15 * sc);
    const lCtrl = controllers.find(c => c.userData.connected && c.userData.side === 'left');
    const rCtrl = controllers.find(c => c.userData.connected && c.userData.side === 'right');

    // Read proportional analog triggers & grips (0..1) + hand-tracking pinch fallback
    let lTrig = 0, rTrig = 0, lGrip = 0, rGrip = 0;
    let lAct = null, rAct = null;
    if (session) {
      for (const src of session.inputSources) {
        if (src.hand) {
          if (src.handedness === 'left' && skeletonHands?.isTruePinch('left')) lTrig = 0.72;
          if (src.handedness === 'right' && skeletonHands?.isTruePinch('right')) rTrig = 0.72;
        } else if (src.gamepad) {
          const b = src.gamepad.buttons;
          if (src.handedness === 'left') { lTrig = b[0]?.value || 0; lGrip = b[1]?.value || 0; lAct = src.gamepad.hapticActuators?.[0] || null; }
          if (src.handedness === 'right') { rTrig = b[0]?.value || 0; rGrip = b[1]?.value || 0; rAct = src.gamepad.hapticActuators?.[0] || null; }
        }
      }
    }
    if (lTrig < 0.08) blockedSide.left = false;
    if (rTrig < 0.08) blockedSide.right = false;

    // Dual-Grip Cushioned Air-Brake (when not holding triggers)
    const dualBrake = lGrip > 0.6 && rGrip > 0.6 && lTrig < 0.12 && rTrig < 0.12;
    if (dualBrake) {
      velocity.multiplyScalar(Math.pow(0.015, dt));
      if (!brakeLatched) { brakeLatched = true; onSound?.(280, 0.07, 'triangle'); onStatus?.('Air-Brake Engaged'); }
    } else brakeLatched = false;

    // Optional Blink Crossbow (only raycasts when equipped!)
    crossbow.visible = !!(powers.crossbow && rCtrl && !panelGroup.visible);
    hasBlinkTarget = false;
    if (crossbow.visible && rCtrl) {
      rCtrl.getWorldPosition(v1); rCtrl.getWorldQuaternion(qTmp);
      crossbow.scale.setScalar(sc); crossbow.position.copy(v1); crossbow.quaternion.copy(qTmp);
      mTmp.identity().extractRotation(rCtrl.matrixWorld);
      aimDir.set(0, 0, -1).applyMatrix4(mTmp).normalize();
      raycaster.ray.origin.copy(v1); raycaster.ray.direction.copy(aimDir);
      const hits = raycaster.intersectObjects([roomGroup], true).filter(h => h.object.isMesh && h.distance > 1.2 * sc && h.distance < 135 * sc);
      if (hits.length) lastBlinkTarget.copy(hits[0].point).addScaledVector(aimDir, -0.9 * sc);
      else lastBlinkTarget.copy(v1).addScaledVector(aimDir, 36 * sc);
      blinkMarker.scale.setScalar(sc); blinkMarker.position.copy(lastBlinkTarget); blinkMarker.visible = true; bmRing.rotation.z += dt * 2.5;
      hasBlinkTarget = true;
    } else blinkMarker.visible = false;

    // === CORE DUAL-HAND PLASMA THRUSTERS (OPPOSITE OF POINT DIRECTION!) ===
    const baseAccel = POWER_LEVELS[powerIdx];
    let totalThrottle = 0, anyBoost = false;
    const handsCfg = [
      ['left',  lCtrl, blockedSide.left  ? 0 : lTrig, lGrip > 0.55, lAct],
      ['right', rCtrl, (blockedSide.right || powers.crossbow) ? 0 : rTrig, rGrip > 0.55, rAct]
    ];
    handsCfg.forEach(([side, ctrl, rawTrig, boost, act]) => {
      const pl = plumes[side];
      if (!powers.thrusters || !ctrl || rawTrig < 0.08 || panelGroup.visible) { pl.group.visible = false; return; }
      const throttle = Math.pow(Math.min(1, (rawTrig - 0.08) / 0.92), 1.35);
      const mult = boost ? 2.4 : 1.0;
      totalThrottle += throttle; if (boost) anyBoost = true;

      ctrl.getWorldPosition(v1); ctrl.getWorldQuaternion(qTmp);
      mTmp.identity().extractRotation(ctrl.matrixWorld);
      // aimDir = where hand/controller points (exhaust blasts OUT along aimDir)
      aimDir.set(0, 0, -1).applyMatrix4(mTmp).normalize();
      // Thrust pushes player in the EXACT OPPOSITE direction (-aimDir)!
      velocity.addScaledVector(aimDir, -baseAccel * throttle * mult * sc * dt);

      // Dynamic flickering plasma plume + color shift on Afterburner boost
      const flick = 0.88 + Math.sin(now * 0.065 + (side === 'left' ? 0 : 2.1)) * 0.14;
      pl.group.visible = true; pl.group.position.copy(v1); pl.group.quaternion.copy(qTmp);
      const lenScale = (0.35 + throttle * 1.15) * (boost ? 1.55 : 1.0) * flick;
      const radScale = (0.65 + throttle * 0.45) * (boost ? 1.25 : 1.0);
      pl.group.scale.set(radScale * sc, radScale * sc, lenScale * sc);
      pl.outerMat.color.setHex(boost ? 0xf97316 : 0x38bdf8);
      pl.coreMat.color.setHex(boost ? 0xffffff : 0xfef9c3);
      pl.ring.material.color.setHex(boost ? 0xfde047 : 0x7dd3fc);

      // Emit exhaust sparks shooting out along aimDir
      if (Math.random() < 0.45 + throttle * 0.5) emitSpark(v1, aimDir, boost, sc);

      // Subtle proportional haptic feedback in controller
      if (act?.pulse && now - lastHapticAt > 48) { try { act.pulse(Math.min(0.85, 0.10 + throttle * 0.35 * (boost ? 1.6 : 1)), 32); } catch {} }
    });
    if (totalThrottle > 0 && now - lastHapticAt > 48) lastHapticAt = now;
    updateJetAudio(totalThrottle, anyBoost);

    // Update world-space exhaust sparks
    let dirtySparks = false;
    for (let i = 0; i < SPARK_MAX; i++) {
      const sp = sparks[i];
      if (sp.life > 0) {
        sp.life -= dt; sp.pos.addScaledVector(sp.vel, dt);
        if (sp.life <= 0) { sparkPos[i * 3 + 1] = -9999; }
        else { sparkPos[i * 3] = sp.pos.x; sparkPos[i * 3 + 1] = sp.pos.y; sparkPos[i * 3 + 2] = sp.pos.z; }
        dirtySparks = true;
      }
    }
    if (dirtySparks) { sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true; }

    // Left Thumbstick: Gentle 6-DOF Micro-Thruster Assist (or Floor Walking in Mag-Boots)
    if (session) {
      for (const src of session.inputSources) {
        if (src.hand || !src.gamepad?.axes) continue;
        const gp = src.gamepad, ax = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0), ay = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] || 0);
        if (src.handedness === 'left' && (Math.abs(ax) > 0.18 || Math.abs(ay) > 0.18)) {
          camera.getWorldDirection(fwd);
          if (flightMode === 'mag') { fwd.y = 0; if (fwd.lengthSq() > 0.0001) fwd.normalize(); }
          rightV.crossVectors(fwd, upY).normalize();
          if (flightMode === 'mag') {
            const spd = 6.5 * sc * dt;
            playerRig.position.x += (fwd.x * -ay + rightV.x * ax) * spd;
            playerRig.position.z += (fwd.z * -ay + rightV.z * ax) * spd;
          } else {
            velocity.addScaledVector(fwd, -ay * 10.5 * sc * dt);
            velocity.addScaledVector(rightV, ax * 9.5 * sc * dt);
          }
        }
      }
    }

    // Apply True 0.0G Motion + Flight Mode Drag
    const maxSpd = (anyBoost ? 82 : 42) * sc;
    if (velocity.length() > maxSpd) velocity.setLength(maxSpd);
    playerRig.position.addScaledVector(velocity, dt);
    if (flightMode === 'glide') velocity.multiplyScalar(Math.pow(totalThrottle > 0.05 ? 0.72 : 0.42, dt));
    else if (flightMode === 'pure') velocity.multiplyScalar(Math.pow(0.985, dt));
    else velocity.multiplyScalar(Math.pow(0.18, dt));
    if (velocity.lengthSq() < 0.0001 * sc * sc) velocity.set(0, 0, 0);

    // Soft Floor Landing & Mag-Boots Snap (uses ONLY the fast floorMeshes array!)
    if (env.floorMeshes?.length) {
      raycaster.ray.origin.set(playerRig.position.x, playerRig.position.y + 1.4 * sc, playerRig.position.z);
      raycaster.ray.direction.set(0, -1, 0);
      const dn = raycaster.intersectObjects(env.floorMeshes, false);
      if (dn.length) {
        const floorY = dn[0].point.y + seatedBoost * sc;
        if (flightMode === 'mag' && totalThrottle < 0.08 && dn[0].distance < 3.6 * sc) {
          playerRig.position.y += (floorY - playerRig.position.y) * Math.min(1, dt * 12);
          if (velocity.y < 0) velocity.y = 0;
        } else if (playerRig.position.y < floorY && dn[0].distance < 2.2 * sc) {
          playerRig.position.y = floorY;
          if (velocity.y < 0) velocity.y = 0;
        }
      }
    }

    // Soft 640m Outer Space Boundary (bypass inside deep secret pocket rooms)
    if (playerRig.position.y > -280) {
      const distFromOrigin = playerRig.position.length();
      if (distFromOrigin > 640) {
        v3.copy(playerRig.position).normalize();
        playerRig.position.copy(v3).multiplyScalar(640);
        velocity.addScaledVector(v3, -6 * dt);
      }
    }
    if (panelGroup.visible && now - lastUiTick > 350) { lastUiTick = now; drawPowersPanel(); }
  }

  return {
    powers, velocity, panelGroup, panelScreen,
    summonPowersPanel, hidePowersPanel, togglePowersPanel,
    isPanelOpen: () => panelGroup.visible,
    fullStop, disableAllPowers, blockTriggerUntilRelease,
    onSelectStart, onSelectEnd, update, hideAllVisuals
  };
}