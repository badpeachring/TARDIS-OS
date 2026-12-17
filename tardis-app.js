import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createProceduralTextures, makePanelTex } from './textures.js?v=31';
import { buildSpaceEnvironment } from './environments.js?v=75';
import { createChalkboardSystem } from './chalkboard.js?v=31';
import { createTabletSystem } from './tablet-os.js?v=80';
import { createPortalGunModel, createPortalMesh, playPortalSound } from './portal-gun.js?v=41';
import { createRoomScanner } from './room-scanner.js?v=50';
import { createHoloLab } from './holo-lab.js?v=50';
import { createSkeletonHands } from './skeleton-hands.js?v=67';
import { createCloudVault } from './cloud-vault.js?v=74';
import { createDatabankUI } from './databank-ui.js?v=74';
import { createBlueprintAssembler, computeCutList, AI_BLUEPRINT_PROMPT_TEMPLATE } from './blueprint-assembler.js?v=74';
import { buildPrefabMesh, getPrefabMeta } from './prefab-catalog.js?v=75';
import { createFunnelHub } from './funnel-hub.js?v=91';
import { createScarletMaterials } from './scarlet-materials.js?v=76';
import { createScarletTerrain } from './scarlet-terrain.js?v=76';
import { createScarletCore } from './scarlet-core.js?v=87';
import { createScarletStudio } from './scarlet-studio.js?v=86';
import { createScarletArchitect } from './scarlet-architect.js?v=78';
import { createScarletTerminal } from './scarlet-terminal.js?v=86';
import { createHeavyWorldLoader } from './heavy-world.js?v=93';
import { createOneRingHub } from './one-ring.js?v=97';
import { installVrPerfGuard } from './vr-perf-guard.js?v=94';
import { createHoverSkiff } from './hover-skiff.js?v=96';
import { createPhoneControls } from './phone-controls.js?v=89';
import { createZeroGSystem } from './zero-g.js?v=71';
import { recordSecretFound } from './sector-core.js?v=71';
import { createEdenBuilder } from './eden-builder.js?v=72';

const G = window.TardisGraph;
const tex = createProceduralTextures();

let audioCtx = null, humGain = null;
function ensureAudio() { try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {}); } catch {} }
function playTone(f = 540, d = 0.07, t = 'sine') { try { ensureAudio(); if (!audioCtx) return; const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = t; o.frequency.setValueAtTime(f, audioCtx.currentTime); g.gain.setValueAtTime(0.06, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + d); o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + d); } catch {} }
function playVworp() { try { ensureAudio(); if (!audioCtx) return; const n = audioCtx.currentTime; for (let i = 0; i < 3; i++) { const t = n + i * 0.95, o = audioCtx.createOscillator(), fl = audioCtx.createBiquadFilter(), g = audioCtx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(82, t); o.frequency.linearRampToValueAtTime(118, t + 0.45); o.frequency.linearRampToValueAtTime(76, t + 0.9); fl.type = 'bandpass'; fl.Q.value = 4.5; fl.frequency.setValueAtTime(180, t); fl.frequency.exponentialRampToValueAtTime(920, t + 0.45); fl.frequency.exponentialRampToValueAtTime(160, t + 0.9); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + 0.92); o.connect(fl); fl.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.94); } } catch {} }
function syncAmbientHum() { const w = G.getState().settings.ambientAudio; try { if (w) { ensureAudio(); if (!audioCtx) return; if (!humGain) { const o1 = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), fl = audioCtx.createBiquadFilter(); humGain = audioCtx.createGain(); o1.type = 'sine'; o1.frequency.value = 64; o2.type = 'triangle'; o2.frequency.value = 128.5; fl.type = 'lowpass'; fl.frequency.value = 210; humGain.gain.value = 0.028; o1.connect(fl); o2.connect(fl); fl.connect(humGain); humGain.connect(audioCtx.destination); o1.start(); o2.start(); } else humGain.gain.setTargetAtTime(0.028, audioCtx.currentTime, 0.3); } else if (humGain) humGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25); } catch {} }
function pulseHaptic(ctrl) { try { const a = ctrl?.userData?.inputSource?.gamepad?.hapticActuators?.[0]; if (a?.pulse) a.pulse(0.55, 35); } catch {} }

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0806);
const mrLight = new THREE.HemisphereLight(0xfffbeb, 0x334155, 1.35); mrLight.visible = false; scene.add(mrLight);
const mrDir = new THREE.DirectionalLight(0xffffff, 1.1); mrDir.position.set(2, 5, 3); mrDir.visible = false; scene.add(mrDir);
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.02, 2600); camera.position.set(0, 1.85, 4.4);
const playerRig = new THREE.Group(); playerRig.add(camera); scene.add(playerRig);
const controls2d = new OrbitControls(camera, renderer.domElement); controls2d.target.set(0, 1.4, 0); controls2d.enableDamping = true;

const roomGroup = new THREE.Group(), worldModelGroup = new THREE.Group(), editsGroup = new THREE.Group(), portalsGroup = new THREE.Group(), measureGroup = new THREE.Group();
scene.add(roomGroup, worldModelGroup, editsGroup, portalsGroup, measureGroup);

let env = null, savedBgHex = 0x0b0806, savedFog = null, warpTimer = 0, pendingWarpDest = null, pendingAppLaunch = null, pendingOpenWh = false, pendingOpenAtlas = false, pendingOpenBp = false, pendingOpenFunnel = false, pendingOpenScarlet = false, bpAssembler = null, funnelHub = null, scarletMaterials = null, scarletTerrain = null, scarletStudio = null, scarletArchitect = null, scarletCore = null, scarletTerminal = null, heavyWorld = null, oneRingHub = null, phoneControls = null, vrPerfGuard = null, hoverSkiff = null;
let spawnedBoards = [], webhookButtons = [], animatedProps = [], activePortals = [], measureStartPt = null, liveSketchPts = null, liveSketchLine = null, sketchCtrl = null, portalCooldownUntil = 0;
let currentDockUrl = 'https://badpeachring.github.io/App-Forge/', lastHandClick = 0, selectedItem = null, selectBox = null, phoneMode = false, phoneShrunk = false, atlasCat = 'all';

const levelGrp = new THREE.Group(); levelGrp.visible = false;
levelGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.03), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.5 })));
const lvlBubble = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), new THREE.MeshBasicMaterial({ color: 0x34d399 })); lvlBubble.position.set(0, 0.025, 0.018); levelGrp.add(lvlBubble); scene.add(levelGrp);
const portalGun = createPortalGunModel(); scene.add(portalGun.group);
const tabletSys = createTabletSystem({ graph: G, onAction: handleAction, onSound: playTone }); scene.add(tabletSys.handTabletGroup, tabletSys.wallGroup);
const roomScanner = createRoomScanner({ onStatus: setStatus }); playerRig.add(roomScanner.group);
const holoLab = createHoloLab({ onStatus: setStatus, onSound: playTone }); scene.add(holoLab.group);
const zeroG = createZeroGSystem({ scene, playerRig, camera, onSound: playTone, onStatus: setStatus, onToggleShrink: () => handleAction('toggle_shrink'), getAudioCtx: () => audioCtx, ensureAudio });
const edenBuilder = createEdenBuilder({ scene, playerRig, camera, graph: G, onSound: playTone, onStatus: setStatus, onSyncCloud: autoPushCloud });
const skeletonHands = createSkeletonHands({ playerRig, onToggleScreen: () => handleAction('toggle_tablet'), onTogglePowers: () => handleAction('toggle_powers'), onEmergencyAbort: () => handleAction('emergency_abort') });
const cloudVault = createCloudVault({
  onStatus: (m) => { setStatus(m); const el = document.getElementById('cloudLogOut'); if (el) el.textContent = m; const s2 = document.getElementById('atlasScanStatus'); if (s2) s2.textContent = m; },
  onAuthUpdate: (info) => {
    const pill = document.getElementById('cloudAuthPill');
    if (pill) pill.textContent = info.signedIn ? ('Connected: ' + info.email + (info.hasDrive ? ' • 5TB Drive Ready' : ' • Tap Sign In for Drive')) : 'Status: Not signed in';
  }
});
async function autoPushCloud() { if (cloudVault.isSignedIn()) { try { await cloudVault.pushToFirestore(G.getSnapshotObject()); } catch {} } }

function setStatus(msg) {
  tabletSys.ui.measureText = String(msg).slice(0, 34);
  tabletSys.ui.scanSummary = roomScanner.getSummary();
  tabletSys.ui.holoSummary = holoLab.getInspectedName();
  const a = holoLab.getActive(); tabletSys.ui.explodePct = a ? Math.round(a.explodeTarget * 100) : 0;
  tabletSys.redrawAll();
  const ps = document.getElementById('phoneStatus'), pt = document.getElementById('phoneToolPill');
  if (ps) ps.textContent = String(msg).slice(0, 44);
  if (pt) pt.textContent = env?.isEdenBuildSpace ? 'EDEN' : tabletSys.ui.activeTool.toUpperCase();
}
function activeSpaceKey() { return tabletSys.ui.passthrough ? 'passthrough_mr' : G.getState().currentSpaceId; }
function getHeadPose() { const pos = new THREE.Vector3(), dir = new THREE.Vector3(); camera.getWorldPosition(pos); camera.getWorldDirection(dir); return { pos, dir }; }
function getSpawnPointAhead(dist = 0.85) { const { pos, dir } = getHeadPose(); return pos.clone().addScaledVector(dir, dist); }
function isWalkable(x, z) {
  if (tabletSys.ui.passthrough) return true; if (!env) return false;
  if (env.bounds.rect) { const b = env.bounds.rect; return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ; }
  const r = Math.hypot(x, z); return r >= env.bounds.minR && r <= env.bounds.maxR;
}
function syncPortalGunDisplay() { const t = tabletSys.ui.activeTool, show = t === 'portal_gun'; portalGun.group.visible = show && renderer.xr.isPresenting; if (show) portalGun.setMode(t, G.getSpace(G.getState().selectedDestId).name); }

function clearSelection() { if (selectBox) { scene.remove(selectBox); selectBox.geometry?.dispose(); selectBox.material?.dispose(); selectBox = null; } selectedItem = null; tabletSys.ui.selectedLabel = 'None'; tabletSys.redrawAll(); }
function setSelection(item) { clearSelection(); if (!item || !item.root) return; selectedItem = item; selectBox = new THREE.BoxHelper(item.root, 0x38bdf8); scene.add(selectBox); tabletSys.ui.selectedLabel = item.label || 'Object'; playTone(720, 0.05); setStatus('Selected: ' + tabletSys.ui.selectedLabel); }
function findEditableFromHit(obj) { let cur = obj; while (cur) { if (cur.userData?.editItem) return cur.userData.editItem; if (cur.userData?.holoAsm) { const a = cur.userData.holoAsm; return { kind: 'holo', id: a.id, label: a.name, root: a.root, asm: a }; } cur = cur.parent; } return null; }
function deleteEditableItem(item) {
  if (!item) return false; const k = activeSpaceKey();
  if (item.kind === 'prop') { G.removeProp(k, item.id); rebuildEditsForSpace(); }
  else if (item.kind === 'sketch') { G.removeSketch(k, item.id); rebuildEditsForSpace(); }
  else if (item.kind === 'portal') { G.removePortal(k, item.id); ensureAudio(); playPortalSound(audioCtx, true); rebuildPortalsForSpace(); }
  else if (item.kind === 'builtin') { G.hideBuiltin(k, item.id); loadSpace(G.getState().currentSpaceId, true); }
  else if (item.kind === 'holo') holoLab.deleteActive();
  clearSelection(); playTone(260, 0.09, 'sawtooth'); setStatus('Deleted ' + item.label); return true;
}
function trySelectOrDeleteRay() {
  const hits = raycaster.intersectObjects([editsGroup, portalsGroup, holoLab.group, roomGroup], true);
  for (const h of hits) { const item = findEditableFromHit(h.object); if (item) { if (tabletSys.ui.activeTool === 'delete') deleteEditableItem(item); else setSelection(item); return true; } }
  if (tabletSys.ui.activeTool === 'select') clearSelection(); return false;
}

async function fireWebhook(wh, onUpdate) {
  if (!wh || !wh.url) return onUpdate?.('NO URL', '#f43f5e');
  onUpdate?.('SENDING...', '#fbbf24');
  const opts = { method: wh.method || 'POST' };
  if (opts.method === 'POST') { opts.headers = { 'Content-Type': 'application/json' }; opts.body = wh.body && wh.body.trim() ? wh.body : JSON.stringify({ source: 'TARDIS-OS', room: activeSpaceKey(), ts: Date.now() }); }
  try {
    const res = await fetch(wh.url, opts);
    const txt = (await res.text().catch(() => '')).split('\n').join(' ').trim();
    playTone(res.ok ? 860 : 300, 0.1); onUpdate?.((res.ok ? 'OK ' : 'ERR ') + res.status + (txt ? ': ' + txt.slice(0, 14) : ''), res.ok ? '#4ade80' : '#f43f5e');
  } catch {
    try { await fetch(wh.url, { method: opts.method, mode: 'no-cors', body: opts.body }); playTone(760, 0.09); onUpdate?.('SENT (NO-CORS)', '#38bdf8'); }
    catch { playTone(220, 0.14, 'sawtooth'); onUpdate?.('NET ERROR', '#f43f5e'); }
  }
}

const gltfLoader = new GLTFLoader();
function openAssetDb() { return new Promise((res, rej) => { const r = indexedDB.open('tardis_loft_db', 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('files')) r.result.createObjectStore('files'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function saveAssetBuffer(k, buf) { const db = await openAssetDb(); return new Promise((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(buf, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function readAssetBuffer(k) { try { const db = await openAssetDb(); return await new Promise(res => { const r = db.transaction('files', 'readonly').objectStore('files').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch { return null; } }
async function loadOrDownloadBuffer(dbKey, driveFileId, label) { let buf = await readAssetBuffer(dbKey); if (!buf && driveFileId) { buf = await cloudVault.downloadGlbFromDrive(driveFileId, label); await saveAssetBuffer(dbKey, buf); } return buf; }
function disposeGroup(grp) { grp.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map && !m.map.userData?.shared) m.map.dispose(); m.dispose(); }); } }); while (grp.children.length) grp.remove(grp.children[0]); }
async function mountTableMapDiorama(targetGrp, choice) {
  disposeGroup(targetGrp);
  const buildHoloFallback = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.06, 8), new THREE.MeshBasicMaterial({ color: 0x0ea5e9, wireframe: true })).translateY(0.04)); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.45, 6), new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true })).translateY(0.26)); targetGrp.add(g); };
  if (!choice?.dbKey) { buildHoloFallback(); return; }
  try {
    const drvId = choice.driveFileId || (choice.dbKey === 'loft_glb' ? G.getLoftDriveId() : (G.getSpace(choice.id)?.driveFileId || ''));
    const buf = await loadOrDownloadBuffer(choice.dbKey, drvId, choice.name); if (!buf) { buildHoloFallback(); return; }
    gltfLoader.parse(buf, '', gltf => { const m = gltf.scene, box = new THREE.Box3().setFromObject(m), sz = Math.max(0.01, box.getSize(new THREE.Vector3()).length()), c = box.getCenter(new THREE.Vector3()), sc = 1.25 / sz; m.scale.setScalar(sc); m.position.set(-c.x * sc, -box.min.y * sc + 0.02, -c.z * sc); targetGrp.add(m); }, () => buildHoloFallback());
  } catch { buildHoloFallback(); }
}
async function mountImportedWorld(sp) {
  disposeGroup(worldModelGroup); if (sp.type !== 'glb_world' || (!sp.dbKey && !sp.url)) return;
  const finish = (gltf) => { const m = gltf.scene, b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()); m.position.set(-c.x, -b.min.y, -c.z); worldModelGroup.add(m); syncModelVisibility(); setStatus(sp.name + ' Ready!'); };
  if (sp.url) { setStatus('Streaming ' + sp.name + '...'); gltfLoader.load(sp.url, finish, undefined, () => setStatus('Remote GLB Load Error')); return; }
  try {
    const buf = await loadOrDownloadBuffer(sp.dbKey, sp.driveFileId || '', sp.name); if (!buf) return setStatus('Scan file not synced yet');
    gltfLoader.parse(buf, '', finish, () => setStatus('GLB ERR'));
  } catch { setStatus('Sign in to Drive to load'); }
}
function syncModelVisibility() { const inMR = tabletSys.ui.passthrough, cur = G.getSpace(G.getState().currentSpaceId); worldModelGroup.visible = !inMR && cur.type === 'glb_world'; }

async function handleScanUpload(file, category) {
  if (!file) return;
  const stEl = document.getElementById('atlasScanStatus'); if (stEl) stEl.textContent = 'Saving ' + file.name + '...';
  const buf = await file.arrayBuffer(), dbKey = 'scan_' + Date.now().toString(36);
  await saveAssetBuffer(dbKey, buf);
  let driveFileId = '';
  if (cloudVault.hasDriveToken()) { try { driveFileId = await cloudVault.uploadGlbToDrive(category + '_' + file.name, buf); } catch (err) { if (stEl) stEl.textContent = 'Saved locally (Drive: ' + err.message + ')'; } }
  const sc = G.addScan({ name: file.name, category, dbKey, driveFileId, sizeKb: Math.round(buf.byteLength / 1024) });
  await autoPushCloud(); renderAtlasModal(); tabletSys.redrawAll();
  if (stEl) stEl.textContent = 'Added ' + sc.name + (driveFileId ? ' (Synced to 5TB Drive!)' : ' (Saved Locally)');
}

function openAtlasModal(tab = 'scans') { document.getElementById('studioDrawer').classList.add('hidden'); document.getElementById('atlasModal').classList.remove('hidden'); switchAtlasTab(tab); }
function switchAtlasTab(tab) {
  const isScans = tab === 'scans';
  document.getElementById('atlasScansPane').classList.toggle('hidden', !isScans);
  document.getElementById('atlasTravelPane').classList.toggle('hidden', isScans);
  document.getElementById('atlasTabScans').className = isScans ? 'py-2 rounded-xl bg-cyan-400 text-slate-950 font-black text-xs' : 'py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 font-bold text-xs';
  document.getElementById('atlasTabTravel').className = !isScans ? 'py-2 rounded-xl bg-amber-400 text-slate-950 font-black text-xs' : 'py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 font-bold text-xs';
  renderAtlasModal();
}
function renderAtlasModal() {
  const sList = document.getElementById('atlasScanList'), tList = document.getElementById('atlasTravelList');
  if (sList) {
    sList.innerHTML = ''; const scans = G.getScans(atlasCat);
    if (!scans.length) sList.innerHTML = '<div class=p-4 text-center text-slate-400 bg-black/40 rounded-xl border border-slate-800>No scans yet. Tap + Room Scan or + Object Scan above.</div>';
    scans.forEach(sc => {
      const card = document.createElement('div'); card.className = 'p-2.5 rounded-xl bg-black/65 border border-slate-700 flex flex-wrap items-center justify-between gap-2';
      const badgeCol = sc.category === 'room' ? 'text-emerald-300' : (sc.category === 'object' ? 'text-cyan-300' : 'text-fuchsia-300');
      const info = document.createElement('div'); info.className = 'min-w-0 flex-1'; info.innerHTML = '<div class=font-bold text-white truncate>' + sc.name + '</div><div class=text-[10px] font-mono ' + badgeCol + '>' + sc.category.toUpperCase() + (sc.driveFileId ? ' • ☁ 5TB Drive' : ' • Local') + (sc.sizeKb ? ' • ' + sc.sizeKb + ' KB' : '') + '</div>';
      const acts = document.createElement('div'); acts.className = 'flex gap-1.5 shrink-0';
      const holoB = document.createElement('button'); holoB.type = 'button'; holoB.className = 'px-2 py-1 rounded-lg bg-amber-500/25 border border-amber-400/50 text-amber-200 font-bold'; holoB.textContent = 'Holo'; holoB.onclick = () => { document.getElementById('atlasModal').classList.add('hidden'); setPhoneMode(true); handleAction('spawn_scan_holo', sc.id); };
      const enterB = document.createElement('button'); enterB.type = 'button'; enterB.className = 'px-2 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-bold'; enterB.textContent = 'Enter 1:1'; enterB.onclick = () => { document.getElementById('atlasModal').classList.add('hidden'); setPhoneMode(true); handleAction('enter_scan_room', sc.id); };
      const delB = document.createElement('button'); delB.type = 'button'; delB.className = 'px-2 py-1 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 font-bold'; delB.textContent = 'X'; delB.onclick = () => { G.removeScan(sc.id); autoPushCloud(); renderAtlasModal(); tabletSys.redrawAll(); };
      acts.append(holoB, enterB, delB); card.append(info, acts); sList.appendChild(card);
    });
  }
  if (tList) {
    tList.innerHTML = ''; const curId = G.getState().currentSpaceId;
    G.getSpaces().forEach(sp => {
      const card = document.createElement('div'); card.className = 'p-2.5 rounded-xl bg-black/65 border ' + (sp.id === curId ? 'border-amber-400' : 'border-slate-700') + ' flex items-center justify-between gap-2';
      const info = document.createElement('div'); info.className = 'min-w-0 flex-1'; info.innerHTML = '<div class=font-bold text-white truncate>' + sp.name + '</div><div class=text-[10px] font-mono text-cyan-300>' + (sp.id === curId ? 'CURRENT LOCATION' : (sp.type === 'glb_world' ? 'ROOM SCAN' : 'TARDIS DESTINATION')) + '</div>';
      const acts = document.createElement('div'); acts.className = 'flex gap-1.5 shrink-0';
      const goB = document.createElement('button'); goB.type = 'button'; goB.className = 'px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black'; goB.textContent = 'Warp'; goB.onclick = () => { document.getElementById('atlasModal').classList.add('hidden'); setPhoneMode(true); handleAction('warp_direct', sp.id); };
      acts.appendChild(goB);
      if (sp.id !== 'console_room' && sp.id !== 'asteroid_home' && sp.id !== 'eden') { const delB = document.createElement('button'); delB.type = 'button'; delB.className = 'px-2 py-1 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 font-bold'; delB.textContent = 'X'; delB.onclick = () => { G.removeSpace(sp.id); autoPushCloud(); loadSpace(G.getState().currentSpaceId, true); renderAtlasModal(); }; acts.appendChild(delB); }
      card.append(info, acts); tList.appendChild(card);
    });
  }
}
document.getElementById('atlasOpenBtn').onclick = () => openAtlasModal('scans');
document.getElementById('studioAtlasBtn').onclick = () => openAtlasModal('scans');
document.getElementById('phoneAtlasBtn').onclick = () => openAtlasModal('scans');
document.getElementById('atlasCloseBtn').onclick = () => document.getElementById('atlasModal').classList.add('hidden');
document.getElementById('atlasTabScans').onclick = () => switchAtlasTab('scans');
document.getElementById('atlasTabTravel').onclick = () => switchAtlasTab('travel');
document.querySelectorAll('.scat-btn').forEach(btn => { btn.onclick = () => { atlasCat = btn.dataset.scat; document.querySelectorAll('.scat-btn').forEach(b => { b.className = b.dataset.scat === atlasCat ? 'scat-btn px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-black text-[11px]' : 'scat-btn px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold text-[11px]'; }); renderAtlasModal(); }; });
document.getElementById('scanRoomIn').addEventListener('change', e => { handleScanUpload(e.target.files?.[0], 'room'); e.target.value = ''; });
document.getElementById('scanObjIn').addEventListener('change', e => { handleScanUpload(e.target.files?.[0], 'object'); e.target.value = ''; });
document.getElementById('scanOtherIn').addEventListener('change', e => { handleScanUpload(e.target.files?.[0], 'other'); e.target.value = ''; });

function setPhoneMode(on) {
  phoneMode = on;
  document.getElementById('launchScreen').classList.toggle('hidden', on);
  document.getElementById('phoneBar').classList.toggle('hidden', !on);
  if (!on) { tabletSys.hideMainScreen(); zeroG.hidePowersPanel(); edenBuilder.hidePanel(); }
  setStatus(on ? 'Phone Mode • Tap Master or Powers' : G.getSpace(G.getState().currentSpaceId).name);
}
document.getElementById('phoneTestBtn').onclick = () => { ensureAudio(); setPhoneMode(true); };
document.getElementById('phoneExitBtn').onclick = () => setPhoneMode(false);
document.getElementById('phoneMenuBtn').onclick = () => handleAction('toggle_tablet');
document.getElementById('phonePowersBtn').onclick = () => handleAction('toggle_powers');
document.getElementById('phoneUndoBtn').onclick = () => handleAction('undo_edit');
document.getElementById('studioDrawerBtn').onclick = () => document.getElementById('studioDrawer').classList.remove('hidden');
document.getElementById('studioCloseBtn').onclick = () => document.getElementById('studioDrawer').classList.add('hidden');
document.getElementById('cloudVaultBtn').onclick = () => { document.getElementById('studioDrawer').classList.add('hidden'); document.getElementById('cloudModal').classList.remove('hidden'); };
document.getElementById('cloudCloseBtn').onclick = () => document.getElementById('cloudModal').classList.add('hidden');
document.getElementById('cloudSignInBtn').onclick = async () => { try { await cloudVault.signInGoogle(); const snap = await cloudVault.pullFromFirestore(); if (snap) { G.importSnapshotObject(snap); loadSpace(G.getState().currentSpaceId, false); document.getElementById('cloudLogOut').textContent = 'Synced rooms, Eden & scans!'; } } catch (e) { document.getElementById('cloudLogOut').textContent = 'Auth Error: ' + e.message; } };
document.getElementById('cloudSignOutBtn').onclick = () => cloudVault.signOutGoogle();
document.getElementById('cloudPushBtn').onclick = async () => { try { await cloudVault.pushToFirestore(G.getSnapshotObject()); } catch (e) { document.getElementById('cloudLogOut').textContent = e.message; } };
document.getElementById('cloudPullBtn').onclick = async () => { try { const snap = await cloudVault.pullFromFirestore(); if (snap) { G.importSnapshotObject(snap); loadSpace(G.getState().currentSpaceId, false); document.getElementById('cloudLogOut').textContent = 'Pulled latest TARDIS from Firebase!'; } else document.getElementById('cloudLogOut').textContent = 'No cloud save yet — tap Push first.'; } catch (e) { document.getElementById('cloudLogOut').textContent = e.message; } };

function renderWebhookModal() {
  const list = document.getElementById('whList'); if (!list) return;
  list.innerHTML = ''; const activeId = G.getActiveWebhook()?.id;
  G.getWebhooks().forEach(wh => {
    const card = document.createElement('div'); card.className = 'p-2.5 rounded-xl bg-black/65 border ' + (wh.id === activeId ? 'border-emerald-400' : 'border-slate-700') + ' flex flex-wrap items-center justify-between gap-2';
    const info = document.createElement('div'); info.className = 'min-w-0 flex-1'; info.innerHTML = '<div class=font-bold text-amber-100 truncate>' + wh.name + ' <span class=text-cyan-300 font-mono>[' + wh.method + ']</span></div><div class=text-[10px] text-slate-400 font-mono truncate>' + wh.url + '</div>';
    const acts = document.createElement('div'); acts.className = 'flex gap-1.5 shrink-0';
    const testB = document.createElement('button'); testB.type = 'button'; testB.className = 'px-2 py-1 rounded-lg bg-sky-500/25 border border-sky-400/50 text-sky-200 font-bold'; testB.textContent = 'Test'; testB.onclick = () => fireWebhook(wh, m => { document.getElementById('whStatusOut').textContent = wh.name + ' -> ' + m; });
    const dropB = document.createElement('button'); dropB.type = 'button'; dropB.className = 'px-2 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-bold'; dropB.textContent = 'Drop in Room'; dropB.onclick = () => { G.setActiveWebhook(wh.id); handleAction('spawn_webhook'); document.getElementById('whStatusOut').textContent = 'Dropped ' + wh.name + '!'; renderWebhookModal(); };
    const delB = document.createElement('button'); delB.type = 'button'; delB.className = 'px-2 py-1 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 font-bold'; delB.textContent = 'X'; delB.onclick = () => { G.removeWebhook(wh.id); renderWebhookModal(); tabletSys.redrawAll(); };
    acts.append(testB, dropB, delB); card.append(info, acts); list.appendChild(card);
  });
}
document.getElementById('webhookModalBtn').onclick = () => { document.getElementById('studioDrawer').classList.add('hidden'); renderWebhookModal(); document.getElementById('webhookModal').classList.remove('hidden'); };
document.getElementById('whCloseBtn').onclick = () => document.getElementById('webhookModal').classList.add('hidden');
document.getElementById('whSaveBtn').onclick = () => { const n = document.getElementById('whNameIn').value.trim(), u = document.getElementById('whUrlIn').value.trim(); if (!n || !u) return alert('Enter Label and URL.'); G.addWebhook({ name: n, url: u, method: document.getElementById('whMethodIn').value, body: document.getElementById('whBodyIn').value.trim() }); document.getElementById('whNameIn').value = ''; document.getElementById('whUrlIn').value = ''; document.getElementById('whBodyIn').value = ''; renderWebhookModal(); tabletSys.redrawAll(); autoPushCloud(); };

function renderOfficeDockLists() {
  const aEl = document.getElementById('dockAppsList'), sEl = document.getElementById('dockSitesList'); if (!aEl || !sEl) return;
  aEl.innerHTML = ''; G.getMyApps().forEach(a => { const b = document.createElement('button'); b.type = 'button'; b.className = 'p-2 rounded-xl bg-emerald-950/70 border border-emerald-400/45 text-emerald-200 text-xs font-bold truncate text-left'; b.textContent = a.name; b.onclick = () => openInOfficeDock(a.name, a.url, true); aEl.appendChild(b); });
  sEl.innerHTML = ''; G.getBookmarks().forEach(bm => { const r = document.createElement('div'); r.className = 'flex gap-1.5'; const b = document.createElement('button'); b.type = 'button'; b.className = 'flex-1 p-2 rounded-xl bg-slate-900 border border-amber-400/35 text-amber-100 text-xs font-bold text-left truncate'; b.textContent = bm.name + (bm.embed ? ' (Live)' : ' (Tab)'); b.onclick = () => openInOfficeDock(bm.name, bm.url, bm.embed); const d = document.createElement('button'); d.type = 'button'; d.className = 'px-2.5 rounded-xl bg-rose-950 border border-rose-500/40 text-rose-300 text-xs font-bold'; d.textContent = 'X'; d.onclick = () => { G.removeBookmark(bm.id); renderOfficeDockLists(); }; r.append(b, d); sEl.appendChild(r); });
}
function openInOfficeDock(name, url, embed) { currentDockUrl = url; document.getElementById('dockActiveTitle').textContent = name + ' • ' + url; if (embed) { document.getElementById('officeDock').classList.remove('hidden'); document.getElementById('dockFrame').src = url; } else window.open(url, '_blank', 'noopener'); }
document.getElementById('officeDockBtn').onclick = () => { document.getElementById('studioDrawer').classList.add('hidden'); renderOfficeDockLists(); document.getElementById('officeDock').classList.remove('hidden'); };
document.getElementById('dockCloseBtn').onclick = () => document.getElementById('officeDock').classList.add('hidden');
document.getElementById('dockPopoutBtn').onclick = () => { if (currentDockUrl) window.open(currentDockUrl, '_blank', 'noopener'); };
document.getElementById('webToolsBtn2d').onclick = () => { document.getElementById('studioDrawer').classList.add('hidden'); setPhoneMode(true); handleAction('warp_direct', 'web_tools'); };
document.getElementById('addSiteBtn').onclick = () => { const n = document.getElementById('newSiteName').value.trim(), u = document.getElementById('newSiteUrl').value.trim(); if (!n || !u) return alert('Enter label and URL.'); G.addBookmark(n, u); document.getElementById('newSiteName').value = ''; document.getElementById('newSiteUrl').value = ''; renderOfficeDockLists(); tabletSys.redrawAll(); };

function rebuildPortalsForSpace() {
  disposeGroup(portalsGroup); activePortals = []; const k = activeSpaceKey();
  G.getPortals(k).forEach(pd => { const sp = G.getSpace(pd.destId); const pm = createPortalMesh({ portalData: pd, destSpace: sp, onEnter: d => warpViaPortal(d), onRemove: pid => { G.removePortal(k, pid); ensureAudio(); playPortalSound(audioCtx, true); rebuildPortalsForSpace(); setStatus('Portal closed'); } }); pm.group.userData.editItem = { kind: 'portal', id: pd.id, label: 'Portal: ' + sp.name, root: pm.group }; portalsGroup.add(pm.group); activePortals.push(pm); });
}
function warpViaPortal(d) { ensureAudio(); playPortalSound(audioCtx, false); portalCooldownUntil = performance.now() + 2800; if (tabletSys.ui.passthrough) setPassthrough(false); loadSpace(d, false); }
function firePortalGun(ray) {
  const curKey = activeSpaceKey(); let destId = G.getState().selectedDestId;
  if (destId === curKey) destId = (G.getSpaces().find(s => s.id !== curKey) || G.getSpaces()[0]).id;
  const targets = []; if (roomScanner.group.visible) targets.push(roomScanner.group);
  if (!tabletSys.ui.passthrough) { targets.push(roomGroup); if (worldModelGroup.visible) targets.push(worldModelGroup); }
  const hits = targets.length ? raycaster.intersectObjects(targets, true).filter(h => h.object.isMesh && h.face && !h.object.userData?.isUiPanel && !h.object.userData?.isPortal) : [];
  let pos, quat; const dummy = new THREE.Object3D(), { pos: hp } = getHeadPose();
  if (hits.length && hits[0].distance < 18) {
    const h = hits[0], n = h.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld)).normalize();
    if (n.dot(ray.direction) > 0) n.negate();
    if (Math.abs(n.y) < 0.65) { n.y = 0; n.normalize(); pos = h.point.clone().addScaledVector(n, 0.065); pos.y = Math.max(1.12, Math.min(2.35, pos.y)); dummy.position.copy(pos); dummy.lookAt(pos.clone().add(n)); quat = dummy.quaternion.clone(); }
    else { pos = h.point.clone(); pos.y = 1.15; dummy.position.copy(pos); dummy.lookAt(hp.x, 1.15, hp.z); quat = dummy.quaternion.clone(); }
  } else { pos = ray.origin.clone().addScaledVector(ray.direction, 2.1); pos.y = Math.max(1.12, Math.min(2.2, pos.y)); dummy.position.copy(pos); dummy.lookAt(hp.x, pos.y, hp.z); quat = dummy.quaternion.clone(); }
  G.addPortal(curKey, { id: 'p_' + Date.now().toString(36), destId, pos: [+pos.x.toFixed(3), +pos.y.toFixed(3), +pos.z.toFixed(3)], quat: [+quat.x.toFixed(4), +quat.y.toFixed(4), +quat.z.toFixed(4), +quat.w.toFixed(4)] });
  ensureAudio(); playPortalSound(audioCtx, false); rebuildPortalsForSpace(); setStatus('Portal -> ' + G.getSpace(destId).name);
}

function teleportPlayerTo(x, y, z, msg) {
  if (renderer.xr.isPresenting) {
    playerRig.position.set(x, y + (G.getState().settings.seatedBoost || 0), z);
  } else {
    const dx = camera.position.x - controls2d.target.x;
    const dz = camera.position.z - controls2d.target.z;
    controls2d.target.set(x, y + 1.4, z);
    camera.position.set(x + (Math.abs(dx) < 0.2 ? 0 : dx), y + 1.85, z + (Math.abs(dz) < 0.2 ? 3.2 : dz));
    controls2d.update();
  }
  playTone(580, 0.12, 'triangle');
  if (msg) setStatus(msg);
}
function rebuildEditsForSpace() {
  clearSelection(); disposeGroup(editsGroup); spawnedBoards = []; webhookButtons = []; animatedProps = []; const k = activeSpaceKey();
  scarletTerrain?.mountForSpace(k, editsGroup, { env, webhookButtons, tex, onSound: playTone });
  scarletStudio?.mountLightingForSpace(k, editsGroup);
  scarletTerminal?.mountForSpace(k, editsGroup, webhookButtons);
  oneRingHub?.registerInteractables(webhookButtons);
  hoverSkiff?.registerInteractables(webhookButtons);
  heavyWorld?.mountForSpace(G.getSpace(G.getState().currentSpaceId), editsGroup, env);
  queueMicrotask(() => scarletMaterials?.applySavedOverrides(k, editsGroup, worldModelGroup));
  G.getSketches(k).forEach(st => { if (!st.pts || st.pts.length < 2) return; const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(st.pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), Math.max(8, st.pts.length * 2), 0.010, 6, false), new THREE.MeshBasicMaterial({ color: st.color || '#fbbf24' })); mesh.userData.editItem = { kind: 'sketch', id: st.id, label: '3D Sketch', root: mesh }; editsGroup.add(mesh); });
  G.getProps(k).forEach((pr, idx) => {
    if (pr.type === 'board') { const cb = createChalkboardSystem({ boardId: pr.id || (k + '_b' + idx), graph: G, woodTex: tex.walnutWood, onSound: playTone }); cb.group.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); cb.group.rotation.y = pr.rotY || 0; cb.group.scale.setScalar(0.82); cb.group.userData.editItem = { kind: 'prop', id: pr.id, label: 'Chalkboard', root: cb.group }; editsGroup.add(cb.group); spawnedBoards.push(cb); }
    else if (pr.type === 'desk') { const d = new THREE.Group(); d.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.78), new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.6 })).translateY(0.82)); const lm = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 }); [[-0.68,-0.32],[0.68,-0.32],[-0.68,0.32],[0.68,0.32]].forEach(([x,z]) => d.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.8,8), lm).translateX(x).translateY(0.4).translateZ(z))); d.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); d.rotation.y = pr.rotY || 0; d.userData.editItem = { kind: 'prop', id: pr.id, label: 'Workbench', root: d }; editsGroup.add(d); }
    else if (pr.type === 'webhook') { const wh = G.getWebhooks().find(w => w.id === pr.whId) || { name: pr.name || 'Webhook', url: pr.url || '', method: pr.method || 'POST', body: pr.body || '', color: pr.color || '#4ade80' }; const wg = new THREE.Group(); const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.06), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.35 })); const faceMat = new THREE.MeshBasicMaterial({ map: makePanelTex(wh.name.toUpperCase(), 'TAP TO FIRE [' + wh.method + ']', wh.color || '#4ade80', '#06150e'), side: THREE.DoubleSide }); const face = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.38), faceMat); face.position.z = 0.035; face.userData = { isButton: true, onActivate: () => fireWebhook(wh, (stTxt, col) => { faceMat.map?.dispose(); faceMat.map = makePanelTex(wh.name.toUpperCase(), stTxt, col || '#4ade80', '#06150e'); faceMat.needsUpdate = true; setStatus(wh.name + ': ' + stTxt); }) }; wg.add(bezel, face); wg.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); wg.rotation.y = pr.rotY || 0; wg.userData.editItem = { kind: 'prop', id: pr.id, label: 'Hook: ' + wh.name, root: wg }; editsGroup.add(wg); webhookButtons.push(face); }
    else if (pr.type === 'prefab') { const meta = getPrefabMeta(pr.prefabId); const built = buildPrefabMesh(pr.prefabId, tex, { onSound: playTone, onJump: () => { if (env?.isFreeRoamSpace) zeroG.velocity.y = 14; else playerRig.position.y += 2.2; setStatus('Boing! Jump Pad!'); } }); built.group.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); built.group.rotation.y = pr.rotY || 0; if (pr.scale) built.group.scale.setScalar(pr.scale); built.group.userData.editItem = { kind: 'prop', id: pr.id, label: meta.name, root: built.group }; editsGroup.add(built.group); built.buttons.forEach(b => webhookButtons.push(b)); if (built.update) animatedProps.push(built.update); }
    else if (pr.type === 'glb_prop') { const holder = new THREE.Group(); holder.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); holder.rotation.y = pr.rotY || 0; holder.userData.editItem = { kind: 'prop', id: pr.id, label: pr.name || 'Custom .GLB', root: holder }; editsGroup.add(holder); const finishProp = (gltf) => { if (!holder.parent) return; const m = gltf.scene, b = new THREE.Box3().setFromObject(m), sz = Math.max(0.01, b.getSize(new THREE.Vector3()).length()), c = b.getCenter(new THREE.Vector3()), sc = (pr.scale || 1.2) / sz; m.scale.setScalar(sc); m.position.set(-c.x * sc, -b.min.y * sc, -c.z * sc); holder.add(m); }; if (pr.url) gltfLoader.load(pr.url, finishProp, undefined, () => {}); else if (pr.dbKey) loadOrDownloadBuffer(pr.dbKey, pr.driveFileId || '', pr.name || 'Prop').then(buf => { if (buf) gltfLoader.parse(buf, '', finishProp, () => {}); }).catch(() => {}); }
  });
}

function setPassthrough(on) {
  tabletSys.ui.passthrough = on; roomGroup.visible = !on; mrLight.visible = on; mrDir.visible = on; syncModelVisibility();
  if (on) { zeroG.hideAllVisuals(); edenBuilder.hidePanel(); scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0); playerRig.position.set(0, 0, 0); playerRig.rotation.set(0, 0, 0); roomScanner.setVisible(true); tabletSys.ui.scanVisible = true; const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir); document.getElementById('roomLabel').textContent = 'AR LAB • Passthrough'; }
  else { roomScanner.setVisible(false); tabletSys.ui.scanVisible = false; scene.background = new THREE.Color(savedBgHex); scene.fog = savedFog; renderer.setClearColor(savedBgHex, 1); if (renderer.xr.isPresenting) playerRig.position.y = G.getState().settings.seatedBoost; tabletSys.wallGroup.visible = false; tabletSys.ui.wallVisible = false; document.getElementById('roomLabel').textContent = G.getSpace(G.getState().currentSpaceId).name; }
  rebuildEditsForSpace(); rebuildPortalsForSpace(); tabletSys.redrawAll();
}
function loadSpace(id, keepPos = false) {
  edenBuilder.detachRoom();
  disposeGroup(roomGroup); disposeGroup(worldModelGroup); G.setCurrentSpace(id); zeroG.fullStop(); playerRig.scale.setScalar(1); phoneShrunk = false; controls2d.minDistance = 0.5;
  const sp = G.getSpace(id);
  env = buildSpaceEnvironment({ scene, roomGroup, space: sp, graph: G, tex, onAction: handleAction, onSound: playTone, onMountTableMap: mountTableMapDiorama });
  savedBgHex = scene.background ? scene.background.getHex() : 0x0b0806; savedFog = scene.fog;
  if (env.isEdenBuildSpace) edenBuilder.attachRoom(roomGroup, env.floorMeshes, env.interactables);
  if (sp.type === 'glb_world') mountImportedWorld(sp);
  syncModelVisibility();
  if (tabletSys.ui.passthrough) { roomGroup.visible = false; scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0); } else document.getElementById('roomLabel').textContent = sp.name;
  if (!keepPos) {
    const baseY = (env.spawn.y || 0) + (renderer.xr.isPresenting ? G.getState().settings.seatedBoost : 0);
    playerRig.position.set(env.spawn.x, baseY, env.spawn.z); playerRig.rotation.set(0, 0, 0);
    controls2d.maxDistance = env.isFreeRoamSpace ? 820 : (env.isEdenBuildSpace ? 150 : 40);
    if (!renderer.xr.isPresenting) {
      if (env.isFreeRoamSpace) { camera.position.set(14, 24, 58); controls2d.target.set(16, 28, -18); }
      else if (env.isEdenBuildSpace) { camera.position.set(0, 12, 34); controls2d.target.set(0, 2, 0); }
      else { camera.position.set(env.spawn.x, 1.85, env.spawn.z + 1.4); controls2d.target.set(sp.type === 'web_tools' ? 0.4 : 0, 1.4, sp.type === 'web_tools' ? 0.2 : 0); }
    }
  }
  rebuildEditsForSpace(); rebuildPortalsForSpace(); syncPortalGunDisplay(); tabletSys.redrawAll();
}

async function handleAction(action, payload) {
  try {
    const st = G.getState();
    if (action === 'toggle_tablet') {
      if (tabletSys.ui.visible) { tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); playTone(420, 0.06); }
      else { zeroG.hidePowersPanel(); edenBuilder.hidePanel(); skeletonHands.setPowersOpenVisual(false); const { pos, dir } = getHeadPose(); tabletSys.summonMainScreen(pos, dir, renderer.xr.isPresenting ? playerRig.scale.x : (phoneShrunk ? 0.14 : 1)); skeletonHands.setScreenOpenVisual(true); playTone(680, 0.08); }
    } else if (action === 'toggle_powers') {
      tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false);
      const { pos, dir } = getHeadPose();
      if (env?.isEdenBuildSpace) {
        zeroG.hidePowersPanel(); edenBuilder.togglePanel(pos, dir); skeletonHands.setPowersOpenVisual(edenBuilder.isPanelOpen());
      } else {
        edenBuilder.hidePanel(); zeroG.togglePowersPanel(pos, dir, renderer.xr.isPresenting ? playerRig.scale.x : (phoneShrunk ? 0.14 : 1)); skeletonHands.setPowersOpenVisual(zeroG.isPanelOpen());
      }
    } else if (action === 'emergency_abort') {
      zeroG.disableAllPowers(); edenBuilder.setMode('pointer'); edenBuilder.setFlyMode(false); edenBuilder.hidePanel(); playerRig.scale.setScalar(1); phoneShrunk = false;
      tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); skeletonHands.setPowersOpenVisual(false);
      setPassthrough(false); playTone(880, 0.08, 'triangle'); setTimeout(() => playTone(520, 0.14, 'triangle'), 90);
      loadSpace('console_room', false); setStatus('ABORT: All Powers OFF -> Capaldi Room');
    } else if (action === 'open_atlas_2d') { if (!renderer.xr.isPresenting) openAtlasModal('scans'); else { pendingOpenAtlas = true; renderer.xr.getSession()?.end().catch(() => {}); } }
    else if (action === 'open_blueprints_2d') { if (!renderer.xr.isPresenting) openBlueprintModal(); else { pendingOpenBp = true; renderer.xr.getSession()?.end().catch(() => {}); } }
    else if (action === 'open_funnel_2d') { if (!renderer.xr.isPresenting) funnelHub?.openModal('intake'); else { pendingOpenFunnel = true; renderer.xr.getSession()?.end().catch(() => {}); } }
    else if (action === 'open_scarlet_2d') { if (!renderer.xr.isPresenting) scarletCore?.openModal('chat'); else { pendingOpenScarlet = true; renderer.xr.getSession()?.end().catch(() => {}); } }
    else if (action === 'toggle_god_terminal') { scarletTerminal?.toggleHud(); }
    else if (action === 'toggle_one_ring') { oneRingHub?.toggleHub(); }
    else if (action === 'add_preset_world' && payload) { const sp = G.addPresetWorld(payload); autoPushCloud(); playVworp(); setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); loadSpace(sp.id, false); }
    else if (action === 'spawn_prefab' && payload) { const meta = getPrefabMeta(payload); const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize(); const flY = tabletSys.ui.passthrough ? 0 : (renderer.xr.isPresenting ? (playerRig.position.y - G.getState().settings.seatedBoost) : (controls2d.target.y - 1.4)); G.addProp(activeSpaceKey(), { type: 'prefab', prefabId: payload, pos: [+(pos.x + dir.x * 2.3).toFixed(2), +flY.toFixed(2), +(pos.z + dir.z * 2.3).toFixed(2)], rotY: +Math.atan2(-dir.x, -dir.z).toFixed(2) }); playTone(760, 0.09); rebuildEditsForSpace(); autoPushCloud(); setStatus('Dropped ' + meta.name); }
    else if (action === 'spawn_custom_prop' && payload) { const cp = G.getCustomProps().find(x => x.id === payload); if (!cp) return setStatus('Prop not found'); const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize(); const flY = tabletSys.ui.passthrough ? 0 : (renderer.xr.isPresenting ? (playerRig.position.y - G.getState().settings.seatedBoost) : (controls2d.target.y - 1.4)); G.addProp(activeSpaceKey(), { type: 'glb_prop', name: cp.name, dbKey: cp.dbKey, driveFileId: cp.driveFileId, url: cp.url, scale: cp.scale || 1.2, pos: [+(pos.x + dir.x * 2.3).toFixed(2), +flY.toFixed(2), +(pos.z + dir.z * 2.3).toFixed(2)], rotY: +Math.atan2(-dir.x, -dir.z).toFixed(2) }); playTone(820, 0.09); rebuildEditsForSpace(); autoPushCloud(); setStatus('Dropped ' + cp.name); }
    else if (action === 'bp_prev' || action === 'bp_next') { const b = bpAssembler?.cycleCatalog(action === 'bp_next' ? 1 : -1); syncBpUi(); setStatus('Plan: ' + (b?.name || '')); }
    else if (action === 'bp_spawn_1to1' || action === 'bp_spawn_mini') { await spawnSelectedBlueprint(bpAssembler?.getSelectedCatalogBp(), action === 'bp_spawn_mini' ? 'mini' : '1to1'); }
    else if (action === 'bp_step_prev') { bpAssembler?.stepDelta(-1); syncBpUi(); }
    else if (action === 'bp_step_next') { bpAssembler?.stepDelta(1); syncBpUi(); }
    else if (action === 'bp_step_all') { bpAssembler?.stepDelta(0); syncBpUi(); }
    else if (action === 'bp_explode') { bpAssembler?.adjustExplode(payload); syncBpUi(); }
    else if (action === 'bp_xray') { bpAssembler?.toggleXray(); syncBpUi(); }
    else if (action === 'bp_rotate') { bpAssembler?.rotateBy(Math.PI / 4); }
    else if (action === 'bp_move_here') { const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize(); const isMini = bpAssembler?.getScaleMode() === 'mini'; const dist = isMini ? 1.15 : 2.4; const y = isMini ? Math.max(0.85, pos.y - 0.2) : (tabletSys.ui.passthrough ? 0 : (playerRig.position.y - (renderer.xr.isPresenting ? G.getState().settings.seatedBoost : 0))); bpAssembler?.moveTo(new THREE.Vector3(pos.x + dir.x * dist, y, pos.z + dir.z * dist), Math.atan2(-dir.x, -dir.z)); }
    else if (action === 'bp_export_glb') { bpAssembler?.exportActiveGlb(); }
    else if (action === 'bp_clear') { bpAssembler?.clearActive(); syncBpUi(); setStatus('Cleared 3D Blueprint'); }
    else if (action === 'spawn_scan_holo') { const sc = G.getScan(payload); if (!sc) return setStatus('Scan not found'); setStatus('Loading ' + sc.name + '...'); const buf = await loadOrDownloadBuffer(sc.dbKey, sc.driveFileId, sc.name); if (!buf) return setStatus('File missing — sign in to Drive'); holoLab.spawnGlbHologram(buf, sc.name, getSpawnPointAhead(1.05)); tabletSys.ui.activeTool = 'holo_grab'; tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); setStatus('Spawned ' + sc.name); }
    else if (action === 'enter_scan_room') { const sc = G.getScan(payload); if (!sc) return setStatus('Scan not found'); let spId = sc.spaceId; if (!spId || !G.getSpaces().some(s => s.id === spId)) { const sp = G.addImportedWorld(sc.name, sc.dbKey, sc.driveFileId); spId = sp.id; } playVworp(); setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); loadSpace(spId, false); }
    else if (action === 'delete_scan') { if (G.removeScan(payload)) { autoPushCloud(); loadSpace(G.getState().currentSpaceId, true); playTone(260, 0.08, 'sawtooth'); setStatus('Deleted scan'); } }
    else if (action === 'delete_space') { if (payload === 'console_room' || payload === 'asteroid_home' || payload === 'eden') return setStatus('Core room locked'); if (G.removeSpace(payload)) { autoPushCloud(); loadSpace(G.getState().currentSpaceId, true); playTone(260, 0.08, 'sawtooth'); setStatus('Removed room'); } }
    else if (action === 'cloud_push') { await cloudVault.pushToFirestore(G.getSnapshotObject()); playTone(820, 0.09); }
    else if (action === 'spawn_webhook') { const wh = G.getActiveWebhook(); if (!wh) return setStatus('Create a webhook first'); const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize(); G.addProp(activeSpaceKey(), { type: 'webhook', whId: wh.id, name: wh.name, url: wh.url, method: wh.method, body: wh.body, color: wh.color, pos: [+(pos.x + dir.x * 1.45).toFixed(2), Math.max(1.25, +pos.y.toFixed(2)), +(pos.z + dir.z * 1.45).toFixed(2)], rotY: +Math.atan2(-dir.x, -dir.z).toFixed(2) }); playTone(820, 0.09); rebuildEditsForSpace(); setStatus('Placed Hook: ' + wh.name); }
    else if (action === 'cycle_webhook') { const nx = G.cycleWebhook(); playTone(600, 0.06); setStatus('Active Hook: ' + (nx?.name || 'None')); }
    else if (action === 'open_webhooks_2d') { if (!renderer.xr.isPresenting) { renderWebhookModal(); document.getElementById('webhookModal').classList.remove('hidden'); } else { pendingOpenWh = true; renderer.xr.getSession()?.end().catch(() => {}); } }
    else if (action === 'delete_selected') { if (selectedItem) deleteEditableItem(selectedItem); else setStatus('Tap SELECT OBJ then an item'); }
    else if (action === 'move_selected') { if (!selectedItem) return setStatus('Select an item first'); const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize(); const isHook = selectedItem.label.startsWith('Hook:'), np = [+(pos.x + dir.x * 1.65).toFixed(2), isHook ? Math.max(1.25, +pos.y.toFixed(2)) : 0, +(pos.z + dir.z * 1.65).toFixed(2)], nr = +Math.atan2(-dir.x, -dir.z).toFixed(2); if (selectedItem.kind === 'prop') { G.updateProp(activeSpaceKey(), selectedItem.id, { pos: np, rotY: nr }); rebuildEditsForSpace(); } else if (selectedItem.kind === 'builtin') { G.setBuiltinTransform(activeSpaceKey(), selectedItem.id, { pos: np, rotY: nr }); loadSpace(G.getState().currentSpaceId, true); } else if (selectedItem.kind === 'holo') selectedItem.root.position.set(np[0], Math.max(1.2, pos.y), np[2]); playTone(680, 0.07); setStatus('Moved ' + selectedItem.label); }
    else if (action === 'rotate_selected') { if (!selectedItem) return setStatus('Select an item first'); if (selectedItem.kind === 'prop') { const c = G.getProps(activeSpaceKey()).find(p => p.id === selectedItem.id); if (c) { G.updateProp(activeSpaceKey(), c.id, { rotY: +((c.rotY || 0) + Math.PI / 4).toFixed(2) }); rebuildEditsForSpace(); } } else if (selectedItem.kind === 'builtin') { G.setBuiltinTransform(activeSpaceKey(), selectedItem.id, { rotY: +((selectedItem.root.rotation.y || 0) + Math.PI / 4).toFixed(2) }); loadSpace(G.getState().currentSpaceId, true); } else if (selectedItem.kind === 'holo') selectedItem.root.rotation.y += Math.PI / 4; playTone(620, 0.05); setStatus('Rotated 45 deg'); }
    else if (action === 'undo_edit') { if (G.popUndo()) { if (env?.isEdenBuildSpace) edenBuilder.rebuildAllPieces(); else loadSpace(G.getState().currentSpaceId, true); playTone(380, 0.08); setStatus('Undo! (' + G.getUndoCount() + ' left)'); } else { disposeGroup(measureGroup); measureStartPt = null; playTone(240, 0.08); setStatus('Nothing left to undo'); } }
    else if (action === 'scan_room') { if (!tabletSys.ui.passthrough) setPassthrough(true); tabletSys.ui.scanVisible = true; await roomScanner.triggerQuestCapture(renderer.xr.getSession()); setStatus(roomScanner.getSummary()); }
    else if (action === 'save_scan_room') { const buf = await roomScanner.exportGlbBuffer(), k = 'scan_' + Date.now().toString(36); await saveAssetBuffer(k, buf); let fid = ''; if (cloudVault.hasDriveToken()) { try { fid = await cloudVault.uploadGlbToDrive('quest_room_' + roomScanner.stats.floorSqFt + 'sf.glb', buf); } catch {} } const sc = G.addScan({ name: 'Quest Room ' + roomScanner.stats.floorSqFt + 'sf', category: 'room', dbKey: k, driveFileId: fid, sizeKb: Math.round(buf.byteLength / 1024) }); await autoPushCloud(); playTone(880, 0.14); setStatus('Saved -> ' + sc.name); }
    else if (action === 'export_scan_glb') { const buf = await roomScanner.exportGlbBuffer(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' })); a.download = 'quest-room-floorplan.glb'; a.click(); playTone(760, 0.1); }
    else if (action === 'spawn_watch') { holoLab.spawnBuiltInWatch(getSpawnPointAhead(0.85)); tabletSys.ui.activeTool = 'holo_grab'; syncPortalGunDisplay(); setStatus('14-Part Watch Ready!'); }
    else if (action === 'holo_clone') { holoLab.cloneActive(); setStatus('Cloned!'); }
    else if (action === 'holo_explode') { holoLab.adjustExplode(payload); setStatus('Explode Updated'); }
    else if (action === 'holo_xray') { holoLab.toggleXray(); setStatus('X-Ray Toggled'); }
    else if (action === 'holo_scale') { holoLab.scaleActive(payload); setStatus('Scale Updated'); }
    else if (action === 'holo_reset') { holoLab.resetActive(); setStatus('Reassembled'); }
    else if (action === 'holo_delete') { holoLab.deleteActive(); setStatus('Deleted'); }
    else if (action === 'holo_export') { holoLab.exportActiveGlb(); }
    else if (action === 'next_dest' || action === 'prev_dest') { const nx = G.cycleDest(action === 'next_dest' ? 1 : -1); playTone(620, 0.06); syncPortalGunDisplay(); setStatus('Target: ' + nx.name); }
    else if (action === 'select_dest') { G.setSelectedDest(payload); playTone(660, 0.06); syncPortalGunDisplay(); setStatus('Target: ' + G.getSpace(payload).name); }
    else if (action === 'warp_direct') { G.setSelectedDest(payload); playVworp(); setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); loadSpace(payload, false); }
    else if (action === 'engage_flight') { if (tabletSys.ui.passthrough) setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); playVworp(); warpTimer = 3.1; pendingWarpDest = st.selectedDestId; }
    else if (action === 'enter_dest') { if (tabletSys.ui.passthrough) setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); playVworp(); loadSpace(st.selectedDestId, false); }
    else if (action === 'return_tardis') { setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); playTone(520, 0.11, 'triangle'); loadSpace('console_room', false); }
    else if (action === 'teleport_point' && payload) { zeroG.fullStop(); if (payload.resetScale) { playerRig.scale.setScalar(1); phoneShrunk = false; controls2d.minDistance = 0.5; } const sc = playerRig.scale.x; const by = (payload.y || 0) + (renderer.xr.isPresenting ? G.getState().settings.seatedBoost * sc : 0); playerRig.position.set(payload.x || 0, by, payload.z || 0); if (!renderer.xr.isPresenting) { camera.position.set((payload.x || 0), (payload.y || 0) + 4.2 * sc, (payload.z || 0) + 11.5 * sc); controls2d.target.set(payload.x || 0, (payload.y || 0) + 1.8 * sc, payload.z || 0); } playTone(740, 0.08); setStatus('Jumped -> ' + (payload.label || 'Platform')); }
    else if (action === 'toggle_shrink') {
      zeroG.fullStop();
      if (renderer.xr.isPresenting) {
        const isTiny = playerRig.scale.x < 0.5, nx = isTiny ? 1.0 : 0.14;
        playerRig.scale.setScalar(nx);
        if (env?.floorMeshes?.length) {
          raycaster.ray.origin.set(playerRig.position.x, playerRig.position.y + 1.8, playerRig.position.z);
          raycaster.ray.direction.set(0, -1, 0);
          const dn = raycaster.intersectObjects(env.floorMeshes, false);
          if (dn.length && dn[0].distance < 5.0) playerRig.position.y = dn[0].point.y + G.getState().settings.seatedBoost * nx;
        }
        tabletSys.hideMainScreen(); zeroG.hidePowersPanel(); skeletonHands.setScreenOpenVisual(false); skeletonHands.setPowersOpenVisual(false);
        playTone(isTiny ? 320 : 940, 0.14, 'triangle');
        setStatus(isTiny ? 'Size: NORMAL (100%)' : 'SHRUNK! (14% Micro-Mode)');
      } else {
        phoneShrunk = !phoneShrunk;
        let baseFlY = controls2d.target.y - 1.5;
        if (env?.floorMeshes?.length) {
          raycaster.ray.origin.set(controls2d.target.x, controls2d.target.y + 3.0, controls2d.target.z);
          raycaster.ray.direction.set(0, -1, 0);
          const dn = raycaster.intersectObjects(env.floorMeshes, false);
          if (dn.length && dn[0].distance < 8.0) baseFlY = dn[0].point.y;
        }
        const dir2d = camera.position.clone().sub(controls2d.target); dir2d.y = 0;
        if (dir2d.lengthSq() < 0.001) dir2d.set(0, 0, 1); dir2d.normalize();
        if (phoneShrunk) {
          controls2d.minDistance = 0.08; controls2d.target.y = baseFlY + 0.22;
          camera.position.set(controls2d.target.x + dir2d.x * 0.72, baseFlY + 0.28, controls2d.target.z + dir2d.z * 0.72);
        } else {
          controls2d.minDistance = 0.5; controls2d.target.y = baseFlY + 1.6;
          camera.position.set(controls2d.target.x + dir2d.x * 4.8, baseFlY + 2.4, controls2d.target.z + dir2d.z * 4.8);
        }
        playTone(phoneShrunk ? 940 : 320, 0.14, 'triangle');
        setStatus(phoneShrunk ? 'SHRUNK 2D! (14% Micro-View)' : 'Size: NORMAL (100%)');
      }
    }
    else if (action === 'enter_secret' && payload) { zeroG.fullStop(); playerRig.scale.setScalar(1); phoneShrunk = false; controls2d.minDistance = 0.5; const rec = recordSecretFound(payload.id); const by = (payload.y || 0) + (renderer.xr.isPresenting ? G.getState().settings.seatedBoost : 0); playerRig.position.set(payload.x || 0, by, payload.z || 0); if (!renderer.xr.isPresenting) { camera.position.set(payload.x || 0, (payload.y || 0) + 2.2, (payload.z || 0) + 3.4); controls2d.target.set(payload.x || 0, (payload.y || 0) + 1.5, payload.z || 0); } playTone(920, 0.14); setStatus((rec.isNew ? 'NEW SECRET (' + rec.count + '/12): ' : 'SECRET: ') + (payload.title || 'Hidden Room')); }
    else if (action === 'jump_loft') { setPassthrough(false); tabletSys.hideMainScreen(); skeletonHands.setScreenOpenVisual(false); let lSp = G.getSpaces().find(s => s.dbKey === 'loft_glb'); if (!lSp) lSp = G.addImportedWorld('Scanned Loft', 'loft_glb', G.getLoftDriveId()); playVworp(); loadSpace(lSp.id, false); }
    else if (action === 'toggle_teleport') { const cur = st.settings.floorTeleport !== false; G.setSetting('floorTeleport', !cur); playTone(520, 0.06); tabletSys.redrawAll(); }
    else if (action === 'open_url' && payload) { playTone(720, 0.07); if (!renderer.xr.isPresenting) { renderOfficeDockLists(); openInOfficeDock(payload.name, payload.url, !!payload.embed); } else { pendingAppLaunch = payload; renderer.xr.getSession()?.end().catch(() => {}); } }
    else if (action === 'cycle_mood') { G.cycleMood(); playTone(580, 0.07); if (!tabletSys.ui.passthrough) loadSpace(st.currentSpaceId, true); else tabletSys.redrawAll(); }
    else if (action === 'toggle_audio') { G.setSetting('ambientAudio', !st.settings.ambientAudio); syncAmbientHum(); playTone(460, 0.06); tabletSys.redrawAll(); }
    else if (action === 'toggle_seated') { const nx = st.settings.seatedBoost > 0.1 ? 0.0 : 0.42; G.setSetting('seatedBoost', nx); if (renderer.xr.isPresenting && !tabletSys.ui.passthrough) playerRig.position.y = nx; playTone(500, 0.06); tabletSys.redrawAll(); }
    else if (action === 'height_delta') { const nx = Math.max(0, Math.min(0.8, +(st.settings.seatedBoost + payload).toFixed(2))); G.setSetting('seatedBoost', nx); if (renderer.xr.isPresenting && !tabletSys.ui.passthrough) playerRig.position.y = nx; playTone(500, 0.05); tabletSys.redrawAll(); }
    else if (action === 'toggle_turn') { G.setSetting('smoothTurn', !st.settings.smoothTurn); playTone(520, 0.06); tabletSys.redrawAll(); }
    else if (action === 'backup_data') { G.exportSnapshot(); playTone(740, 0.08); setStatus('Backup Saved'); }
    else if (action === 'toggle_passthrough') { playTone(620, 0.08); setPassthrough(!tabletSys.ui.passthrough); }
    else if (action === 'toggle_wall') { playTone(540, 0.06); if (tabletSys.wallGroup.visible) { tabletSys.wallGroup.visible = false; tabletSys.ui.wallVisible = false; tabletSys.redrawAll(); } else { const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir); } }
    else if (action === 'summon_wall') { playTone(580, 0.06); const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir); }
    else if (action === 'set_tool') { tabletSys.ui.activeTool = payload; measureStartPt = null; playTone(payload === 'delete' ? 320 : 620, 0.07); syncPortalGunDisplay(); setStatus('Tool: ' + payload.toUpperCase()); }
    else if (action === 'cycle_sketch_color') { tabletSys.ui.sketchColorIdx = (tabletSys.ui.sketchColorIdx + 1) % tabletSys.SKETCH_COLORS.length; playTone(640, 0.05); tabletSys.redrawAll(); }
    else if (action === 'toggle_level') { tabletSys.ui.levelActive = !tabletSys.ui.levelActive; levelGrp.visible = tabletSys.ui.levelActive; playTone(560, 0.06); tabletSys.redrawAll(); }
    else if (action === 'spawn_board' || action === 'spawn_desk') { const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize(); G.addProp(activeSpaceKey(), { type: action === 'spawn_board' ? 'board' : 'desk', pos: [+(pos.x + dir.x * 1.8).toFixed(2), +(pos.y - 1.4).toFixed(2), +(pos.z + dir.z * 1.8).toFixed(2)], rotY: +Math.atan2(-dir.x, -dir.z).toFixed(2) }); playTone(760, 0.09); rebuildEditsForSpace(); setStatus('Spawned ' + (action === 'spawn_board' ? 'Chalkboard' : 'Workbench')); }
  } catch (err) { setStatus('ERR: ' + (err?.message || err)); }
}

const reticle = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 24), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })); reticle.rotation.x = -Math.PI / 2; reticle.visible = false; scene.add(reticle);
const aimDot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); aimDot.visible = false; scene.add(aimDot);
function placeMeasurePoint(pt) {
  if (!measureStartPt) { disposeGroup(measureGroup); measureStartPt = pt.clone(); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfbbf24 })); dot.position.copy(pt); measureGroup.add(dot); playTone(620, 0.06); setStatus('Point A set — tap Point B'); }
  else { const m = measureStartPt.distanceTo(pt), ins = m * 39.3701, ft = Math.floor(ins / 12), rIn = (ins % 12).toFixed(1), lbl = ft + 'ft ' + rIn + 'in (' + m.toFixed(2) + 'm)'; measureGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([measureStartPt, pt]), new THREE.LineBasicMaterial({ color: 0x38bdf8 }))); const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex(lbl, ins.toFixed(1) + ' in', '#38bdf8', '#090d16'), side: THREE.DoubleSide })); bg.position.lerpVectors(measureStartPt, pt, 0.5); bg.position.y += 0.09; bg.lookAt(getHeadPose().pos); measureGroup.add(bg); measureStartPt = null; playTone(840, 0.09); setStatus(lbl); }
}
function startAirSketch(p, c) { liveSketchPts = [p.clone()]; sketchCtrl = c; liveSketchLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(liveSketchPts), new THREE.LineBasicMaterial({ color: tabletSys.SKETCH_COLORS[tabletSys.ui.sketchColorIdx] })); scene.add(liveSketchLine); }
function finishAirSketch() { if (!liveSketchPts) return; scene.remove(liveSketchLine); liveSketchLine.geometry.dispose(); liveSketchLine.material.dispose(); if (liveSketchPts.length >= 2) { G.addSketch(activeSpaceKey(), { color: tabletSys.SKETCH_COLORS[tabletSys.ui.sketchColorIdx], pts: liveSketchPts.map(v => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]) }); rebuildEditsForSpace(); } liveSketchPts = null; liveSketchLine = null; sketchCtrl = null; }

const raycaster = new THREE.Raycaster(), tempMat = new THREE.Matrix4(), controllers = [], grips = [], hands = [];
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i), lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -5)]), lineMat); ctrl.add(line);
  ctrl.userData = { side: i === 0 ? 'left' : 'right', connected: false, inputSource: null, line, lineMat, drawingBoard: null };
  ctrl.addEventListener('connected', e => { ctrl.userData.connected = true; ctrl.userData.inputSource = e.data; if (e.data?.handedness) ctrl.userData.side = e.data.handedness; });
  ctrl.addEventListener('disconnected', () => { ctrl.userData.connected = false; ctrl.userData.inputSource = null; });
  ctrl.addEventListener('selectstart', () => onRaySelectStart(ctrl));
  ctrl.addEventListener('selectend', () => { zeroG.onSelectEnd(ctrl); holoLab.releaseGrab(ctrl); if (ctrl.userData.drawingBoard) { ctrl.userData.drawingBoard.endStroke(); ctrl.userData.drawingBoard = null; } if (sketchCtrl === ctrl) finishAirSketch(); });
  playerRig.add(ctrl); controllers.push(ctrl);
  const grip = renderer.xr.getControllerGrip(i); grip.userData = { side: i === 0 ? 'left' : 'right', connected: false };
  grip.addEventListener('connected', e => { grip.userData.connected = true; if (e.data?.handedness) grip.userData.side = e.data.handedness; });
  grip.addEventListener('disconnected', () => { grip.userData.connected = false; });
  playerRig.add(grip); grips.push(grip);
  const hand = renderer.xr.getHand(i); hand.userData = { side: i === 0 ? 'left' : 'right', connected: false, fingerBoard: null };
  hand.addEventListener('connected', e => { hand.userData.connected = true; if (e.data?.handedness) hand.userData.side = e.data.handedness; });
  hand.addEventListener('disconnected', () => { hand.userData.connected = false; });
  playerRig.add(hand); hands.push(hand);
}

function getVisibleUiPanels() {
  const all = [...tabletSys.panels, zeroG.panelScreen, edenBuilder.panelScreen];
  return all.filter(p => { let c = p; while (c) { if (!c.visible) return false; c = c.parent; } return true; });
}
function getAllChalkboards() { const l = spawnedBoards.map(b => b.boardApi); if (!tabletSys.ui.passthrough && env) env.chalkboards.forEach(c => l.push(c)); return l; }
function getAllButtons() { const l = webhookButtons.slice(); activePortals.forEach(pm => l.push(pm.hitMesh, pm.closeBtn)); spawnedBoards.forEach(b => b.buttons.forEach(btn => l.push(btn))); if (!tabletSys.ui.passthrough && env) env.interactables.forEach(btn => l.push(btn)); return l; }
function castFromCtrl(ctrl) { ctrl.updateMatrixWorld(true); tempMat.identity().extractRotation(ctrl.matrixWorld); raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld); raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat).normalize(); }

function onRaySelectStart(ctrl) {
  try {
    const now = performance.now(), isHand = !!(ctrl.userData.inputSource && ctrl.userData.inputSource.hand), side = ctrl.userData.side;
    castFromCtrl(ctrl);
    if (isHand) { if (now - lastHandClick < 350 || !skeletonHands.isHandRaised(side, headW.y) || raycaster.ray.direction.y < -0.58 || !skeletonHands.isTruePinch(side)) return; lastHandClick = now; }
    if (side !== 'left') { const ab = skeletonHands.getArmButtonHit(); ab.forEach(b => b.updateMatrixWorld(true)); const ah = ab.length ? raycaster.intersectObjects(ab, false) : []; if (ah.length && ah[0].object.userData.onActivate) { zeroG.blockTriggerUntilRelease(side); pulseHaptic(ctrl); ah[0].object.userData.onActivate(); return; } }
    if (side !== 'right') { const pb = skeletonHands.getPowersButtonHit(); pb.forEach(b => b.updateMatrixWorld(true)); const ph = pb.length ? raycaster.intersectObjects(pb, false) : []; if (ph.length && ph[0].object.userData.onActivate) { zeroG.blockTriggerUntilRelease(side); pulseHaptic(ctrl); ph[0].object.userData.onActivate(); return; } }
    const visUi = getVisibleUiPanels(); visUi.forEach(p => p.updateMatrixWorld(true));
    const uH = raycaster.intersectObjects(visUi, false); if (uH.length && uH[0].uv) { zeroG.blockTriggerUntilRelease(side); pulseHaptic(ctrl); uH[0].object.userData.handleUv(uH[0].uv); return; }
    if (tabletSys.ui.activeTool === 'select' || tabletSys.ui.activeTool === 'delete') { zeroG.blockTriggerUntilRelease(side); if (trySelectOrDeleteRay()) pulseHaptic(ctrl); return; }
    if (tabletSys.ui.activeTool === 'holo_grab') { if (holoLab.tryGrab(ctrl, raycaster)) { zeroG.blockTriggerUntilRelease(side); pulseHaptic(ctrl); return; } }
    if (tabletSys.ui.activeTool === 'portal_gun') { zeroG.blockTriggerUntilRelease(side); pulseHaptic(ctrl); firePortalGun(raycaster.ray); return; }
    const cbH = raycaster.intersectObjects(getAllChalkboards().map(b => b.mesh), false); if (cbH.length && cbH[0].uv) { zeroG.blockTriggerUntilRelease(side); const api = cbH[0].object.userData.boardApi; api.beginStroke(cbH[0].uv); ctrl.userData.drawingBoard = api; return; }
    // Eden Wood & Stone Builder (Right trigger places/demolishes; buttons/doors still clickable in Pointer mode)
    if (!tabletSys.ui.passthrough && env?.isEdenBuildSpace && edenBuilder.isActiveTool()) {
      const bHit = raycaster.intersectObjects(getAllButtons().filter(b => !b.userData?.isEdenDoor), false);
      if (bHit.length && bHit[0].object.userData.onActivate) { pulseHaptic(ctrl); bHit[0].object.userData.onActivate(); return; }
      if (edenBuilder.tryActivate(raycaster, env)) { pulseHaptic(ctrl); return; }
    }
    const bH = raycaster.intersectObjects(getAllButtons(), false); if (bH.length && bH[0].object.userData.onActivate) { zeroG.blockTriggerUntilRelease(side); pulseHaptic(ctrl); bH[0].object.userData.onActivate(); return; }
    if (tabletSys.ui.activeTool === 'sketch') { zeroG.blockTriggerUntilRelease(side); startAirSketch(raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.22), ctrl); return; }
    if (tabletSys.ui.activeTool === 'measure') { zeroG.blockTriggerUntilRelease(side); const sf = []; if (roomScanner.group.visible) sf.push(roomScanner.group); if (!tabletSys.ui.passthrough && env) env.floorMeshes.forEach(m => sf.push(m)); const sH = sf.length ? raycaster.intersectObjects(sf, true).filter(h => h.object.isMesh) : []; placeMeasurePoint(sH.length ? sH[0].point : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.35)); return; }
    if (!tabletSys.ui.passthrough && env?.isFreeRoamSpace) { if (zeroG.onSelectStart(ctrl)) { pulseHaptic(ctrl); return; } if (zeroG.powers.thrusters) return; }
    if (!tabletSys.ui.passthrough && env && G.getState().settings.floorTeleport !== false) {
      const maxDist = env.isFreeRoamSpace ? 185 : (env.isEdenBuildSpace ? 45 : 16);
      const fH = raycaster.intersectObjects(env.floorMeshes, false);
      if (fH.length && fH[0].distance > 1.2 && fH[0].distance < maxDist) { const p = fH[0].point; if (isWalkable(p.x, p.z)) { playerRig.position.x = p.x; playerRig.position.z = p.z; if (env.isFreeRoamSpace || env.isEdenBuildSpace) playerRig.position.y = p.y + G.getState().settings.seatedBoost * playerRig.scale.x; playTone(320, 0.05); } }
    }
  } catch (err) { setStatus('SEL ERR: ' + (err?.message || err)); }
}

const ptr = new THREE.Vector2(); let mouseBoard = null, downX = 0, downY = 0;
const setPtr = e => { ptr.x = (e.clientX / window.innerWidth) * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1; };
renderer.domElement.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting || !env || !phoneMode) return;
  downX = e.clientX; downY = e.clientY; setPtr(e); raycaster.setFromCamera(ptr, camera);
  const visUi = getVisibleUiPanels(); visUi.forEach(p => p.updateMatrixWorld(true));
  const uH = raycaster.intersectObjects(visUi, false); if (uH.length && uH[0].uv) { uH[0].object.userData.handleUv(uH[0].uv); return; }
  if (tabletSys.ui.activeTool === 'pointer') { const cbH = raycaster.intersectObjects(getAllChalkboards().map(b => b.mesh), false); if (cbH.length && cbH[0].uv) { controls2d.enabled = false; mouseBoard = cbH[0].object.userData.boardApi; mouseBoard.beginStroke(cbH[0].uv); return; } }
});
renderer.domElement.addEventListener('pointermove', e => {
  if (renderer.xr.isPresenting) return;
  setPtr(e); raycaster.setFromCamera(ptr, camera);
  if (mouseBoard) { const h = raycaster.intersectObject(mouseBoard.mesh, false); if (h.length && h[0].uv) mouseBoard.moveStroke(h[0].uv); return; }
  if (phoneMode && env?.isEdenBuildSpace) edenBuilder.update2D(raycaster, env);
});
renderer.domElement.addEventListener('pointerup', e => {
  if (mouseBoard) { mouseBoard.endStroke(); mouseBoard = null; controls2d.enabled = true; return; }
  if (renderer.xr.isPresenting || !env || !phoneMode) return;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 12) return;
  setPtr(e); raycaster.setFromCamera(ptr, camera);
  if (tabletSys.ui.activeTool === 'select' || tabletSys.ui.activeTool === 'delete') { trySelectOrDeleteRay(); return; }
  if (tabletSys.ui.activeTool === 'portal_gun') { firePortalGun(raycaster.ray); return; }
  if (tabletSys.ui.activeTool === 'measure') { const sH = raycaster.intersectObjects(env.floorMeshes, false); placeMeasurePoint(sH.length ? sH[0].point : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 2.0)); return; }
  if (env.isEdenBuildSpace && edenBuilder.isActiveTool()) {
    const bHit = raycaster.intersectObjects(getAllButtons().filter(b => !b.userData?.isEdenDoor), false);
    if (bHit.length && bHit[0].object.userData.onActivate) { bHit[0].object.userData.onActivate(); return; }
    if (edenBuilder.tryActivate(raycaster, env)) return;
  }
  const bH = raycaster.intersectObjects(getAllButtons(), false); if (bH.length && bH[0].object.userData.onActivate) bH[0].object.userData.onActivate();
});

async function launchXR(startInMR = false) {
  if (!navigator.xr) return alert('No VR headset detected. Tap Test on Phone (2D Mode) instead!');
  try {
    ensureAudio(); ['officeDock', 'webhookModal', 'studioDrawer', 'atlasModal', 'cloudModal', 'databankModal', 'blueprintModal', 'funnelModal', 'scarletModal'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
    const arOk = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    const session = await navigator.xr.requestSession(arOk ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'plane-detection', 'mesh-detection', 'hit-test', 'anchors'] });
    document.getElementById('launchScreen').classList.add('hidden'); document.getElementById('phoneBar').classList.add('hidden');
    session.addEventListener('end', () => {
      document.getElementById('launchScreen').classList.remove('hidden');
      playerRig.position.y = 0; playerRig.scale.setScalar(1); portalGun.group.visible = false; tabletSys.hideMainScreen(); zeroG.hidePowersPanel(); zeroG.hideAllVisuals(); edenBuilder.hidePanel(); setPassthrough(false);
      if (pendingOpenScarlet) { pendingOpenScarlet = false; setTimeout(() => scarletCore?.openModal('chat'), 180); }
      else if (pendingOpenFunnel) { pendingOpenFunnel = false; setTimeout(() => funnelHub?.openModal('intake'), 180); }
      else if (pendingOpenBp) { pendingOpenBp = false; setTimeout(() => openBlueprintModal(), 180); }
      else if (pendingOpenAtlas) { pendingOpenAtlas = false; setTimeout(() => openAtlasModal('scans'), 180); }
      else if (pendingOpenWh) { pendingOpenWh = false; setTimeout(() => { renderWebhookModal(); document.getElementById('webhookModal').classList.remove('hidden'); }, 180); }
      else if (pendingAppLaunch) { const p = pendingAppLaunch; pendingAppLaunch = null; setTimeout(() => { renderOfficeDockLists(); openInOfficeDock(p.name, p.url, !!p.embed); }, 180); }
    });
    await renderer.xr.setSession(session); tabletSys.hideMainScreen(); zeroG.hidePowersPanel(); edenBuilder.hidePanel(); skeletonHands.setScreenOpenVisual(false); skeletonHands.setPowersOpenVisual(false);
    syncAmbientHum(); setPassthrough(startInMR); syncPortalGunDisplay();
  } catch (err) { alert('XR Error: ' + err.message); }
}
document.getElementById('vrBtn').onclick = () => launchXR(false);
document.getElementById('mrBtn').onclick = () => launchXR(true);
document.getElementById('exportBtn2d').onclick = () => G.exportSnapshot();
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tipW = new THREE.Vector3(), localPt = new THREE.Vector3(), btnW = new THREE.Vector3(), anchorW = new THREE.Vector3(), headW = new THREE.Vector3(), qTmp = new THREE.Quaternion(), eulTmp = new THREE.Euler();
let lastNow = performance.now(), frames = 0, lastFps = lastNow, lastPoke = 0, lastArmTap = 0, lastPwrTap = 0, snapLatched = false, xBtnLatched = false, yBtnLatched = false, aBtnLatched = false, bBtnLatched = false;
const databankUI = createDatabankUI({ cloudVault, readAssetBuffer, saveAssetBuffer, onStatus: setStatus, onSpawnHoloBuffer: (buf, name) => { setPhoneMode(true); holoLab.spawnGlbHologram(buf, name, getSpawnPointAhead(1.05)); tabletSys.ui.activeTool = 'holo_grab'; setStatus('Spawned ' + name); }, onEnterWorldBuffer: (buf, name, key, fid) => { setPhoneMode(true); const sp = G.addImportedWorld(name, key, fid || ''); playVworp(); setPassthrough(false); loadSpace(sp.id, false); } });
bpAssembler = createBlueprintAssembler({ scene, databank: databankUI.db, readAssetBuffer, cloudVault, onSound: playTone, onStatus: setStatus, onSyncCloud: () => { if (cloudVault.isSignedIn()) cloudVault.pushDatabankDomains(databankUI.db.exportDomainMap()).catch(() => {}); } });
function syncBpUi() {
  const act = bpAssembler.getActive(), sel = bpAssembler.getSelectedCatalogBp();
  tabletSys.ui.bpName = (act || sel)?.name || 'Storage Blueprint';
  tabletSys.ui.bpStepText = act ? bpAssembler.getStepSummary() : (sel?.summary || 'Tap SPAWN 1:1 or MINI');
  tabletSys.ui.bpScale = bpAssembler.getScaleMode();
  tabletSys.ui.bpExplodePct = bpAssembler.getExplodePct();
  tabletSys.redrawAll();
  const actBox = document.getElementById('bpActiveControls');
  if (actBox) {
    actBox.classList.toggle('hidden', !act);
    if (act) {
      const cut = computeCutList(act);
      document.getElementById('bpActiveTitle').textContent = act.name + ' (' + (bpAssembler.getScaleMode() === 'mini' ? '20% Mini' : '1:1 Life-Size') + ')';
      document.getElementById('bpActiveStepInfo').textContent = bpAssembler.getStepSummary();
      document.getElementById('bpCutListPre').textContent = cut.text;
    }
  }
}
async function spawnSelectedBlueprint(bp, scaleMode = '1to1') {
  if (!bp) return;
  const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize();
  let spawnPos;
  if (renderer.xr.isPresenting) {
    const dist = scaleMode === 'mini' ? 1.15 : 2.4;
    const floorY = tabletSys.ui.passthrough ? 0 : (playerRig.position.y - G.getState().settings.seatedBoost);
    spawnPos = new THREE.Vector3(pos.x + dir.x * dist, scaleMode === 'mini' ? Math.max(0.85, pos.y - 0.25) : floorY, pos.z + dir.z * dist);
  } else {
    spawnPos = new THREE.Vector3(0, 0.05, 16);
  }
  const res = await bpAssembler.spawnBlueprint(bp, { spawnPos, rotY: renderer.xr.isPresenting ? Math.atan2(-dir.x, -dir.z) : 0, scaleMode });
  if (!renderer.xr.isPresenting && res) {
    const rad = Math.max(1.2, res.size.length() * 1.15);
    controls2d.target.copy(res.center);
    camera.position.set(res.center.x + rad * 0.65, res.center.y + rad * 0.45, res.center.z + rad * 0.95);
  }
  syncBpUi();
}
function renderBlueprintCatalog() {
  const listEl = document.getElementById('bpCatalogList'); if (!listEl) return;
  listEl.innerHTML = '';
  bpAssembler.getAllBlueprints().forEach(bp => {
    const cut = computeCutList(bp);
    const card = document.createElement('div'); card.className = 'p-2.5 rounded-xl bg-black/65 border border-slate-700 space-y-1.5';
    const info = document.createElement('div');
    info.innerHTML = '<div class=font-black text-white text-xs>' + bp.name + '</div><div class=text-[10px] text-slate-300>' + (bp.summary || '') + '</div><div class=text-[10px] font-mono text-emerald-300 mt-0.5>' + bp.parts.length + ' parts' + (cut.lumber8ft ? (' • ~' + cut.lumber8ft + 'x 8ft lumber') : '') + (cut.plySheets ? (' • ~' + cut.plySheets + 'x 4x8 ply') : '') + '</div>';
    const row = document.createElement('div'); row.className = 'flex flex-wrap gap-1.5 pt-1';
    const mk = (t, c, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'px-2.5 py-1 rounded-lg text-[10px] font-black ' + c; b.textContent = t; b.onclick = fn; return b; };
    row.append(
      mk('Spawn 1:1', 'bg-emerald-400 text-slate-950', async () => { document.getElementById('blueprintModal').classList.add('hidden'); setPhoneMode(true); await spawnSelectedBlueprint(bp, '1to1'); }),
      mk('Mini 20%', 'bg-amber-400 text-slate-950', async () => { document.getElementById('blueprintModal').classList.add('hidden'); setPhoneMode(true); await spawnSelectedBlueprint(bp, 'mini'); }),
      mk('Cut List', 'bg-cyan-500/25 border border-cyan-400/50 text-cyan-200', async () => { await spawnSelectedBlueprint(bp, '1to1'); })
    );
    if (!String(bp.id || '').startsWith('bp_starter_')) row.append(mk('Del', 'bg-rose-950 border border-rose-500/50 text-rose-300 ml-auto', async () => { await bpAssembler.deleteBlueprint(bp.id); renderBlueprintCatalog(); }));
    card.append(info, row); listEl.appendChild(card);
  });
  syncBpUi();
}
async function openBlueprintModal() {
  await bpAssembler.reloadSaved();
  document.getElementById('studioDrawer')?.classList.add('hidden');
  document.getElementById('blueprintModal')?.classList.remove('hidden');
  renderBlueprintCatalog();
}
async function handlePasteBlueprint(scaleMode) {
  const raw = document.getElementById('bpJsonInput')?.value.trim(); if (!raw) return;
  try {
    const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
    const saved = await bpAssembler.saveBlueprintToDatabank(parsed);
    document.getElementById('bpJsonInput').value = '';
    document.getElementById('blueprintModal').classList.add('hidden');
    setPhoneMode(true);
    await spawnSelectedBlueprint(saved, scaleMode);
    renderBlueprintCatalog();
  } catch (e) { document.getElementById('bpStatusLine').textContent = 'Blueprint JSON Error: ' + e.message; }
}
document.getElementById('bpOpenBtnLaunch')?.addEventListener('click', openBlueprintModal);
document.getElementById('bpOpenBtnStudio')?.addEventListener('click', openBlueprintModal);
document.getElementById('phoneBpBtn')?.addEventListener('click', openBlueprintModal);
document.getElementById('bpCloseBtn')?.addEventListener('click', () => document.getElementById('blueprintModal').classList.add('hidden'));
document.getElementById('bpCopyPromptBtn')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(AI_BLUEPRINT_PROMPT_TEMPLATE); document.getElementById('bpStatusLine').textContent = 'Copied AI Storage Designer Prompt! Paste it to Gemini.'; } catch { prompt('Copy AI Prompt:', AI_BLUEPRINT_PROMPT_TEMPLATE); } });
document.getElementById('bpCopyCutBtn')?.addEventListener('click', async () => { const a = bpAssembler.getActive(); if (!a) return; const t = computeCutList(a).text; try { await navigator.clipboard.writeText(t); document.getElementById('bpStatusLine').textContent = 'Copied Cut & Shopping List to clipboard!'; } catch { prompt('Cut List:', t); } });
document.getElementById('bpStepPrevBtn')?.addEventListener('click', () => { bpAssembler.stepDelta(-1); syncBpUi(); });
document.getElementById('bpStepNextBtn')?.addEventListener('click', () => { bpAssembler.stepDelta(1); syncBpUi(); });
document.getElementById('bpExplodeToggleBtn')?.addEventListener('click', () => { bpAssembler.adjustExplode(bpAssembler.getExplodePct() > 0 ? -1 : 0.65); syncBpUi(); });
document.getElementById('bpExportGlbBtn')?.addEventListener('click', () => bpAssembler.exportActiveGlb());
document.getElementById('bpPasteSpawn1to1Btn')?.addEventListener('click', () => handlePasteBlueprint('1to1'));
document.getElementById('bpPasteSpawnMiniBtn')?.addEventListener('click', () => handlePasteBlueprint('mini'));
heavyWorld = createHeavyWorldLoader({ graph: G, cloudVault, renderer, camera, onAutoPush: autoPushCloud, onRebuild: rebuildEditsForSpace, onStatus: setStatus, onSound: playTone });
funnelHub = createFunnelHub({ graph: G, cloudVault, saveAssetBuffer, heavyWorld, onAction: handleAction, onAutoPush: autoPushCloud, onEnterPhone2D: () => setPhoneMode(true), onStatus: setStatus });
scarletMaterials = createScarletMaterials({ graph: G, onAutoPush: autoPushCloud, onStatus: setStatus });
scarletTerrain = createScarletTerrain({ graph: G, onRebuild: rebuildEditsForSpace, onAutoPush: autoPushCloud, onTeleport: teleportPlayerTo, onStatus: setStatus });
scarletStudio = createScarletStudio({ graph: G, cloudVault, saveAssetBuffer, getSpaceKey: activeSpaceKey, getHeadPose, getGroups: () => ({ editsGroup, worldModelGroup }), onRebuild: rebuildEditsForSpace, onAutoPush: autoPushCloud, onStatus: setStatus, onSound: playTone });
scarletArchitect = createScarletArchitect({ onStatus: setStatus, onSound: playTone });
scarletCore = createScarletCore({ graph: G, materials: scarletMaterials, terrain: scarletTerrain, studio: scarletStudio, architect: scarletArchitect, cloudVault, getSpaceKey: activeSpaceKey, getHeadPose, getGroups: () => ({ editsGroup, worldModelGroup }), getCanvas: () => renderer.domElement, onAction: handleAction, onTeleport: teleportPlayerTo, onEnterPhone2D: () => setPhoneMode(true), onStatus: setStatus, onSound: playTone });
if (editsGroup.parent) editsGroup.parent.add(scarletCore.orb);
try {
  const _zg = (typeof zeroG !== 'undefined' ? zeroG : (typeof zeroGSys !== 'undefined' ? zeroGSys : null));
  const _fw = (typeof fireWebhook !== 'undefined' ? fireWebhook : (typeof triggerWebhook !== 'undefined' ? triggerWebhook : null));
  const _scn = (typeof scene !== 'undefined' ? scene : editsGroup?.parent);
  scarletTerminal = createScarletTerminal({ graph: G, scene: _scn, camera, renderer, playerRig, zeroG: _zg, getSpaceKey: activeSpaceKey, getHeadPose, getGroups: () => ({ editsGroup, worldModelGroup }), getEnv: () => env, fireWebhook: _fw, scarletCore, scarletTerrain, scarletStudio, onAction: handleAction, onTeleport: teleportPlayerTo, onRebuild: rebuildEditsForSpace, onAutoPush: autoPushCloud, onSound: playTone, onStatus: setStatus });
  const _skh = (typeof skeletonHands !== 'undefined' ? skeletonHands : (typeof skelHands !== 'undefined' ? skelHands : (typeof handSys !== 'undefined' ? handSys : (typeof handsSys !== 'undefined' ? handsSys : null))));
  const _skipGrps = [typeof roomGroup !== 'undefined' ? roomGroup : null, typeof editsGroup !== 'undefined' ? editsGroup : null, typeof worldModelGroup !== 'undefined' ? worldModelGroup : null].filter(Boolean);
  hoverSkiff = createHoverSkiff({ scene: _scn, camera, renderer, playerRig, zeroG: _zg, getHeadPose, getEnv: () => env, onSound: playTone, onStatus: setStatus });
  oneRingHub = createOneRingHub({ graph: G, scene: _scn, camera, renderer, playerRig, zeroG: _zg, skeletonHands: _skh, hoverSkiff, skipGroups: _skipGrps, cloudVault, readAssetBuffer, saveAssetBuffer, heavyWorld, getHeadPose, scarletTerminal, scarletCore, funnelHub, onAction: handleAction, onEnterPhone2D: () => setPhoneMode(true), onSound: playTone, onStatus: setStatus });
  phoneControls = createPhoneControls({ camera, renderer, controls2d, getEnv: () => env });
  vrPerfGuard = installVrPerfGuard({ scene: _scn, camera, renderer, skeletonHands: _skh });
} catch (err) { console.error('Scarlet/Ring boot err:', err); setStatus('Init warn: ' + (err?.message || err)); }
loadSpace(G.getState().currentSpaceId); G.fetchMyApps().then(() => { renderOfficeDockLists(); tabletSys.redrawAll(); });
setInterval(() => tabletSys.tickTimer(), 1000);

renderer.setAnimationLoop((now, frame) => {
  try {
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now; frames++;
    if (now - lastFps > 1500) { tabletSys.ui.fps = Math.round((frames * 1000) / (now - lastFps)); frames = 0; lastFps = now; tabletSys.ui.scanSummary = roomScanner.getSummary(); if ((renderer.xr.isPresenting || phoneMode) && (tabletSys.ui.visible || tabletSys.wallGroup.visible)) tabletSys.redrawAll(); }
    if (frame) roomScanner.update(frame, renderer.xr.getReferenceSpace());
    camera.getWorldPosition(headW);
    holoLab.update(now, dt); bpAssembler?.update(now, dt); scarletCore?.update(now, dt); scarletTerminal?.update(now, dt); oneRingHub?.update(now, dt); hoverSkiff?.update(now, dt); phoneControls?.update(dt); vrPerfGuard?.update(now); animatedProps.forEach(fn => fn(now, dt)); activePortals.forEach(pm => { pm.vortex.rotation.z -= dt * 2.2; });
    if (selectBox && selectedItem?.root) selectBox.update();
    let warpPower = 0; if (warpTimer > 0) { warpTimer -= dt; warpPower = Math.sin(Math.max(0, warpTimer / 3.1) * Math.PI); if (warpTimer <= 0 && pendingWarpDest) { const d = pendingWarpDest; pendingWarpDest = null; loadSpace(d, false); } }
    if (!tabletSys.ui.passthrough) env?.update(now, dt, warpPower, headW);
    if (!renderer.xr.isPresenting) {
      controls2d.update(); portalGun.group.visible = false; reticle.visible = false; aimDot.visible = false;
      if (env?.isEdenBuildSpace) edenBuilder.update({ now, dt, isXR: false, env });
    } else {
      const session = renderer.xr.getSession();
      skeletonHands.update(session, grips, hands);
      if (now > portalCooldownUntil && activePortals.length) { for (const pm of activePortals) { if (Math.hypot(headW.x - pm.group.position.x, headW.z - pm.group.position.z) < 0.68 && Math.abs(headW.y - pm.group.position.y) < 1.35) { warpViaPortal(pm.portalData.destId); break; } } }
      if (!tabletSys.ui.passthrough && env?.isFreeRoamSpace) {
        zeroG.update({ now, dt, isXR: true, env, roomGroup, session, controllers, skeletonHands, raycaster, seatedBoost: G.getState().settings.seatedBoost });
      }
      if (!tabletSys.ui.passthrough && env?.isEdenBuildSpace) {
        edenBuilder.update({ now, dt, isXR: true, env, session, controllers, raycaster, seatedBoost: G.getState().settings.seatedBoost });
      }
      if (session && env) {
        for (const src of session.inputSources) {
          if (src.hand) continue;
          const gp = src.gamepad; if (!gp || !gp.axes) continue;
          const ax = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0), ay = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] || 0);
          if (src.handedness === 'left') {
            const xP = !!(gp.buttons?.[4]?.pressed); if (xP && !xBtnLatched) handleAction('toggle_tablet'); xBtnLatched = xP;
            const yP = !!(gp.buttons?.[5]?.pressed); if (yP && !yBtnLatched) handleAction('undo_edit'); yBtnLatched = yP;
            if (!env.isFreeRoamSpace && !env.isEdenBuildSpace && !tabletSys.ui.passthrough && (Math.abs(ax) > 0.18 || Math.abs(ay) > 0.18)) { camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 0.0001) fwd.normalize(); right.crossVectors(fwd, up).normalize(); const spd = 2.85 * dt, nx = playerRig.position.x + (fwd.x * -ay + right.x * ax) * spd, nz = playerRig.position.z + (fwd.z * -ay + right.z * ax) * spd; if (isWalkable(nx, nz)) { playerRig.position.x = nx; playerRig.position.z = nz; } }
          }
          if (src.handedness === 'right') {
            const aP = !!(gp.buttons?.[4]?.pressed); if (aP && !aBtnLatched) handleAction('toggle_powers'); aBtnLatched = aP;
            const bP = !!(gp.buttons?.[5]?.pressed); if (bP && !bBtnLatched) { if (env.isFreeRoamSpace) zeroG.fullStop(); else if (env.isEdenBuildSpace) edenBuilder.rotatePiece(); else handleAction('next_dest'); } bBtnLatched = bP;
            if (!tabletSys.ui.passthrough) { if (G.getState().settings.smoothTurn) { if (Math.abs(ax) > 0.25) playerRig.rotation.y -= ax * 1.85 * dt; } else { if (Math.abs(ax) > 0.70 && !snapLatched) { playerRig.rotation.y += ax > 0 ? -Math.PI / 6 : Math.PI / 6; snapLatched = true; } else if (Math.abs(ax) < 0.28) snapLatched = false; } if (!env.isFreeRoamSpace && !env.isEdenBuildSpace && Math.abs(ay) > 0.42) { const ny = Math.max(0, Math.min(0.8, playerRig.position.y - ay * 0.55 * dt)); playerRig.position.y = ny; G.setSetting('seatedBoost', +ny.toFixed(2)); } }
          }
        }
      }
      const scRig = playerRig.scale.x; aimDot.scale.setScalar(scRig);
      const rTip = skeletonHands.getRightTipWorld(), lTip = skeletonHands.getLeftTipWorld();
      if (rTip && now - lastArmTap > 1100) { const lb = skeletonHands.getLeftBtnWorld(btnW); if (lb && lb.y > headW.y - 0.42 * scRig && rTip.distanceTo(lb) < 0.048 * scRig) { camera.getWorldDirection(fwd); if (fwd.dot(lb.clone().sub(headW).normalize()) > 0.42) { lastArmTap = now; pulseHaptic(controllers.find(c => c.userData.connected && c.userData.side === 'right')); handleAction('toggle_tablet'); } } }
      if (lTip && now - lastPwrTap > 1100) { const rb = skeletonHands.getRightBtnWorld(btnW); if (rb && rb.y > headW.y - 0.42 * scRig && lTip.distanceTo(rb) < 0.048 * scRig) { camera.getWorldDirection(fwd); if (fwd.dot(rb.clone().sub(headW).normalize()) > 0.42) { lastPwrTap = now; pulseHaptic(controllers.find(c => c.userData.connected && c.userData.side === 'left')); handleAction('toggle_powers'); } } else { const ab2 = skeletonHands.getRightAbortBtnWorld(btnW); if (ab2 && ab2.y > headW.y - 0.42 * scRig && lTip.distanceTo(ab2) < 0.046 * scRig) { camera.getWorldDirection(fwd); if (fwd.dot(ab2.clone().sub(headW).normalize()) > 0.42) { lastPwrTap = now; pulseHaptic(controllers.find(c => c.userData.connected && c.userData.side === 'left')); handleAction('emergency_abort'); } } } }
      const visUi = getVisibleUiPanels();
      if (rTip && skeletonHands.isHandRaised('right', headW.y) && now - lastPoke > 450 && visUi.length) { for (const p of visUi) { p.updateMatrixWorld(true); localPt.copy(rTip); p.worldToLocal(localPt); if (Math.abs(localPt.z) < 0.042 && Math.abs(localPt.x) <= p.userData.width / 2 && Math.abs(localPt.y) <= p.userData.height / 2) { if (p.userData.handleUv({ x: localPt.x / p.userData.width + 0.5, y: localPt.y / p.userData.height + 0.5 })) { lastPoke = now; break; } } } }
      const tool = tabletSys.ui.activeTool, gunActive = tool === 'portal_gun', rCtrl = controllers.find(c => c.userData.connected && c.userData.side === 'right') || controllers[1];
      portalGun.group.visible = gunActive; if (gunActive && rCtrl) { rCtrl.getWorldPosition(anchorW); rCtrl.getWorldQuaternion(qTmp); portalGun.group.position.copy(anchorW); portalGun.group.quaternion.copy(qTmp); }
      if (tabletSys.ui.levelActive && rCtrl) { rCtrl.getWorldPosition(anchorW); levelGrp.position.copy(anchorW); levelGrp.position.y += 0.09; rCtrl.getWorldQuaternion(qTmp); levelGrp.quaternion.copy(qTmp); eulTmp.setFromQuaternion(qTmp, 'YXZ'); const rd = THREE.MathUtils.radToDeg(eulTmp.z); lvlBubble.position.x = THREE.MathUtils.clamp(-rd * 0.006, -0.15, 0.15); lvlBubble.material.color.setHex(Math.abs(rd) < 1.2 ? 0x22c55e : 0xf43f5e); levelGrp.visible = true; }
      let showRet = false, showDot = false; const cbM = getAllChalkboards().map(b => b.mesh), ab = skeletonHands.getArmButtonHit(), pb = skeletonHands.getPowersButtonHit();
      const laserCol = env?.isEdenBuildSpace ? 0x4ade80 : (tool === 'delete' ? 0xf43f5e : (tool === 'select' ? 0x38bdf8 : (tool === 'portal_gun' ? 0x4ade80 : (tool === 'holo_grab' ? 0x22d3ee : 0xfbbf24))));
      controllers.forEach(c => {
        if (!c.userData.connected) { c.userData.line.visible = false; return; }
        const isHand = !!(c.userData.inputSource && c.userData.inputSource.hand), raised = !isHand || skeletonHands.isHandRaised(c.userData.side, headW.y);
        c.userData.line.visible = raised; c.userData.lineMat.color.setHex(laserCol);
        if (!raised) return;
        castFromCtrl(c);
        if (sketchCtrl === c && liveSketchPts) { const pt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.22); if (pt.distanceTo(liveSketchPts[liveSketchPts.length - 1]) > 0.012) { liveSketchPts.push(pt); liveSketchLine.geometry.setFromPoints(liveSketchPts); } return; }
        if (c.userData.drawingBoard) { const h = raycaster.intersectObject(c.userData.drawingBoard.mesh, false); if (h.length && h[0].uv) { c.userData.drawingBoard.moveStroke(h[0].uv); aimDot.position.copy(h[0].point); showDot = true; } return; }
        if (c.userData.side !== 'left' && ab.length) { const aH = raycaster.intersectObjects(ab, false); if (aH.length) { aimDot.position.copy(aH[0].point); aimDot.material.color.setHex(0xfbbf24); showDot = true; return; } }
        if (c.userData.side !== 'right' && pb.length) { const pH = raycaster.intersectObjects(pb, false); if (pH.length) { aimDot.position.copy(pH[0].point); aimDot.material.color.setHex(0xc084fc); showDot = true; return; } }
        if (visUi.length) { const uH = raycaster.intersectObjects(visUi, false); if (uH.length) { aimDot.position.copy(uH[0].point); aimDot.material.color.setHex(0x38bdf8); showDot = true; return; } }
        if (tool === 'select' || tool === 'delete') { const eH = raycaster.intersectObjects([editsGroup, portalsGroup, holoLab.group, roomGroup], true); const hit = eH.find(x => findEditableFromHit(x.object)); if (hit) { aimDot.position.copy(hit.point); aimDot.material.color.setHex(tool === 'delete' ? 0xf43f5e : 0x38bdf8); showDot = true; return; } }
        if (!gunActive && tool !== 'holo_grab' && cbM.length) { const cH = raycaster.intersectObjects(cbM, false); if (cH.length) { aimDot.position.copy(cH[0].point); aimDot.material.color.set(cH[0].object.userData.boardApi.getActiveColor()); showDot = true; return; } }
        if (!gunActive && tool !== 'holo_grab' && !showRet && !tabletSys.ui.passthrough && env && !env.isFreeRoamSpace && !env.isEdenBuildSpace && G.getState().settings.floorTeleport !== false && raycaster.ray.direction.y > -0.58) { const fH = raycaster.intersectObjects(env.floorMeshes, false); if (fH.length && fH[0].distance > 1.2 && fH[0].distance < 16) { const p = fH[0].point; if (isWalkable(p.x, p.z)) { reticle.position.set(p.x, p.y + 0.04, p.z); showRet = true; } } }
      });
      reticle.visible = showRet; aimDot.visible = showDot;
      hands.forEach(hand => {
        if (!skeletonHands.isHandRaised(hand.userData.side, headW.y)) { if (hand.userData.fingerBoard) { hand.userData.fingerBoard.endStroke(); hand.userData.fingerBoard = null; } return; }
        const idx = hand.joints?.['index-finger-tip'];
        if (idx && idx.visible && idx.position.lengthSq() > 0.0001) {
          idx.getWorldPosition(tipW); let tCb = null;
          if (!gunActive && tool === 'pointer') { for (const cb of getAllChalkboards()) { localPt.copy(tipW); cb.mesh.worldToLocal(localPt); if (Math.abs(localPt.z) < 0.055 && Math.abs(localPt.x) <= cb.width / 2 && Math.abs(localPt.y) <= cb.height / 2) { const uv = { x: localPt.x / cb.width + 0.5, y: localPt.y / cb.height + 0.5 }; if (hand.userData.fingerBoard !== cb) { cb.beginStroke(uv); hand.userData.fingerBoard = cb; } else cb.moveStroke(uv); tCb = cb; break; } } }
          if (!tCb && hand.userData.fingerBoard) { hand.userData.fingerBoard.endStroke(); hand.userData.fingerBoard = null; }
        }
      });
    }
    renderer.render(scene, camera);
  } catch (err) { setStatus('LOOP ERR: ' + (err?.message || err)); }
});