import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { PREFAB_LIST } from './prefab-catalog.js?v=75';
import { EXTRA_WORLD_PRESETS } from './extra-worlds.js?v=75';

let _ringLoader = null;
function getRingLoader() {
  if (!_ringLoader) {
    _ringLoader = new GLTFLoader();
    const d = new DRACOLoader();
    d.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    _ringLoader.setDRACOLoader(d);
  }
  return _ringLoader;
}

function scoreRingName(s) {
  const t = String(s || '').toLowerCase();
  if (/one[\s_-]*ring/.test(t)) return 100;
  if (/lord[\s_-]*of[\s_-]*the[\s_-]*rings|lotr|sauron|mordor/.test(t)) return 90;
  if (/\bring\b/.test(t) && !/campfire|boxing|portal|halo|key|saturn/.test(t)) return 40;
  return 0;
}

function readLocalAssetFallback(dbKey) {
  return new Promise(resolve => {
    if (!dbKey) return resolve(null);
    try {
      const req = indexedDB.open('tardis_loft_db', 1);
      req.onsuccess = () => {
        try {
          const g = req.result.transaction('files', 'readonly').objectStore('files').get(dbKey);
          g.onsuccess = () => resolve(g.result || null);
          g.onerror = () => resolve(null);
        } catch { resolve(null); }
      };
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

function scanDatabankForRing() {
  return new Promise(resolve => {
    try {
      const req = indexedDB.open('tardis_databank_v1', 2);
      req.onsuccess = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains('items')) return resolve([]);
          const g = db.transaction('items', 'readonly').objectStore('items').getAll();
          g.onsuccess = () => {
            const out = [];
            (g.result || []).forEach(it => {
              if (!it?.glbDbKey && !it?.glbDriveId) return;
              const sc = scoreRingName(it.name);
              if (sc > 0) out.push({ score: sc, name: it.name, dbKey: it.glbDbKey || '', driveFileId: it.glbDriveId || '', url: '' });
            });
            resolve(out);
          };
          g.onerror = () => resolve([]);
        } catch { resolve([]); }
      };
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

function makeRingRuneTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#a16207'); bg.addColorStop(0.5, '#facc15'); bg.addColorStop(1, '#854d0e');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#ffedd5'; g.shadowColor = '#f97316'; g.shadowBlur = 10; g.lineWidth = 3.2; g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = 16 + i * 31;
    g.beginPath();
    g.moveTo(x, 76);
    g.bezierCurveTo(x + 6, 36, x + 18, 36, x + 12, 86);
    g.quadraticCurveTo(x + 20, 62, x + 26, 52);
    g.stroke();
    if (i % 3 === 0) { g.beginPath(); g.arc(x + 14, 34, 2.5, 0, Math.PI * 2); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
  return t;
}

function makeTileTex(title, sub, accent, bg = '#0a0712') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 360;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 360);
  g.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 360; y += 12) g.fillRect(0, y, 512, 2);
  g.strokeStyle = accent; g.lineWidth = 12; g.strokeRect(10, 10, 492, 340);
  g.fillStyle = accent; g.fillRect(10, 10, 492, 22);
  g.fillStyle = '#ffffff'; g.font = '900 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(title || '').slice(0, 15), 256, sub ? 158 : 186);
  if (sub) {
    g.fillStyle = accent; g.font = 'bold 26px monospace';
    g.fillText(String(sub).slice(0, 22), 256, 236);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makeNavTex(label, accent, bg = '#120a19') {
  const c = document.createElement('canvas'); c.width = 320; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 320, 160);
  g.strokeStyle = accent; g.lineWidth = 10; g.strokeRect(6, 6, 308, 148);
  g.fillStyle = '#ffffff'; g.font = '900 42px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(label || ''), 160, 82);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makeHeaderTex(title, sub) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#09060f'; g.fillRect(0, 0, 768, 160);
  g.strokeStyle = '#f59e0b'; g.lineWidth = 8; g.strokeRect(4, 4, 760, 152);
  g.fillStyle = '#fde047'; g.font = '900 42px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(title || '').slice(0, 22), 384, 62);
  g.fillStyle = '#94a3b8'; g.font = 'bold 24px monospace';
  g.fillText(String(sub || '').slice(0, 30), 384, 118);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function tagOneRingTree(obj) {
  obj.traverse(o => { o.userData.isOneRingUI = true; o.userData.noPaint = true; });
}

export function createOneRingHub({ graph, scene, camera, renderer, playerRig, zeroG, skeletonHands = null, cloudVault = null, readAssetBuffer = null, saveAssetBuffer = null, heavyWorld = null, getHeadPose, scarletTerminal, scarletCore, funnelHub, onAction, onEnterPhone2D, onSound, onStatus }) {
  const $ = id => document.getElementById(id);
  let hubOpen = false;
  let hubPage = 'root';
  let attachMode = 'arm'; // 'arm' (locked to left forearm) | 'pin' (floating in room)
  let hubNeedsSnap = true;
  let travelPage = 0;
  let prefabPage = 0;
  let ringArmed = false;
  let wakeLevel = 0;
  let lastToggleMs = 0;
  let lastTileTapMs = 0;
  let fingerPressed = false;
  let leftTrigPrev = false;
  let customRingRoot = null;
  let customRingMats = [];
  let customRingName = '';
  let ringLoading = false;
  let lastLoadAttemptMs = 0;
  let lastPurgeMs = 0;

  // === 0. PURGE ALL LEGACY WRIST / FOREARM BUTTONS (RING-ONLY VR HANDS) ===
  function neutralizeMesh(m) {
    if (!m || m.userData?.isOneRingUI) return;
    m.visible = false;
    if (m.userData) { m.userData.isButton = false; m.userData.onActivate = null; }
    if (m.position) m.position.set(0, -500, 0);
  }

  function purgeLegacyArmButtons() {
    if (skeletonHands) {
      Object.keys(skeletonHands).forEach(k => {
        const val = skeletonHands[k];
        if (typeof val === 'function') {
          if (/btn|button|abort|power/i.test(k)) skeletonHands[k] = () => null;
          else if (/setScreenOpenVisual|setPowersOpenVisual/i.test(k)) skeletonHands[k] = () => {};
        } else if (Array.isArray(val) && /btn|button|interact|poke|cuff/i.test(k)) {
          val.forEach(neutralizeMesh);
          val.length = 0;
        } else if (val && val.isObject3D && /btn|button|cuff|abort|power|wrist|panel/i.test(k)) {
          val.visible = false;
          val.traverse(neutralizeMesh);
        }
      });
    }

    const roots = [];
    if (skeletonHands?.group?.isObject3D) roots.push(skeletonHands.group);
    if (renderer?.xr) {
      for (let i = 0; i < 2; i++) {
        try { const c = renderer.xr.getController(i); if (c) roots.push(c); } catch {}
        try { const h = renderer.xr.getHand(i); if (h) roots.push(h); } catch {}
      }
    }
    roots.forEach(root => {
      root.traverse(o => {
        if (!o.isMesh || o.userData?.isOneRingUI) return;
        const hasCanvasTex = !!(o.material && !Array.isArray(o.material) && o.material.map?.isCanvasTexture);
        const isBtn = !!(o.userData?.isButton || typeof o.userData?.onActivate === 'function' || o.userData?.armBtn);
        if (!isBtn && !hasCanvasTex) return;
        // Check size so we never touch full-size room panels or weapons
        o.geometry?.computeBoundingSphere?.();
        const rad = o.geometry?.boundingSphere?.radius || 0;
        if (rad > 0.22) return;
        neutralizeMesh(o);
        const p = o.parent;
        if (p && p !== root && p !== scene && p !== playerRig && !p.userData?.isOneRingUI && p.children.length <= 10) {
          const hasJoints = p.children.some(ch => ch.joints || /joint|finger|bone/i.test(ch.name || ''));
          if (!hasJoints) {
            p.visible = false;
            p.traverse(ch => { if (ch.isMesh && !ch.userData?.isOneRingUI) { ch.visible = false; if (ch.userData) { ch.userData.isButton = false; ch.userData.onActivate = null; } } });
          }
        }
      });
    });
  }

  // === 1. THE ONE RING 3D MESH (REAL .GLB WITH PROCEDURAL FALLBACK) ===
  const ringGroup = new THREE.Group();
  ringGroup.visible = false;
  const runeTex = makeRingRuneTex();
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xffd257, map: runeTex, emissive: 0xff6a00, emissiveMap: runeTex,
    emissiveIntensity: 0.08, metalness: 0.92, roughness: 0.18
  });
  const bandMesh = new THREE.Mesh(new THREE.TorusGeometry(0.0114, 0.0023, 14, 36), bandMat);
  ringGroup.add(bandMesh);

  const auraMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.015, 0.023, 28), auraMat);
  ringGroup.add(auraRing);
  tagOneRingTree(ringGroup);

  const ringHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 10, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
  );
  ringHitMesh.position.set(0, -500, 0);
  ringHitMesh.userData = {
    isButton: true, noPaint: true, isOneRingUI: true,
    onActivate: () => {
      if (!ringArmed && !hubOpen) return;
      const now = performance.now();
      if (now - lastToggleMs < 650) return;
      lastToggleMs = now;
      toggleHub();
    }
  };
  if (scene) { scene.add(ringGroup); scene.add(ringHitMesh); }

  function normalizeAndMountGlb(gltf, label) {
    if (customRingRoot) { ringGroup.remove(customRingRoot); customRingRoot = null; }
    customRingMats = [];
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) return false;
    const meshes = [];
    root.traverse(o => { if (o.isMesh && o.geometry) meshes.push(o); });
    if (!meshes.length) return false;
    const wrap = new THREE.Group();
    const TARGET_OUTER_DIAM = 0.0255;
    let singleMounted = false;
    if (meshes.length === 1) {
      const src = meshes[0];
      src.geometry.computeBoundingBox();
      const bb = src.geometry.boundingBox;
      if (bb) {
        const sz = bb.getSize(new THREE.Vector3());
        const cen = bb.getCenter(new THREE.Vector3());
        const maxDim = Math.max(sz.x, sz.y, sz.z);
        const minDim = Math.min(sz.x, sz.y, sz.z);
        if (maxDim > 0.0001 && minDim < maxDim * 0.55) {
          const clone = new THREE.Mesh(src.geometry.clone(), Array.isArray(src.material) ? src.material.map(m => m.clone()) : src.material.clone());
          clone.position.set(-cen.x, -cen.y, -cen.z);
          const piv = new THREE.Group();
          piv.add(clone);
          if (sz.x <= sz.y && sz.x <= sz.z) piv.rotation.y = Math.PI / 2;
          else if (sz.y <= sz.x && sz.y <= sz.z) piv.rotation.x = Math.PI / 2;
          piv.scale.setScalar(TARGET_OUTER_DIAM / maxDim);
          wrap.add(piv);
          singleMounted = true;
        }
      }
    }
    if (!singleMounted) {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const sz = box.getSize(new THREE.Vector3());
      const cen = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(0.0001, sz.x, sz.y, sz.z);
      root.position.set(-cen.x, -cen.y, -cen.z);
      const piv = new THREE.Group();
      piv.add(root);
      if (sz.x <= sz.y && sz.x <= sz.z) piv.rotation.y = Math.PI / 2;
      else if (sz.y <= sz.x && sz.y <= sz.z) piv.rotation.x = Math.PI / 2;
      piv.scale.setScalar(TARGET_OUTER_DIAM / maxDim);
      wrap.add(piv);
    }
    wrap.traverse(o => {
      o.userData.isOneRingUI = true; o.userData.noPaint = true;
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.55);
        if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.22);
        if (m.color) m.color.setHex(0xffdc73);
        if (m.emissive) m.emissive.setHex(0xff6a00);
        m.emissiveIntensity = 0.08;
        m.needsUpdate = true;
        customRingMats.push(m);
      });
    });
    customRingRoot = wrap;
    customRingName = label || 'The One Ring';
    bandMesh.visible = false;
    ringGroup.add(wrap);
    onStatus?.('💍 Mounted 3D Model: ' + customRingName);
    return true;
  }

  async function findRingCandidates() {
    const list = [];
    (graph.getCustomProps?.() || []).forEach(p => {
      const sc = scoreRingName(p.name);
      if (sc > 0) list.push({ score: sc + 5, name: p.name, dbKey: p.dbKey || '', driveFileId: p.driveFileId || '', url: p.url || '' });
    });
    (graph.getScans?.('all') || []).forEach(s => {
      const sc = scoreRingName(s.name);
      if (sc > 0) list.push({ score: sc + 3, name: s.name, dbKey: s.dbKey || '', driveFileId: s.driveFileId || '', url: '' });
    });
    (graph.getSpaces?.() || []).forEach(sp => {
      if (sp.type !== 'glb_world') return;
      const sc = scoreRingName(sp.name);
      if (sc > 0) list.push({ score: sc + 2, name: sp.name, dbKey: sp.dbKey || '', driveFileId: sp.driveFileId || '', url: sp.url || '' });
    });
    const dbHits = await scanDatabankForRing();
    dbHits.forEach(h => list.push(h));
    list.sort((a, b) => b.score - a.score);
    return list;
  }

  async function loadCustomRingModel(force = false) {
    if (ringLoading || (customRingRoot && !force)) return !!customRingRoot;
    ringLoading = true;
    lastLoadAttemptMs = performance.now();
    try {
      const candidates = await findRingCandidates();
      for (const c of candidates) {
        let buf = null;
        if (c.dbKey) {
          if (readAssetBuffer) { try { buf = await readAssetBuffer(c.dbKey); } catch {} }
          if (!buf) buf = await readLocalAssetFallback(c.dbKey);
        }
        if (!buf && c.driveFileId && cloudVault?.hasDriveToken?.()) {
          try {
            buf = await cloudVault.downloadGlbFromDrive(c.driveFileId, c.name);
            if (buf && c.dbKey && saveAssetBuffer) await saveAssetBuffer(c.dbKey, buf);
          } catch {}
        }
        if (!buf && c.url) {
          try { const r = await fetch(c.url); if (r.ok) buf = await r.arrayBuffer(); } catch {}
        }
        if (buf) {
          const gltf = await new Promise((res, rej) => getRingLoader().parse(buf, '', res, rej));
          if (normalizeAndMountGlb(gltf, c.name)) { ringLoading = false; return true; }
        }
      }
      for (const path of ['./one-ring.glb', './the-one-ring.glb']) {
        try {
          const r = await fetch(path, { method: 'HEAD' });
          if (!r.ok) continue;
          const gltf = await new Promise((res, rej) => getRingLoader().load(path, res, undefined, rej));
          if (normalizeAndMountGlb(gltf, 'The One Ring')) { ringLoading = false; return true; }
        } catch {}
      }
    } catch {}
    ringLoading = false;
    return false;
  }

  // === 2. LEFT-ARM HOLOGRAPHIC MASTER TABLET (42cm x 29cm, DIRECT FINGERTIP TOUCH) ===
  const HUB_W = 0.42;
  const HUB_H = 0.29;
  const hubGroup = new THREE.Group();
  hubGroup.visible = false;
  hubGroup.position.set(0, -500, 0);
  if (scene) scene.add(hubGroup);

  const hubBg = new THREE.Mesh(
    new THREE.PlaneGeometry(HUB_W, HUB_H),
    new THREE.MeshBasicMaterial({ color: 0x06040c, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
  );
  hubBg.position.z = -0.006; hubGroup.add(hubBg);

  const hubBorder = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(HUB_W + 0.006, HUB_H + 0.006, 0.004)),
    new THREE.LineBasicMaterial({ color: 0xf59e0b })
  );
  hubBorder.position.z = -0.004; hubGroup.add(hubBorder);

  // Subtle golden hologram projector rays from One Ring to tablet corners
  const projPosArr = new Float32Array(24);
  const projGeo = new THREE.BufferGeometry();
  projGeo.setAttribute('position', new THREE.BufferAttribute(projPosArr, 3));
  const projLines = new THREE.LineSegments(
    projGeo,
    new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.34 })
  );
  projLines.visible = false;
  projLines.frustumCulled = false;
  projLines.userData.isOneRingUI = true;
  if (scene) scene.add(projLines);

  // Live fingertip touch depth cursor on the forearm glass
  const touchCursorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const touchCursor = new THREE.Mesh(new THREE.RingGeometry(0.005, 0.011, 20), touchCursorMat);
  touchCursor.position.set(0, 0, 0.012);
  touchCursor.visible = false;
  hubGroup.add(touchCursor);

  const headerMat = new THREE.MeshBasicMaterial({ map: makeHeaderTex('ONE RING • HOLO', 'TAP ANY TILE'), side: THREE.DoubleSide });
  const headerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.172, 0.042), headerMat);
  headerMesh.position.set(-0.032, 0.112, 0.002); hubGroup.add(headerMesh);

  const vrButtons = [ringHitMesh];
  const touchTargets = []; // { mesh, x, y, w, h, getAction } for physical fingertip pokes

  function makeNavBtn(x, w, label, col, fn) {
    const mat = new THREE.MeshBasicMaterial({ map: makeNavTex(label, col), side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.042), mat);
    m.position.set(x, 0.112, 0.004);
    const run = () => { if (!hubOpen) return; onSound?.(640, 0.05, 'triangle'); fn(); };
    m.userData = { isButton: true, noPaint: true, isOneRingUI: true, onActivate: run };
    hubGroup.add(m); vrButtons.push(m);
    touchTargets.push({ mesh: m, x, y: 0.112, w, h: 0.042, baseZ: 0.004, getAction: () => run });
    return { mesh: m, mat };
  }
  const backBtn = makeNavBtn(-0.164, 0.076, '< HUB', '#fbbf24', () => { hubPage = 'root'; renderHub(); });
  const pinBtn = makeNavBtn(0.096, 0.070, 'ARM', '#22d3ee', () => {
    attachMode = attachMode === 'arm' ? 'pin' : 'arm';
    hubNeedsSnap = true;
    pinBtn.mat.map?.dispose();
    pinBtn.mat.map = makeNavTex(attachMode === 'arm' ? 'ARM' : 'PIN', attachMode === 'arm' ? '#22d3ee' : '#fbbf24');
    pinBtn.mat.needsUpdate = true;
    onStatus?.(attachMode === 'arm' ? '🦾 Tablet Attached to Left Arm' : '📌 Tablet Pinned in Space');
  });
  makeNavBtn(0.169, 0.066, 'CLOSE', '#f43f5e', () => closeHub());

  const tileSlots = [];
  const TILE_W = 0.124, TILE_H = 0.092;
  const TILE_POS = [
    [-0.132,  0.026], [0.000,  0.026], [0.132,  0.026],
    [-0.132, -0.076], [0.000, -0.076], [0.132, -0.076]
  ];
  TILE_POS.forEach(([tx, ty]) => {
    const mat = new THREE.MeshBasicMaterial({ map: makeTileTex('', '', '#fbbf24'), side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(TILE_W, TILE_H), mat);
    m.position.set(tx, ty, 0.004);
    const slot = { mesh: m, mat, action: null };
    const run = () => { if (!hubOpen || !slot.action) return; onSound?.(700, 0.06, 'triangle'); slot.action(); };
    m.userData = { isButton: true, noPaint: true, isOneRingUI: true, onActivate: run };
    hubGroup.add(m); vrButtons.push(m); tileSlots.push(slot);
    touchTargets.push({ mesh: m, x: tx, y: ty, w: TILE_W, h: TILE_H, baseZ: 0.004, getAction: () => (slot.action ? run : null) });
  });
  tagOneRingTree(hubGroup);

  function runModalOrExit(fn2d, fallbackAction) {
    closeHub();
    if (renderer.xr.isPresenting) {
      if (fallbackAction) onAction(fallbackAction);
      else renderer.xr.getSession()?.end().catch(() => {});
    } else {
      fn2d?.();
    }
  }

  function getPageSpec() {
    if (hubPage === 'root') {
      return {
        title: 'ONE RING • HOLO', sub: customRingRoot ? ('RING: ' + customRingName.slice(0, 18).toUpperCase()) : 'TAP ANY MODULE',
        tiles: [
          { t: 'SCARLET', s: 'GOD • VOICE • AI',   c: '#f43f5e', fn: () => { hubPage = 'scarlet'; renderHub(); } },
          { t: 'TRAVEL',  s: 'WORLDS • HEAVY .GLB',c: '#38bdf8', fn: () => { hubPage = 'travel'; travelPage = 0; renderHub(); } },
          { t: 'BUILD',   s: 'OBJECTS • PLANS',    c: '#34d399', fn: () => { hubPage = 'build'; renderHub(); } },
          { t: 'EDIT',    s: 'MOVE • UNDO • SCALE',c: '#fbbf24', fn: () => { hubPage = 'edit'; renderHub(); } },
          { t: 'POWERS',  s: 'ZERO-G • ABORT',     c: '#c084fc', fn: () => { hubPage = 'powers'; renderHub(); } },
          { t: 'SYSTEM',  s: 'AR • CLOUD • RING',  c: '#94a3b8', fn: () => { hubPage = 'system'; renderHub(); } }
        ]
      };
    }
    if (hubPage === 'scarlet') {
      return {
        title: 'SCARLET AI KERNEL', sub: 'VOICE • LIVE 3D • STUDIO',
        tiles: [
          { t: 'GOD TERMINAL', s: '3D HOLO / HUD',     c: '#f43f5e', fn: () => { closeHub(); scarletTerminal?.toggleHud(); } },
          { t: 'VOICE CMD',    s: 'SPEAK DIRECTIVE',   c: '#fb7185', fn: () => { closeHub(); scarletTerminal?.toggleVoiceCapture(); } },
          { t: 'JUST CHAT',    s: 'PURE CONVO MODE',   c: '#fda4af', fn: () => runModalOrExit(() => scarletCore?.openModal('chat', 'chat'), 'open_scarlet_2d') },
          { t: 'DIG BUNKER',   s: 'UNDER MY FEET',     c: '#22d3ee', fn: () => { closeHub(); scarletTerminal?.executeDirective('dig a bunker under me'); } },
          { t: 'X-RAY HACK',   s: 'WIREFRAME VISION',  c: '#38bdf8', fn: () => { closeHub(); scarletTerminal?.executeDirective('xray'); } },
          { t: 'SCARLET LAB',  s: 'TEX • STUDIO • KEYS', c: '#fbbf24', fn: () => runModalOrExit(() => scarletCore?.openModal('textures'), 'open_scarlet_2d') }
        ]
      };
    }
    if (hubPage === 'travel') {
      const spaces = graph.getSpaces();
      const combined = [...spaces];
      EXTRA_WORLD_PRESETS.forEach(w => { if (!combined.some(s => s.id === w.id)) combined.push({ ...w, _preset: true }); });
      const totalPages = Math.max(1, Math.ceil(combined.length / 5));
      travelPage = travelPage % totalPages;
      const slice = combined.slice(travelPage * 5, travelPage * 5 + 5);
      const tiles = slice.map(sp => ({
        t: String(sp.name || sp.id).toUpperCase().slice(0, 15),
        s: sp.isHeavy ? (`HEAVY ${sp.sizeMb || ''}MB • WARP`) : (sp._preset ? '+ ADD & WARP' : 'WARP NOW'),
        c: sp.isHeavy ? '#f472b6' : (sp.color || '#38bdf8'),
        fn: () => {
          closeHub();
          if (!renderer.xr.isPresenting) onEnterPhone2D?.();
          if (sp._preset) onAction('add_preset_world', sp);
          else onAction('warp_direct', sp.id);
        }
      }));
      while (tiles.length < 5) tiles.push({ t: '', s: '', c: '#1e293b', fn: null });
      tiles.push({ t: 'NEXT WORLDS', s: `PAGE ${travelPage + 1} / ${totalPages}`, c: '#fbbf24', fn: () => { travelPage = (travelPage + 1) % totalPages; renderHub(); } });
      return { title: 'TRAVEL & WORLDS', sub: 'TAP ANY DESTINATION', tiles };
    }
    if (hubPage === 'build') {
      return {
        title: 'BUILD & OBJECTS', sub: 'DROP IN ROOM • FUNNEL 100MB+',
        tiles: [
          { t: 'DROP OBJECT',  s: '20 PRE-BUILTS',      c: '#34d399', fn: () => { hubPage = 'prefabs'; prefabPage = 0; renderHub(); } },
          { t: 'MY .GLBS',     s: graph.getCustomProps().length + ' FUNNELED', c: '#f472b6', fn: () => { hubPage = 'custom_glbs'; prefabPage = 0; renderHub(); } },
          { t: 'FUNNEL 100MB+',s: 'ADD WORLDS / .GLB',  c: '#22d3ee', fn: () => runModalOrExit(() => funnelHub?.openModal('intake'), 'open_funnel_2d') },
          { t: 'BLUEPRINTS',   s: '1:1 AR CUT PLANS',   c: '#fbbf24', fn: () => onAction('open_blueprints_2d') },
          { t: 'DYSON CORE',   s: 'LIVE 3D CONSTRUCT',  c: '#f43f5e', fn: () => { closeHub(); scarletTerminal?.executeDirective('build dyson sphere'); } },
          { t: 'PURGE 3D FX',  s: 'CLEAR LIVE SCRIPTS', c: '#94a3b8', fn: () => { closeHub(); scarletTerminal?.executeDirective('purge'); } }
        ]
      };
    }
    if (hubPage === 'prefabs' || hubPage === 'custom_glbs') {
      const isCustom = hubPage === 'custom_glbs';
      const list = isCustom ? graph.getCustomProps() : PREFAB_LIST;
      const totalPages = Math.max(1, Math.ceil(list.length / 5));
      prefabPage = prefabPage % totalPages;
      const slice = list.slice(prefabPage * 5, prefabPage * 5 + 5);
      const tiles = slice.map(it => ({
        t: String(it.name).toUpperCase().slice(0, 15),
        s: isCustom ? 'DROP CUSTOM .GLB' : (it.sub || 'DROP IN ROOM'),
        c: isCustom ? '#f472b6' : (it.col || '#34d399'),
        fn: () => { onAction(isCustom ? 'spawn_custom_prop' : 'spawn_prefab', it.id); }
      }));
      while (tiles.length < 5) tiles.push({ t: isCustom && !list.length ? 'NO .GLBS YET' : '', s: isCustom && !list.length ? 'USE PHONE FUNNEL' : '', c: '#334155', fn: null });
      tiles.push({ t: 'MORE ITEMS', s: `PAGE ${prefabPage + 1} / ${totalPages}`, c: '#fbbf24', fn: () => { prefabPage = (prefabPage + 1) % totalPages; renderHub(); } });
      return { title: isCustom ? 'MY FUNNELED .GLBS' : 'PRE-BUILT OBJECTS', sub: 'TAP TO DROP IN FRONT OF YOU', tiles };
    }
    if (hubPage === 'edit') {
      if (heavyWorld?.isHeavyActive?.()) {
        return {
          title: 'HEAVY WORLD & EDIT', sub: 'SCALE WORLD • ROOM TOOLS',
          tiles: [
            { t: 'WORLD 2x BIG', s: 'ENLARGE SKETCHFAB', c: '#34d399', fn: () => heavyWorld.adjustScale(2) },
            { t: 'WORLD 0.5x',   s: 'SHRINK SKETCHFAB',  c: '#fbbf24', fn: () => heavyWorld.adjustScale(0.5) },
            { t: 'FLOOR +1M',    s: 'RAISE WORLD',       c: '#38bdf8', fn: () => heavyWorld.adjustHeight(1) },
            { t: 'FLOOR -1M',    s: 'LOWER WORLD',       c: '#22d3ee', fn: () => heavyWorld.adjustHeight(-1) },
            { t: 'TEXTURES',     s: 'COPY & OVERLAY',    c: '#f472b6', fn: () => runModalOrExit(() => scarletCore?.openModal('textures'), 'open_scarlet_2d') },
            { t: 'CLASSIC EDIT', s: 'MOVE / DEL / UNDO', c: '#c084fc', fn: () => { closeHub(); onAction('toggle_tablet'); } }
          ]
        };
      }
      return {
        title: 'EDIT & TOOLS', sub: 'ROOM MANIPULATION',
        tiles: [
          { t: 'UNDO LAST',   s: graph.getUndoCount() + ' STEPS', c: '#fbbf24', fn: () => { onAction('undo_edit'); renderHub(); } },
          { t: 'CLASSIC EDIT',s: 'MOVE / DEL / GUN',   c: '#4ade80', fn: () => { closeHub(); onAction('toggle_tablet'); } },
          { t: 'TEXTURES',    s: 'COPY & OVERLAY',     c: '#f472b6', fn: () => runModalOrExit(() => scarletCore?.openModal('textures'), 'open_scarlet_2d') },
          { t: 'TERRAIN',     s: 'HILLS / PITS / DIRT',c: '#22d3ee', fn: () => runModalOrExit(() => scarletCore?.openModal('terrain'), 'open_scarlet_2d') },
          { t: 'KITBASH',     s: 'RIP .GLB / STAMPS',  c: '#c084fc', fn: () => runModalOrExit(() => scarletCore?.openModal('studio'), 'open_scarlet_2d') },
          { t: 'ARCHITECT',   s: 'SAFE SELF-EDIT',     c: '#f43f5e', fn: () => runModalOrExit(() => scarletCore?.openModal('architect'), 'open_scarlet_2d') }
        ]
      };
    }
    if (hubPage === 'powers') {
      return {
        title: 'POWERS & SAFETY', sub: 'ZERO-G • SHRINK • ESCAPE',
        tiles: [
          { t: 'ZERO-G PANEL', s: '10 FLIGHT POWERS',  c: '#fbbf24', fn: () => { closeHub(); onAction('toggle_powers'); } },
          { t: 'SHRINK 14%',   s: 'MICRO / NORMAL',    c: '#38bdf8', fn: () => { onAction('toggle_shrink'); } },
          { t: 'ABORT -> HOME',s: 'ALL OFF • TARDIS',  c: '#f43f5e', fn: () => { closeHub(); try { zeroG?.disableAll?.(); zeroG?.setAllOff?.(); } catch {} onAction('return_tardis'); } },
          { t: 'CYCLE MOOD',   s: 'ROOM ATMOSPHERE',   c: '#c084fc', fn: () => { onAction('cycle_mood'); } },
          { t: 'CITADEL 0.0G', s: 'HOME ASTEROID',     c: '#34d399', fn: () => { closeHub(); onAction('warp_direct', 'asteroid_home'); } },
          { t: 'CONSOLE ROOM', s: 'CAPALDI TARDIS',    c: '#f59e0b', fn: () => { closeHub(); onAction('return_tardis'); } }
        ]
      };
    }
    return {
      title: 'SYSTEM & VAULT', sub: 'AR • CLOUD • RING .GLB',
      tiles: [
        { t: 'PASSTHROUGH', s: 'MIXED REALITY AR',   c: '#34d399', fn: () => { onAction('toggle_passthrough'); } },
        { t: 'CLOUD 5TB',   s: 'DRIVE & FIREBASE',   c: '#38bdf8', fn: () => runModalOrExit(() => $('cloudVaultBtn')?.click()) },
        { t: 'RELOAD RING', s: customRingRoot ? 'GLB ACTIVE' : 'SYNC .GLB NOW', c: '#fbbf24', fn: async () => { const ok = await loadCustomRingModel(true); onStatus?.(ok ? ('💍 Active: ' + customRingName) : 'No One Ring .GLB found yet'); renderHub(); } },
        { t: 'DATABANK $',  s: 'INVENTORY & 3D',     c: '#22d3ee', fn: () => runModalOrExit(() => $('dbOpenBtnLaunch')?.click()) },
        { t: 'WEBHOOKS',    s: 'REAL-WORLD HOOKS',   c: '#4ade80', fn: () => runModalOrExit(() => $('webhookModalBtn')?.click()) },
        { t: 'EXIT TO HOME',s: 'LAUNCH SCREEN',      c: '#f43f5e', fn: () => runModalOrExit(() => $('phoneExitBtn')?.click()) }
      ]
    };
  }

  function renderHub() {
    const spec = getPageSpec();
    headerMat.map?.dispose();
    headerMat.map = makeHeaderTex(spec.title, spec.sub);
    headerMat.needsUpdate = true;
    backBtn.mesh.visible = hubPage !== 'root';
    spec.tiles.forEach((t, i) => {
      const sl = tileSlots[i]; if (!sl) return;
      sl.action = t.fn || null;
      sl.mesh.visible = !!t.t;
      sl.mat.map?.dispose();
      sl.mat.map = makeTileTex(t.t, t.s, t.c || '#fbbf24');
      sl.mat.needsUpdate = true;
    });
    const titleEl = $('orHubTitle'), subEl = $('orHubSub'), backEl = $('orHubBack'), gridEl = $('orHubGrid');
    if (titleEl) titleEl.textContent = spec.title;
    if (subEl) subEl.textContent = spec.sub;
    if (backEl) backEl.classList.toggle('hidden', hubPage === 'root');
    if (gridEl) {
      gridEl.innerHTML = '';
      spec.tiles.forEach(t => {
        if (!t.t) return;
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'p-3.5 rounded-2xl bg-black/75 border text-left space-y-1 active:scale-95 transition';
        b.style.borderColor = t.c || '#f59e0b';
        b.innerHTML = `<div class='font-black text-white text-xs tracking-wide truncate'>${t.t}</div><div class='font-mono text-[10px] truncate' style='color:${t.c || '#fbbf24'}'>${t.s || ''}</div>`;
        if (t.fn) b.onclick = () => { onSound?.(680, 0.06, 'triangle'); t.fn(); };
        gridEl.appendChild(b);
      });
    }
  }

  function openHub(page = 'root') {
    hubOpen = true;
    hubPage = page;
    hubNeedsSnap = true;
    fingerPressed = true; // Prevent immediate finger-through trigger on the same poke that opened it
    lastTileTapMs = performance.now();
    renderHub();
    if (renderer.xr.isPresenting) {
      hubGroup.visible = true;
    } else {
      $('oneRingModal')?.classList.remove('hidden');
    }
    onSound?.(740, 0.09, 'triangle');
    onStatus?.('💍 Left-Arm Holo Tablet Active');
  }

  function closeHub() {
    hubOpen = false;
    hubGroup.visible = false;
    projLines.visible = false;
    touchCursor.visible = false;
    hubGroup.position.set(0, -500, 0);
    $('oneRingModal')?.classList.add('hidden');
  }

  function toggleHub() {
    if (hubOpen) { closeHub(); onSound?.(420, 0.07); }
    else openHub('root');
  }

  function registerInteractables(webhookButtons) {
    purgeLegacyArmButtons();
    vrButtons.forEach(b => { if (!webhookButtons.includes(b)) webhookButtons.push(b); });
  }

  // === 3. REAL-TIME XR RING TRACKING, LEFT-ARM TABLET ANCHOR & DIRECT FINGERTIP TOUCH ===
  const headPos = new THREE.Vector3(), headFwd = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0);
  const ringPos = new THREE.Vector3(), ringQuat = new THREE.Quaternion(), midPos = new THREE.Vector3();
  const wristPos = new THREE.Vector3(), metaPos = new THREE.Vector3(), forearmDir = new THREE.Vector3();
  const palmNorm = new THREE.Vector3(), toRing = new THREE.Vector3(), ringToHead = new THREE.Vector3();
  const rTipPos = new THREE.Vector3(), localTip = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), localOff = new THREE.Vector3();
  const desiredHubPos = new THREE.Vector3(), desiredHubQuat = new THREE.Quaternion(), lookMat = new THREE.Matrix4();
  const cornerLocal = [
    new THREE.Vector3(-HUB_W / 2,  HUB_H / 2, -0.005),
    new THREE.Vector3( HUB_W / 2,  HUB_H / 2, -0.005),
    new THREE.Vector3(-HUB_W / 2, -HUB_H / 2, -0.005),
    new THREE.Vector3( HUB_W / 2, -HUB_H / 2, -0.005)
  ];
  const cornerWorld = new THREE.Vector3();

  function findHandsBySide() {
    const session = renderer.xr.getSession();
    let leftIdx = -1, rightIdx = -1, leftIsHand = false, rightIsHand = false;
    if (session?.inputSources) {
      let i = 0;
      for (const src of session.inputSources) {
        if (src.handedness === 'left') { leftIdx = i; leftIsHand = !!src.hand; }
        if (src.handedness === 'right') { rightIdx = i; rightIsHand = !!src.hand; }
        i++;
      }
    }
    return { leftIdx, rightIdx, leftIsHand, rightIsHand, session };
  }

  function pulseRightHaptic(session, rightIdx, strength = 0.45, ms = 28) {
    try {
      const act = session?.inputSources?.[rightIdx]?.gamepad?.hapticActuators?.[0];
      if (act?.pulse) act.pulse(strength, ms);
    } catch {}
  }

  function update(now, dt) {
    if (!renderer.xr.isPresenting) {
      ringGroup.visible = false;
      projLines.visible = false;
      touchCursor.visible = false;
      ringHitMesh.position.set(0, -500, 0);
      ringArmed = false;
      return;
    }
    if (now - lastPurgeMs > 1800) { lastPurgeMs = now; purgeLegacyArmButtons(); }
    if (!customRingRoot && !ringLoading && now - lastLoadAttemptMs > 6000) loadCustomRingModel(false);

    const { leftIdx, rightIdx, leftIsHand, rightIsHand, session } = findHandsBySide();
    if (leftIdx < 0) { ringGroup.visible = false; projLines.visible = false; ringHitMesh.position.set(0, -500, 0); return; }

    camera.getWorldPosition(headPos);
    camera.getWorldDirection(headFwd);

    let anchored = false;
    let palmFacing = false;
    let hasArmAnchor = false;

    const lHand = renderer.xr.getHand(leftIdx);
    const ringJoint = lHand?.joints?.['ring-finger-phalanx-proximal'] || lHand?.joints?.['ring-finger-metacarpal'] || lHand?.joints?.['wrist'];
    const midJoint = lHand?.joints?.['ring-finger-phalanx-intermediate'];
    const wristJoint = lHand?.joints?.['wrist'];
    const metaJoint = lHand?.joints?.['middle-finger-metacarpal'];

    if (leftIsHand && ringJoint && ringJoint.visible && ringJoint.position.lengthSq() > 0.0001) {
      ringJoint.getWorldPosition(ringPos);
      ringJoint.getWorldQuaternion(ringQuat);
      if (midJoint && midJoint.visible && midJoint.position.lengthSq() > 0.0001) {
        midJoint.getWorldPosition(midPos);
        ringPos.lerp(midPos, 0.32);
      } else {
        localOff.set(0, 0, -0.013).applyQuaternion(ringQuat);
        ringPos.add(localOff);
      }
      ringGroup.position.copy(ringPos);
      ringGroup.quaternion.copy(ringQuat);
      ringGroup.scale.setScalar(1.0);
      ringGroup.visible = true;
      anchored = true;

      (metaJoint || wristJoint || ringJoint).getWorldQuaternion(tmpQ);
      palmNorm.set(0, -1, 0).applyQuaternion(tmpQ).normalize();
      ringToHead.copy(headPos).sub(ringPos).normalize();
      const dot = palmNorm.dot(ringToHead);
      palmFacing = ringArmed ? (dot > 0.22) : (dot > 0.36);

      // Compute forearm anchor ~13cm up left forearm from wrist toward elbow
      if (wristJoint && wristJoint.visible && wristJoint.position.lengthSq() > 0.0001) {
        wristJoint.getWorldPosition(wristPos);
        if (metaJoint && metaJoint.visible && metaJoint.position.lengthSq() > 0.0001) {
          metaJoint.getWorldPosition(metaPos);
          forearmDir.copy(wristPos).sub(metaPos);
        } else {
          forearmDir.set(0, 0, 1).applyQuaternion(ringQuat);
        }
        if (forearmDir.lengthSq() < 0.00001) forearmDir.set(0, 0, 1);
        forearmDir.normalize();
        desiredHubPos.copy(wristPos).addScaledVector(forearmDir, 0.13);
        const toEye = headPos.clone().sub(desiredHubPos).normalize();
        desiredHubPos.addScaledVector(toEye, 0.095).addScaledVector(upY, 0.055);
        hasArmAnchor = true;
      }
    } else {
      const lCtrl = renderer.xr.getController(leftIdx);
      if (lCtrl) {
        lCtrl.updateMatrixWorld(true);
        ringPos.set(0.016, 0.014, -0.022).applyMatrix4(lCtrl.matrixWorld);
        lCtrl.getWorldQuaternion(ringQuat);
        ringGroup.position.copy(ringPos);
        ringGroup.quaternion.copy(ringQuat);
        ringGroup.scale.setScalar(1.18);
        ringGroup.visible = true;
        anchored = true;
        palmNorm.set(0.65, 0.72, 0.22).normalize().applyQuaternion(ringQuat).normalize();
        ringToHead.copy(headPos).sub(ringPos).normalize();
        const dot = palmNorm.dot(ringToHead);
        palmFacing = ringArmed ? (dot > 0.22) : (dot > 0.38);

        desiredHubPos.set(0.03, 0.11, 0.14).applyMatrix4(lCtrl.matrixWorld);
        const toEye = headPos.clone().sub(desiredHubPos).normalize();
        desiredHubPos.addScaledVector(toEye, 0.06);
        hasArmAnchor = true;
      }
    }

    if (!anchored) { ringGroup.visible = false; projLines.visible = false; ringHitMesh.position.set(0, -500, 0); ringArmed = false; return; }

    toRing.copy(ringPos).sub(headPos);
    const distToHead = toRing.length();
    const inFront = distToHead > 0.14 && distToHead < 0.78 && headFwd.dot(toRing.clone().normalize()) > 0.42;
    const shouldArm = inFront && palmFacing;
    if (shouldArm && !ringArmed) onSound?.(980, 0.05, 'sine');
    ringArmed = shouldArm;

    const targetWake = (ringArmed || hubOpen) ? 1 : 0;
    wakeLevel += (targetWake - wakeLevel) * Math.min(1, dt * 10);
    const fireGlow = 0.08 + wakeLevel * 2.45 + ((ringArmed || hubOpen) ? Math.sin(now * 0.008) * 0.38 : 0);
    if (customRingMats.length) {
      for (let i = 0; i < customRingMats.length; i++) customRingMats[i].emissiveIntensity = fireGlow;
    } else {
      bandMat.emissiveIntensity = fireGlow;
    }
    auraMat.opacity = ringArmed ? (wakeLevel * 0.58) : (hubOpen ? 0.24 : 0);
    auraRing.scale.setScalar(0.78 + wakeLevel * 0.42 + (ringArmed ? Math.sin(now * 0.006) * 0.08 : 0));
    auraRing.lookAt(headPos);

    // Locate right index fingertip (or right controller tip) once per frame
    let hasRightTip = false;
    if (rightIdx >= 0) {
      const rHand = renderer.xr.getHand(rightIdx);
      const rIdxTip = rHand?.joints?.['index-finger-tip'];
      if (rightIsHand && rIdxTip && rIdxTip.visible && rIdxTip.position.lengthSq() > 0.0001) {
        rIdxTip.getWorldPosition(rTipPos); hasRightTip = true;
      } else {
        const rCtrl = renderer.xr.getController(rightIdx);
        if (rCtrl) {
          rCtrl.updateMatrixWorld(true);
          rTipPos.set(0, 0, -0.045).applyMatrix4(rCtrl.matrixWorld);
          hasRightTip = true;
        }
      }
    }

    // Arm ring click & physical finger poke on the One Ring
    if (ringArmed || hubOpen) {
      ringHitMesh.position.copy(ringPos);
      if (hasRightTip && now - lastToggleMs > 850) {
        if (rTipPos.distanceTo(ringPos) < (rightIsHand ? 0.044 : 0.062)) {
          lastToggleMs = now;
          pulseRightHaptic(session, rightIdx, 0.55, 35);
          toggleHub();
        }
      }
      if (session?.inputSources) {
        const lSrc = session.inputSources[leftIdx];
        const xPressed = !!lSrc?.gamepad?.buttons?.[4]?.pressed;
        if (xPressed && !leftTrigPrev && now - lastToggleMs > 700) { lastToggleMs = now; toggleHub(); }
        leftTrigPrev = xPressed;
      }
    } else {
      ringHitMesh.position.set(0, -500, 0);
      leftTrigPrev = false;
    }

    // === UPDATE LEFT-ARM ATTACHED (OR PINNED) HOLOGRAPHIC TABLET ===
    if (hubOpen) {
      hubGroup.visible = true;
      if (attachMode === 'arm' && hasArmAnchor) {
        lookMat.lookAt(headPos, desiredHubPos, upY);
        desiredHubQuat.setFromRotationMatrix(lookMat);
        const smoothPos = Math.min(1, dt * 15);
        const smoothRot = Math.min(1, dt * 13);
        if (hubNeedsSnap) {
          hubGroup.position.copy(desiredHubPos);
          hubGroup.quaternion.copy(desiredHubQuat);
          hubGroup.scale.setScalar(1.0);
          hubNeedsSnap = false;
        } else {
          hubGroup.position.lerp(desiredHubPos, smoothPos);
          hubGroup.quaternion.slerp(desiredHubQuat, smoothRot);
          const sc = hubGroup.scale.x + (1.0 - hubGroup.scale.x) * smoothPos;
          hubGroup.scale.setScalar(sc);
        }
        // Update subtle golden projection rays from One Ring to the 4 corners of the arm tablet
        hubGroup.updateMatrixWorld(true);
        for (let ci = 0; ci < 4; ci++) {
          cornerWorld.copy(cornerLocal[ci]).applyMatrix4(hubGroup.matrixWorld);
          const base = ci * 6;
          projPosArr[base] = ringPos.x; projPosArr[base + 1] = ringPos.y; projPosArr[base + 2] = ringPos.z;
          projPosArr[base + 3] = cornerWorld.x; projPosArr[base + 4] = cornerWorld.y; projPosArr[base + 5] = cornerWorld.z;
        }
        projGeo.attributes.position.needsUpdate = true;
        projLines.visible = true;
      } else {
        projLines.visible = false;
        if (hubNeedsSnap) {
          const pose = getHeadPose?.();
          if (pose) {
            const fwd = pose.dir.clone(); fwd.y = 0; if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1); fwd.normalize();
            hubGroup.position.set(pose.pos.x + fwd.x * 0.92, pose.pos.y - 0.05, pose.pos.z + fwd.z * 0.92);
            hubGroup.lookAt(pose.pos.x, pose.pos.y - 0.03, pose.pos.z);
          }
          hubGroup.scale.setScalar(1.75);
          hubNeedsSnap = false;
        }
      }

      // === DIRECT PHYSICAL FINGERTIP TOUCH ON LEFT-ARM HOLOGRAPHIC TABLET ===
      let hoveredTarget = null;
      if (hasRightTip) {
        hubGroup.updateMatrixWorld(true);
        localTip.copy(rTipPos);
        hubGroup.worldToLocal(localTip);
        const inXY = Math.abs(localTip.x) <= HUB_W * 0.56 && Math.abs(localTip.y) <= HUB_H * 0.56;
        const inApproachZ = localTip.z > -0.05 && localTip.z < 0.13;
        if (inXY && inApproachZ) {
          touchCursor.visible = true;
          touchCursor.position.set(
            Math.max(-HUB_W * 0.49, Math.min(HUB_W * 0.49, localTip.x)),
            Math.max(-HUB_H * 0.49, Math.min(HUB_H * 0.49, localTip.y)),
            0.011
          );
          const prox = Math.max(0, Math.min(1, 1 - Math.max(0, localTip.z) / 0.12));
          touchCursor.scale.setScalar(1.5 - prox * 0.85);
          touchCursorMat.color.setHex(localTip.z < 0.02 ? 0xfde047 : 0x38bdf8);

          for (let i = 0; i < touchTargets.length; i++) {
            const t = touchTargets[i];
            if (!t.mesh.visible) continue;
            if (Math.abs(localTip.x - t.x) <= t.w * 0.52 && Math.abs(localTip.y - t.y) <= t.h * 0.52) {
              hoveredTarget = t;
              break;
            }
          }

          // Press through the glass plane to click
          if (localTip.z < 0.018 && localTip.z > -0.045) {
            if (!fingerPressed && hoveredTarget && now - lastTileTapMs > 380) {
              const fn = hoveredTarget.getAction?.();
              if (fn) {
                fingerPressed = true;
                lastTileTapMs = now;
                pulseRightHaptic(session, rightIdx, 0.45, 25);
                fn();
              }
            }
          } else if (localTip.z > 0.036) {
            fingerPressed = false;
          }
        } else {
          touchCursor.visible = false;
          fingerPressed = false;
        }
      } else {
        touchCursor.visible = false;
        fingerPressed = false;
      }

      // Subtle tactile hover pop on the target tile under your right finger
      for (let i = 0; i < touchTargets.length; i++) {
        const t = touchTargets[i];
        const isHov = t === hoveredTarget;
        const goalS = isHov ? 1.06 : 1.0;
        const goalZ = isHov ? (t.baseZ + 0.006) : t.baseZ;
        t.mesh.scale.setScalar(t.mesh.scale.x + (goalS - t.mesh.scale.x) * Math.min(1, dt * 16));
        t.mesh.position.z += (goalZ - t.mesh.position.z) * Math.min(1, dt * 16);
      }
    } else {
      projLines.visible = false;
      touchCursor.visible = false;
    }
  }

  $('oneRingPhoneBtn')?.addEventListener('click', () => toggleHub());
  $('oneRingLaunchBtn')?.addEventListener('click', () => toggleHub());
  $('oneRingMicBtn')?.addEventListener('click', () => scarletTerminal?.toggleVoiceCapture());
  $('orHubBack')?.addEventListener('click', () => { hubPage = 'root'; onSound?.(520, 0.05); renderHub(); });
  $('orHubClose')?.addEventListener('click', closeHub);

  purgeLegacyArmButtons();
  loadCustomRingModel(false);

  return { ringGroup, hubGroup, openHub, closeHub, toggleHub, loadCustomRingModel, registerInteractables, update };
}