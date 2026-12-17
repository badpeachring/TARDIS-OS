import * as THREE from 'three';

const NOOP = () => {};
const LAYOUT_KEY = 'tardis_skiff_layout_v2';

const GLASS_MODES = [
  { id: 'CLEAR',  op: 0.12, hex: 0x7dd3fc, rough: 0.08, metal: 0.25, vis: true,  depth: false, accent: '#38bdf8' },
  { id: 'TINTED', op: 0.48, hex: 0x0f172a, rough: 0.14, metal: 0.45, vis: true,  depth: false, accent: '#a78bfa' },
  { id: 'OPAQUE', op: 0.97, hex: 0x0b101d, rough: 0.24, metal: 0.78, vis: true,  depth: true,  accent: '#fbbf24' },
  { id: 'OPEN',   op: 0.00, hex: 0x7dd3fc, rough: 0.10, metal: 0.20, vis: false, depth: false, accent: '#34d399' }
];

const HULL_MODES = [
  { id: 'TITAN',    hex: 0x9aa8bc, trim: 0xd9a441, rough: 0.26, metal: 0.78 },
  { id: 'OBSIDIAN', hex: 0x1e2538, trim: 0xf59e0b, rough: 0.30, metal: 0.72 },
  { id: 'CHROME',   hex: 0xdce4ee, trim: 0x22d3ee, rough: 0.18, metal: 0.86 },
  { id: 'BRONZE',   hex: 0xa46535, trim: 0xfde047, rough: 0.28, metal: 0.82 }
];

const DEFAULT_LAYOUT = {
  pad:    [-0.44, 0.50, -0.38],
  stick:  [ 0.36, 0.50, -0.36],
  widget: [ 0.38, 0.72, -0.62]
};

function loadLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      return {
        pad:    Array.isArray(obj?.pad)    ? obj.pad.slice(0, 3)    : DEFAULT_LAYOUT.pad.slice(),
        stick:  Array.isArray(obj?.stick)  ? obj.stick.slice(0, 3)  : DEFAULT_LAYOUT.stick.slice(),
        widget: Array.isArray(obj?.widget) ? obj.widget.slice(0, 3) : DEFAULT_LAYOUT.widget.slice()
      };
    }
  } catch {}
  return {
    pad:    DEFAULT_LAYOUT.pad.slice(),
    stick:  DEFAULT_LAYOUT.stick.slice(),
    widget: DEFAULT_LAYOUT.widget.slice()
  };
}

function saveLayout(lay) {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(lay)); } catch {}
}

function makeBrushedMetalTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, '#c8d2de'); bg.addColorStop(0.45, '#8c99ac'); bg.addColorStop(1.0, '#5a6678');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    g.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    g.fillRect(0, y, 512, 1);
  }
  g.strokeStyle = 'rgba(15,23,42,0.28)'; g.lineWidth = 3;
  for (let y = 96; y < 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  for (let x = 128; x < 512; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}

function makeBoardTex(title, sub, accent, bg = '#080a14') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = accent; g.lineWidth = 10; g.strokeRect(8, 8, 496, 176);
  g.fillStyle = accent; g.fillRect(8, 8, 496, 16);
  g.fillStyle = '#ffffff'; g.font = '900 42px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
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
  let glassIdx = 0;
  let hullIdx = 0;
  let moveUiMode = false;
  let widgetVisible = false;
  let draggingKey = '';
  let dragHand = '';
  let layout = loadLayout();

  let seatLocalX = 0, seatLocalZ = 0, seatLocalYaw = 0;
  let hullBaseY = 0;
  let stickGrabbed = false;
  let stickX = 0, stickZ = 0;
  let tiltPitch = 0, tiltRoll = 0;
  let activeHoldId = '';
  let glassHoverId = '';
  let tapLockUntil = 0;
  let boardCooldownUntil = 0;
  let lastTelemDraw = 0;
  let velX = 0, velY = 0, velZ = 0;

  const skiffGroup = new THREE.Group();
  skiffGroup.visible = false;
  skiffGroup.position.set(0, -500, 0);
  if (scene) scene.add(skiffGroup);

  // Outer tilt frame gives smooth hover-boat pitch/bank while keeping user head level
  const boatMotion = new THREE.Group();
  skiffGroup.add(boatMotion);

  const hull = new THREE.Group();
  boatMotion.add(hull);

  // === MATERIALS ===
  const metalTex = makeBrushedMetalTex();
  const hullMat = new THREE.MeshStandardMaterial({
    color: HULL_MODES[0].hex, map: metalTex, roughness: HULL_MODES[0].rough, metalness: HULL_MODES[0].metal, side: THREE.DoubleSide
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: HULL_MODES[0].trim, roughness: 0.24, metalness: 0.90 });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x0f1422, roughness: 0.72, metalness: 0.22 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1c2438, roughness: 0.80, metalness: 0.10 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: GLASS_MODES[0].hex, roughness: GLASS_MODES[0].rough, metalness: GLASS_MODES[0].metal,
    transparent: true, opacity: GLASS_MODES[0].op, side: THREE.DoubleSide, depthWrite: false
  });
  const repulsorMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const accentGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const stickOrbMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // === 1. SIDEWAYS-EGG METALLIC BOAT LOWER HULL (Y=0.04 keel to Y=0.50 gunwale rim) ===
  const lowerEgg = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54),
    hullMat
  );
  lowerEgg.scale.set(0.76, 0.46, 1.46);
  lowerEgg.position.set(0, 0.50, -0.04);
  hull.add(lowerEgg);

  // Polished gunwale rim & glowing holo-emitter track wrapping the elliptical boat lip
  const gunwaleRim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.028, 10, 44), trimMat);
  gunwaleRim.rotation.x = Math.PI / 2;
  gunwaleRim.scale.set(0.76, 1.46, 1.0);
  gunwaleRim.position.set(0, 0.50, -0.04);
  hull.add(gunwaleRim);

  const emitterTrack = new THREE.Mesh(new THREE.TorusGeometry(1, 0.008, 6, 40), repulsorMat);
  emitterTrack.rotation.x = Math.PI / 2;
  emitterTrack.scale.set(0.73, 1.41, 1.0);
  emitterTrack.position.set(0, 0.515, -0.04);
  hull.add(emitterTrack);

  // Interior cockpit deck + sculpted lounge bucket seat
  const deckPan = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 0.06, 20), innerMat);
  deckPan.scale.set(1.0, 1.0, 1.65);
  deckPan.position.set(0, 0.22, -0.04);
  hull.add(deckPan);

  const seatPad = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.48), seatMat);
  seatPad.position.set(0, 0.30, 0.14); hull.add(seatPad);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.08), seatMat);
  seatBack.position.set(0, 0.58, 0.40); seatBack.rotation.x = -0.18; hull.add(seatBack);
  const seatSpine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.04), trimMat);
  seatSpine.position.set(0, 0.58, 0.45); seatSpine.rotation.x = -0.18; hull.add(seatSpine);

  // Swept hover-boat side strakes, stern thrusters & glowing under-keel hover ring
  [-0.78, 0.78].forEach(sx => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.12), trimMat);
    fin.position.set(sx, 0.40, 0.12); fin.rotation.z = sx > 0 ? -0.18 : 0.18; hull.add(fin);
    const finStrip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 1.08), repulsorMat);
    finStrip.position.set(sx + (sx > 0 ? 0.07 : -0.07), 0.39, 0.12); hull.add(finStrip);
  });
  const thrCones = [];
  [-0.28, 0.28].forEach(tx => {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 12), trimMat);
    noz.rotation.x = Math.PI / 2; noz.position.set(tx, 0.36, 1.38); hull.add(noz);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.32, 10), repulsorMat);
    plume.rotation.x = Math.PI / 2; plume.position.set(tx, 0.36, 1.56); hull.add(plume);
    thrCones.push(plume);
  });

  const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.018, 8, 32), repulsorMat);
  hoverRing.rotation.x = Math.PI / 2; hoverRing.scale.set(1.0, 1.55, 1.0); hoverRing.position.set(0, 0.05, -0.02); hull.add(hoverRing);
  const innerSpinner = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 8, 24), accentGlowMat);
  innerSpinner.rotation.x = Math.PI / 2; innerSpinner.position.set(0, 0.03, -0.02); hull.add(innerSpinner);

  // Glowing holo-projector nodes embedded on left & right gunwales
  const leftEmitterPos = new THREE.Vector3(-0.62, 0.52, -0.42);
  const rightEmitterPos = new THREE.Vector3( 0.62, 0.52, -0.42);
  const bowEmitterPos = new THREE.Vector3( 0.00, 0.52, -1.30);
  [leftEmitterPos, rightEmitterPos, bowEmitterPos].forEach(ep => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.022, 10), trimMat);
    pod.position.copy(ep); hull.add(pod);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.020, 10), repulsorMat);
    lens.rotation.x = -Math.PI / 2; lens.position.set(ep.x, ep.y + 0.013, ep.z); hull.add(lens);
  });

  // === 2. UPPER EGG SMART GLASS CANOPY (CLEAR / TINTED / OPAQUE / OPEN) ===
  const canopyGroup = new THREE.Group();
  hull.add(canopyGroup);
  const upperGlass = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
    canopyMat
  );
  upperGlass.scale.set(0.75, 0.92, 1.44);
  upperGlass.position.set(0, 0.50, -0.04);
  upperGlass.renderOrder = 5;
  canopyGroup.add(upperGlass);

  // Subtle slim gold canopy spine arch (high above sightline)
  const canopyRib = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 32, Math.PI), trimMat);
  canopyRib.rotation.y = Math.PI / 2;
  canopyRib.scale.set(1.44, 0.92, 1.0);
  canopyRib.position.set(0, 0.50, -0.04);
  canopyGroup.add(canopyRib);

  // === 3. BOAT-PROJECTED HOLOGRAPHIC CONTROLS (ALL MOVABLE VIA MOVE UI!) ===
  const controlsRig = new THREE.Group();
  hull.add(controlsRig);

  // Holographic projector rays connecting boat gunwale emitters to floating controls
  const beamPosArr = new Float32Array(36); // 6 segments (2 left pad, 2 right stick, 2 widget)
  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.BufferAttribute(beamPosArr, 3));
  const beamLines = new THREE.LineSegments(
    beamGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.30 })
  );
  beamLines.frustumCulled = false;
  controlsRig.add(beamLines);

  // --- A. LEFT HOLOGRAPHIC CONTROL BOARD (DEFAULT: DOWN, LEFT, FORWARD) ---
  const PAD_W = 0.23, PAD_H = 0.145, PCW = 768, PCH = 480;
  const padCanvas = document.createElement('canvas'); padCanvas.width = PCW; padCanvas.height = PCH;
  const pCtx = padCanvas.getContext('2d');
  const padTex = new THREE.CanvasTexture(padCanvas);
  padTex.colorSpace = THREE.SRGBColorSpace; padTex.generateMipmaps = false; padTex.minFilter = THREE.LinearFilter;

  const padGroup = new THREE.Group();
  padGroup.position.set(layout.pad[0], layout.pad[1], layout.pad[2]);
  padGroup.rotation.order = 'YXZ';
  padGroup.rotation.y = 0.34;
  padGroup.rotation.x = -0.58;
  controlsRig.add(padGroup);

  const padMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PAD_W, PAD_H),
    new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
  );
  padMesh.renderOrder = 18;
  padGroup.add(padMesh);

  const padDragRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.026, 0.005, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  padDragRing.position.set(0, PAD_H * 0.5 + 0.022, 0.004);
  padDragRing.visible = false;
  padGroup.add(padDragRing);

  const padCursorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const padCursor = new THREE.Mesh(new THREE.RingGeometry(0.0035, 0.0075, 16), padCursorMat);
  padCursor.position.set(0, 0, 0.006); padCursor.visible = false; padCursor.renderOrder = 22;
  padGroup.add(padCursor);

  const PAD_BTNS = [
    { id: 'up',    x: 14,  y: 14,  w: 238, h: 218, label: '▲ UP',    sub: 'RISE',    col: '#38bdf8', hold: true },
    { id: 'down',  x: 265, y: 14,  w: 238, h: 218, label: '▼ DOWN',  sub: 'DROP',    col: '#22d3ee', hold: true },
    { id: 'boost', x: 516, y: 14,  w: 238, h: 218, label: '⚡ 1x',   sub: 'CRUISE',  col: '#fbbf24', hold: false },
    { id: 'turnL', x: 14,  y: 248, w: 238, h: 218, label: '↺ LEFT',  sub: 'TURN',    col: '#a78bfa', hold: true },
    { id: 'turnR', x: 265, y: 248, w: 238, h: 218, label: '↻ RIGHT', sub: 'TURN',    col: '#c084fc', hold: true },
    { id: 'exit',  x: 516, y: 248, w: 238, h: 218, label: '⏏ EXIT',  sub: 'STEP OUT',col: '#f43f5e', hold: false }
  ];

  function drawPad(hlId = '') {
    pCtx.clearRect(0, 0, PCW, PCH);
    pCtx.fillStyle = 'rgba(5, 10, 20, 0.86)'; pCtx.fillRect(0, 0, PCW, PCH);
    pCtx.strokeStyle = moveUiMode ? '#fde047' : (boostOn ? '#f59e0b' : '#22d3ee');
    pCtx.lineWidth = 8; pCtx.strokeRect(4, 4, PCW - 8, PCH - 8);
    PAD_BTNS.forEach(b => {
      const isBoostActive = b.id === 'boost' && boostOn;
      const isActive = hlId === b.id || isBoostActive;
      const lbl = b.id === 'boost' ? (boostOn ? '⚡ 2.5x' : '⚡ 1x') : b.label;
      const sub = b.id === 'boost' ? (boostOn ? 'TURBO' : 'CRUISE') : b.sub;
      pCtx.fillStyle = isActive ? b.col : 'rgba(10, 16, 30, 0.88)';
      pCtx.fillRect(b.x, b.y, b.w, b.h);
      pCtx.strokeStyle = isActive ? '#ffffff' : b.col;
      pCtx.lineWidth = isActive ? 7 : 4;
      pCtx.strokeRect(b.x, b.y, b.w, b.h);
      pCtx.fillStyle = isActive ? '#09090b' : '#ffffff';
      pCtx.font = '900 38px sans-serif'; pCtx.textAlign = 'center'; pCtx.textBaseline = 'middle';
      pCtx.fillText(lbl, b.x + b.w / 2, b.y + b.h * 0.42);
      pCtx.fillStyle = isActive ? '#18181b' : b.col;
      pCtx.font = 'bold 21px monospace';
      pCtx.fillText(sub, b.x + b.w / 2, b.y + b.h * 0.74);
    });
    padTex.needsUpdate = true;
  }
  drawPad('');

  // --- B. RIGHT PROJECTED HOLOGRAPHIC ANALOG FLIGHT STICK (100% SILENT!) ---
  const stickPod = new THREE.Group();
  stickPod.position.set(layout.stick[0], layout.stick[1], layout.stick[2]);
  controlsRig.add(stickPod);

  const stickRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.005, 8, 28), repulsorMat);
  stickRingOuter.rotation.x = Math.PI / 2; stickPod.add(stickRingOuter);
  const stickRingInner = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.003, 6, 20), accentGlowMat);
  stickRingInner.rotation.x = Math.PI / 2; stickRingInner.position.y = 0.004; stickPod.add(stickRingInner);

  const stickPivot = new THREE.Group();
  stickPod.add(stickPivot);
  const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.095, 8), repulsorMat);
  stickShaft.position.y = 0.048; stickPivot.add(stickShaft);
  const stickOrb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), stickOrbMat);
  stickOrb.position.y = 0.098; stickPivot.add(stickOrb);
  const stickAuraMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, wireframe: true });
  const stickAura = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 8), stickAuraMat);
  stickAura.position.y = 0.098; stickPivot.add(stickAura);

  const stickDragRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.078, 0.005, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  stickDragRing.rotation.x = Math.PI / 2;
  stickDragRing.visible = false;
  stickPod.add(stickDragRing);

  // --- C. CANOPY GLASS SETTINGS BAR (PROJECTED DIRECTLY ON THE FRONT GLASS) ---
  const GLASS_W = 0.56, GLASS_H = 0.088, GCW = 1024, GCH = 160;
  const glassCanvas = document.createElement('canvas'); glassCanvas.width = GCW; glassCanvas.height = GCH;
  const gCtx = glassCanvas.getContext('2d');
  const glassTex = new THREE.CanvasTexture(glassCanvas);
  glassTex.colorSpace = THREE.SRGBColorSpace; glassTex.generateMipmaps = false; glassTex.minFilter = THREE.LinearFilter;

  const glassHud = new THREE.Group();
  glassHud.position.set(0, 0.72, -0.74);
  glassHud.rotation.x = -0.26;
  controlsRig.add(glassHud);

  const glassHudMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GLASS_W, GLASS_H),
    new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, opacity: 0.90, side: THREE.DoubleSide })
  );
  glassHudMesh.renderOrder = 19;
  glassHud.add(glassHudMesh);

  const glassCursorMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const glassCursor = new THREE.Mesh(new THREE.RingGeometry(0.0035, 0.0075, 16), glassCursorMat);
  glassCursor.position.set(0, 0, 0.006); glassCursor.visible = false; glassCursor.renderOrder = 22;
  glassHud.add(glassCursor);

  const GLASS_BTNS = [
    { id: 'glass',  x: 12,  y: 14, w: 192, h: 132 },
    { id: 'hull',   x: 214, y: 14, w: 192, h: 132 },
    { id: 'moveui', x: 416, y: 14, w: 192, h: 132 },
    { id: 'widget', x: 618, y: 14, w: 192, h: 132 },
    { id: 'reset',  x: 820, y: 14, w: 192, h: 132 }
  ];

  function drawGlassHud(hlId = '') {
    const gm = GLASS_MODES[glassIdx];
    const hm = HULL_MODES[hullIdx];
    gCtx.clearRect(0, 0, GCW, GCH);
    gCtx.fillStyle = 'rgba(4, 10, 22, 0.78)'; gCtx.fillRect(0, 0, GCW, GCH);
    gCtx.strokeStyle = gm.accent; gCtx.lineWidth = 5; gCtx.strokeRect(3, 3, GCW - 6, GCH - 6);
    const labels = {
      glass:  { t: 'GLASS',  s: gm.id,                           c: gm.accent, on: false },
      hull:   { t: 'HULL',   s: hm.id,                           c: '#fbbf24', on: false },
      moveui: { t: moveUiMode ? 'LOCK UI' : 'MOVE UI', s: moveUiMode ? 'DRAG PODS' : 'CUSTOMIZE', c: '#fde047', on: moveUiMode },
      widget: { t: widgetVisible ? 'HUD: ON' : '+ WIDGET', s: 'TELEMETRY', c: '#22d3ee', on: widgetVisible },
      reset:  { t: moveUiMode ? 'RESET UI' : 'FULL STOP', s: moveUiMode ? 'DEFAULTS' : 'BRAKE', c: '#f43f5e', on: false }
    };
    GLASS_BTNS.forEach(b => {
      const info = labels[b.id];
      const active = hlId === b.id || info.on;
      gCtx.fillStyle = active ? info.c : 'rgba(10, 18, 34, 0.85)';
      gCtx.fillRect(b.x, b.y, b.w, b.h);
      gCtx.strokeStyle = active ? '#ffffff' : info.c;
      gCtx.lineWidth = active ? 6 : 4;
      gCtx.strokeRect(b.x, b.y, b.w, b.h);
      gCtx.fillStyle = active ? '#09090b' : '#ffffff';
      gCtx.font = '900 30px sans-serif'; gCtx.textAlign = 'center'; gCtx.textBaseline = 'middle';
      gCtx.fillText(info.t, b.x + b.w / 2, b.y + b.h * 0.40);
      gCtx.fillStyle = active ? '#18181b' : info.c;
      gCtx.font = 'bold 20px monospace';
      gCtx.fillText(info.s, b.x + b.w / 2, b.y + b.h * 0.74);
    });
    glassTex.needsUpdate = true;
  }
  drawGlassHud('');

  // --- D. OPTIONAL MOVABLE TELEMETRY HOLO-WIDGET (+ WIDGET) ---
  const WIG_W = 0.21, WIG_H = 0.13;
  const wigCanvas = document.createElement('canvas'); wigCanvas.width = 384; wigCanvas.height = 240;
  const wCtx = wigCanvas.getContext('2d');
  const wigTex = new THREE.CanvasTexture(wigCanvas);
  wigTex.colorSpace = THREE.SRGBColorSpace; wigTex.generateMipmaps = false; wigTex.minFilter = THREE.LinearFilter;

  const widgetGroup = new THREE.Group();
  widgetGroup.position.set(layout.widget[0], layout.widget[1], layout.widget[2]);
  widgetGroup.rotation.order = 'YXZ';
  widgetGroup.rotation.y = -0.34;
  widgetGroup.rotation.x = -0.22;
  widgetGroup.visible = false;
  controlsRig.add(widgetGroup);

  const widgetMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WIG_W, WIG_H),
    new THREE.MeshBasicMaterial({ map: wigTex, transparent: true, opacity: 0.90, side: THREE.DoubleSide })
  );
  widgetMesh.renderOrder = 18;
  widgetGroup.add(widgetMesh);

  const wigDragRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.004, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  wigDragRing.position.set(0, WIG_H * 0.5 + 0.018, 0.004);
  wigDragRing.visible = false;
  widgetGroup.add(wigDragRing);

  function drawTelemetryWidget() {
    if (!widgetVisible) return;
    const spd = Math.hypot(velX, velY, velZ).toFixed(1);
    const alt = playerRig.position.y.toFixed(1);
    const hdg = Math.round((((-((playerRig.rotation.y + seatLocalYaw) * 180 / Math.PI)) % 360) + 360) % 360);
    wCtx.clearRect(0, 0, 384, 240);
    wCtx.fillStyle = 'rgba(4, 12, 24, 0.86)'; wCtx.fillRect(0, 0, 384, 240);
    wCtx.strokeStyle = moveUiMode ? '#fde047' : '#22d3ee'; wCtx.lineWidth = 6; wCtx.strokeRect(3, 3, 378, 234);
    wCtx.fillStyle = '#38bdf8'; wCtx.font = '900 22px monospace'; wCtx.textAlign = 'left';
    wCtx.fillText('CHRONOS BOAT TELEMETRY', 18, 34);
    wCtx.fillStyle = '#ffffff'; wCtx.font = '900 34px monospace';
    wCtx.fillText('SPD ' + spd + ' m/s', 18, 92);
    wCtx.fillStyle = '#fbbf24'; wCtx.font = 'bold 28px monospace';
    wCtx.fillText('ALT ' + alt + ' m', 18, 142);
    wCtx.fillStyle = '#a78bfa';
    wCtx.fillText('HDG ' + String(hdg).padStart(3, '0') + ' deg', 18, 186);
    wCtx.fillStyle = boostOn ? '#f59e0b' : '#34d399'; wCtx.font = 'bold 18px monospace';
    wCtx.fillText(boostOn ? 'DRIVE: TURBO 2.5x' : 'DRIVE: CRUISE 1x', 18, 220);
    wigTex.needsUpdate = true;
  }

  // Disable raycasting on all decorative boat & holo meshes so Quest 3 hand lasers never stall
  boatMotion.traverse(o => {
    o.userData.isOneRingUI = true;
    o.userData.noPaint = true;
    if (o.isMesh) { o.raycast = NOOP; o.castShadow = false; o.receiveShadow = false; }
  });

  // === 4. PARKED FLOATING BOARD / STOW HOLO-BUTTONS ===
  const parkedUi = new THREE.Group();
  parkedUi.position.set(0, 1.56, -0.04);
  skiffGroup.add(parkedUi);

  const enterBtn = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.19),
    new THREE.MeshBasicMaterial({ map: makeBoardTex('BOARD CRAFT', 'TAP TO PILOT', '#22d3ee'), side: THREE.DoubleSide })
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

  // Laser-clickable hitboxes on left holo pad & front glass settings bar (for controllers / 2D)
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide });
  const vrButtons = [enterBtn, stowBtn];
  const seatedHits = [];

  function runGlassAction(id) {
    if (id === 'glass') {
      glassIdx = (glassIdx + 1) % GLASS_MODES.length;
      applyAppearance();
      onSound?.(280, 0.03, 'triangle');
      onStatus?.('Canopy Glass: ' + GLASS_MODES[glassIdx].id);
    } else if (id === 'hull') {
      hullIdx = (hullIdx + 1) % HULL_MODES.length;
      applyAppearance();
      onSound?.(260, 0.03, 'triangle');
      onStatus?.('Hull Finish: ' + HULL_MODES[hullIdx].id);
    } else if (id === 'moveui') {
      moveUiMode = !moveUiMode;
      draggingKey = ''; dragHand = '';
      if (!moveUiMode) saveLayout(layout);
      updateVisualState();
      onSound?.(moveUiMode ? 320 : 240, 0.03, 'triangle');
      onStatus?.(moveUiMode ? '✥ MOVE UI ON — Pinch & drag any holo control where you want it!' : '🔒 Holographic Layout Locked & Saved');
    } else if (id === 'widget') {
      widgetVisible = !widgetVisible;
      widgetGroup.visible = seated && widgetVisible;
      drawTelemetryWidget();
      updateVisualState();
      onSound?.(300, 0.03, 'triangle');
    } else if (id === 'reset') {
      if (moveUiMode) {
        layout = { pad: DEFAULT_LAYOUT.pad.slice(), stick: DEFAULT_LAYOUT.stick.slice(), widget: DEFAULT_LAYOUT.widget.slice() };
        padGroup.position.set(layout.pad[0], layout.pad[1], layout.pad[2]);
        stickPod.position.set(layout.stick[0], layout.stick[1], layout.stick[2]);
        widgetGroup.position.set(layout.widget[0], layout.widget[1], layout.widget[2]);
        saveLayout(layout);
        onStatus?.('Holographic Controls Reset to Defaults');
      } else {
        velX = velY = velZ = 0;
        stickX = stickZ = 0;
        try { zeroG?.fullStop?.(); } catch {}
        onStatus?.('Hover-Boat Full Stop');
      }
      onSound?.(220, 0.04, 'triangle');
    }
  }

  PAD_BTNS.forEach(b => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((b.w / PCW) * PAD_W, (b.h / PCH) * PAD_H), hitMat);
    m.position.set(((b.x + b.w / 2) / PCW - 0.5) * PAD_W, (0.5 - (b.y + b.h / 2) / PCH) * PAD_H, 0.003);
    m.userData = {
      isButton: true, isOneRingUI: true, noPaint: true,
      onActivate: () => {
        if (!seated) return;
        if (b.id === 'boost') toggleBoost();
        else if (b.id === 'exit') exitSkiff();
        else if (b.id === 'up') playerRig.position.y += 1.4 * (playerRig.scale.x || 1);
        else if (b.id === 'down') playerRig.position.y -= 1.4 * (playerRig.scale.x || 1);
        else if (b.id === 'turnL') rotateRigAroundHead(0.52);
        else if (b.id === 'turnR') rotateRigAroundHead(-0.52);
      }
    };
    padGroup.add(m); vrButtons.push(m); seatedHits.push(m);
  });

  GLASS_BTNS.forEach(b => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((b.w / GCW) * GLASS_W, (b.h / GCH) * GLASS_H), hitMat);
    m.position.set(((b.x + b.w / 2) / GCW - 0.5) * GLASS_W, (0.5 - (b.y + b.h / 2) / GCH) * GLASS_H, 0.003);
    m.userData = {
      isButton: true, isOneRingUI: true, noPaint: true,
      onActivate: () => { if (seated) runGlassAction(b.id); }
    };
    glassHud.add(m); vrButtons.push(m); seatedHits.push(m);
  });

  function applyAppearance() {
    const gm = GLASS_MODES[glassIdx];
    const hm = HULL_MODES[hullIdx];
    canopyMat.color.setHex(gm.hex);
    canopyMat.opacity = gm.op;
    canopyMat.roughness = gm.rough;
    canopyMat.metalness = gm.metal;
    canopyMat.depthWrite = gm.depth;
    canopyMat.needsUpdate = true;
    canopyGroup.visible = gm.vis;
    hullMat.color.setHex(hm.hex);
    hullMat.roughness = hm.rough;
    hullMat.metalness = hm.metal;
    hullMat.needsUpdate = true;
    trimMat.color.setHex(hm.trim);
    drawGlassHud(glassHoverId);
  }

  function updateVisualState() {
    const accentHex = boostOn ? 0xf59e0b : 0x22d3ee;
    repulsorMat.color.setHex(accentHex);
    stickOrbMat.color.setHex(stickGrabbed ? 0xfde047 : accentHex);
    stickAuraMat.color.setHex(moveUiMode ? 0xfde047 : accentHex);
    stickAuraMat.opacity = (stickGrabbed || moveUiMode) ? 0.62 : 0.24;
    parkedUi.visible = spawned && !seated;
    enterBtn.visible = spawned && !seated;
    stowBtn.visible = spawned && !seated;
    controlsRig.visible = spawned && seated;
    widgetGroup.visible = spawned && seated && widgetVisible;
    padDragRing.visible = moveUiMode;
    stickDragRing.visible = moveUiMode;
    wigDragRing.visible = moveUiMode && widgetVisible;
    seatedHits.forEach(m => { m.visible = spawned && seated; });
    drawPad(activeHoldId);
    drawGlassHud(glassHoverId);
  }

  function toggleBoost() {
    boostOn = !boostOn;
    updateVisualState();
    onSound?.(boostOn ? 320 : 210, 0.04, 'triangle');
    onStatus?.(boostOn ? '⚡ Hover-Boat TURBO (2.5x)' : '🛸 Hover-Boat Cruise (1x)');
  }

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
    skiffGroup.position.set(_tmpHead.x + _tmpFwd.x * 1.95 * sc, baseY, _tmpHead.z + _tmpFwd.z * 1.95 * sc);
    skiffGroup.rotation.set(0, Math.atan2(_tmpFwd.x, _tmpFwd.z), 0);
    skiffGroup.scale.setScalar(sc);
    hullBaseY = 0;
    hull.position.y = 0;
    boatMotion.rotation.set(0, 0, 0);
    spawned = true;
    seated = false;
    skiffGroup.visible = true;
    boardCooldownUntil = performance.now() + 550;
    applyAppearance();
    updateVisualState();
    onSound?.(280, 0.06, 'triangle');
    onStatus?.('🛸 Egg Hover-Boat Deployed — Tap BOARD CRAFT to pilot!');
  }

  const _localHead = new THREE.Vector3(), _invRig = new THREE.Matrix4(), _headFwdW = new THREE.Vector3();
  function enterSkiff() {
    if (!spawned) spawnInFront();
    if (seated) return;
    try { zeroG?.fullStop?.(); } catch {}
    velX = velY = velZ = 0;
    stickX = stickZ = 0;
    stickGrabbed = false;
    moveUiMode = false;
    draggingKey = ''; dragHand = '';
    activeHoldId = ''; glassHoverId = '';

    playerRig.updateMatrixWorld(true);
    camera.getWorldPosition(_tmpHead);
    camera.getWorldDirection(_headFwdW); _headFwdW.y = 0;
    if (_headFwdW.lengthSq() < 0.001) _headFwdW.set(0, 0, -1);
    _headFwdW.normalize();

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

    // Auto-fit boat rim cleanly below seated eye height (head sits at local Y=1.12 inside hull -> 30cm canopy headroom)
    const hY = renderer.xr.isPresenting ? _localHead.y : 1.12;
    hullBaseY = hY - 1.12;
    hull.position.y = hullBaseY;

    padGroup.position.set(layout.pad[0], layout.pad[1], layout.pad[2]);
    stickPod.position.set(layout.stick[0], layout.stick[1], layout.stick[2]);
    widgetGroup.position.set(layout.widget[0], layout.widget[1], layout.widget[2]);

    seated = true;
    boardCooldownUntil = performance.now() + 700;
    applyAppearance();
    updateVisualState();
    drawTelemetryWidget();
    onSound?.(320, 0.06, 'triangle');
    onStatus?.('🛸 Seated in Egg Hover-Boat — Right stick to glide, Left pad for Up/Down/Turn, Glass for settings');
  }

  function exitSkiff() {
    if (!seated) return;
    seated = false;
    stickGrabbed = false;
    moveUiMode = false;
    draggingKey = ''; dragHand = '';
    stickX = stickZ = 0;
    stickPivot.rotation.set(0, 0, 0);
    boatMotion.rotation.set(0, 0, 0);
    hullBaseY = 0;
    hull.position.y = 0;
    velX = velY = velZ = 0;
    activeHoldId = ''; glassHoverId = '';
    padCursor.visible = false;
    glassCursor.visible = false;
    const sc = playerRig.scale.x || 1;
    const fwdX = -Math.sin(skiffGroup.rotation.y);
    const fwdZ = -Math.cos(skiffGroup.rotation.y);
    playerRig.position.x += fwdX * 1.55 * sc;
    playerRig.position.z += fwdZ * 1.55 * sc;
    boardCooldownUntil = performance.now() + 750;
    updateVisualState();
    onSound?.(220, 0.06, 'triangle');
    onStatus?.('🛸 Exited Hover-Boat (Parked nearby)');
  }

  function despawn() {
    if (seated) exitSkiff();
    spawned = false;
    skiffGroup.visible = false;
    skiffGroup.position.set(0, -500, 0);
    updateVisualState();
    onSound?.(190, 0.05);
    onStatus?.('Hover-Boat Stowed');
  }

  function registerInteractables(webhookButtons) {
    vrButtons.forEach(b => { if (!webhookButtons.includes(b)) webhookButtons.push(b); });
  }

  // === RUNTIME LOOP (ZERO PER-FRAME ALLOCATIONS, SILENT ANALOG FLIGHT) ===
  const _seatWorld = new THREE.Vector3();
  const _rTip = new THREE.Vector3(), _rPalm = new THREE.Vector3(), _rThumb = new THREE.Vector3();
  const _lTip = new THREE.Vector3(), _lPalm = new THREE.Vector3(), _lThumb = new THREE.Vector3();
  const _stickCenterW = new THREE.Vector3(), _stickLocal = new THREE.Vector3();
  const _invRigLocal = new THREE.Matrix4(), _invPad = new THREE.Matrix4(), _invGlass = new THREE.Matrix4();
  const _padLocal = new THREE.Vector3(), _glassLocal = new THREE.Vector3(), _dragLocal = new THREE.Vector3();
  const _enterW = new THREE.Vector3(), _stowW = new THREE.Vector3(), _camW = new THREE.Vector3();
  const _bStart = new THREE.Vector3(), _bEnd = new THREE.Vector3();

  function readHand(idx, isHand, tipOut, palmOut, thumbOut) {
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

  function updateProjectorBeams() {
    const setSeg = (idx, a, b) => {
      const o = idx * 6;
      beamPosArr[o] = a.x; beamPosArr[o + 1] = a.y; beamPosArr[o + 2] = a.z;
      beamPosArr[o + 3] = b.x; beamPosArr[o + 4] = b.y; beamPosArr[o + 5] = b.z;
    };
    _bStart.copy(leftEmitterPos);
    _bEnd.set(padGroup.position.x - 0.06, padGroup.position.y - 0.04, padGroup.position.z); setSeg(0, _bStart, _bEnd);
    _bEnd.set(padGroup.position.x + 0.06, padGroup.position.y - 0.04, padGroup.position.z); setSeg(1, _bStart, _bEnd);
    _bStart.copy(rightEmitterPos);
    _bEnd.set(stickPod.position.x - 0.04, stickPod.position.y, stickPod.position.z); setSeg(2, _bStart, _bEnd);
    _bEnd.set(stickPod.position.x + 0.04, stickPod.position.y, stickPod.position.z); setSeg(3, _bStart, _bEnd);
    if (widgetVisible) {
      _bStart.copy(bowEmitterPos);
      _bEnd.set(widgetGroup.position.x - 0.05, widgetGroup.position.y - 0.04, widgetGroup.position.z); setSeg(4, _bStart, _bEnd);
      _bEnd.set(widgetGroup.position.x + 0.05, widgetGroup.position.y - 0.04, widgetGroup.position.z); setSeg(5, _bStart, _bEnd);
    } else {
      _bStart.set(0, -50, 0); setSeg(4, _bStart, _bStart); setSeg(5, _bStart, _bStart);
    }
    beamGeo.attributes.position.needsUpdate = true;
  }

  function update(now, dt) {
    if (!spawned) return;
    const step = Math.min(dt || 0.016, 0.05);
    const isXR = !!renderer?.xr?.isPresenting;
    const sc = playerRig.scale.x || 1;

    innerSpinner.rotation.z += step * (boostOn ? 4.5 : 1.5);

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
    const rData = isXR ? readHand(rightIdx, rightIsHand, _rTip, _rPalm, _rThumb) : { hasTip: false, hasPalm: false, pinching: false };
    const lData = isXR ? readHand(leftIdx, leftIsHand, _lTip, _lPalm, _lThumb) : { hasTip: false, hasPalm: false, pinching: false };

    // === PARKED MODE ===
    if (!seated) {
      hull.position.y = Math.sin(now * 0.0028) * 0.045;
      camera.getWorldPosition(_camW);
      parkedUi.getWorldPosition(_enterW);
      parkedUi.lookAt(_camW.x, _enterW.y, _camW.z);
      if (isXR && now > boardCooldownUntil) {
        enterBtn.getWorldPosition(_enterW);
        stowBtn.getWorldPosition(_stowW);
        const hitR = 0.14 * sc;
        if ((rData.hasTip && _rTip.distanceTo(_enterW) < hitR) || (lData.hasTip && _lTip.distanceTo(_enterW) < hitR)) {
          enterSkiff(); return;
        }
        if ((rData.hasTip && _rTip.distanceTo(_stowW) < 0.09 * sc) || (lData.hasTip && _lTip.distanceTo(_stowW) < 0.09 * sc)) {
          despawn(); return;
        }
      }
      return;
    }

    // === SEATED PILOTING MODE ===
    playerRig.updateMatrixWorld(true);
    _seatWorld.set(seatLocalX, 0, seatLocalZ).applyMatrix4(playerRig.matrixWorld);
    skiffGroup.position.copy(_seatWorld);
    skiffGroup.rotation.set(0, playerRig.rotation.y + seatLocalYaw, 0);
    skiffGroup.scale.setScalar(sc);
    skiffGroup.updateMatrixWorld(true);

    // --- 1. CANOPY GLASS SETTINGS BAR DIRECT FINGERTIP TOUCH ---
    let nextGlassHov = '';
    let showGlassCur = false;
    if (isXR && (rData.hasTip || lData.hasTip)) {
      _invGlass.copy(glassHud.matrixWorld).invert();
      let bestZ = 99, cx = 0, cy = 0, cz = 99;
      const probeGlass = (pt) => {
        _glassLocal.copy(pt).applyMatrix4(_invGlass);
        if (Math.abs(_glassLocal.x) <= GLASS_W * 0.54 && Math.abs(_glassLocal.y) <= GLASS_H * 0.65 && _glassLocal.z > -0.05 && _glassLocal.z < 0.10) {
          if (Math.abs(_glassLocal.z) < Math.abs(bestZ)) { bestZ = _glassLocal.z; cx = _glassLocal.x; cy = _glassLocal.y; cz = _glassLocal.z; }
        }
      };
      if (rData.hasTip) probeGlass(_rTip);
      if (lData.hasTip) probeGlass(_lTip);
      if (bestZ < 90) {
        showGlassCur = true;
        glassCursor.position.set(Math.max(-GLASS_W * 0.48, Math.min(GLASS_W * 0.48, cx)), Math.max(-GLASS_H * 0.48, Math.min(GLASS_H * 0.48, cy)), 0.006);
        glassCursorMat.color.setHex(cz < 0.02 ? 0xfde047 : 0x38bdf8);
        const px = (cx / GLASS_W + 0.5) * GCW;
        const py = (0.5 - cy / GLASS_H) * GCH;
        for (let i = 0; i < GLASS_BTNS.length; i++) {
          const b = GLASS_BTNS[i];
          if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
            nextGlassHov = b.id;
            if (cz < 0.022 && cz > -0.045 && now > tapLockUntil && now > boardCooldownUntil) {
              tapLockUntil = now + 480;
              runGlassAction(b.id);
            }
            break;
          }
        }
      }
    }
    glassCursor.visible = showGlassCur;
    if (nextGlassHov !== glassHoverId) { glassHoverId = nextGlassHov; drawGlassHud(glassHoverId); }

    // --- 2. MOVE UI MODE: GRAB & PLACE ANY HOLOGRAPHIC CONTROL ANYWHERE IN COCKPIT ---
    if (moveUiMode && isXR) {
      _invRigLocal.copy(controlsRig.matrixWorld).invert();
      const movables = [
        { key: 'pad', grp: padGroup, handleOffY: PAD_H * 0.5 + 0.022 },
        { key: 'stick', grp: stickPod, handleOffY: 0.04 }
      ];
      if (widgetVisible) movables.push({ key: 'widget', grp: widgetGroup, handleOffY: WIG_H * 0.5 + 0.018 });

      const activeHandData = dragHand === 'L' ? lData : (dragHand === 'R' ? rData : null);
      const activeTip = dragHand === 'L' ? _lTip : _rTip;
      if (draggingKey && activeHandData?.hasTip && activeHandData.pinching) {
        const m = movables.find(x => x.key === draggingKey);
        if (m) {
          _dragLocal.copy(activeTip).applyMatrix4(_invRigLocal);
          const nx = Math.max(-0.68, Math.min(0.68, +_dragLocal.x.toFixed(3)));
          const ny = Math.max( 0.28, Math.min(1.02, +(_dragLocal.y - m.handleOffY * 0.5).toFixed(3)));
          const nz = Math.max(-0.88, Math.min(0.10, +_dragLocal.z.toFixed(3)));
          m.grp.position.set(nx, ny, nz);
          layout[m.key] = [nx, ny, nz];
        }
      } else {
        if (draggingKey) { saveLayout(layout); draggingKey = ''; dragHand = ''; }
        const tryPick = (handId, hd, tip) => {
          if (!hd.hasTip || !hd.pinching || draggingKey) return;
          for (const m of movables) {
            m.grp.getWorldPosition(_enterW);
            if (tip.distanceTo(_enterW) < 0.14 * sc) { draggingKey = m.key; dragHand = handId; break; }
          }
        };
        tryPick('R', rData, _rTip);
        tryPick('L', lData, _lTip);
      }
      updateProjectorBeams();
      return;
    }

    // --- 3. RIGHT PROJECTED ANALOG FLIGHT STICK (COMPLETELY SILENT!) ---
    _stickCenterW.set(0, 0.098, 0).applyMatrix4(stickPod.matrixWorld);
    let driveX = 0, driveZ = 0;
    if (isXR && (rData.hasTip || rData.hasPalm)) {
      const dTip = rData.hasTip ? _rTip.distanceTo(_stickCenterW) : 99;
      const dPalm = rData.hasPalm ? _rPalm.distanceTo(_stickCenterW) : 99;
      const dMin = Math.min(dTip, dPalm);
      const engageR = (rData.pinching ? 0.105 : 0.075) * sc;
      const releaseR = (rData.pinching ? 0.28 : 0.175) * sc;

      if (!stickGrabbed && dMin < engageR && now > boardCooldownUntil) {
        stickGrabbed = true;
        stickOrbMat.color.setHex(0xfde047);
        stickAuraMat.opacity = 0.62;
      } else if (stickGrabbed && dMin > releaseR) {
        stickGrabbed = false;
        stickOrbMat.color.setHex(boostOn ? 0xf59e0b : 0x22d3ee);
        stickAuraMat.opacity = 0.24;
      }

      if (stickGrabbed) {
        _invRigLocal.copy(stickPod.matrixWorld).invert();
        const refPt = (dTip <= dPalm && rData.hasTip) ? _rTip : _rPalm;
        _stickLocal.copy(refPt).applyMatrix4(_invRigLocal);
        const dx = _stickLocal.x;
        const dz = _stickLocal.z;
        const dead = 0.015, maxDef = 0.105;
        const mag = Math.hypot(dx, dz);
        if (mag > dead) {
          const norm = Math.min(1, (mag - dead) / (maxDef - dead));
          driveX = (dx / mag) * norm;
          driveZ = (dz / mag) * norm;
        }
      }
    } else if (stickGrabbed) {
      stickGrabbed = false;
      stickOrbMat.color.setHex(boostOn ? 0xf59e0b : 0x22d3ee);
      stickAuraMat.opacity = 0.24;
    }

    stickX += (driveX - stickX) * Math.min(1, step * 18);
    stickZ += (driveZ - stickZ) * Math.min(1, step * 18);
    stickPivot.rotation.set(stickZ * 0.56, 0, -stickX * 0.56);

    // --- 4. LEFT HOLOGRAPHIC CONTROL PAD (LOWER, LEFT & FORWARD) ---
    let nextHold = '';
    let showCursor = false;
    if (isXR && (rData.hasTip || lData.hasTip)) {
      _invPad.copy(padGroup.matrixWorld).invert();
      let bestLocalZ = 99, chosenX = 0, chosenY = 0, chosenZ = 99;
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
        padCursor.position.set(Math.max(-PAD_W * 0.48, Math.min(PAD_W * 0.48, chosenX)), Math.max(-PAD_H * 0.48, Math.min(PAD_H * 0.48, chosenY)), 0.006);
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
    if (nextHold !== activeHoldId) { activeHoldId = nextHold; drawPad(activeHoldId); }

    // --- 5. SMOOTH HOVER-BOAT FLIGHT, TURNING & SUBTLE LEAN ---
    let turnDir = 0;
    if (activeHoldId === 'turnL') { rotateRigAroundHead(1.35 * step); turnDir = 1; }
    else if (activeHoldId === 'turnR') { rotateRigAroundHead(-1.35 * step); turnDir = -1; }

    const env = getEnv?.();
    const isBigWorld = !!(env?.isFreeRoamSpace || (env?.bounds?.maxR || 0) > 40);
    const baseSpd = (isBigWorld ? 6.8 : 2.9) * (boostOn ? 2.5 : 1.0) * sc;
    const vertSpd = (isBigWorld ? 4.8 : 2.0) * (boostOn ? 2.2 : 1.0) * sc;

    const yaw = playerRig.rotation.y + seatLocalYaw;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    const targetVX = (fwdX * (-stickZ) + rightX * stickX) * baseSpd;
    const targetVZ = (fwdZ * (-stickZ) + rightZ * stickX) * baseSpd;
    const targetVY = (activeHoldId === 'up' ? 1 : (activeHoldId === 'down' ? -1 : 0)) * vertSpd;

    const accel = Math.min(1, step * 9.0);
    velX += (targetVX - velX) * accel;
    velY += (targetVY - velY) * accel;
    velZ += (targetVZ - velZ) * accel;

    // Subtle miniature hover-boat lean (pitches & banks hull beneath you while head stays level)
    const goalPitch = stickZ * 0.065;
    const goalRoll = -stickX * 0.095 + turnDir * 0.06;
    tiltPitch += (goalPitch - tiltPitch) * Math.min(1, step * 8);
    tiltRoll += (goalRoll - tiltRoll) * Math.min(1, step * 8);
    boatMotion.rotation.set(tiltPitch, 0, tiltRoll);

    const thrustLen = 0.65 + Math.min(1.8, Math.hypot(stickX, stickZ) * (boostOn ? 1.6 : 0.9));
    thrCones.forEach(p => { p.scale.set(1, thrustLen, 1); });

    if (Math.abs(velX) > 0.002 || Math.abs(velY) > 0.002 || Math.abs(velZ) > 0.002) {
      try { zeroG?.fullStop?.(); } catch {}
      playerRig.position.x += velX * step;
      playerRig.position.y += velY * step;
      playerRig.position.z += velZ * step;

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

    updateProjectorBeams();
    if (widgetVisible && now - lastTelemDraw > 180) { lastTelemDraw = now; drawTelemetryWidget(); }
  }

  return {
    skiffGroup, spawnInFront, enterSkiff, exitSkiff, despawn, toggleBoost,
    registerInteractables, update,
    isSpawned: () => spawned,
    isSeated: () => seated
  };
}