import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createProceduralTextures } from './textures.js';
import { buildSpaceEnvironment } from './environments.js';
import { probeAvailableScan, loadRoomScan, applyScanTransform } from './scan-loader.js';

const G = window.TardisGraph;
const tex = createProceduralTextures();
const logs = ['TARDIS V3 Loft+Vault Online', 'SparkJS 2.4 + GLB Ready'];

let audioCtx = null, humGain = null;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}
function playTone(freq = 540, dur = 0.08, type = 'sine') {
  try {
    ensureAudio();
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    g.gain.setValueAtTime(0.07, audioCtx.currentTime);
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
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.11, t + 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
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

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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
scene.environmentIntensity = 0.5;

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 120);
camera.position.set(0, 1.8, 4.4);
const playerRig = new THREE.Group(); playerRig.add(camera); scene.add(playerRig);
const controls2d = new OrbitControls(camera, renderer.domElement);
controls2d.target.set(0, 1.5, 0); controls2d.enableDamping = true;

// Wrist HUD
const wristCanvas = document.createElement('canvas'); wristCanvas.width = 512; wristCanvas.height = 256;
const wCtx = wristCanvas.getContext('2d');
const wTex = new THREE.CanvasTexture(wristCanvas);
const wristMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), new THREE.MeshBasicMaterial({ map: wTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
wristMesh.visible = false; scene.add(wristMesh);
let wristPinned = false, fpsVal = 0;

function setScanStatus(msg) {
  const el = document.getElementById('scanStatusPill');
  if (el) el.textContent = msg;
  addLog(msg);
}
function addLog(m) {
  logs.push(String(m).slice(0, 44));
  if (logs.length > 5) logs.shift();
  redrawWrist();
}
function redrawWrist() {
  const sp = G.getSpace(G.getState().currentSpaceId);
  wCtx.fillStyle = 'rgba(12,9,7,0.92)'; wCtx.fillRect(0, 0, 512, 256);
  wCtx.strokeStyle = '#fbbf24'; wCtx.lineWidth = 5; wCtx.strokeRect(4, 4, 504, 248);
  wCtx.fillStyle = '#fbbf24'; wCtx.font = 'bold 22px monospace'; wCtx.fillText(`TARDIS OS • ${fpsVal} FPS`, 18, 34);
  wCtx.fillStyle = '#38bdf8'; wCtx.font = 'bold 20px sans-serif'; wCtx.fillText(sp.name, 18, 66);
  wCtx.fillStyle = '#fef3c7'; wCtx.font = '16px monospace';
  logs.forEach((l, i) => wCtx.fillText('> ' + l, 18, 104 + i * 26));
  wTex.needsUpdate = true;
}

const roomGroup = new THREE.Group(); scene.add(roomGroup);
let env = null, activeScan = null, scanLoadSeq = 0;
let warpTimer = 0, pendingWarpDest = null;

function clearActiveScan() {
  if (activeScan) {
    try { activeScan.object?.parent?.remove(activeScan.object); } catch {}
    try { activeScan.dispose?.(); } catch {}
    activeScan = null;
  }
}
function disposeEnv() {
  scanLoadSeq++;
  clearActiveScan();
  roomGroup.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m.map && !m.map.userData?.shared) m.map.dispose(); m.dispose(); });
    }
  });
  while (roomGroup.children.length) roomGroup.remove(roomGroup.children[0]);
}

async function mountScanForSpace(spaceId, localFile = null) {
  if (!env || !env.scanAnchor) return;
  const cfg = G.getScanConfig(spaceId);
  if (!cfg) return;
  const seq = ++scanLoadSeq;
  clearActiveScan();
  env.onScanLoaded?.(false);
  let targetUrl = null;
  if (!localFile) {
    targetUrl = await probeAvailableScan(cfg.scanUrl, cfg.autoCandidates);
    if (seq !== scanLoadSeq) return;
    if (!targetUrl) {
      setScanStatus(`No scan file found yet for ${G.getSpace(spaceId).name} — showing built-in sanctuary.`);
      return;
    }
  }
  try {
    const loaded = await loadRoomScan({ url: targetUrl, file: localFile, renderer, scene, onStatus: setScanStatus });
    if (seq !== scanLoadSeq) { loaded?.dispose?.(); return; }
    if (loaded) {
      activeScan = loaded;
      env.scanAnchor.add(loaded.object);
      applyScanTransform(env.scanAnchor, cfg.transform);
      if (loaded.floorTargets?.length) env.floorMeshes.push(...loaded.floorTargets);
      env.onScanLoaded?.(true);
    }
  } catch (err) {
    setScanStatus('Scan Error: ' + (err.message || err));
  }
}

function loadSpace(spaceId, keepPos = false) {
  disposeEnv();
  G.setCurrentSpace(spaceId);
  const sp = G.getSpace(spaceId);
  document.getElementById('roomLabel').textContent = sp.name;
  env = buildSpaceEnvironment({ scene, roomGroup, space: sp, graph: G, tex, onAction: handleAction, onSound: playTone, onLog: addLog });
  if (!keepPos) {
    playerRig.position.set(env.spawn.x, renderer.xr.isPresenting ? G.getState().settings.seatedBoost : 0, env.spawn.z);
    playerRig.rotation.set(0, 0, 0);
    if (!renderer.xr.isPresenting) {
      camera.position.set(env.spawn.x, 1.85, env.spawn.z + 0.9);
      controls2d.target.set(0, 1.5, sp.type === 'studio' ? -3 : 0);
    }
  }
  redrawWrist();
  refreshScanDrawerUI();
  mountScanForSpace(spaceId);
}

function handleAction(action, payload) {
  const st = G.getState();
  if (action === 'next_dest' || action === 'prev_dest') {
    const next = G.cycleDest(action === 'next_dest' ? 1 : -1);
    playTone(620, 0.08); addLog('Target: ' + next.name); loadSpace(st.currentSpaceId, true);
  } else if (action === 'select_dest') {
    G.setSelectedDest(payload); playTone(680, 0.08); addLog('Target: ' + G.getSpace(payload).name); loadSpace(st.currentSpaceId, true);
  } else if (action === 'forge_scan_room') {
    const sp = G.forgeScanRoom(); playTone(860, 0.14); addLog('Added Scan Room: ' + sp.name); loadSpace(st.currentSpaceId, true);
  } else if (action === 'engage_flight') {
    playVworp(); warpTimer = 3.1; pendingWarpDest = st.selectedDestId; addLog('Flight -> ' + G.getSpace(pendingWarpDest).name);
  } else if (action === 'enter_dest') {
    playVworp(); loadSpace(st.selectedDestId, false); addLog('Landed: ' + G.getSpace(st.selectedDestId).name);
  } else if (action === 'return_tardis') {
    playTone(520, 0.14, 'triangle'); loadSpace('console_room', false); addLog('Returned to Console + Loft');
  } else if (action === 'toggle_loft_mode') {
    const m = G.toggleLoftMode(); playTone(660, 0.1); addLog('Loft Mode: ' + m.toUpperCase()); loadSpace('console_room', true);
  } else if (action === 'nudge_scan') {
    const cfg = G.getScanConfig(st.currentSpaceId);
    if (!cfg) return;
    let next;
    if (payload.reset) next = G.resetScanTransform(st.currentSpaceId);
    else {
      const t = cfg.transform;
      next = G.updateScanTransform(st.currentSpaceId, {
        x: +((t.x || 0) + (payload.dx || 0)).toFixed(2),
        y: +((t.y || 0) + (payload.dy || 0)).toFixed(2),
        z: +((t.z || 0) + (payload.dz || 0)).toFixed(2),
        rotY: ((t.rotY || 0) + (payload.drotY || 0) + 360) % 360,
        rotX: payload.flip ? ((t.rotX || 0) === 0 ? 180 : 0) : (t.rotX || 0),
        scale: +Math.max(0.25, Math.min(3.5, (t.scale || 1) + (payload.dscale || 0))).toFixed(2)
      });
    }
    applyScanTransform(env?.scanAnchor, next);
    refreshScanDrawerUI();
    playTone(500, 0.05);
  } else if (action === 'cycle_mood') {
    const m = G.cycleMood(); playTone(580, 0.08); addLog('Mood: ' + m); loadSpace(st.currentSpaceId, true);
  } else if (action === 'toggle_audio') {
    G.setSetting('ambientAudio', !st.settings.ambientAudio); syncAmbientHum(); playTone(460, 0.07); loadSpace(st.currentSpaceId, true);
  } else if (action === 'toggle_seated') {
    const next = st.settings.seatedBoost > 0.1 ? 0.0 : 0.42;
    G.setSetting('seatedBoost', next); if (renderer.xr.isPresenting) playerRig.position.y = next;
    playTone(500, 0.08); addLog('Seated Boost: ' + (next > 0 ? 'ON' : 'OFF')); loadSpace(st.currentSpaceId, true);
  } else if (action === 'toggle_turn') {
    const nt = !st.settings.smoothTurn; G.setSetting('smoothTurn', nt); playTone(520, 0.07); addLog('Turn: ' + (nt ? 'Smooth' : 'Snap 30')); loadSpace(st.currentSpaceId, true);
  } else if (action === 'backup_data') {
    G.exportSnapshot(); playTone(740, 0.1); addLog('Backup JSON Exported');
  } else if (action === 'toggle_hud') {
    wristPinned = !wristPinned; playTone(520, 0.07); addLog('Wrist HUD: ' + (wristPinned ? 'ON' : 'OFF'));
  }
}

// 2D Scan Vault Drawer Wiring (Pixel 9 & Desktop)
function refreshScanDrawerUI() {
  const sel = document.getElementById('scanSpaceSel');
  if (!sel) return;
  const st = G.getState();
  const scanSpaces = G.getSpaces().filter(s => s.id === 'console_room' || s.type === 'scan_room');
  sel.innerHTML = scanSpaces.map(s => `<option value='${s.id}'>${s.id === 'console_room' ? 'Loft (Console Room)' : s.name}</option>`).join('');
  const cur = scanSpaces.some(s => s.id === st.currentSpaceId) ? st.currentSpaceId : 'console_room';
  sel.value = cur;
  const cfg = G.getScanConfig(cur);
  document.getElementById('loftModeRow').classList.toggle('hidden', cur !== 'console_room');
  document.getElementById('loftModeBtn2d').textContent = st.loft.mode === 'wrap' ? 'CONSOLE INSIDE LOFT' : 'ARCHWAY WING';
  document.getElementById('scanUrlIn').value = cfg?.scanUrl || '';
  const wrap = document.getElementById('calSliders');
  if (cfg && wrap) {
    const t = cfg.transform;
    const defs = [
      ['x', 'Pos X (m)', -12, 12, 0.1], ['y', 'Floor Y (m)', -4, 4, 0.05],
      ['z', 'Pos Z (m)', -12, 22, 0.1], ['rotY', 'Rotate (°)', 0, 355, 5], ['scale', 'Scale', 0.3, 3.0, 0.05]
    ];
    wrap.innerHTML = defs.map(([k, lbl, mn, mx, step]) => `
      <div class='flex items-center gap-2'>
        <span class='w-20 text-amber-200/85'>${lbl}</span>
        <input data-cal='${k}' type='range' min='${mn}' max='${mx}' step='${step}' value='${t[k] ?? (k === 'scale' ? 1 : 0)}' class='flex-1 accent-amber-400'>
        <span id='calVal_${k}' class='w-10 text-right text-cyan-300'>${t[k] ?? (k === 'scale' ? 1 : 0)}</span>
      </div>`).join('');
    wrap.querySelectorAll('[data-cal]').forEach(inp => {
      inp.oninput = () => {
        const k = inp.dataset.cal, v = parseFloat(inp.value);
        document.getElementById('calVal_' + k).textContent = v;
        const next = G.updateScanTransform(sel.value, { [k]: v });
        if (sel.value === G.getState().currentSpaceId) applyScanTransform(env?.scanAnchor, next);
      };
    });
  }
}

document.getElementById('scansBtn2d').onclick = () => { refreshScanDrawerUI(); document.getElementById('scanDrawer').classList.toggle('hidden'); };
document.getElementById('closeScanDrawer').onclick = () => document.getElementById('scanDrawer').classList.add('hidden');
document.getElementById('goSpaceBtn').onclick = () => loadSpace(document.getElementById('scanSpaceSel').value, false);
document.getElementById('scanSpaceSel').onchange = () => { const id = document.getElementById('scanSpaceSel').value; if (id !== G.getState().currentSpaceId) loadSpace(id, false); else refreshScanDrawerUI(); };
document.getElementById('loftModeBtn2d').onclick = () => handleAction('toggle_loft_mode');
document.getElementById('applyScanUrlBtn').onclick = () => {
  const id = document.getElementById('scanSpaceSel').value;
  G.setScanUrl(id, document.getElementById('scanUrlIn').value);
  if (id === G.getState().currentSpaceId) mountScanForSpace(id);
  else loadSpace(id, false);
};
document.getElementById('localScanFile').onchange = e => {
  const f = e.target.files?.[0]; if (!f) return;
  const id = document.getElementById('scanSpaceSel').value;
  if (id !== G.getState().currentSpaceId) loadSpace(id, false);
  mountScanForSpace(id, f);
  e.target.value = '';
};
document.getElementById('flipScanBtn').onclick = () => handleAction('nudge_scan', { flip: true });
document.getElementById('resetScanBtn').onclick = () => handleAction('nudge_scan', { reset: true });
document.getElementById('addScanRoomBtn').onclick = () => {
  const inp = document.getElementById('newScanNameIn');
  const sp = G.forgeScanRoom(inp.value);
  inp.value = '';
  loadSpace(sp.id, false);
};

// Visual Cursors & XR Input Setup
const reticle = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 24), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
reticle.rotation.x = -Math.PI / 2; reticle.visible = false; scene.add(reticle);
const chalkDot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
chalkDot.visible = false; scene.add(chalkDot);

const handFactory = new XRHandModelFactory();
const ctrlFactory = new XRControllerModelFactory();
const raycaster = new THREE.Raycaster();
const tempMat = new THREE.Matrix4();
const controllers = [], hands = [];
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  ctrl.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -6)]), new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.6 })));
  ctrl.userData = { drawingBoard: null };
  ctrl.addEventListener('selectstart', () => onRaySelectStart(ctrl));
  ctrl.addEventListener('selectend', () => { if (ctrl.userData.drawingBoard) { ctrl.userData.drawingBoard.endStroke(); ctrl.userData.drawingBoard = null; } });
  playerRig.add(ctrl); controllers.push(ctrl);
  const grip = renderer.xr.getControllerGrip(i); grip.add(ctrlFactory.createControllerModel(grip)); playerRig.add(grip);
  const hand = renderer.xr.getHand(i);
  hand.userData = { side: i === 0 ? 'left' : 'right', midPinch: false, ringPinch: false, fingerBoard: null };
  hand.addEventListener('connected', e => { if (e.data?.handedness) hand.userData.side = e.data.handedness; });
  hand.add(handFactory.createHandModel(hand, 'spheres'));
  playerRig.add(hand); hands.push(hand);
}

function castFromCtrl(ctrl) {
  tempMat.identity().extractRotation(ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat);
}
function onRaySelectStart(ctrl) {
  if (!env) return;
  castFromCtrl(ctrl);
  const cbHits = raycaster.intersectObjects(env.chalkboards.map(b => b.mesh), false);
  if (cbHits.length && cbHits[0].uv) { const api = cbHits[0].object.userData.boardApi; api.beginStroke(cbHits[0].uv); ctrl.userData.drawingBoard = api; return; }
  const bHits = raycaster.intersectObjects(env.interactables, false);
  if (bHits.length && bHits[0].object.userData.onActivate) { bHits[0].object.userData.onActivate(); return; }
  const fHits = raycaster.intersectObjects(env.floorMeshes, false);
  if (fHits.length && fHits[0].distance < 15) {
    const p = fHits[0].point;
    if (env.canWalk(p.x, p.z)) { playerRig.position.x = p.x; playerRig.position.z = p.z; playTone(320, 0.05); }
  }
}

// 2D Touch/Mouse Drawing & Clicks
const ptr = new THREE.Vector2(); let mouseBoard = null;
function setPtr(e) { ptr.x = (e.clientX / window.innerWidth) * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1; }
renderer.domElement.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting || !env) return;
  setPtr(e); raycaster.setFromCamera(ptr, camera);
  const cbHits = raycaster.intersectObjects(env.chalkboards.map(b => b.mesh), false);
  if (cbHits.length && cbHits[0].uv) { controls2d.enabled = false; mouseBoard = cbHits[0].object.userData.boardApi; mouseBoard.beginStroke(cbHits[0].uv); return; }
  const bHits = raycaster.intersectObjects(env.interactables, false);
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

// Enter VR & Top Controls
const vrBtn = document.getElementById('vrBtn');
(async () => {
  if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-vr').catch(() => false))) { vrBtn.textContent = '2D Mode (Open on Quest 3)'; return; }
  vrBtn.onclick = async () => {
    try {
      ensureAudio();
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      ['hud2d', 'gestureBar', 'scanDrawer'].forEach(id => document.getElementById(id).classList.add('hidden'));
      session.addEventListener('end', () => {
        document.getElementById('hud2d').classList.remove('hidden');
        document.getElementById('gestureBar').classList.remove('hidden');
        playerRig.position.y = 0;
      });
      await renderer.xr.setSession(session);
      playerRig.position.y = G.getState().settings.seatedBoost;
      syncAmbientHum();
    } catch (err) { alert('VR Error: ' + err.message); }
  };
})();
document.getElementById('warpBtn2d').onclick = () => handleAction('engage_flight');
document.getElementById('exportBtn2d').onclick = () => G.exportSnapshot();
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const tipWorld = new THREE.Vector3(), localPt = new THREE.Vector3(), btnWorld = new THREE.Vector3();
let lastNow = performance.now(), frames = 0, lastFps = lastNow, lastPoke = 0, snapLatched = false;

loadSpace(G.getState().currentSpaceId);

renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
  frames++;
  if (now - lastFps > 1000) { fpsVal = Math.round((frames * 1000) / (now - lastFps)); frames = 0; lastFps = now; if (wristMesh.visible) redrawWrist(); }
  let warpPower = 0;
  if (warpTimer > 0) {
    warpTimer -= dt; warpPower = Math.sin(Math.max(0, warpTimer / 3.1) * Math.PI);
    if (warpTimer <= 0 && pendingWarpDest) { const dst = pendingWarpDest; pendingWarpDest = null; loadSpace(dst, false); }
  }
  env?.update(now, dt, warpPower);
  if (!renderer.xr.isPresenting) { controls2d.update(); wristMesh.visible = false; reticle.visible = false; chalkDot.visible = false; }
  else {
    const session = renderer.xr.getSession();
    if (session && env) {
      for (const src of session.inputSources) {
        const gp = src.gamepad; if (!gp || !gp.axes) continue;
        const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
        const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
        if (src.handedness === 'left' && (Math.abs(ax) > 0.14 || Math.abs(ay) > 0.14)) {
          camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); right.crossVectors(fwd, up).normalize();
          const spd = 2.9 * dt;
          const nx = playerRig.position.x + (fwd.x * -ay + right.x * ax) * spd;
          const nz = playerRig.position.z + (fwd.z * -ay + right.z * ax) * spd;
          if (env.canWalk(nx, nz)) { playerRig.position.x = nx; playerRig.position.z = nz; }
        }
        if (src.handedness === 'right') {
          if (G.getState().settings.smoothTurn) { if (Math.abs(ax) > 0.16) playerRig.rotation.y -= ax * 1.85 * dt; }
          else {
            if (Math.abs(ax) > 0.62 && !snapLatched) { playerRig.rotation.y += ax > 0 ? -Math.PI / 6 : Math.PI / 6; snapLatched = true; }
            else if (Math.abs(ax) < 0.25) snapLatched = false;
          }
          if (Math.abs(ay) > 0.35) {
            const ny = Math.max(0, Math.min(0.75, playerRig.position.y - ay * 0.55 * dt));
            playerRig.position.y = ny; G.setSetting('seatedBoost', +ny.toFixed(2));
          }
        }
      }
    }
    let showReticle = false, showDot = false;
    const cbMeshes = env ? env.chalkboards.map(b => b.mesh) : [];
    controllers.forEach(ctrl => {
      castFromCtrl(ctrl);
      if (ctrl.userData.drawingBoard) {
        const hits = raycaster.intersectObject(ctrl.userData.drawingBoard.mesh, false);
        if (hits.length && hits[0].uv) { ctrl.userData.drawingBoard.moveStroke(hits[0].uv); chalkDot.position.copy(hits[0].point); chalkDot.material.color.set(ctrl.userData.drawingBoard.getActiveColor()); showDot = true; }
        return;
      }
      if (cbMeshes.length) {
        const cHits = raycaster.intersectObjects(cbMeshes, false);
        if (cHits.length) { chalkDot.position.copy(cHits[0].point); chalkDot.material.color.set(cHits[0].object.userData.boardApi.getActiveColor()); showDot = true; return; }
      }
      if (!showReticle && env?.floorMeshes.length) {
        const fHits = raycaster.intersectObjects(env.floorMeshes, false);
        if (fHits.length && fHits[0].distance < 15) {
          const p = fHits[0].point;
          if (env.canWalk(p.x, p.z)) { reticle.position.set(p.x, Math.max(0.025, p.y + 0.02), p.z); showReticle = true; }
        }
      }
    });
    reticle.visible = showReticle; chalkDot.visible = showDot;
    let leftWristOn = false;
    hands.forEach(hand => {
      const j = hand.joints; if (!j) return;
      const thumb = j['thumb-tip'], idx = j['index-finger-tip'], mid = j['middle-finger-tip'], ring = j['ring-finger-tip'], wrist = j['wrist'];
      if (idx && idx.visible && idx.position.lengthSq() > 0.0001 && env) {
        idx.getWorldPosition(tipWorld);
        let touchedBoard = null;
        for (const cb of env.chalkboards) {
          localPt.copy(tipWorld); cb.mesh.worldToLocal(localPt);
          if (Math.abs(localPt.z) < 0.055 && Math.abs(localPt.x) <= cb.width / 2 && Math.abs(localPt.y) <= cb.height / 2) {
            const uv = { x: localPt.x / cb.width + 0.5, y: localPt.y / cb.height + 0.5 };
            if (hand.userData.fingerBoard !== cb) { cb.beginStroke(uv); hand.userData.fingerBoard = cb; }
            else cb.moveStroke(uv);
            touchedBoard = cb; break;
          }
        }
        if (!touchedBoard && hand.userData.fingerBoard) { hand.userData.fingerBoard.endStroke(); hand.userData.fingerBoard = null; }
        if (!touchedBoard && now - lastPoke > 550) {
          for (const pObj of env.pokeables) {
            pObj.getWorldPosition(btnWorld);
            if (tipWorld.distanceTo(btnWorld) < 0.095) { lastPoke = now; pObj.userData.onActivate(); break; }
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
        if (rp && !hand.userData.ringPinch) { wristPinned = !wristPinned; playTone(520, 0.06); }
        hand.userData.ringPinch = rp;
      }
      if (hand.userData.side === 'left' && wrist && wrist.visible && wrist.position.lengthSq() > 0.0001 && wristPinned) {
        wrist.getWorldPosition(btnWorld); wristMesh.position.set(btnWorld.x, btnWorld.y + 0.13, btnWorld.z);
        wristMesh.lookAt(camera.getWorldPosition(tipWorld)); leftWristOn = true;
      }
    });
    wristMesh.visible = leftWristOn && wristPinned;
  }
  renderer.render(scene, camera);
});