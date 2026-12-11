import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createProceduralTextures, makePanelTex } from './textures.js';
import { buildSpaceEnvironment } from './environments.js';
import { createChalkboardSystem } from './chalkboard.js';
import { createTabletSystem } from './tablet-os.js';

const G = window.TardisGraph;
const tex = createProceduralTextures();

// Web Audio Synth (Clicks + Ambient Hum + VWORP)
let audioCtx = null, humGain = null;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}
function playTone(freq = 540, dur = 0.07, type = 'sine') {
  try {
    ensureAudio();
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    g.gain.setValueAtTime(0.065, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch {}
}
function playVworp() {
  try {
    ensureAudio();
    const now = audioCtx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.95;
      const osc = audioCtx.createOscillator(), flt = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(82, t); osc.frequency.linearRampToValueAtTime(118, t + 0.45); osc.frequency.linearRampToValueAtTime(76, t + 0.9);
      flt.type = 'bandpass'; flt.Q.value = 4.5;
      flt.frequency.setValueAtTime(180, t); flt.frequency.exponentialRampToValueAtTime(920, t + 0.45); flt.frequency.exponentialRampToValueAtTime(160, t + 0.9);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.1, t + 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
      osc.connect(flt); flt.connect(g); g.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.94);
    }
  } catch {}
}
function syncAmbientHum() {
  const want = G.getState().settings.ambientAudio;
  try {
    if (want) {
      ensureAudio();
      if (!humGain) {
        const o1 = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), flt = audioCtx.createBiquadFilter();
        humGain = audioCtx.createGain();
        o1.type = 'sine'; o1.frequency.value = 64; o2.type = 'triangle'; o2.frequency.value = 128.5;
        flt.type = 'lowpass'; flt.frequency.value = 210; humGain.gain.value = 0.03;
        o1.connect(flt); o2.connect(flt); flt.connect(humGain); humGain.connect(audioCtx.destination);
        o1.start(); o2.start();
      } else humGain.gain.setTargetAtTime(0.03, audioCtx.currentTime, 0.3);
    } else if (humGain) humGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
  } catch {}
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0806);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.52;
// Permanent MR light so tablet, wall & chalkboards stay crisp in Passthrough
const mrLight = new THREE.HemisphereLight(0xfffbeb, 0x334155, 1.1);
mrLight.visible = false;
scene.add(mrLight);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 110);
camera.position.set(0, 1.75, 4.2);
const playerRig = new THREE.Group();
playerRig.add(camera);
scene.add(playerRig);

const controls2d = new OrbitControls(camera, renderer.domElement);
controls2d.target.set(0, 1.5, 0);
controls2d.enableDamping = true;

const roomGroup = new THREE.Group();
const editsGroup = new THREE.Group();
const measureGroup = new THREE.Group();
scene.add(roomGroup, editsGroup, measureGroup);

let env = null, savedBgHex = 0x0b0806, savedFog = null;
let warpTimer = 0, pendingWarpDest = null, sessionMode = 'none';
let spawnedBoards = [];

// Virtual 3D Carpenter's Spirit Level
const levelGrp = new THREE.Group();
levelGrp.visible = false;
const lvlBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.03), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.6 }));
const lvlBubble = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
lvlBubble.position.set(0, 0.025, 0.018);
levelGrp.add(lvlBody, lvlBubble);
scene.add(levelGrp);

const tabletSys = createTabletSystem({ graph: G, onAction: handleAction, onSound: playTone });
scene.add(tabletSys.handTabletGroup, tabletSys.wallGroup);

function activeSpaceKey() {
  return tabletSys.ui.passthrough ? 'passthrough_mr' : G.getState().currentSpaceId;
}
function getHeadPose() {
  const pos = new THREE.Vector3(), dir = new THREE.Vector3();
  camera.getWorldPosition(pos);
  camera.getWorldDirection(dir);
  return { pos, dir };
}

function rebuildEditsForSpace() {
  editsGroup.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m.map && !m.map.userData?.shared) m.map.dispose(); m.dispose(); });
    }
  });
  while (editsGroup.children.length) editsGroup.remove(editsGroup.children[0]);
  spawnedBoards = [];
  const key = activeSpaceKey();
  // Restore 3D Sketches
  G.getSketches(key).forEach(st => {
    if (!st.pts || st.pts.length < 2) return;
    const vecs = st.pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(8, vecs.length * 2), 0.008, 6, false),
      new THREE.MeshBasicMaterial({ color: st.color || '#fbbf24' })
    );
    editsGroup.add(tube);
  });
  // Restore Spawned Props (Chalkboards & Workbenches)
  G.getProps(key).forEach((pr, idx) => {
    if (pr.type === 'board') {
      const cb = createChalkboardSystem({ boardId: `${key}_b${idx}`, graph: G, woodTex: tex.walnutWood, onSound: playTone });
      cb.group.position.set(pr.pos[0], pr.pos[1], pr.pos[2]);
      cb.group.rotation.y = pr.rotY || 0;
      cb.group.scale.setScalar(0.82);
      editsGroup.add(cb.group);
      spawnedBoards.push(cb);
    } else if (pr.type === 'desk') {
      const d = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.78), new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.6 }));
      top.position.y = 0.82; d.add(top);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 });
      [[-0.68, -0.32], [0.68, -0.32], [-0.68, 0.32], [0.68, 0.32]].forEach(([x, z]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), legMat);
        leg.position.set(x, 0.4, z); d.add(leg);
      });
      d.position.set(pr.pos[0], pr.pos[1], pr.pos[2]);
      d.rotation.y = pr.rotY || 0;
      editsGroup.add(d);
    }
  });
}

function setPassthrough(on) {
  tabletSys.ui.passthrough = on;
  roomGroup.visible = !on;
  mrLight.visible = on;
  if (on) {
    scene.background = null;
    scene.fog = null;
    renderer.setClearColor(0x000000, 0);
    const { pos, dir } = getHeadPose();
    tabletSys.summonWall(pos, dir);
    document.getElementById('roomLabel').textContent = 'PASSTHROUGH MR • Tablet Wall';
  } else {
    scene.background = new THREE.Color(savedBgHex);
    scene.fog = savedFog;
    renderer.setClearColor(savedBgHex, 1);
    tabletSys.wallGroup.visible = false;
    tabletSys.ui.wallVisible = false;
    document.getElementById('roomLabel').textContent = G.getSpace(G.getState().currentSpaceId).name;
  }
  rebuildEditsForSpace();
  tabletSys.redrawAll();
}

function disposeEnv() {
  roomGroup.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m.map && !m.map.userData?.shared) m.map.dispose(); m.dispose(); });
    }
  });
  while (roomGroup.children.length) roomGroup.remove(roomGroup.children[0]);
}

function loadSpace(spaceId, keepPos = false) {
  disposeEnv();
  G.setCurrentSpace(spaceId);
  const sp = G.getSpace(spaceId);
  env = buildSpaceEnvironment({ scene, roomGroup, space: sp, graph: G, tex, onAction: handleAction, onSound: playTone });
  savedBgHex = scene.background ? scene.background.getHex() : 0x0b0806;
  savedFog = scene.fog;
  if (tabletSys.ui.passthrough) {
    roomGroup.visible = false; scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0);
  } else {
    document.getElementById('roomLabel').textContent = sp.name;
  }
  if (!keepPos) {
    playerRig.position.set(env.spawn.x, renderer.xr.isPresenting ? G.getState().settings.seatedBoost : 0, env.spawn.z);
    playerRig.rotation.set(0, 0, 0);
    if (!renderer.xr.isPresenting) {
      camera.position.set(env.spawn.x, 1.85, env.spawn.z + 0.9);
      controls2d.target.set(0, 1.5, sp.type === 'studio' ? -3 : 0);
    }
  }
  rebuildEditsForSpace();
  tabletSys.redrawAll();
}

function handleAction(action, payload) {
  const st = G.getState();
  if (action === 'next_dest' || action === 'prev_dest') {
    G.cycleDest(action === 'next_dest' ? 1 : -1); playTone(620, 0.06); loadSpace(st.currentSpaceId, true);
  } else if (action === 'select_dest') {
    G.setSelectedDest(payload); playTone(660, 0.06); loadSpace(st.currentSpaceId, true);
  } else if (action === 'warp_direct') {
    G.setSelectedDest(payload); playVworp(); setPassthrough(false); loadSpace(payload, false);
  } else if (action === 'forge_space') {
    G.forgeSpace(); playTone(860, 0.12); loadSpace(st.currentSpaceId, true);
  } else if (action === 'engage_flight') {
    if (tabletSys.ui.passthrough) setPassthrough(false);
    playVworp(); warpTimer = 3.1; pendingWarpDest = st.selectedDestId;
  } else if (action === 'enter_dest') {
    if (tabletSys.ui.passthrough) setPassthrough(false);
    playVworp(); loadSpace(st.selectedDestId, false);
  } else if (action === 'return_tardis') {
    setPassthrough(false); playTone(520, 0.12, 'triangle'); loadSpace('console_room', false);
  } else if (action === 'cycle_mood') {
    G.cycleMood(); playTone(580, 0.07); loadSpace(st.currentSpaceId, true);
  } else if (action === 'toggle_audio') {
    G.setSetting('ambientAudio', !st.settings.ambientAudio); syncAmbientHum(); playTone(460, 0.06); loadSpace(st.currentSpaceId, true);
  } else if (action === 'toggle_seated') {
    const next = st.settings.seatedBoost > 0.1 ? 0.0 : 0.42;
    G.setSetting('seatedBoost', next); if (renderer.xr.isPresenting) playerRig.position.y = next;
    playTone(500, 0.06); loadSpace(st.currentSpaceId, true);
  } else if (action === 'height_delta') {
    const next = Math.max(0, Math.min(0.8, +(st.settings.seatedBoost + payload).toFixed(2)));
    G.setSetting('seatedBoost', next); if (renderer.xr.isPresenting) playerRig.position.y = next;
    playTone(500, 0.05); tabletSys.redrawAll();
  } else if (action === 'toggle_turn') {
    G.setSetting('smoothTurn', !st.settings.smoothTurn); playTone(520, 0.06); loadSpace(st.currentSpaceId, true);
  } else if (action === 'backup_data') {
    G.exportSnapshot(); playTone(740, 0.08);
  } else if (action === 'toggle_passthrough') {
    playTone(620, 0.08); setPassthrough(!tabletSys.ui.passthrough);
  } else if (action === 'toggle_wall') {
    playTone(540, 0.06);
    if (tabletSys.wallGroup.visible) { tabletSys.wallGroup.visible = false; tabletSys.ui.wallVisible = false; tabletSys.redrawAll(); }
    else { const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir); }
  } else if (action === 'summon_wall') {
    playTone(580, 0.06); const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir);
  } else if (action === 'cycle_wall_scale') {
    const scales = [0.8, 1.0, 1.25];
    const idx = scales.indexOf(tabletSys.ui.wallScale);
    tabletSys.ui.wallScale = scales[(idx + 1) % scales.length];
    tabletSys.wallGroup.scale.setScalar(tabletSys.ui.wallScale);
    playTone(520, 0.05); tabletSys.redrawAll();
  } else if (action === 'set_tool') {
    tabletSys.ui.activeTool = payload; measureStartPt = null;
    playTone(600, 0.06); tabletSys.redrawAll();
  } else if (action === 'cycle_sketch_color') {
    tabletSys.ui.sketchColorIdx = (tabletSys.ui.sketchColorIdx + 1) % tabletSys.SKETCH_COLORS.length;
    playTone(640, 0.05); tabletSys.redrawAll();
  } else if (action === 'toggle_level') {
    tabletSys.ui.levelActive = !tabletSys.ui.levelActive; levelGrp.visible = tabletSys.ui.levelActive;
    playTone(560, 0.06); tabletSys.redrawAll();
  } else if (action === 'spawn_board' || action === 'spawn_desk') {
    const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize();
    const target = [+(pos.x + dir.x * 1.8).toFixed(2), 0, +(pos.z + dir.z * 1.8).toFixed(2)];
    const rotY = Math.atan2(-dir.x, -dir.z);
    G.addProp(activeSpaceKey(), { type: action === 'spawn_board' ? 'board' : 'desk', pos: target, rotY: +rotY.toFixed(2) });
    playTone(760, 0.09); rebuildEditsForSpace();
  } else if (action === 'undo_edit') {
    const key = activeSpaceKey();
    if (!G.undoSketch(key)) G.undoProp(key);
    clearMeasureVisuals(); playTone(320, 0.08); rebuildEditsForSpace();
  } else if (action === 'toggle_tablet') {
    tabletSys.ui.visible = !tabletSys.ui.visible;
    tabletSys.handTabletGroup.visible = tabletSys.ui.visible;
    playTone(460, 0.06);
  }
}

// Visual Cursors (Floor Reticle + Aim Dot)
const reticle = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 24), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
reticle.rotation.x = -Math.PI / 2; reticle.visible = false; scene.add(reticle);
const aimDot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
aimDot.visible = false; scene.add(aimDot);

// Laser Tape Measure Helpers
let measureStartPt = null;
function clearMeasureVisuals() {
  while (measureGroup.children.length) {
    const c = measureGroup.children[0];
    c.geometry?.dispose(); c.material?.map?.dispose(); c.material?.dispose();
    measureGroup.remove(c);
  }
  measureStartPt = null;
}
function placeMeasurePoint(pt) {
  if (!measureStartPt) {
    clearMeasureVisuals();
    measureStartPt = pt.clone();
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    dot.position.copy(pt); measureGroup.add(dot);
    tabletSys.ui.measureText = 'Point A set — tap Point B';
    playTone(620, 0.06); tabletSys.redrawAll();
  } else {
    const meters = measureStartPt.distanceTo(pt);
    const inches = meters * 39.3701;
    const ft = Math.floor(inches / 12), remIn = (inches % 12).toFixed(1);
    const label = `${ft}' ${remIn}" (${meters.toFixed(2)}m)`;
    const dotB = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    dotB.position.copy(pt); measureGroup.add(dotB);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([measureStartPt, pt]), new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    measureGroup.add(line);
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex(label, `${inches.toFixed(1)} in`, '#38bdf8', '#090d16'), side: THREE.DoubleSide }));
    badge.position.lerpVectors(measureStartPt, pt, 0.5); badge.position.y += 0.09;
    badge.lookAt(getHeadPose().pos);
    measureGroup.add(badge);
    tabletSys.ui.measureText = label;
    measureStartPt = null;
    playTone(840, 0.09); tabletSys.redrawAll();
  }
}

// Active 3D Air Sketching State
let liveSketchPts = null, liveSketchLine = null, sketchCtrl = null;
function startAirSketch(startPt, ctrl) {
  liveSketchPts = [startPt.clone()];
  sketchCtrl = ctrl;
  const col = tabletSys.SKETCH_COLORS[tabletSys.ui.sketchColorIdx];
  liveSketchLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(liveSketchPts), new THREE.LineBasicMaterial({ color: col }));
  scene.add(liveSketchLine);
}
function finishAirSketch() {
  if (!liveSketchPts) return;
  scene.remove(liveSketchLine); liveSketchLine.geometry.dispose(); liveSketchLine.material.dispose();
  if (liveSketchPts.length >= 2) {
    const col = tabletSys.SKETCH_COLORS[tabletSys.ui.sketchColorIdx];
    G.addSketch(activeSpaceKey(), { color: col, pts: liveSketchPts.map(v => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]) });
    rebuildEditsForSpace();
  }
  liveSketchPts = null; liveSketchLine = null; sketchCtrl = null;
}

// Controllers, Grips & Hand Tracking Setup
const handFactory = new XRHandModelFactory();
const ctrlFactory = new XRControllerModelFactory();
const raycaster = new THREE.Raycaster();
const tempMat = new THREE.Matrix4();
const controllers = [], grips = [], hands = [];

for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -6)]), new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.6 }));
  ctrl.add(line);
  ctrl.userData = { side: i === 0 ? 'left' : 'right', drawingBoard: null };
  ctrl.addEventListener('connected', e => { if (e.data?.handedness) ctrl.userData.side = e.data.handedness; });
  ctrl.addEventListener('selectstart', () => onRaySelectStart(ctrl));
  ctrl.addEventListener('selectend', () => {
    if (ctrl.userData.drawingBoard) { ctrl.userData.drawingBoard.endStroke(); ctrl.userData.drawingBoard = null; }
    if (sketchCtrl === ctrl) finishAirSketch();
  });
  playerRig.add(ctrl); controllers.push(ctrl);

  const grip = renderer.xr.getControllerGrip(i);
  grip.userData = { side: i === 0 ? 'left' : 'right', connected: false };
  grip.addEventListener('connected', e => { grip.userData.connected = true; if (e.data?.handedness) grip.userData.side = e.data.handedness; });
  grip.addEventListener('disconnected', () => { grip.userData.connected = false; });
  grip.add(ctrlFactory.createControllerModel(grip));
  playerRig.add(grip); grips.push(grip);

  const hand = renderer.xr.getHand(i);
  hand.userData = { side: i === 0 ? 'left' : 'right', midPinch: false, ringPinch: false, fingerBoard: null };
  hand.addEventListener('connected', e => { if (e.data?.handedness) hand.userData.side = e.data.handedness; });
  hand.add(handFactory.createHandModel(hand, 'spheres'));
  playerRig.add(hand); hands.push(hand);
}

function getVisibleUiPanels() {
  return tabletSys.panels.filter(p => {
    let cur = p; while (cur) { if (!cur.visible) return false; cur = cur.parent; } return true;
  });
}
function getAllChalkboards() {
  const list = spawnedBoards.map(b => b.boardApi);
  if (!tabletSys.ui.passthrough && env) env.chalkboards.forEach(c => list.push(c));
  return list;
}
function getAllButtons() {
  const list = [];
  spawnedBoards.forEach(b => b.buttons.forEach(btn => list.push(btn)));
  if (!tabletSys.ui.passthrough && env) env.interactables.forEach(btn => list.push(btn));
  return list;
}
function castFromCtrl(ctrl) {
  tempMat.identity().extractRotation(ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat);
}

function onRaySelectStart(ctrl) {
  castFromCtrl(ctrl);
  // 1. Master Tablet & MR Wall UI ALWAYS take priority
  const uiHits = raycaster.intersectObjects(getVisibleUiPanels(), false);
  if (uiHits.length && uiHits[0].uv) {
    uiHits[0].object.userData.handleUv(uiHits[0].uv);
    return;
  }
  // 2. Chalkboards (in TARDIS or Passthrough)
  const cbHits = raycaster.intersectObjects(getAllChalkboards().map(b => b.mesh), false);
  if (cbHits.length && cbHits[0].uv) {
    const api = cbHits[0].object.userData.boardApi;
    api.beginStroke(cbHits[0].uv); ctrl.userData.drawingBoard = api;
    return;
  }
  // 3. Console, Police Box, Chalkboard Tray & Destination Tree Buttons
  const bHits = raycaster.intersectObjects(getAllButtons(), false);
  if (bHits.length && bHits[0].object.userData.onActivate) {
    bHits[0].object.userData.onActivate(); return;
  }
  // 4. Active 3D Tools (Sketch Pen or Laser Tape Measure)
  if (tabletSys.ui.activeTool === 'sketch') {
    const pt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.22);
    startAirSketch(pt, ctrl); return;
  }
  if (tabletSys.ui.activeTool === 'measure') {
    const surfaces = (!tabletSys.ui.passthrough && env) ? env.floorMeshes : [];
    const sHits = surfaces.length ? raycaster.intersectObjects(surfaces, false) : [];
    const pt = sHits.length ? sHits[0].point : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.35);
    placeMeasurePoint(pt); return;
  }
  // 5. Floor Teleport
  if (!tabletSys.ui.passthrough && env) {
    const fHits = raycaster.intersectObjects(env.floorMeshes, false);
    if (fHits.length && fHits[0].distance < 12) {
      const p = fHits[0].point, r = Math.hypot(p.x, p.z);
      if (r >= env.bounds.minR && r <= env.bounds.maxR) { playerRig.position.x = p.x; playerRig.position.z = p.z; playTone(320, 0.05); }
    }
  }
}

// 2D Companion Pointer
const ptr = new THREE.Vector2(); let mouseBoard = null;
const setPtr = e => { ptr.x = (e.clientX / window.innerWidth) * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1; };
renderer.domElement.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting || !env) return;
  setPtr(e); raycaster.setFromCamera(ptr, camera);
  const uiHits = raycaster.intersectObjects(getVisibleUiPanels(), false);
  if (uiHits.length && uiHits[0].uv) { uiHits[0].object.userData.handleUv(uiHits[0].uv); return; }
  const cbHits = raycaster.intersectObjects(getAllChalkboards().map(b => b.mesh), false);
  if (cbHits.length && cbHits[0].uv) { controls2d.enabled = false; mouseBoard = cbHits[0].object.userData.boardApi; mouseBoard.beginStroke(cbHits[0].uv); return; }
  const bHits = raycaster.intersectObjects(getAllButtons(), false);
  if (bHits.length && bHits[0].object.userData.onActivate) bHits[0].object.userData.onActivate();
});
renderer.domElement.addEventListener('pointermove', e => {
  if (!mouseBoard || renderer.xr.isPresenting) return;
  setPtr(e); raycaster.setFromCamera(ptr, camera);
  const hits = raycaster.intersectObject(mouseBoard.mesh, false);
  if (hits.length && hits[0].uv) mouseBoard.moveStroke(hits[0].uv);
});
const stopMouse = () => { if (mouseBoard) { mouseBoard.endStroke(); mouseBoard = null; controls2d.enabled = true; } };
window.addEventListener('pointerup', stopMouse); window.addEventListener('pointercancel', stopMouse);

// Enter XR (Tries immersive-ar first for seamless instant Passthrough switching!)
async function launchXR(startInPassthrough = false) {
  if (!navigator.xr) return alert('Open on Meta Quest 3 Browser for VR & Passthrough.');
  try {
    ensureAudio();
    const arOk = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    const mode = arOk ? 'immersive-ar' : 'immersive-vr';
    sessionMode = mode;
    const session = await navigator.xr.requestSession(mode, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
    });
    document.getElementById('hud2d').classList.add('hidden');
    document.getElementById('gestureBar').classList.add('hidden');
    session.addEventListener('end', () => {
      document.getElementById('hud2d').classList.remove('hidden');
      document.getElementById('gestureBar').classList.remove('hidden');
      playerRig.position.y = 0;
      setPassthrough(false);
    });
    await renderer.xr.setSession(session);
    playerRig.position.y = G.getState().settings.seatedBoost;
    syncAmbientHum();
    setTimeout(() => setPassthrough(startInPassthrough), 350);
  } catch (err) { alert('XR Error: ' + err.message); }
}
document.getElementById('vrBtn').onclick = () => launchXR(false);
document.getElementById('mrBtn').onclick = () => launchXR(true);
document.getElementById('warpBtn2d').onclick = () => handleAction('engage_flight');
document.getElementById('forgeBtn2d').onclick = () => handleAction('forge_space');
document.getElementById('exportBtn2d').onclick = () => G.exportSnapshot();
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

// Main Loop
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const tipW = new THREE.Vector3(), localPt = new THREE.Vector3(), btnW = new THREE.Vector3(), anchorW = new THREE.Vector3(), headW = new THREE.Vector3();
let lastNow = performance.now(), frames = 0, lastFps = lastNow, lastPoke = 0, snapLatched = false, xBtnLatched = false;

loadSpace(G.getState().currentSpaceId);
setInterval(() => tabletSys.tickTimer(), 1000);

renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now; frames++;
  if (now - lastFps > 1000) {
    tabletSys.ui.fps = Math.round((frames * 1000) / (now - lastFps));
    frames = 0; lastFps = now;
    if (renderer.xr.isPresenting) tabletSys.redrawAll();
  }
  let warpPower = 0;
  if (warpTimer > 0) {
    warpTimer -= dt;
    warpPower = Math.sin(Math.max(0, warpTimer / 3.1) * Math.PI);
    if (warpTimer <= 0 && pendingWarpDest) { const dst = pendingWarpDest; pendingWarpDest = null; loadSpace(dst, false); }
  }
  if (!tabletSys.ui.passthrough) env?.update(now, dt, warpPower);

  if (!renderer.xr.isPresenting) {
    controls2d.update();
    tabletSys.handTabletGroup.visible = false; reticle.visible = false; aimDot.visible = false;
  } else {
    camera.getWorldPosition(headW);
    // 1. Seated Controller Thumbsticks + Left X-Button Tablet Toggle
    const session = renderer.xr.getSession();
    if (session && env) {
      for (const src of session.inputSources) {
        const gp = src.gamepad; if (!gp || !gp.axes) continue;
        const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
        const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
        if (src.handedness === 'left') {
          const xPressed = gp.buttons?.[4]?.pressed;
          if (xPressed && !xBtnLatched) handleAction('toggle_tablet');
          xBtnLatched = !!xPressed;
          if (Math.abs(ax) > 0.14 || Math.abs(ay) > 0.14) {
            camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); right.crossVectors(fwd, up).normalize();
            const spd = 2.85 * dt;
            const nx = playerRig.position.x + (fwd.x * -ay + right.x * ax) * spd;
            const nz = playerRig.position.z + (fwd.z * -ay + right.z * ax) * spd;
            const r = Math.hypot(nx, nz);
            if (tabletSys.ui.passthrough || (r >= env.bounds.minR && r <= env.bounds.maxR)) { playerRig.position.x = nx; playerRig.position.z = nz; }
          }
        }
        if (src.handedness === 'right') {
          if (G.getState().settings.smoothTurn) { if (Math.abs(ax) > 0.16) playerRig.rotation.y -= ax * 1.85 * dt; }
          else {
            if (Math.abs(ax) > 0.62 && !snapLatched) { playerRig.rotation.y += ax > 0 ? -Math.PI / 6 : Math.PI / 6; snapLatched = true; }
            else if (Math.abs(ax) < 0.25) snapLatched = false;
          }
          if (Math.abs(ay) > 0.35) {
            const nextY = Math.max(0, Math.min(0.8, playerRig.position.y - ay * 0.55 * dt));
            playerRig.position.y = nextY; G.setSetting('seatedBoost', +nextY.toFixed(2));
          }
        }
      }
    }

    // 2. Attach Left-Hand Master Tablet (Auto-detects Bare Left Hand OR Left Controller!)
    if (tabletSys.ui.visible && !tabletSys.ui.pinned) {
      let anchored = false;
      const lHand = hands.find(h => h.userData.side === 'left');
      const lWrist = lHand?.joints?.['wrist'];
      if (lWrist && lWrist.visible && lWrist.position.lengthSq() > 0.0001) {
        lWrist.getWorldPosition(anchorW); anchored = true;
      } else {
        const lGrip = grips.find(g => g.userData.side === 'left' && g.userData.connected) || grips[0];
        if (lGrip) { lGrip.getWorldPosition(anchorW); if (anchorW.lengthSq() > 0.0001) anchored = true; }
      }
      if (anchored) {
        anchorW.y += 0.14;
        tabletSys.handTabletGroup.position.lerp(anchorW, 0.38);
        tabletSys.handTabletGroup.lookAt(headW);
        tabletSys.handTabletGroup.visible = true;
      }
    }

    // 3. Spirit Level Tracking on Right Hand/Controller
    if (tabletSys.ui.levelActive) {
      const rCtrl = controllers.find(c => c.userData.side === 'right') || controllers[1];
      rCtrl.getWorldPosition(anchorW); levelGrp.position.copy(anchorW).add(new THREE.Vector3(0, 0.09, 0));
      const q = new THREE.Quaternion(); rCtrl.getWorldQuaternion(q); levelGrp.quaternion.copy(q);
      const eul = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      const rollDeg = THREE.MathUtils.radToDeg(eul.z);
      lvlBubble.position.x = THREE.MathUtils.clamp(-rollDeg * 0.006, -0.15, 0.15);
      lvlBubble.material.color.setHex(Math.abs(rollDeg) < 1.2 ? 0x22c55e : 0xf43f5e);
      levelGrp.visible = true;
    }

    // 4. Ray Hover, Air Sketching & Continuous Chalkboard Drawing
    let showReticle = false, showDot = false;
    const visUi = getVisibleUiPanels();
    const cbMeshes = getAllChalkboards().map(b => b.mesh);
    controllers.forEach(ctrl => {
      castFromCtrl(ctrl);
      if (sketchCtrl === ctrl && liveSketchPts) {
        const pt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.22);
        if (pt.distanceTo(liveSketchPts[liveSketchPts.length - 1]) > 0.012) {
          liveSketchPts.push(pt); liveSketchLine.geometry.setFromPoints(liveSketchPts);
        }
        return;
      }
      if (ctrl.userData.drawingBoard) {
        const hits = raycaster.intersectObject(ctrl.userData.drawingBoard.mesh, false);
        if (hits.length && hits[0].uv) { ctrl.userData.drawingBoard.moveStroke(hits[0].uv); aimDot.position.copy(hits[0].point); showDot = true; }
        return;
      }
      const uHits = raycaster.intersectObjects(visUi, false);
      if (uHits.length) { aimDot.position.copy(uHits[0].point); aimDot.material.color.setHex(0x38bdf8); showDot = true; return; }
      if (cbMeshes.length) {
        const cHits = raycaster.intersectObjects(cbMeshes, false);
        if (cHits.length) { aimDot.position.copy(cHits[0].point); aimDot.material.color.set(cHits[0].object.userData.boardApi.getActiveColor()); showDot = true; return; }
      }
      if (!showReticle && !tabletSys.ui.passthrough && env) {
        const fHits = raycaster.intersectObjects(env.floorMeshes, false);
        if (fHits.length && fHits[0].distance < 12) {
          const p = fHits[0].point, r = Math.hypot(p.x, p.z);
          if (r >= env.bounds.minR && r <= env.bounds.maxR) { reticle.position.set(p.x, 0.025, p.z); showReticle = true; }
        }
      }
    });
    reticle.visible = showReticle; aimDot.visible = showDot;

    // 5. Bare Hand Direct Finger Poke on Tablet, MR Wall, Chalkboards & Console
    hands.forEach(hand => {
      const j = hand.joints; if (!j) return;
      const thumb = j['thumb-tip'], idx = j['index-finger-tip'], mid = j['middle-finger-tip'], ring = j['ring-finger-tip'];
      if (idx && idx.visible && idx.position.lengthSq() > 0.0001) {
        idx.getWorldPosition(tipW);
        // Direct Poke on Left-Hand Tablet (right finger only) & MR Wall (either finger)
        if (now - lastPoke > 420) {
          for (const p of visUi) {
            if (p === tabletSys.panels[0] && hand.userData.side === 'left' && !tabletSys.ui.pinned) continue;
            localPt.copy(tipW); p.worldToLocal(localPt);
            if (Math.abs(localPt.z) < 0.042 && Math.abs(localPt.x) <= p.userData.width / 2 && Math.abs(localPt.y) <= p.userData.height / 2) {
              const uv = { x: localPt.x / p.userData.width + 0.5, y: localPt.y / p.userData.height + 0.5 };
              if (p.userData.handleUv(uv)) { lastPoke = now; break; }
            }
          }
        }
        // Direct Finger Chalkboard Writing
        let touchedCb = null;
        for (const cb of getAllChalkboards()) {
          localPt.copy(tipW); cb.mesh.worldToLocal(localPt);
          if (Math.abs(localPt.z) < 0.055 && Math.abs(localPt.x) <= cb.width / 2 && Math.abs(localPt.y) <= cb.height / 2) {
            const uv = { x: localPt.x / cb.width + 0.5, y: localPt.y / cb.height + 0.5 };
            if (hand.userData.fingerBoard !== cb) { cb.beginStroke(uv); hand.userData.fingerBoard = cb; } else cb.moveStroke(uv);
            touchedCb = cb; break;
          }
        }
        if (!touchedCb && hand.userData.fingerBoard) { hand.userData.fingerBoard.endStroke(); hand.userData.fingerBoard = null; }
        if (!touchedCb && now - lastPoke > 500) {
          for (const b of getAllButtons()) {
            b.getWorldPosition(btnW);
            if (tipW.distanceTo(btnW) < 0.095) { lastPoke = now; b.userData.onActivate(); break; }
          }
        }
      }
      if (thumb && mid && thumb.visible && mid.visible && thumb.position.lengthSq() > 0.0001) {
        const mp = thumb.position.distanceTo(mid.position) < 0.022;
        if (mp && !hand.userData.midPinch) { playerRig.rotation.y += hand.userData.side === 'left' ? Math.PI / 6 : -Math.PI / 6; playTone(440, 0.05); }
        hand.userData.midPinch = mp;
      }
      if (hand.userData.side === 'left' && thumb && ring && thumb.visible && ring.visible && thumb.position.lengthSq() > 0.0001) {
        const rp = thumb.position.distanceTo(ring.position) < 0.022;
        if (rp && !hand.userData.ringPinch) handleAction('toggle_tablet');
        hand.userData.ringPinch = rp;
      }
    });
  }
  renderer.render(scene, camera);
});