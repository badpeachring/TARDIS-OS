import * as THREE from 'three';

const NOOP = () => {};

function makeBoardTex(title, sub, accent, bg = '#090712') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = accent; g.lineWidth = 10; g.strokeRect(8, 8, 496, 176);
  g.fillStyle = accent; g.fillRect(8, 8, 496, 16);
  g.fillStyle = '#ffffff'; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(title, 256, sub ? 86 : 102);
  if (sub) { g.fillStyle = accent; g.font = 'bold 22px monospace'; g.fillText(sub, 256, 140); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}

export function createHoverSkiff({ scene, camera, renderer, playerRig, zeroG = null, getHeadPose, getEnv, onSound, onStatus }) {
  let spawned = false;
  let seated = false;
  let boostOn = false;
  let armrestY = 0.66;
  let seatLocalX = 0;
  let seatLocalZ = 0;
  let seatLocalYaw = 0;
  let stickGrabbed = false;
  let stickX = 0; // -1..1 (strafe)
  let stickZ = 0; // -1..1 (forward is -1)
  let activeHoldId = '';
  let tapLockUntil = 0;
  let boardCooldownUntil = 0;
  let velX = 0, velY = 0, velZ = 0;

  const skiffGroup = new THREE.Group();
  skiffGroup.visible = false;
  skiffGroup.position.set(0, -500, 0);
  if (scene) scene.add(skiffGroup);

  // Lightweight Quest-safe materials (zero shadows, fast shading)
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x111522, roughness: 0.38, metalness: 0.72 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x1e2436, roughness: 0.75, metalness: 0.12 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.88 });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const repulsorMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const finGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const stickOrbMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // Visual body group (slight hover bob when parked, rock-steady when seated)
  const hull = new THREE.Group();
  skiffGroup.add(hull);

  // Under-chassis anti-gravity hover disc & glowing repulsor ring
  const hoverDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 0.12, 18), chassisMat);
  hoverDisc.position.set(0, 0.12, 0.02); hull.add(hoverDisc);
  const repulsorRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.024, 10, 32), repulsorMat);
  repulsorRing.rotation.x = Math.PI / 2; repulsorRing.position.set(0, 0.07, 0.02); hull.add(repulsorRing);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.014, 8, 24), finGlowMat);
  innerRing.rotation.x = Math.PI / 2; innerRing.position.set(0, 0.04, 0.02); hull.add(innerRing);

  // Pedestal & sculpted bucket seat
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.22, 12), goldMat);
  ped.position.set(0, 0.24, 0.06); hull.add(ped);
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.10, 0.56), chassisMat);
  seatBase.position.set(0, 0.37, 0.02); hull.add(seatBase);
  const seatPad = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.48), cushionMat);
  seatPad.position.set(0, 0.44, 0.00); hull.add(seatPad);

  // Angled high-tech backrest + headrest halo
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.09), chassisMat);
  backrest.position.set(0, 0.74, 0.28); backrest.rotation.x = -0.14; hull.add(backrest);
  const backCushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.06), cushionMat);
  backCushion.position.set(0, 0.73, 0.23); backCushion.rotation.x = -0.14; hull.add(backCushion);
  const backSpine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.05), goldMat);
  backSpine.position.set(0, 0.75, 0.33); backSpine.rotation.x = -0.14; hull.add(backSpine);
  const crestGlow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.03), repulsorMat);
  crestGlow.position.set(0, 1.07, 0.33); hull.add(crestGlow);

  // Sleek side thruster nacelles + angled footrest
  [-0.41, 0.41].forEach(sx => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.76), chassisMat);
    pod.position.set(sx, 0.34, -0.02); hull.add(pod);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, 0.74), finGlowMat);
    trim.position.set(sx + (sx > 0 ? 0.056 : -0.056), 0.35, -0.02); hull.add(trim);
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.028, 0.14, 10), repulsorMat);
    jet.rotation.x = Math.PI / 2; jet.position.set(sx, 0.34, 0.40); hull.add(jet);
  });
  const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.22), chassisMat);
  footBar.position.set(0, 0.16, -0.44); footBar.rotation.x = 0.28; hull.add(footBar);
  const footGlow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.025), repulsorMat);
  footGlow.position.set(0, 0.19, -0.54); hull.add(footGlow);

  // Low sweeping holo front cowling (stays well below horizon & arm tablet)
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.14, 16, 1, true, Math.PI * 0.72, Math.PI * 0.56), glassMat);
  cowl.position.set(0, 0.48, -0.14); hull.add(cowl);

  // === ADJUSTABLE ARMREST RIG (AUTO-CALIBRATES TO SEATED HEIGHT ON BOARD) ===
  const armRig = new THREE.Group();
  armRig.position.set(0, armrestY, 0);
  hull.add(armRig);

  [-0.34, 0.34].forEach(ax => {
    const rest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.50), chassisMat);
    rest.position.set(ax, -0.025, -0.06); armRig.add(rest);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 0.30, 8), goldMat);
    strut.position.set(ax, -0.18, 0.06); armRig.add(strut);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.48), finGlowMat);
    edge.position.set(ax + (ax > 0 ? 0.056 : -0.056), -0.01, -0.06); armRig.add(edge);
  });

  // === RIGHT ARMREST: 3D ANALOG FLIGHT STICK ===
  const stickBasePos = new THREE.Vector3(0.34, 0.005, -0.25);
  const stickCup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.060, 0.032, 16), goldMat);
  stickCup.position.copy(stickBasePos); armRig.add(stickCup);
  const stickRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.006, 8, 20), repulsorMat);
  stickRing.rotation.x = Math.PI / 2; stickRing.position.set(stickBasePos.x, stickBasePos.y + 0.018, stickBasePos.z); armRig.add(stickRing);

  const stickPivot = new THREE.Group();
  stickPivot.position.set(stickBasePos.x, stickBasePos.y + 0.012, stickBasePos.z);
  armRig.add(stickPivot);
  const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.11, 10), goldMat);
  stickShaft.position.y = 0.055; stickPivot.add(stickShaft);
  const stickOrb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), stickOrbMat);
  stickOrb.position.y = 0.115; stickPivot.add(stickOrb);
  const stickAuraMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.25, wireframe: true });
  const stickAura = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), stickAuraMat);
  stickAura.position.y = 0.115; stickPivot.add(stickAura);

  // Disable raycasting on all decorative hull parts so VR hands/lasers never stall
  hull.traverse(o => {
    o.userData.isOneRingUI = true;
    o.userData.noPaint = true;
    if (o.isMesh) { o.raycast = NOOP; o.castShadow = false; o.receiveShadow = false; }
  });

  // === LEFT ARMREST: SINGLE-CANVAS ERGONOMIC FLIGHT PAD (UP, DOWN, TURN L/R, BOOST, EXIT) ===
  const PAD_W = 0.22;
  const PAD_H = 0.145;
  const PCW = 768;
  const PCH = 512;
  const padCanvas = document.createElement('canvas'); padCanvas.width = PCW; padCanvas.height = PCH;
  const pCtx = padCanvas.getContext('2d');
  const padTex = new THREE.CanvasTexture(padCanvas);
  padTex.colorSpace = THREE.SRGBColorSpace; padTex.generateMipmaps = false; padTex.minFilter = THREE.LinearFilter;

  const padGroup = new THREE.Group();
  padGroup.position.set(-0.33, 0.045, -0.25);
  padGroup.rotation.order = 'YXZ';
  padGroup.rotation.y = 0.24;
  padGroup.rotation.x = -0.62;
  armRig.add(padGroup);

  const padMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PAD_W, PAD_H),
    new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
  );
  padMesh.renderOrder = 18;
  padMesh.raycast = NOOP;
  padMesh.userData.isOneRingUI = true; padMesh.userData.noPaint = true;
  padGroup.add(padMesh);

  const padCursorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const padCursor = new THREE.Mesh(new THREE.RingGeometry(0.0035, 0.0075, 16), padCursorMat);
  padCursor.position.set(0, 0, 0.006); padCursor.visible = false; padCursor.raycast = NOOP; padCursor.renderOrder = 20;
  padGroup.add(padCursor);

  const PAD_BTNS = [
    { id: 'up',    x: 14,  y: 14,  w: 238, h: 232, label: '▲ UP',    sub: 'HOLD RISE', col: '#38bdf8', hold: true },
    { id: 'down',  x: 265, y: 14,  w: 238, h: 232, label: '▼ DOWN',  sub: 'HOLD DROP', col: '#22d3ee', hold: true },
    { id: 'boost', x: 516, y: 14,  w: 238, h: 232, label: '⚡ 1x',   sub: 'BOOST OFF', col: '#fbbf24', hold: false },
    { id: 'turnL', x: 14,  y: 264, w: 238, h: 232, label: '↺ LEFT',  sub: 'HOLD TURN', col: '#a78bfa', hold: true },
    { id: 'turnR', x: 265, y: 264, w: 238, h: 232, label: '↻ RIGHT', sub: 'HOLD TURN', col: '#c084fc', hold: true },
    { id: 'exit',  x: 516, y: 264, w: 238, h: 232, label: '⏏ EXIT',  sub: 'STEP OUT',  col: '#f43f5e', hold: false }
  ];

  function drawPad(hlId = '') {
    pCtx.clearRect(0, 0, PCW, PCH);
    pCtx.fillStyle = 'rgba(7, 6, 15, 0.94)'; pCtx.fillRect(0, 0, PCW, PCH);
    pCtx.strokeStyle = boostOn ? '#f59e0b' : '#22d3ee'; pCtx.lineWidth = 8; pCtx.strokeRect(4, 4, PCW - 8, PCH - 8);
    PAD_BTNS.forEach(b => {
      const isBoostActive = b.id === 'boost' && boostOn;
      const isActive = hlId === b.id || isBoostActive;
      const lbl = b.id === 'boost' ? (boostOn ? '⚡ 2.5x' : '⚡ 1x') : b.label;
      const sub = b.id === 'boost' ? (boostOn ? 'TURBO ON' : 'CRUISE') : b.sub;
      pCtx.fillStyle = isActive ? b.col : '#100c1c';
      pCtx.fillRect(b.x, b.y, b.w, b.h);
      pCtx.strokeStyle = isActive ? '#ffffff' : b.col;
      pCtx.lineWidth = isActive ? 8 : 5;
      pCtx.strokeRect(b.x, b.y, b.w, b.h);
      pCtx.fillStyle = isActive ? '#09090b' : '#ffffff';
      pCtx.font = '900 38px sans-serif'; pCtx.textAlign = 'center'; pCtx.textBaseline = 'middle';
      pCtx.fillText(lbl, b.x + b.w / 2, b.y + b.h * 0.42);
      pCtx.fillStyle = isActive ? '#18181b' : b.col;
      pCtx.font = 'bold 22px monospace';
      pCtx.fillText(sub, b.x + b.w / 2, b.y + b.h * 0.74);
    });
    padTex.needsUpdate = true;
  }
  drawPad('');

  // === PARKED FLOATING BOARD / STOW HOLO-BUTTONS (VISIBLE ONLY WHEN PARKED) ===
  const parkedUi = new THREE.Group();
  parkedUi.position.set(0, 1.32, 0.02);
  skiffGroup.add(parkedUi);

  const enterBtn = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.19),
    new THREE.MeshBasicMaterial({ map: makeBoardTex('ENTER SKIFF', 'TAP TO PILOT', '#22d3ee'), side: THREE.DoubleSide })
  );
  enterBtn.position.set(0, 0.06, 0);
  enterBtn.userData = {
    isButton: true, isOneRingUI: true, noPaint: true,
    onActivate: () => { if (spawned && !seated) enterSkiff(); }
  };
  parkedUi.add(enterBtn);

  const stowBtn = new THREE.Mesh(
    new THREE.PlaneGeometry(0.30, 0.10),
    new THREE.MeshBasicMaterial({ map: makeBoardTex('STOW', '', '#f43f5e', '#1a0710'), side: THREE.DoubleSide })
  );
  stowBtn.position.set(0, -0.10, 0);
  stowBtn.userData = {
    isButton: true, isOneRingUI: true, noPaint: true,
    onActivate: () => { if (spawned && !seated) despawn(); }
  };
  parkedUi.add(stowBtn);

  // Laser-clickable hitboxes on the left-armrest pad (for controller trigger or Phone 2D clicks)
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide });
  const vrButtons = [enterBtn, stowBtn];
  const padHits = [];
  PAD_BTNS.forEach(b => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((b.w / PCW) * PAD_W, (b.h / PCH) * PAD_H), hitMat);
    m.position.set(((b.x + b.w / 2) / PCW - 0.5) * PAD_W, (0.5 - (b.y + b.h / 2) / PCH) * PAD_H, 0.003);
    m.userData = {
      isButton: true, isOneRingUI: true, noPaint: true,
      onActivate: () => {
        if (!seated) return;
        if (b.id === 'boost') toggleBoost();
        else if (b.id === 'exit') exitSkiff();
        else if (b.id === 'up') { playerRig.position.y += 1.4 * playerRig.scale.x; onSound?.(680, 0.05); }
        else if (b.id === 'down') { playerRig.position.y -= 1.4 * playerRig.scale.x; onSound?.(420, 0.05); }
        else if (b.id === 'turnL') { rotateRigAroundHead(0.52); onSound?.(540, 0.04); }
        else if (b.id === 'turnR') { rotateRigAroundHead(-0.52); onSound?.(540, 0.04); }
      }
    };
    padGroup.add(m); vrButtons.push(m); padHits.push(m);
  });

  function updateVisualState() {
    const accentHex = boostOn ? 0xf59e0b : 0x22d3ee;
    repulsorMat.color.setHex(accentHex);
    stickOrbMat.color.setHex(stickGrabbed ? 0xfde047 : accentHex);
    stickAuraMat.opacity = stickGrabbed ? 0.65 : 0.22;
    parkedUi.visible = spawned && !seated;
    enterBtn.visible = spawned && !seated;
    stowBtn.visible = spawned && !seated;
    padGroup.visible = spawned && seated;
    padHits.forEach(m => { m.visible = spawned && seated; });
  }

  function toggleBoost() {
    boostOn = !boostOn;
    drawPad(activeHoldId);
    updateVisualState();
    onSound?.(boostOn ? 840 : 480, 0.08, 'triangle');
    onStatus?.(boostOn ? '⚡ Hover-Skiff TURBO (2.5x)' : '🛸 Hover-Skiff Cruise (1x)');
  }

  // Rotate playerRig cleanly around current world head XZ
  const _hb = new THREE.Vector3(), _ha = new THREE.Vector3();
  function rotateRigAroundHead(dYaw) {
    camera.getWorldPosition(_hb);
    playerRig.rotation.y += dYaw;
    playerRig.updateMatrixWorld(true);
    camera.getWorldPosition(_ha);
    playerRig.position.x += (_hb.x - _ha.x);
    playerRig.position.z += (_hb.z - _ha.z);
  }

  const _tmpHead = new THREE.Vector3(), _tmpFwd = new THREE.Vector3();
  function spawnInFront() {
    if (seated) exitSkiff();
    const sc = playerRig.scale.x || 1;
    const pose = getHeadPose?.();
    if (pose) {
      _tmpHead.copy(pose.pos);
      _tmpFwd.copy(pose.dir); _tmpFwd.y = 0;
      if (_tmpFwd.lengthSq() < 0.001) _tmpFwd.set(0, 0, -1);
      _tmpFwd.normalize();
    } else {
      camera.getWorldPosition(_tmpHead);
      camera.getWorldDirection(_tmpFwd); _tmpFwd.y = 0;
      if (_tmpFwd.lengthSq() < 0.001) _tmpFwd.set(0, 0, -1);
      _tmpFwd.normalize();
    }
    const baseY = renderer.xr.isPresenting ? playerRig.position.y : Math.max(0, _tmpHead.y - 1.55);
    skiffGroup.position.set(_tmpHead.x + _tmpFwd.x * 1.45 * sc, baseY, _tmpHead.z + _tmpFwd.z * 1.45 * sc);
    // Face the skiff toward the user so they can see the cockpit & ENTER button cleanly
    skiffGroup.rotation.set(0, Math.atan2(_tmpFwd.x, _tmpFwd.z), 0);
    skiffGroup.scale.setScalar(sc);
    armrestY = 0.66;
    armRig.position.y = armrestY;
    hull.position.y = 0;
    spawned = true;
    seated = false;
    skiffGroup.visible = true;
    boardCooldownUntil = performance.now() + 550;
    updateVisualState();
    onSound?.(740, 0.10, 'triangle');
    onStatus?.('🛸 Chronos Hover-Skiff Deployed — Tap ENTER SKIFF to pilot!');
  }

  const _localHead = new THREE.Vector3(), _invRig = new THREE.Matrix4(), _headFwdW = new THREE.Vector3();
  function enterSkiff() {
    if (!spawned) spawnInFront();
    if (seated) return;
    try { zeroG?.fullStop?.(); } catch {}
    velX = velY = velZ = 0;
    stickX = stickZ = 0;
    stickGrabbed = false;
    activeHoldId = '';

    // Compute current local head offset inside playerRig so the chair locks right under your body
    playerRig.updateMatrixWorld(true);
    camera.getWorldPosition(_tmpHead);
    camera.getWorldDirection(_headFwdW); _headFwdW.y = 0;
    if (_headFwdW.lengthSq() < 0.001) _headFwdW.set(0, 0, -1);
    _headFwdW.normalize();

    // Move playerRig so head XZ sits directly over the skiff seat
    const dx = skiffGroup.position.x - _tmpHead.x;
    const dz = skiffGroup.position.z - _tmpHead.z;
    playerRig.position.x += dx;
    playerRig.position.z += dz;
    playerRig.position.y = skiffGroup.position.y;
    playerRig.updateMatrixWorld(true);

    camera.getWorldPosition(_tmpHead);
    _invRig.copy(playerRig.matrixWorld).invert();
    _localHead.copy(_tmpHead).applyMatrix4(_invRig);
    seatLocalX = _localHead.x;
    seatLocalZ = _localHead.z;
    const headWorldYaw = Math.atan2(-_headFwdW.x, -_headFwdW.z);
    seatLocalYaw = headWorldYaw - playerRig.rotation.y;

    // Auto-calibrate armrest height to match seated head height (couch, bed, or desk chair)
    const hY = renderer.xr.isPresenting ? _localHead.y : 1.15;
    armrestY = Math.max(0.46, Math.min(1.20, hY - 0.48));
    armRig.position.y = armrestY;
    hull.position.y = 0;

    seated = true;
    boardCooldownUntil = performance.now() + 700;
    drawPad('');
    updateVisualState();
    onSound?.(860, 0.12, 'triangle');
    onStatus?.('🛸 Seated in Hover-Skiff — Right stick to fly, Left pad for Up/Down/Turn/Exit');
  }

  function exitSkiff() {
    if (!seated) return;
    seated = false;
    stickGrabbed = false;
    stickX = stickZ = 0;
    stickPivot.rotation.set(0, 0, 0);
    velX = velY = velZ = 0;
    activeHoldId = '';
    padCursor.visible = false;
    // Gently step out 1.05m forward-right of the parked skiff
    const sc = playerRig.scale.x || 1;
    const fwdX = -Math.sin(skiffGroup.rotation.y);
    const fwdZ = -Math.cos(skiffGroup.rotation.y);
    playerRig.position.x += fwdX * 1.05 * sc;
    playerRig.position.z += fwdZ * 1.05 * sc;
    boardCooldownUntil = performance.now() + 750;
    updateVisualState();
    onSound?.(420, 0.10, 'triangle');
    onStatus?.('🛸 Exited Hover-Skiff (Parked nearby — tap ENTER SKIFF to re-board)');
  }

  function despawn() {
    if (seated) exitSkiff();
    spawned = false;
    skiffGroup.visible = false;
    skiffGroup.position.set(0, -500, 0);
    updateVisualState();
    onSound?.(320, 0.08);
    onStatus?.('Hover-Skiff Stowed');
  }

  function registerInteractables(webhookButtons) {
    vrButtons.forEach(b => { if (!webhookButtons.includes(b)) webhookButtons.push(b); });
  }

  // === RUNTIME UPDATE LOOP (ZERO PER-FRAME ALLOCATIONS) ===
  const _seatWorld = new THREE.Vector3();
  const _rTip = new THREE.Vector3(), _rPalm = new THREE.Vector3(), _rThumb = new THREE.Vector3();
  const _lTip = new THREE.Vector3();
  const _stickCenterW = new THREE.Vector3(), _stickLocal = new THREE.Vector3();
  const _invArm = new THREE.Matrix4(), _invPad = new THREE.Matrix4(), _padLocal = new THREE.Vector3();
  const _enterW = new THREE.Vector3(), _stowW = new THREE.Vector3(), _camW = new THREE.Vector3();

  function readHandTipAndPalm(idx, isHand, tipOut, palmOut, thumbOut) {
    let hasTip = false, hasPalm = false, pinching = false;
    if (idx < 0) return { hasTip, hasPalm, pinching };
    if (isHand) {
      const h = renderer.xr.getHand(idx);
      const it = h?.joints?.['index-finger-tip'];
      const pm = h?.joints?.['middle-finger-metacarpal'] || h?.joints?.['wrist'];
      const th = h?.joints?.['thumb-tip'];
      if (it && it.visible && it.position.lengthSq() > 0.0001) { it.getWorldPosition(tipOut); hasTip = true; }
      if (pm && pm.visible && pm.position.lengthSq() > 0.0001) { pm.getWorldPosition(palmOut); hasPalm = true; }
      if (hasTip && th && th.visible && th.position.lengthSq() > 0.0001) {
        th.getWorldPosition(thumbOut);
        pinching = tipOut.distanceTo(thumbOut) < 0.036;
      }
    } else {
      const c = renderer.xr.getController(idx);
      if (c) {
        tipOut.set(0, 0, -0.045).applyMatrix4(c.matrixWorld);
        c.getWorldPosition(palmOut);
        hasTip = true; hasPalm = true;
      }
    }
    return { hasTip, hasPalm, pinching };
  }

  function update(now, dt) {
    if (!spawned) return;
    const step = Math.min(dt || 0.016, 0.05);
    const isXR = !!renderer?.xr?.isPresenting;
    const sc = playerRig.scale.x || 1;

    // Repulsor & glow animation
    innerRing.rotation.z += step * (boostOn ? 4.2 : 1.4);

    // Locate hands/controllers in XR
    let leftIdx = -1, rightIdx = -1, leftIsHand = false, rightIsHand = false;
    const session = isXR ? renderer.xr.getSession() : null;
    if (session?.inputSources) {
      let i = 0;
      for (const src of session.inputSources) {
        if (src.handedness === 'left') { leftIdx = i; leftIsHand = !!src.hand; }
        if (src.handedness === 'right') { rightIdx = i; rightIsHand = !!src.hand; }
        i++;
      }
    }
    const rData = isXR ? readHandTipAndPalm(rightIdx, rightIsHand, _rTip, _rPalm, _rThumb) : { hasTip: false, hasPalm: false, pinching: false };
    const lData = isXR ? readHandTipAndPalm(leftIdx, leftIsHand, _lTip, _enterW, _stowW) : { hasTip: false, hasPalm: false, pinching: false };

    // === PARKED MODE: gentle hover bob + direct finger tap to ENTER or STOW ===
    if (!seated) {
      hull.position.y = Math.sin(now * 0.003) * 0.045;
      camera.getWorldPosition(_camW);
      parkedUi.lookAt(_camW.x, parkedUi.getWorldPosition(_enterW).y, _camW.z);
      if (isXR && now > boardCooldownUntil) {
        enterBtn.getWorldPosition(_enterW);
        stowBtn.getWorldPosition(_stowW);
        const hitR = 0.14 * sc;
        const rEnter = rData.hasTip && _rTip.distanceTo(_enterW) < hitR;
        const lEnter = lData.hasTip && _lTip.distanceTo(_enterW) < hitR;
        if (rEnter || lEnter) { enterSkiff(); return; }
        const rStow = rData.hasTip && _rTip.distanceTo(_stowW) < (0.09 * sc);
        const lStow = lData.hasTip && _lTip.distanceTo(_stowW) < (0.09 * sc);
        if (rStow || lStow) { despawn(); return; }
      }
      return;
    }

    // === SEATED PILOTING MODE ===
    // Lock skiff cleanly beneath playerRig seat anchor
    playerRig.updateMatrixWorld(true);
    _seatWorld.set(seatLocalX, 0, seatLocalZ).applyMatrix4(playerRig.matrixWorld);
    skiffGroup.position.copy(_seatWorld);
    skiffGroup.rotation.set(0, playerRig.rotation.y + seatLocalYaw, 0);
    skiffGroup.scale.setScalar(sc);
    skiffGroup.updateMatrixWorld(true);

    // --- 1. RIGHT ARMREST 3D ANALOG FLIGHT STICK ---
    _stickCenterW.set(stickBasePos.x, stickBasePos.y + 0.115, stickBasePos.z).applyMatrix4(armRig.matrixWorld);
    let driveX = 0, driveZ = 0;
    if (isXR && (rData.hasTip || rData.hasPalm)) {
      // Use midpoint of palm & fingertip for relaxed, natural hand steering
      const dTip = rData.hasTip ? _rTip.distanceTo(_stickCenterW) : 99;
      const dPalm = rData.hasPalm ? _rPalm.distanceTo(_stickCenterW) : 99;
      const dMin = Math.min(dTip, dPalm);
      const engageR = (rData.pinching ? 0.105 : 0.078) * sc;
      const releaseR = (rData.pinching ? 0.27 : 0.175) * sc;

      if (!stickGrabbed && dMin < engageR && now > boardCooldownUntil) {
        stickGrabbed = true;
        updateVisualState();
        onSound?.(620, 0.04, 'sine');
      } else if (stickGrabbed && dMin > releaseR) {
        stickGrabbed = false;
        updateVisualState();
      }

      if (stickGrabbed) {
        _invArm.copy(armRig.matrixWorld).invert();
        const refPt = (dTip <= dPalm && rData.hasTip) ? _rTip : _rPalm;
        _stickLocal.copy(refPt).applyMatrix4(_invArm);
        const dx = _stickLocal.x - stickBasePos.x;
        const dz = _stickLocal.z - stickBasePos.z;
        const dead = 0.014, maxDef = 0.105;
        const mag = Math.hypot(dx, dz);
        if (mag > dead) {
          const norm = Math.min(1, (mag - dead) / (maxDef - dead));
          driveX = (dx / mag) * norm;
          driveZ = (dz / mag) * norm;
        }
      }
    } else if (stickGrabbed) {
      stickGrabbed = false;
      updateVisualState();
    }

    // Smooth spring animation for physical 3D stick
    stickX += (driveX - stickX) * Math.min(1, step * 18);
    stickZ += (driveZ - stickZ) * Math.min(1, step * 18);
    stickPivot.rotation.set(stickZ * 0.56, 0, -stickX * 0.56);

    // --- 2. LEFT ARMREST DIRECT FINGERTIP TOUCH PAD (UP, DOWN, TURN L/R, BOOST, EXIT) ---
    let nextHold = '';
    let showCursor = false;
    if (isXR && (rData.hasTip || lData.hasTip)) {
      _invPad.copy(padGroup.matrixWorld).invert();
      // Pick whichever fingertip is closer to the left armrest pad
      let bestLocalZ = 99;
      let chosenX = 0, chosenY = 0, chosenZ = 99;
      const checkTip = (pt) => {
        _padLocal.copy(pt).applyMatrix4(_invPad);
        if (Math.abs(_padLocal.x) <= PAD_W * 0.56 && Math.abs(_padLocal.y) <= PAD_H * 0.56 && _padLocal.z > -0.05 && _padLocal.z < 0.095) {
          if (Math.abs(_padLocal.z) < Math.abs(bestLocalZ)) {
            bestLocalZ = _padLocal.z; chosenX = _padLocal.x; chosenY = _padLocal.y; chosenZ = _padLocal.z;
          }
        }
      };
      if (rData.hasTip) checkTip(_rTip);
      if (lData.hasTip) checkTip(_lTip);

      if (bestLocalZ < 90) {
        showCursor = true;
        padCursor.position.set(
          Math.max(-PAD_W * 0.48, Math.min(PAD_W * 0.48, chosenX)),
          Math.max(-PAD_H * 0.48, Math.min(PAD_H * 0.48, chosenY)),
          0.006
        );
        padCursorMat.color.setHex(chosenZ < 0.02 ? 0xfde047 : 0x38bdf8);
        if (chosenZ < 0.022 && chosenZ > -0.045 && now > boardCooldownUntil) {
          const px = (chosenX / PAD_W + 0.5) * PCW;
          const py = (0.5 - chosenY / PAD_H) * PCH;
          for (let i = 0; i < PAD_BTNS.length; i++) {
            const b = PAD_BTNS[i];
            if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
              nextHold = b.id;
              if (!b.hold && now > tapLockUntil) {
                tapLockUntil = now + 520;
                if (b.id === 'boost') toggleBoost();
                else if (b.id === 'exit') { exitSkiff(); return; }
              }
              break;
            }
          }
        }
      }
    }
    padCursor.visible = showCursor;
    if (nextHold !== activeHoldId) {
      activeHoldId = nextHold;
      drawPad(activeHoldId);
    }

    // --- 3. APPLY SMOOTH HOVER FLIGHT & TURNING ---
    if (activeHoldId === 'turnL') rotateRigAroundHead(1.35 * step);
    else if (activeHoldId === 'turnR') rotateRigAroundHead(-1.35 * step);

    const env = getEnv?.();
    const isBigWorld = !!(env?.isFreeRoamSpace || (env?.bounds?.maxR || 0) > 40);
    const baseSpd = (isBigWorld ? 6.5 : 2.8) * (boostOn ? 2.5 : 1.0) * sc;
    const vertSpd = (isBigWorld ? 4.8 : 2.0) * (boostOn ? 2.2 : 1.0) * sc;

    const yaw = playerRig.rotation.y + seatLocalYaw;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    const targetVX = (fwdX * (-stickZ) + rightX * stickX) * baseSpd;
    const targetVZ = (fwdZ * (-stickZ) + rightZ * stickX) * baseSpd;
    const targetVY = (activeHoldId === 'up' ? 1 : (activeHoldId === 'down' ? -1 : 0)) * vertSpd;

    const accel = Math.min(1, step * 9.5);
    velX += (targetVX - velX) * accel;
    velY += (targetVY - velY) * accel;
    velZ += (targetVZ - velZ) * accel;

    if (Math.abs(velX) > 0.002 || Math.abs(velY) > 0.002 || Math.abs(velZ) > 0.002) {
      try { zeroG?.fullStop?.(); } catch {}
      playerRig.position.x += velX * step;
      playerRig.position.y += velY * step;
      playerRig.position.z += velZ * step;

      // Keep cleanly within room/world outer bounds
      const maxR = Math.max(8, env?.bounds?.maxR || 640);
      const rCur = Math.hypot(playerRig.position.x, playerRig.position.z);
      if (rCur > maxR) {
        const k = maxR / rCur;
        playerRig.position.x *= k;
        playerRig.position.z *= k;
      }
      if (!isBigWorld && playerRig.position.y < -0.5) playerRig.position.y = -0.5;
      if (!isBigWorld && playerRig.position.y > 14) playerRig.position.y = 14;
    }
  }

  return {
    skiffGroup, spawnInFront, enterSkiff, exitSkiff, despawn, toggleBoost,
    registerInteractables, update,
    isSpawned: () => spawned,
    isSeated: () => seated
  };
}