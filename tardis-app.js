import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createProceduralTextures, makePanelTex } from './textures.js?v=31';
import { buildSpaceEnvironment } from './environments.js?v=41';
import { createChalkboardSystem } from './chalkboard.js?v=31';
import { createTabletSystem } from './tablet-os.js?v=50';
import { createPortalGunModel, createPortalMesh, playPortalSound } from './portal-gun.js?v=41';
import { createRoomScanner } from './room-scanner.js?v=50';
import { createHoloLab } from './holo-lab.js?v=50';

const G = window.TardisGraph;
const tex = createProceduralTextures();

let audioCtx = null, humGain = null;
function ensureAudio() { try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {}); } catch {} }
function playTone(freq = 540, dur = 0.07, type = 'sine') {
  try {
    ensureAudio(); if (!audioCtx) return;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    g.gain.setValueAtTime(0.06, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g); g.connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch {}
}
function playVworp() {
  try {
    ensureAudio(); if (!audioCtx) return;
    const now = audioCtx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.95;
      const osc = audioCtx.createOscillator(), flt = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(82, t); osc.frequency.linearRampToValueAtTime(118, t + 0.45); osc.frequency.linearRampToValueAtTime(76, t + 0.9);
      flt.type = 'bandpass'; flt.Q.value = 4.5; flt.frequency.setValueAtTime(180, t); flt.frequency.exponentialRampToValueAtTime(920, t + 0.45); flt.frequency.exponentialRampToValueAtTime(160, t + 0.9);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
      osc.connect(flt); flt.connect(g); g.connect(audioCtx.destination); osc.start(t); osc.stop(t + 0.94);
    }
  } catch {}
}
function syncAmbientHum() {
  const want = G.getState().settings.ambientAudio;
  try {
    if (want) {
      ensureAudio(); if (!audioCtx) return;
      if (!humGain) {
        const o1 = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), flt = audioCtx.createBiquadFilter();
        humGain = audioCtx.createGain(); o1.type = 'sine'; o1.frequency.value = 64; o2.type = 'triangle'; o2.frequency.value = 128.5;
        flt.type = 'lowpass'; flt.frequency.value = 210; humGain.gain.value = 0.028;
        o1.connect(flt); o2.connect(flt); flt.connect(humGain); humGain.connect(audioCtx.destination); o1.start(); o2.start();
      } else humGain.gain.setTargetAtTime(0.028, audioCtx.currentTime, 0.3);
    } else if (humGain) humGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
  } catch {}
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); setStatus('WebGL paused'); });

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0806);
const mrLight = new THREE.HemisphereLight(0xfffbeb, 0x334155, 1.35); mrLight.visible = false; scene.add(mrLight);
const mrDir = new THREE.DirectionalLight(0xffffff, 1.1); mrDir.position.set(2, 5, 3); mrDir.visible = false; scene.add(mrDir);
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 140); camera.position.set(0, 1.75, 4.2);
const playerRig = new THREE.Group(); playerRig.add(camera); scene.add(playerRig);
const controls2d = new OrbitControls(camera, renderer.domElement); controls2d.target.set(0, 1.5, 0); controls2d.enableDamping = true;

const roomGroup = new THREE.Group(), loftGroup = new THREE.Group(), worldModelGroup = new THREE.Group(), editsGroup = new THREE.Group(), portalsGroup = new THREE.Group(), measureGroup = new THREE.Group();
scene.add(roomGroup, loftGroup, worldModelGroup, editsGroup, portalsGroup, measureGroup);

let env = null, savedBgHex = 0x0b0806, savedFog = null;
let warpTimer = 0, pendingWarpDest = null, spawnedBoards = [], activePortals = [];
let measureStartPt = null, liveSketchPts = null, liveSketchLine = null, sketchCtrl = null, portalCooldownUntil = 0;
let currentDockUrl = 'https://badpeachring.github.io/App-Forge/';

const levelGrp = new THREE.Group(); levelGrp.visible = false;
const lvlBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.03), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.5 }));
const lvlBubble = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
lvlBubble.position.set(0, 0.025, 0.018); levelGrp.add(lvlBody, lvlBubble); scene.add(levelGrp);
const portalGun = createPortalGunModel(); scene.add(portalGun.group);
const tabletSys = createTabletSystem({ graph: G, onAction: handleAction, onSound: playTone });
scene.add(tabletSys.handTabletGroup, tabletSys.wallGroup);

// Iron Man Modules: Quest 3 Native Room Scanner (locked to playerRig/real floor!) + Hologram Lab
const roomScanner = createRoomScanner({ onStatus: setStatus });
playerRig.add(roomScanner.group);
const holoLab = createHoloLab({ onStatus: setStatus, onSound: playTone });
scene.add(holoLab.group);

function setStatus(msg) {
  tabletSys.ui.measureText = String(msg).slice(0, 34);
  tabletSys.ui.scanSummary = roomScanner.getSummary();
  tabletSys.ui.holoSummary = holoLab.getInspectedName();
  const a = holoLab.getActive();
  tabletSys.ui.explodePct = a ? Math.round(a.explodeTarget * 100) : 0;
  tabletSys.redrawAll();
}
function activeSpaceKey() { return tabletSys.ui.passthrough ? 'passthrough_mr' : G.getState().currentSpaceId; }
function getHeadPose() { const pos = new THREE.Vector3(), dir = new THREE.Vector3(); camera.getWorldPosition(pos); camera.getWorldDirection(dir); return { pos, dir }; }
function getSpawnPointAhead(dist = 0.85) {
  const { pos, dir } = getHeadPose();
  return pos.clone().addScaledVector(dir, dist);
}
function isWalkable(x, z) {
  if (tabletSys.ui.passthrough) return true;
  if (!env) return false;
  const r = Math.hypot(x, z);
  if (r >= env.bounds.minR && r <= env.bounds.maxR) return true;
  if (env.bounds.loftAccess && x > 5.5 && x < 26.0 && Math.abs(z) < 10.0) return true;
  if (env.bounds.officeAccess && x < -5.5 && x > -17.3 && Math.abs(z) < 3.8) return true;
  return false;
}
function syncPortalGunDisplay() {
  const tool = tabletSys.ui.activeTool;
  const show = tool === 'portal_gun' || tool === 'portal_erase';
  portalGun.group.visible = show && renderer.xr.isPresenting;
  if (show) portalGun.setMode(tool, G.getSpace(G.getState().selectedDestId).name);
}

// === OFFICE BROWSER & APP FORGE DOCK ===
function renderOfficeDockLists() {
  const appsEl = document.getElementById('dockAppsList'), sitesEl = document.getElementById('dockSitesList');
  if (!appsEl || !sitesEl) return;
  appsEl.innerHTML = '';
  G.getMyApps().forEach(a => {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'p-2 rounded-xl bg-emerald-950/70 border border-emerald-400/45 text-emerald-200 text-xs font-bold truncate text-left';
    b.textContent = a.name; b.onclick = () => openInOfficeDock(a.name, a.url, true); appsEl.appendChild(b);
  });
  sitesEl.innerHTML = '';
  G.getBookmarks().forEach(bm => {
    const row = document.createElement('div'); row.className = 'flex gap-1.5';
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'flex-1 p-2 rounded-xl bg-slate-900 border border-amber-400/35 text-amber-100 text-xs font-bold text-left truncate';
    b.textContent = bm.name + (bm.embed ? ' (Live)' : ' (Tab)'); b.onclick = () => openInOfficeDock(bm.name, bm.url, bm.embed);
    const del = document.createElement('button'); del.type = 'button'; del.className = 'px-2.5 rounded-xl bg-rose-950 border border-rose-500/40 text-rose-300 text-xs font-bold'; del.textContent = 'X';
    del.onclick = () => { G.removeBookmark(bm.id); renderOfficeDockLists(); if (G.getState().currentSpaceId === 'console_room') loadSpace('console_room', true); };
    row.append(b, del); sitesEl.appendChild(row);
  });
}
function openInOfficeDock(name, url, embed) {
  currentDockUrl = url; document.getElementById('dockActiveTitle').textContent = name + ' • ' + url;
  if (embed) { document.getElementById('officeDock').classList.remove('hidden'); document.getElementById('dockFrame').src = url; }
  else window.open(url, '_blank', 'noopener');
}
document.getElementById('officeDockBtn').onclick = () => { renderOfficeDockLists(); document.getElementById('officeDock').classList.remove('hidden'); };
document.getElementById('dockCloseBtn').onclick = () => document.getElementById('officeDock').classList.add('hidden');
document.getElementById('dockPopoutBtn').onclick = () => { if (currentDockUrl) window.open(currentDockUrl, '_blank', 'noopener'); };
document.getElementById('addSiteBtn').onclick = () => {
  const n = document.getElementById('newSiteName').value.trim(), u = document.getElementById('newSiteUrl').value.trim();
  if (!n || !u) return alert('Enter both a site label and URL.');
  G.addBookmark(n, u); document.getElementById('newSiteName').value = ''; document.getElementById('newSiteUrl').value = '';
  renderOfficeDockLists(); tabletSys.redrawAll(); if (G.getState().currentSpaceId === 'console_room') loadSpace('console_room', true);
};

// === INDEXEDDB 3D STORAGE ===
const gltfLoader = new GLTFLoader();
function openAssetDb() {
  return new Promise((res, rej) => {
    const req = indexedDB.open('tardis_loft_db', 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files'); };
    req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
  });
}
async function saveAssetBuffer(key, buf) {
  const db = await openAssetDb();
  return new Promise((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(buf, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
}
async function readAssetBuffer(key) {
  try {
    const db = await openAssetDb();
    return await new Promise(res => { const req = db.transaction('files', 'readonly').objectStore('files').get(key); req.onsuccess = () => res(req.result || null); req.onerror = () => res(null); });
  } catch { return null; }
}
function disposeGroup(grp) {
  grp.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map && !m.map.userData?.shared) m.map.dispose(); m.dispose(); }); }
  });
  while (grp.children.length) grp.remove(grp.children[0]);
}
function mountLoftBuffer(buf, label = 'Loft Scan') {
  disposeGroup(loftGroup);
  gltfLoader.parse(buf, '', gltf => {
    const model = gltf.scene, box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    model.position.set(9.4 + size.x * 0.5 - center.x, -box.min.y, -center.z); loftGroup.add(model);
    const l = new THREE.PointLight(0xfff1d6, 2.2, 18); l.position.set(12.5, 3.0, 0); loftGroup.add(l);
    syncModelVisibility(); setStatus(label + ' mounted!');
    document.getElementById('roomLabel').textContent = 'Console + Office + ' + label;
  }, err => alert('Loft .glb load error: ' + (err?.message || err)));
}
async function mountImportedWorld(sp) {
  disposeGroup(worldModelGroup); if (sp.type !== 'glb_world' || !sp.dbKey) return;
  setStatus('Loading ' + sp.name + '...');
  const buf = await readAssetBuffer(sp.dbKey); if (!buf) { setStatus('World file missing'); return; }
  gltfLoader.parse(buf, '', gltf => {
    const model = gltf.scene, box = new THREE.Box3().setFromObject(model), center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z); worldModelGroup.add(model);
    syncModelVisibility(); setStatus(sp.name + ' Ready!');
  }, err => setStatus('GLB ERR: ' + (err?.message || err)));
}
function syncModelVisibility() {
  const inMR = tabletSys.ui.passthrough, cur = G.getSpace(G.getState().currentSpaceId);
  loftGroup.visible = !inMR && cur.id === 'console_room';
  worldModelGroup.visible = !inMR && cur.type === 'glb_world';
}
async function bootSavedLoft() {
  const saved = await readAssetBuffer('loft_glb');
  if (saved) { mountLoftBuffer(saved, 'Saved Loft'); return; }
  try { const r = await fetch('./loft.glb', { method: 'HEAD' }); if (r.ok) mountLoftBuffer(await (await fetch('./loft.glb')).arrayBuffer(), 'Repo Loft'); } catch {}
}
document.getElementById('loftFileIn').addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  const buf = await f.arrayBuffer(); await saveAssetBuffer('loft_glb', buf); mountLoftBuffer(buf, f.name); e.target.value = '';
});
document.getElementById('worldFileIn').addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  const buf = await f.arrayBuffer(), dbKey = 'glb_' + Date.now().toString(36);
  await saveAssetBuffer(dbKey, buf); const sp = G.addImportedWorld(f.name, dbKey); loadSpace(sp.id, false); e.target.value = '';
});
document.getElementById('holoFileIn').addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  const buf = await f.arrayBuffer();
  holoLab.spawnGlbHologram(buf, f.name, getSpawnPointAhead(1.0));
  tabletSys.ui.activeTool = 'holo_grab'; tabletSys.redrawAll(); e.target.value = '';
});

// === PORTALS & EDITS ===
function rebuildPortalsForSpace() {
  disposeGroup(portalsGroup); activePortals = [];
  const key = activeSpaceKey();
  G.getPortals(key).forEach(pData => {
    const pm = createPortalMesh({ portalData: pData, destSpace: G.getSpace(pData.destId), onEnter: d => warpViaPortal(d), onRemove: pid => { G.removePortal(key, pid); ensureAudio(); playPortalSound(audioCtx, true); rebuildPortalsForSpace(); setStatus('Portal closed'); } });
    portalsGroup.add(pm.group); activePortals.push(pm);
  });
}
function warpViaPortal(destId) {
  ensureAudio(); playPortalSound(audioCtx, false); portalCooldownUntil = performance.now() + 2800;
  if (tabletSys.ui.passthrough) setPassthrough(false);
  loadSpace(destId, false); setStatus('Portaled -> ' + G.getSpace(destId).name);
}
function firePortalGun(ray) {
  const curKey = activeSpaceKey();
  let destId = G.getState().selectedDestId;
  if (destId === curKey) destId = (G.getSpaces().find(s => s.id !== curKey) || G.getSpaces()[0]).id;
  const targets = [];
  if (roomScanner.group.visible) targets.push(roomScanner.group);
  if (!tabletSys.ui.passthrough) { targets.push(roomGroup); if (loftGroup.visible) targets.push(loftGroup); if (worldModelGroup.visible) targets.push(worldModelGroup); }
  const hits = targets.length ? raycaster.intersectObjects(targets, true).filter(h => h.object.isMesh && h.face && !h.object.userData?.isUiPanel && !h.object.userData?.isPortal) : [];
  let pos, quat; const dummy = new THREE.Object3D(), { pos: headPos } = getHeadPose();
  if (hits.length && hits[0].distance < 18) {
    const h = hits[0], n = h.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld)).normalize();
    if (n.dot(ray.direction) > 0) n.negate();
    if (Math.abs(n.y) < 0.65) { n.y = 0; n.normalize(); pos = h.point.clone().addScaledVector(n, 0.065); pos.y = Math.max(1.12, Math.min(2.35, pos.y)); dummy.position.copy(pos); dummy.lookAt(pos.clone().add(n)); quat = dummy.quaternion.clone(); }
    else { pos = h.point.clone(); pos.y = 1.15; dummy.position.copy(pos); dummy.lookAt(headPos.x, 1.15, headPos.z); quat = dummy.quaternion.clone(); }
  } else { pos = ray.origin.clone().addScaledVector(ray.direction, 2.1); pos.y = Math.max(1.12, Math.min(2.2, pos.y)); dummy.position.copy(pos); dummy.lookAt(headPos.x, pos.y, headPos.z); quat = dummy.quaternion.clone(); }
  G.addPortal(curKey, { id: 'p_' + Date.now().toString(36), destId, pos: [+pos.x.toFixed(3), +pos.y.toFixed(3), +pos.z.toFixed(3)], quat: [+quat.x.toFixed(4), +quat.y.toFixed(4), +quat.z.toFixed(4), +quat.w.toFixed(4)] });
  ensureAudio(); playPortalSound(audioCtx, false); rebuildPortalsForSpace(); setStatus('Portal -> ' + G.getSpace(destId).name);
}
function rebuildEditsForSpace() {
  disposeGroup(editsGroup); spawnedBoards = [];
  const key = activeSpaceKey();
  G.getSketches(key).forEach(st => { if (!st.pts || st.pts.length < 2) return; const vecs = st.pts.map(p => new THREE.Vector3(p[0], p[1], p[2])); editsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vecs), Math.max(8, vecs.length * 2), 0.008, 6, false), new THREE.MeshBasicMaterial({ color: st.color || '#fbbf24' }))); });
  G.getProps(key).forEach((pr, idx) => {
    if (pr.type === 'board') {
      const cb = createChalkboardSystem({ boardId: key + '_b' + idx, graph: G, woodTex: tex.walnutWood, onSound: playTone });
      cb.group.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); cb.group.rotation.y = pr.rotY || 0; cb.group.scale.setScalar(0.82); editsGroup.add(cb.group); spawnedBoards.push(cb);
    } else if (pr.type === 'desk') {
      const d = new THREE.Group(); const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.78), new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.6 })); top.position.y = 0.82; d.add(top);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
      [[-0.68, -0.32], [0.68, -0.32], [-0.68, 0.32], [0.68, 0.32]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), legMat); l.position.set(x, 0.4, z); d.add(l); });
      d.position.set(pr.pos[0], pr.pos[1], pr.pos[2]); d.rotation.y = pr.rotY || 0; editsGroup.add(d);
    }
  });
}
function setPassthrough(on) {
  tabletSys.ui.passthrough = on; roomGroup.visible = !on; mrLight.visible = on; mrDir.visible = on; syncModelVisibility();
  if (on) {
    scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0);
    playerRig.position.set(0, 0, 0); playerRig.rotation.set(0, 0, 0);
    roomScanner.setVisible(true); tabletSys.ui.scanVisible = true;
    const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir);
    document.getElementById('roomLabel').textContent = 'AR LAB • Passthrough + Room Scan';
  } else {
    roomScanner.setVisible(false); tabletSys.ui.scanVisible = false;
    scene.background = new THREE.Color(savedBgHex); scene.fog = savedFog; renderer.setClearColor(savedBgHex, 1);
    if (renderer.xr.isPresenting) playerRig.position.y = G.getState().settings.seatedBoost;
    tabletSys.wallGroup.visible = false; tabletSys.ui.wallVisible = false;
    document.getElementById('roomLabel').textContent = G.getSpace(G.getState().currentSpaceId).name;
  }
  rebuildEditsForSpace(); rebuildPortalsForSpace(); tabletSys.redrawAll();
}
function loadSpace(spaceId, keepPos = false) {
  disposeGroup(roomGroup); disposeGroup(worldModelGroup); G.setCurrentSpace(spaceId);
  const sp = G.getSpace(spaceId);
  env = buildSpaceEnvironment({ scene, roomGroup, space: sp, graph: G, tex, onAction: handleAction, onSound: playTone });
  savedBgHex = scene.background ? scene.background.getHex() : 0x0b0806; savedFog = scene.fog;
  if (sp.type === 'glb_world') mountImportedWorld(sp);
  syncModelVisibility();
  if (tabletSys.ui.passthrough) { roomGroup.visible = false; scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0); }
  else document.getElementById('roomLabel').textContent = sp.name;
  if (!keepPos) {
    playerRig.position.set(env.spawn.x, renderer.xr.isPresenting ? G.getState().settings.seatedBoost : 0, env.spawn.z); playerRig.rotation.set(0, 0, 0);
    if (!renderer.xr.isPresenting) { camera.position.set(env.spawn.x, 1.85, env.spawn.z + 0.9); controls2d.target.set(0, 1.5, sp.type === 'studio' ? -3 : 0); }
  }
  rebuildEditsForSpace(); rebuildPortalsForSpace(); syncPortalGunDisplay(); tabletSys.redrawAll();
}

async function handleAction(action, payload) {
  try {
    const st = G.getState();
    // === IRON MAN LAB ACTIONS ===
    if (action === 'scan_room') {
      if (!tabletSys.ui.passthrough) setPassthrough(true);
      tabletSys.ui.scanVisible = true;
      await roomScanner.triggerQuestCapture(renderer.xr.getSession());
      setStatus(roomScanner.getSummary());
    } else if (action === 'save_scan_room') {
      const buf = await roomScanner.exportGlbBuffer();
      const dbKey = 'scan_' + Date.now().toString(36);
      await saveAssetBuffer(dbKey, buf);
      const sp = G.addImportedWorld('Scanned Room ' + roomScanner.stats.floorSqFt + 'sf', dbKey);
      playTone(880, 0.14); setStatus('Saved -> ' + sp.name);
    } else if (action === 'export_scan_glb') {
      const buf = await roomScanner.exportGlbBuffer();
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }));
      a.download = 'quest-room-floorplan.glb'; a.click();
      playTone(760, 0.1); setStatus('Exported Floorplan .glb');
    } else if (action === 'spawn_watch') {
      holoLab.spawnBuiltInWatch(getSpawnPointAhead(0.75));
      tabletSys.ui.activeTool = 'holo_grab'; syncPortalGunDisplay(); setStatus('14-Part Watch Ready!');
    } else if (action === 'holo_clone') {
      holoLab.cloneActive(); setStatus('Cloned Hologram!');
    } else if (action === 'holo_explode') {
      holoLab.adjustExplode(payload); setStatus('Explode Updated');
    } else if (action === 'holo_xray') {
      holoLab.toggleXray(); setStatus('X-Ray Toggled');
    } else if (action === 'holo_scale') {
      holoLab.scaleActive(payload); setStatus('Scale Updated');
    } else if (action === 'holo_reset') {
      holoLab.resetActive(); setStatus('Parts Reassembled');
    } else if (action === 'holo_delete') {
      holoLab.deleteActive(); setStatus('Deleted Hologram');
    } else if (action === 'holo_export') {
      holoLab.exportActiveGlb();
    }
    // === NAVIGATION, PORTALS & SYSTEM ===
    else if (action === 'next_dest' || action === 'prev_dest') { const nx = G.cycleDest(action === 'next_dest' ? 1 : -1); playTone(620, 0.06); syncPortalGunDisplay(); setStatus('Target: ' + nx.name); }
    else if (action === 'select_dest') { G.setSelectedDest(payload); playTone(660, 0.06); syncPortalGunDisplay(); setStatus('Target: ' + G.getSpace(payload).name); }
    else if (action === 'forge_space') { const sp = G.forgeSpace(); playTone(860, 0.11); syncPortalGunDisplay(); setStatus('Forged: ' + sp.name); }
    else if (action === 'engage_flight') { if (tabletSys.ui.passthrough) setPassthrough(false); playVworp(); warpTimer = 3.1; pendingWarpDest = st.selectedDestId; setStatus('Engaging Flight...'); }
    else if (action === 'enter_dest') { if (tabletSys.ui.passthrough) setPassthrough(false); playVworp(); loadSpace(st.selectedDestId, false); }
    else if (action === 'return_tardis') { setPassthrough(false); playTone(520, 0.11, 'triangle'); loadSpace('console_room', false); }
    else if (action === 'jump_office') { if (tabletSys.ui.passthrough) setPassthrough(false); if (st.currentSpaceId !== 'console_room') loadSpace('console_room', false); playerRig.position.x = -11.4; playerRig.position.z = 0; playerRig.rotation.y = Math.PI / 2; playTone(620, 0.08); setStatus('Entered The Office'); }
    else if (action === 'jump_loft') { if (tabletSys.ui.passthrough) setPassthrough(false); if (st.currentSpaceId !== 'console_room') loadSpace('console_room', false); playerRig.position.x = 10.6; playerRig.position.z = 0; playerRig.rotation.y = -Math.PI / 2; playTone(620, 0.08); setStatus('Entered Loft Annex'); }
    else if (action === 'open_url' && payload) { playTone(720, 0.07); if (!renderer.xr.isPresenting) openInOfficeDock(payload.name, payload.url, !!payload.embed); else { window.open(payload.url, '_blank'); setStatus('Tab: ' + payload.name.slice(0, 14)); } }
    else if (action === 'cycle_mood') { G.cycleMood(); playTone(580, 0.07); if (!tabletSys.ui.passthrough) loadSpace(st.currentSpaceId, true); else tabletSys.redrawAll(); }
    else if (action === 'toggle_audio') { G.setSetting('ambientAudio', !st.settings.ambientAudio); syncAmbientHum(); playTone(460, 0.06); tabletSys.redrawAll(); }
    else if (action === 'toggle_seated') { const next = st.settings.seatedBoost > 0.1 ? 0.0 : 0.42; G.setSetting('seatedBoost', next); if (renderer.xr.isPresenting && !tabletSys.ui.passthrough) playerRig.position.y = next; playTone(500, 0.06); tabletSys.redrawAll(); }
    else if (action === 'height_delta') { const next = Math.max(0, Math.min(0.8, +(st.settings.seatedBoost + payload).toFixed(2))); G.setSetting('seatedBoost', next); if (renderer.xr.isPresenting && !tabletSys.ui.passthrough) playerRig.position.y = next; playTone(500, 0.05); tabletSys.redrawAll(); }
    else if (action === 'toggle_turn') { G.setSetting('smoothTurn', !st.settings.smoothTurn); playTone(520, 0.06); tabletSys.redrawAll(); }
    else if (action === 'backup_data') { G.exportSnapshot(); playTone(740, 0.08); setStatus('Backup JSON Saved'); }
    else if (action === 'toggle_passthrough') { playTone(620, 0.08); setPassthrough(!tabletSys.ui.passthrough); }
    else if (action === 'toggle_wall') { playTone(540, 0.06); if (tabletSys.wallGroup.visible) { tabletSys.wallGroup.visible = false; tabletSys.ui.wallVisible = false; tabletSys.redrawAll(); } else { const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir); } }
    else if (action === 'summon_wall') { playTone(580, 0.06); const { pos, dir } = getHeadPose(); tabletSys.summonWall(pos, dir); }
    else if (action === 'cycle_wall_scale') { const sc = [0.8, 1.0, 1.25]; tabletSys.ui.wallScale = sc[(sc.indexOf(tabletSys.ui.wallScale) + 1) % sc.length]; tabletSys.wallGroup.scale.setScalar(tabletSys.ui.wallScale); playTone(520, 0.05); tabletSys.redrawAll(); }
    else if (action === 'set_tool') { tabletSys.ui.activeTool = payload; measureStartPt = null; playTone(payload === 'portal_gun' ? 760 : 600, 0.07); syncPortalGunDisplay(); tabletSys.redrawAll(); }
    else if (action === 'cycle_sketch_color') { tabletSys.ui.sketchColorIdx = (tabletSys.ui.sketchColorIdx + 1) % tabletSys.SKETCH_COLORS.length; playTone(640, 0.05); tabletSys.redrawAll(); }
    else if (action === 'toggle_level') { tabletSys.ui.levelActive = !tabletSys.ui.levelActive; levelGrp.visible = tabletSys.ui.levelActive; playTone(560, 0.06); tabletSys.redrawAll(); }
    else if (action === 'spawn_board' || action === 'spawn_desk') {
      const { pos, dir } = getHeadPose(); dir.y = 0; if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize();
      G.addProp(activeSpaceKey(), { type: action === 'spawn_board' ? 'board' : 'desk', pos: [+(pos.x + dir.x * 1.8).toFixed(2), 0, +(pos.z + dir.z * 1.8).toFixed(2)], rotY: +Math.atan2(-dir.x, -dir.z).toFixed(2) });
      playTone(760, 0.09); rebuildEditsForSpace();
    } else if (action === 'undo_edit') { const key = activeSpaceKey(); if (!G.undoSketch(key)) G.undoProp(key); clearMeasureVisuals(); playTone(320, 0.08); rebuildEditsForSpace(); }
    else if (action === 'toggle_tablet') { tabletSys.ui.visible = !tabletSys.ui.visible; tabletSys.handTabletGroup.visible = tabletSys.ui.visible; playTone(460, 0.06); }
  } catch (err) { setStatus('ERR: ' + (err?.message || err)); }
}

const reticle = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 24), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })); reticle.rotation.x = -Math.PI / 2; reticle.visible = false; scene.add(reticle);
const aimDot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); aimDot.visible = false; scene.add(aimDot);
function clearMeasureVisuals() { disposeGroup(measureGroup); measureStartPt = null; }
function placeMeasurePoint(pt) {
  if (!measureStartPt) { clearMeasureVisuals(); measureStartPt = pt.clone(); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfbbf24 })); dot.position.copy(pt); measureGroup.add(dot); playTone(620, 0.06); setStatus('Point A set — tap Point B'); }
  else {
    const meters = measureStartPt.distanceTo(pt), inches = meters * 39.3701, ft = Math.floor(inches / 12), remIn = (inches % 12).toFixed(1);
    const label = ft + 'ft ' + remIn + 'in (' + meters.toFixed(2) + 'm)';
    const dotB = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); dotB.position.copy(pt); measureGroup.add(dotB);
    measureGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([measureStartPt, pt]), new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex(label, inches.toFixed(1) + ' in', '#38bdf8', '#090d16'), side: THREE.DoubleSide }));
    badge.position.lerpVectors(measureStartPt, pt, 0.5); badge.position.y += 0.09; badge.lookAt(getHeadPose().pos); measureGroup.add(badge);
    measureStartPt = null; playTone(840, 0.09); setStatus(label);
  }
}
function startAirSketch(startPt, ctrl) { liveSketchPts = [startPt.clone()]; sketchCtrl = ctrl; liveSketchLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(liveSketchPts), new THREE.LineBasicMaterial({ color: tabletSys.SKETCH_COLORS[tabletSys.ui.sketchColorIdx] })); scene.add(liveSketchLine); }
function finishAirSketch() {
  if (!liveSketchPts) return;
  scene.remove(liveSketchLine); liveSketchLine.geometry.dispose(); liveSketchLine.material.dispose();
  if (liveSketchPts.length >= 2) { G.addSketch(activeSpaceKey(), { color: tabletSys.SKETCH_COLORS[tabletSys.ui.sketchColorIdx], pts: liveSketchPts.map(v => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]) }); rebuildEditsForSpace(); }
  liveSketchPts = null; liveSketchLine = null; sketchCtrl = null;
}

const handFactory = new XRHandModelFactory(), raycaster = new THREE.Raycaster(), tempMat = new THREE.Matrix4();
const controllers = [], grips = [], hands = [];
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i), lineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65 });
  ctrl.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -5)]), lineMat));
  ctrl.userData = { side: i === 0 ? 'left' : 'right', lineMat, drawingBoard: null };
  ctrl.addEventListener('connected', e => { if (e.data?.handedness) ctrl.userData.side = e.data.handedness; });
  ctrl.addEventListener('selectstart', () => onRaySelectStart(ctrl));
  ctrl.addEventListener('selectend', () => {
    holoLab.releaseGrab(ctrl);
    if (ctrl.userData.drawingBoard) { ctrl.userData.drawingBoard.endStroke(); ctrl.userData.drawingBoard = null; }
    if (sketchCtrl === ctrl) finishAirSketch();
  });
  playerRig.add(ctrl); controllers.push(ctrl);
  const grip = renderer.xr.getControllerGrip(i); grip.userData = { side: i === 0 ? 'left' : 'right', connected: false };
  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.11, 8), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 })); wand.rotation.x = Math.PI / 2;
  const tipRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 14), new THREE.MeshBasicMaterial({ color: 0xfbbf24 })); tipRing.position.z = -0.055; grip.add(wand, tipRing);
  grip.addEventListener('connected', e => { grip.userData.connected = true; if (e.data?.handedness) grip.userData.side = e.data.handedness; });
  grip.addEventListener('disconnected', () => { grip.userData.connected = false; });
  playerRig.add(grip); grips.push(grip);
  const hand = renderer.xr.getHand(i); hand.userData = { side: i === 0 ? 'left' : 'right', midPinch: false, ringPinch: false, fingerBoard: null };
  hand.addEventListener('connected', e => { if (e.data?.handedness) hand.userData.side = e.data.handedness; });
  hand.add(handFactory.createHandModel(hand, 'spheres')); playerRig.add(hand); hands.push(hand);
}

function getVisibleUiPanels() { return tabletSys.panels.filter(p => { let c = p; while (c) { if (!c.visible) return false; c = c.parent; } return true; }); }
function getAllChalkboards() { const list = spawnedBoards.map(b => b.boardApi); if (!tabletSys.ui.passthrough && env) env.chalkboards.forEach(c => list.push(c)); return list; }
function getAllButtons() { const list = []; activePortals.forEach(pm => list.push(pm.hitMesh, pm.closeBtn)); spawnedBoards.forEach(b => b.buttons.forEach(btn => list.push(btn))); if (!tabletSys.ui.passthrough && env) env.interactables.forEach(btn => list.push(btn)); return list; }
function castFromCtrl(ctrl) { tempMat.identity().extractRotation(ctrl.matrixWorld); raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld); raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat); }
function onRaySelectStart(ctrl) {
  try {
    castFromCtrl(ctrl);
    const uiHits = raycaster.intersectObjects(getVisibleUiPanels(), false);
    if (uiHits.length && uiHits[0].uv) { uiHits[0].object.userData.handleUv(uiHits[0].uv); return; }
    if (tabletSys.ui.activeTool === 'holo_grab') {
      if (holoLab.tryGrab(ctrl, raycaster)) return;
    }
    if (tabletSys.ui.activeTool === 'portal_erase') { const pHits = raycaster.intersectObjects(activePortals.map(p => p.hitMesh), false); if (pHits.length && pHits[0].object.userData.onErase) { pHits[0].object.userData.onErase(); return; } }
    if (tabletSys.ui.activeTool === 'portal_gun') { firePortalGun(raycaster.ray); return; }
    const cbHits = raycaster.intersectObjects(getAllChalkboards().map(b => b.mesh), false);
    if (cbHits.length && cbHits[0].uv) { const api = cbHits[0].object.userData.boardApi; api.beginStroke(cbHits[0].uv); ctrl.userData.drawingBoard = api; return; }
    const bHits = raycaster.intersectObjects(getAllButtons(), false);
    if (bHits.length && bHits[0].object.userData.onActivate) { bHits[0].object.userData.onActivate(); return; }
    if (tabletSys.ui.activeTool === 'sketch') { startAirSketch(raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.22), ctrl); return; }
    if (tabletSys.ui.activeTool === 'measure') {
      const surfaces = [];
      if (roomScanner.group.visible) surfaces.push(roomScanner.group);
      if (!tabletSys.ui.passthrough && env) env.floorMeshes.forEach(m => surfaces.push(m));
      const sHits = surfaces.length ? raycaster.intersectObjects(surfaces, true).filter(h => h.object.isMesh) : [];
      placeMeasurePoint(sHits.length ? sHits[0].point : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.35)); return;
    }
    if (!tabletSys.ui.passthrough && env) { const fHits = raycaster.intersectObjects(env.floorMeshes, false); if (fHits.length && fHits[0].distance < 20) { const p = fHits[0].point; if (isWalkable(p.x, p.z)) { playerRig.position.x = p.x; playerRig.position.z = p.z; playTone(320, 0.05); } } }
  } catch (err) { setStatus('SEL ERR: ' + (err?.message || err)); }
}

const ptr = new THREE.Vector2(); let mouseBoard = null;
const setPtr = e => { ptr.x = (e.clientX / window.innerWidth) * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1; };
renderer.domElement.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting || !env) return;
  setPtr(e); raycaster.setFromCamera(ptr, camera);
  const uiHits = raycaster.intersectObjects(getVisibleUiPanels(), false); if (uiHits.length && uiHits[0].uv) { uiHits[0].object.userData.handleUv(uiHits[0].uv); return; }
  const cbHits = raycaster.intersectObjects(getAllChalkboards().map(b => b.mesh), false); if (cbHits.length && cbHits[0].uv) { controls2d.enabled = false; mouseBoard = cbHits[0].object.userData.boardApi; mouseBoard.beginStroke(cbHits[0].uv); return; }
  const bHits = raycaster.intersectObjects(getAllButtons(), false); if (bHits.length && bHits[0].object.userData.onActivate) bHits[0].object.userData.onActivate();
});
renderer.domElement.addEventListener('pointermove', e => { if (!mouseBoard || renderer.xr.isPresenting) return; setPtr(e); raycaster.setFromCamera(ptr, camera); const hits = raycaster.intersectObject(mouseBoard.mesh, false); if (hits.length && hits[0].uv) mouseBoard.moveStroke(hits[0].uv); });
const stopMouse = () => { if (mouseBoard) { mouseBoard.endStroke(); mouseBoard = null; controls2d.enabled = true; } };
window.addEventListener('pointerup', stopMouse); window.addEventListener('pointercancel', stopMouse);

async function launchXR(startInPassthrough = false) {
  if (!navigator.xr) return alert('Open on Meta Quest 3 Browser for VR & AR Lab.');
  try {
    ensureAudio(); document.getElementById('officeDock').classList.add('hidden');
    const arOk = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    const session = await navigator.xr.requestSession(arOk ? 'immersive-ar' : 'immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'plane-detection', 'mesh-detection', 'hit-test', 'anchors']
    });
    document.getElementById('hud2d').classList.add('hidden'); document.getElementById('gestureBar').classList.add('hidden');
    session.addEventListener('end', () => { document.getElementById('hud2d').classList.remove('hidden'); document.getElementById('gestureBar').classList.remove('hidden'); playerRig.position.y = 0; portalGun.group.visible = false; setPassthrough(false); });
    await renderer.xr.setSession(session);
    syncAmbientHum(); setPassthrough(startInPassthrough); syncPortalGunDisplay();
  } catch (err) { alert('XR Error: ' + err.message); }
}
document.getElementById('vrBtn').onclick = () => launchXR(false);
document.getElementById('mrBtn').onclick = () => launchXR(true);
document.getElementById('exportBtn2d').onclick = () => G.exportSnapshot();
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const tipW = new THREE.Vector3(), localPt = new THREE.Vector3(), btnW = new THREE.Vector3(), anchorW = new THREE.Vector3(), headW = new THREE.Vector3(), qTmp = new THREE.Quaternion(), eulTmp = new THREE.Euler();
let lastNow = performance.now(), frames = 0, lastFps = lastNow, lastPoke = 0, snapLatched = false, xBtnLatched = false, bBtnLatched = false;

loadSpace(G.getState().currentSpaceId);
bootSavedLoft();
G.fetchMyApps().then(() => { renderOfficeDockLists(); tabletSys.redrawAll(); if (G.getState().currentSpaceId === 'console_room') loadSpace('console_room', true); });
setInterval(() => tabletSys.tickTimer(), 1000);

renderer.setAnimationLoop((now, frame) => {
  try {
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now; frames++;
    if (now - lastFps > 1500) {
      const nextFps = Math.round((frames * 1000) / (now - lastFps)); frames = 0; lastFps = now;
      tabletSys.ui.fps = nextFps;
      tabletSys.ui.scanSummary = roomScanner.getSummary();
      if (renderer.xr.isPresenting) tabletSys.redrawAll();
    }
    // Update Quest 3 Native Room Scanner + Iron Man Holograms + Portals
    if (frame) roomScanner.update(frame, renderer.xr.getReferenceSpace());
    holoLab.update(now, dt);
    activePortals.forEach(pm => { pm.vortex.rotation.z -= dt * 2.2; });

    let warpPower = 0;
    if (warpTimer > 0) { warpTimer -= dt; warpPower = Math.sin(Math.max(0, warpTimer / 3.1) * Math.PI); if (warpTimer <= 0 && pendingWarpDest) { const dst = pendingWarpDest; pendingWarpDest = null; loadSpace(dst, false); } }
    if (!tabletSys.ui.passthrough) env?.update(now, dt, warpPower);

    if (!renderer.xr.isPresenting) {
      controls2d.update(); tabletSys.handTabletGroup.visible = false; portalGun.group.visible = false; reticle.visible = false; aimDot.visible = false;
    } else {
      camera.getWorldPosition(headW);
      if (now > portalCooldownUntil && activePortals.length) {
        for (const pm of activePortals) { const dx = headW.x - pm.group.position.x, dz = headW.z - pm.group.position.z; if (Math.hypot(dx, dz) < 0.68 && Math.abs(headW.y - pm.group.position.y) < 1.35) { warpViaPortal(pm.portalData.destId); break; } }
      }
      const session = renderer.xr.getSession();
      if (session && env) {
        for (const src of session.inputSources) {
          const gp = src.gamepad; if (!gp || !gp.axes) continue;
          const ax = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0), ay = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] || 0);
          if (src.handedness === 'left') {
            const xP = !!(gp.buttons && gp.buttons[4] && gp.buttons[4].pressed); if (xP && !xBtnLatched) handleAction('toggle_tablet'); xBtnLatched = xP;
            if (!tabletSys.ui.passthrough && (Math.abs(ax) > 0.14 || Math.abs(ay) > 0.14)) {
              camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 0.0001) fwd.normalize(); right.crossVectors(fwd, up).normalize();
              const spd = 2.85 * dt, nx = playerRig.position.x + (fwd.x * -ay + right.x * ax) * spd, nz = playerRig.position.z + (fwd.z * -ay + right.z * ax) * spd;
              if (isWalkable(nx, nz)) { playerRig.position.x = nx; playerRig.position.z = nz; }
            }
          }
          if (src.handedness === 'right') {
            const bP = !!(gp.buttons && gp.buttons[5] && gp.buttons[5].pressed); if (bP && !bBtnLatched) handleAction('next_dest'); bBtnLatched = bP;
            if (!tabletSys.ui.passthrough) {
              if (G.getState().settings.smoothTurn) { if (Math.abs(ax) > 0.16) playerRig.rotation.y -= ax * 1.85 * dt; }
              else { if (Math.abs(ax) > 0.62 && !snapLatched) { playerRig.rotation.y += ax > 0 ? -Math.PI / 6 : Math.PI / 6; snapLatched = true; } else if (Math.abs(ax) < 0.25) snapLatched = false; }
              if (Math.abs(ay) > 0.35) { const nextY = Math.max(0, Math.min(0.8, playerRig.position.y - ay * 0.55 * dt)); playerRig.position.y = nextY; G.setSetting('seatedBoost', +nextY.toFixed(2)); }
            }
          }
        }
      }
      if (tabletSys.ui.visible && !tabletSys.ui.pinned) {
        let anchored = false;
        const lHand = hands.find(h => h.userData.side === 'left'), lWrist = lHand?.joints?.['wrist'];
        if (lWrist && lWrist.visible && lWrist.position.lengthSq() > 0.0001) { lWrist.getWorldPosition(anchorW); anchored = true; }
        else { const lGrip = grips.find(g => g.userData.side === 'left' && g.userData.connected) || grips[0]; if (lGrip) { lGrip.getWorldPosition(anchorW); if (anchorW.lengthSq() > 0.0001) anchored = true; } }
        if (anchored) { anchorW.y += 0.14; tabletSys.handTabletGroup.position.lerp(anchorW, 0.35); tabletSys.handTabletGroup.lookAt(headW); tabletSys.handTabletGroup.visible = true; }
      }
      const tool = tabletSys.ui.activeTool, gunActive = tool === 'portal_gun' || tool === 'portal_erase';
      portalGun.group.visible = gunActive;
      if (gunActive) { const rCtrl = controllers.find(c => c.userData.side === 'right') || controllers[1]; rCtrl.getWorldPosition(anchorW); rCtrl.getWorldQuaternion(qTmp); portalGun.group.position.copy(anchorW); portalGun.group.quaternion.copy(qTmp); }
      controllers.forEach(c => c.userData.lineMat.color.setHex(tool === 'portal_gun' ? 0x4ade80 : (tool === 'holo_grab' ? 0x22d3ee : (tool === 'portal_erase' ? 0xf43f5e : 0xfbbf24))));
      if (tabletSys.ui.levelActive) { const rCtrl = controllers.find(c => c.userData.side === 'right') || controllers[1]; rCtrl.getWorldPosition(anchorW); levelGrp.position.copy(anchorW); levelGrp.position.y += 0.09; rCtrl.getWorldQuaternion(qTmp); levelGrp.quaternion.copy(qTmp); eulTmp.setFromQuaternion(qTmp, 'YXZ'); const rollDeg = THREE.MathUtils.radToDeg(eulTmp.z); lvlBubble.position.x = THREE.MathUtils.clamp(-rollDeg * 0.006, -0.15, 0.15); lvlBubble.material.color.setHex(Math.abs(rollDeg) < 1.2 ? 0x22c55e : 0xf43f5e); levelGrp.visible = true; }

      let showReticle = false, showDot = false;
      const visUi = getVisibleUiPanels(), cbMeshes = getAllChalkboards().map(b => b.mesh);
      controllers.forEach(ctrl => {
        castFromCtrl(ctrl);
        if (sketchCtrl === ctrl && liveSketchPts) { const pt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 0.22); if (pt.distanceTo(liveSketchPts[liveSketchPts.length - 1]) > 0.012) { liveSketchPts.push(pt); liveSketchLine.geometry.setFromPoints(liveSketchPts); } return; }
        if (ctrl.userData.drawingBoard) { const hits = raycaster.intersectObject(ctrl.userData.drawingBoard.mesh, false); if (hits.length && hits[0].uv) { ctrl.userData.drawingBoard.moveStroke(hits[0].uv); aimDot.position.copy(hits[0].point); showDot = true; } return; }
        const uHits = raycaster.intersectObjects(visUi, false); if (uHits.length) { aimDot.position.copy(uHits[0].point); aimDot.material.color.setHex(0x38bdf8); showDot = true; return; }
        if (!gunActive && tool !== 'holo_grab' && cbMeshes.length) { const cHits = raycaster.intersectObjects(cbMeshes, false); if (cHits.length) { aimDot.position.copy(cHits[0].point); aimDot.material.color.set(cHits[0].object.userData.boardApi.getActiveColor()); showDot = true; return; } }
        if (!gunActive && tool !== 'holo_grab' && !showReticle && !tabletSys.ui.passthrough && env) { const fHits = raycaster.intersectObjects(env.floorMeshes, false); if (fHits.length && fHits[0].distance < 20) { const p = fHits[0].point; if (isWalkable(p.x, p.z)) { reticle.position.set(p.x, 0.025, p.z); showReticle = true; } } }
      });
      reticle.visible = showReticle; aimDot.visible = showDot;

      hands.forEach(hand => {
        const j = hand.joints; if (!j) return;
        const thumb = j['thumb-tip'], idx = j['index-finger-tip'], mid = j['middle-finger-tip'], ring = j['ring-finger-tip'];
        if (idx && idx.visible && idx.position.lengthSq() > 0.0001) {
          idx.getWorldPosition(tipW);
          if (now - lastPoke > 420) {
            for (const p of visUi) {
              if (p === tabletSys.panels[0] && hand.userData.side === 'left' && !tabletSys.ui.pinned) continue;
              localPt.copy(tipW); p.worldToLocal(localPt);
              if (Math.abs(localPt.z) < 0.042 && Math.abs(localPt.x) <= p.userData.width / 2 && Math.abs(localPt.y) <= p.userData.height / 2) { if (p.userData.handleUv({ x: localPt.x / p.userData.width + 0.5, y: localPt.y / p.userData.height + 0.5 })) { lastPoke = now; break; } }
            }
          }
          let touchedCb = null;
          if (!gunActive && tool !== 'holo_grab') {
            for (const cb of getAllChalkboards()) {
              localPt.copy(tipW); cb.mesh.worldToLocal(localPt);
              if (Math.abs(localPt.z) < 0.055 && Math.abs(localPt.x) <= cb.width / 2 && Math.abs(localPt.y) <= cb.height / 2) { const uv = { x: localPt.x / cb.width + 0.5, y: localPt.y / cb.height + 0.5 }; if (hand.userData.fingerBoard !== cb) { cb.beginStroke(uv); hand.userData.fingerBoard = cb; } else cb.moveStroke(uv); touchedCb = cb; break; }
            }
          }
          if (!touchedCb && hand.userData.fingerBoard) { hand.userData.fingerBoard.endStroke(); hand.userData.fingerBoard = null; }
          if (!touchedCb && !gunActive && tool !== 'holo_grab' && now - lastPoke > 500) { for (const b of getAllButtons()) { b.getWorldPosition(btnW); if (tipW.distanceTo(btnW) < 0.095) { lastPoke = now; b.userData.onActivate(); break; } } }
        }
        if (!tabletSys.ui.passthrough && thumb && mid && thumb.visible && mid.visible && thumb.position.lengthSq() > 0.0001) { const mp = thumb.position.distanceTo(mid.position) < 0.022; if (mp && !hand.userData.midPinch) { playerRig.rotation.y += hand.userData.side === 'left' ? Math.PI / 6 : -Math.PI / 6; playTone(440, 0.05); } hand.userData.midPinch = mp; }
        if (hand.userData.side === 'left' && thumb && ring && thumb.visible && ring.visible && thumb.position.lengthSq() > 0.0001) { const rp = thumb.position.distanceTo(ring.position) < 0.022; if (rp && !hand.userData.ringPinch) handleAction('toggle_tablet'); hand.userData.ringPinch = rp; }
      });
    }
    renderer.render(scene, camera);
  } catch (err) { setStatus('LOOP ERR: ' + (err?.message || err)); }
});