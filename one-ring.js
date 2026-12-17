import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { PREFAB_LIST } from './prefab-catalog.js?v=75';
import { EXTRA_WORLD_PRESETS } from './extra-worlds.js?v=75';

const NOOP = () => {};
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

function tagOneRingTree(obj) {
  obj.traverse(o => { o.userData.isOneRingUI = true; o.userData.noPaint = true; });
}

function hasCanvasTexture(mesh) {
  if (!mesh?.material) return false;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (let i = 0; i < mats.length; i++) {
    const m = mats[i];
    const map = m?.map || m?.emissiveMap;
    if (map && (map.isCanvasTexture || (map.image && map.image.tagName === 'CANVAS'))) return true;
  }
  return false;
}

export function createOneRingHub({ graph, scene, camera, renderer, playerRig, zeroG, skeletonHands = null, hoverSkiff = null, skipGroups = [], cloudVault = null, readAssetBuffer = null, saveAssetBuffer = null, heavyWorld = null, getHeadPose, scarletTerminal, scarletCore, funnelHub, onAction, onEnterPhone2D, onSound, onStatus }) {
  const $ = id => document.getElementById(id);
  let hubOpen = false;
  let hubPage = 'root';
  let attachMode = 'arm';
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
  let wasPresenting = false;
  let hoveredId = '';
  let armSweepCount = 0;
  let lastArmSweepMs = 0;
  let lastHandSig = '';
  const FAR_VEC = new THREE.Vector3(0, -500, 0);
  const lockedSet = new WeakSet();

  // === 0. PERMANENT LEGACY ARM/WRIST BUTTON LOCKOUT (BLOCKS PER-FRAME RE-ENABLE) ===
  function lockLegacyObject(obj) {
    if (!obj || obj.userData?.isOneRingUI || lockedSet.has(obj)) return false;
    lockedSet.add(obj);
    obj.visible = false;
    try {
      Object.defineProperty(obj, 'visible', { get: () => false, set: NOOP, configurable: true });
    } catch {}
    obj.getWorldPosition = (target) => (target && typeof target.set === 'function' ? target.set(0, -500, 0) : FAR_VEC.set(0, -500, 0));
    if (obj.isMesh) obj.raycast = NOOP;
    if (obj.userData) { obj.userData.isButton = false; obj.userData.onActivate = null; }
    return true;
  }

  function lockLegacyTree(root) {
    if (!root || root.userData?.isOneRingUI) return 0;
    let n = 0;
    root.traverse(o => { if (lockLegacyObject(o)) n++; });
    return n;
  }

  function stubSkeletonHandsApi() {
    if (!skeletonHands) return;
    Object.keys(skeletonHands).forEach(k => {
      const val = skeletonHands[k];
      if (typeof val === 'function') {
        if (/btn|button|abort|power|cuff/i.test(k) && /get|world|pos|vec/i.test(k)) {
          skeletonHands[k] = (out) => (out && typeof out.set === 'function' ? out.set(0, -500, 0) : FAR_VEC.set(0, -500, 0));
        } else if (/setScreenOpenVisual|setPowersOpenVisual|setAbortVisual/i.test(k)) {
          skeletonHands[k] = NOOP;
        }
      } else if (Array.isArray(val) && /btn|button|cuff|abort|power/i.test(k)) {
        val.forEach(lockLegacyTree);
      } else if (val && val.isObject3D && /btn|button|cuff|abort|power|wrist|panel/i.test(k)) {
        lockLegacyTree(val);
      }
    });
  }

  const _swPos = new THREE.Vector3(), _swScale = new THREE.Vector3();
  function getWorldRadius(mesh) {
    if (!mesh?.geometry) return 0;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const r = mesh.geometry.boundingSphere?.radius || 0;
    mesh.getWorldScale(_swScale);
    return r * Math.max(Math.abs(_swScale.x), Math.abs(_swScale.y), Math.abs(_swScale.z));
  }

  function sweepLegacyArmButtons(lRefPos, rRefPos) {
    stubSkeletonHandsApi();
    if (!scene) return 0;

    // Skip full world containers & our own Ring / Boat UI
    const skip = new Set(skipGroups || []);
    skip.add(ringGroup); skip.add(ringHitMesh); skip.add(hubGroup);
    if (hoverSkiff?.skiffGroup) skip.add(hoverSkiff.skiffGroup);
    if (scarletCore?.orb) skip.add(scarletCore.orb);
    if (camera) skip.add(camera);

    const protectedParents = new Set([scene, playerRig, camera]);
    if (renderer?.xr) {
      for (let i = 0; i < 2; i++) {
        try { protectedParents.add(renderer.xr.getController(i)); } catch {}
        try { protectedParents.add(renderer.xr.getHand(i)); } catch {}
      }
    }
    if (skeletonHands?.group) protectedParents.add(skeletonHands.group);

    const nearArmMeshes = [];
    const btnSeeds = [];

    const walk = (node) => {
      if (!node || skip.has(node) || node.userData?.isOneRingUI || lockedSet.has(node)) return;
      if (node.userData?.isUiPanel || node.userData?.isChalkboard || node.userData?.holoAsm) return;
      if (node.isMesh) {
        const wr = getWorldRadius(node);
        if (wr > 0.004 && wr < 0.22) {
          node.getWorldPosition(_swPos);
          const dL = lRefPos ? _swPos.distanceTo(lRefPos) : 99;
          const dR = rRefPos ? _swPos.distanceTo(rRefPos) : 99;
          if (dL < 0.42 || dR < 0.42) {
            const posCopy = _swPos.clone();
            const isBtn = !!(node.userData?.isButton || typeof node.userData?.onActivate === 'function' || node.userData?.armBtn || node.userData?.wristBtn || hasCanvasTexture(node));
            nearArmMeshes.push({ mesh: node, pos: posCopy, wr, isBtn });
            if (isBtn) btnSeeds.push({ mesh: node, pos: posCopy });
          }
        }
      }
      const ch = node.children;
      if (ch && ch.length) { for (let i = 0; i < ch.length; i++) walk(ch[i]); }
    };
    walk(scene);

    if (!btnSeeds.length) return 0;
    let lockedCount = 0;

    // 1. Lock every detected wrist/forearm button AND its dedicated cuff group (bezel + ring + label)
    for (let i = 0; i < btnSeeds.length; i++) {
      const m = btnSeeds[i].mesh;
      let target = m;
      const p = m.parent;
      if (p && !protectedParents.has(p) && !p.userData?.isOneRingUI && p.children.length <= 12) {
        let subMeshes = 0;
        let hasJoint = false;
        p.traverse(ch => {
          if (ch.isMesh) subMeshes++;
          if (ch.joints || /joint|finger|bone/i.test(ch.name || '')) hasJoint = true;
        });
        if (!hasJoint && subMeshes <= 10) target = p;
      }
      lockedCount += lockLegacyTree(target);
    }

    // 2. Lock any remaining cuff band / glow ring / bezel sitting within 10cm of a detected arm button
    for (let i = 0; i < nearArmMeshes.length; i++) {
      const item = nearArmMeshes[i];
      if (lockedSet.has(item.mesh) || item.isBtn) continue;
      const gType = item.mesh.geometry?.type || '';
      const looksLikeCuffPart = (gType === 'TorusGeometry' || gType === 'RingGeometry' || gType === 'PlaneGeometry' || (item.wr > 0.022 && item.wr < 0.14 && gType === 'BoxGeometry'));
      if (!looksLikeCuffPart) continue;
      for (let j = 0; j < btnSeeds.length; j++) {
        if (item.pos.distanceTo(btnSeeds[j].pos) < 0.11) {
          lockedCount += lockLegacyTree(item.mesh);
          break;
        }
      }
    }
    return lockedCount;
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
    new THREE.SphereGeometry(0.042, 8, 8),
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

  // === 2. ZERO-FREEZE SINGLE-CANVAS LEFT-ARM HOLOGRAPHIC TABLET (32cm x 22cm) ===
  const HUB_W = 0.32;
  const HUB_H = 0.22;
  const CW = 1024;
  const CH = 704;

  const hubCanvas = document.createElement('canvas');
  hubCanvas.width = CW;
  hubCanvas.height = CH;
  const hCtx = hubCanvas.getContext('2d');
  const hubTex = new THREE.CanvasTexture(hubCanvas);
  hubTex.colorSpace = THREE.SRGBColorSpace;
  hubTex.generateMipmaps = false;
  hubTex.minFilter = THREE.LinearFilter;
  hubTex.magFilter = THREE.LinearFilter;

  const hubGroup = new THREE.Group();
  hubGroup.visible = false;
  hubGroup.position.set(0, -500, 0);
  if (scene) scene.add(hubGroup);

  const hubScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(HUB_W, HUB_H),
    new THREE.MeshBasicMaterial({ map: hubTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
  );
  hubScreen.renderOrder = 20;
  hubGroup.add(hubScreen);

  const touchCursorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const touchCursor = new THREE.Mesh(new THREE.RingGeometry(0.004, 0.009, 18), touchCursorMat);
  touchCursor.position.set(0, 0, 0.008);
  touchCursor.renderOrder = 22;
  touchCursor.visible = false;
  hubGroup.add(touchCursor);

  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide });
  const vrButtons = [ringHitMesh];
  const laserHits = [];
  let activeRegions = [];

  function makeLaserHit(id, px, py, pw, ph) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((pw / CW) * HUB_W, (ph / CH) * HUB_H), hitMat);
    const lx = ((px + pw / 2) / CW - 0.5) * HUB_W;
    const ly = (0.5 - (py + ph / 2) / CH) * HUB_H;
    m.position.set(lx, ly, 0.003);
    m.userData = {
      isButton: true, noPaint: true, isOneRingUI: true,
      onActivate: () => {
        if (!hubOpen) return;
        const reg = activeRegions.find(r => r.id === id);
        if (reg?.fn) { onSound?.(680, 0.05, 'triangle'); reg.fn(); }
      }
    };
    hubGroup.add(m); vrButtons.push(m); laserHits.push({ id, mesh: m });
  }
  makeLaserHit('nav_back',  18,  16, 160, 86);
  makeLaserHit('nav_pin',  664,  16, 158, 86);
  makeLaserHit('nav_close',836,  16, 170, 86);
  for (let i = 0; i < 6; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    makeLaserHit('tile_' + i, 22 + col * 334, 126 + row * 282, 312, 260);
  }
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
          { t: 'SCARLET', s: 'GOD • VOICE • AI',    c: '#f43f5e', fn: () => { hubPage = 'scarlet'; renderHub(); } },
          { t: 'TRAVEL',  s: 'WORLDS • HEAVY .GLB', c: '#38bdf8', fn: () => { hubPage = 'travel'; travelPage = 0; renderHub(); } },
          { t: 'BUILD',   s: 'OBJECTS • FUNNEL',    c: '#34d399', fn: () => { hubPage = 'build'; renderHub(); } },
          { t: 'EDIT',    s: 'MOVE • UNDO • SCALE', c: '#fbbf24', fn: () => { hubPage = 'edit'; renderHub(); } },
          { t: 'POWERS',  s: 'SKIFF • ZERO-G',      c: '#c084fc', fn: () => { hubPage = 'powers'; renderHub(); } },
          { t: 'SYSTEM',  s: 'AR • CLOUD • RING',   c: '#94a3b8', fn: () => { hubPage = 'system'; renderHub(); } }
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
      const totalPages = Math.max(1, Math.ceil(combined.length / 4));
      travelPage = travelPage % totalPages;
      const slice = combined.slice(travelPage * 4, travelPage * 4 + 4);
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
      while (tiles.length < 4) tiles.push({ t: '', s: '', c: '#1e293b', fn: null });
      tiles.push({ t: 'FUNNEL / .GLB', s: 'UPLOAD OR CACHE', c: '#22d3ee', fn: () => runModalOrExit(() => funnelHub?.openModal('worlds'), 'open_funnel_2d') });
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
          title: 'HEAVY WORLD SCALE', sub: 'ADJUST SKETCHFAB WORLD',
          tiles: [
            { t: 'WORLD 2x BIG', s: 'ENLARGE LANDSCAPE', c: '#34d399', fn: () => heavyWorld.adjustScale(2) },
            { t: 'WORLD 0.5x',   s: 'SHRINK LANDSCAPE',  c: '#fbbf24', fn: () => heavyWorld.adjustScale(0.5) },
            { t: 'FLOOR +5M',    s: 'RAISE TERRAIN',     c: '#38bdf8', fn: () => heavyWorld.adjustHeight(5) },
            { t: 'FLOOR -5M',    s: 'LOWER TERRAIN',     c: '#22d3ee', fn: () => heavyWorld.adjustHeight(-5) },
            { t: 'RESET SCALE',  s: 'AUTO 1:1 FIT',      c: '#f472b6', fn: () => heavyWorld.adjustScale(0) },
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
      const skSeated = !!hoverSkiff?.isSeated?.();
      const skOut = !!hoverSkiff?.isSpawned?.();
      const skTile = skSeated
        ? { t: 'EXIT SKIFF',  s: 'DISMOUNT HERE',  c: '#f43f5e', fn: () => { closeHub(); hoverSkiff?.exitSkiff(); } }
        : (skOut
          ? { t: 'BOARD SKIFF', s: 'RECALL & ENTER', c: '#22d3ee', fn: () => { closeHub(); hoverSkiff?.spawnInFront(); hoverSkiff?.enterSkiff(); } }
          : { t: 'HOVER SKIFF', s: 'SPAWN VEHICLE',  c: '#22d3ee', fn: () => { closeHub(); hoverSkiff?.spawnInFront(); } });
      return {
        title: 'POWERS & SKIFF', sub: 'SEATED FLIGHT • ZERO-G',
        tiles: [
          skTile,
          { t: 'ZERO-G PANEL', s: '10 FLIGHT POWERS',  c: '#fbbf24', fn: () => { closeHub(); onAction('toggle_powers'); } },
          { t: 'SHRINK 14%',   s: 'MICRO / NORMAL',    c: '#38bdf8', fn: () => { onAction('toggle_shrink'); } },
          { t: 'ABORT -> HOME',s: 'ALL OFF • TARDIS',  c: '#f43f5e', fn: () => { closeHub(); try { hoverSkiff?.exitSkiff?.(); zeroG?.disableAll?.(); zeroG?.setAllOff?.(); } catch {} onAction('return_tardis'); } },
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
        { t: 'RELOAD RING', s: customRingRoot ? 'CLEAN ARMS + GLB' : 'SYNC .GLB NOW', c: '#fbbf24', fn: async () => { armSweepCount = 0; const ok = await loadCustomRingModel(true); onStatus?.(ok ? ('💍 Active: ' + customRingName) : 'Arms swept — Ring-Only active'); renderHub(); } },
        { t: 'DATABANK $',  s: 'INVENTORY & 3D',     c: '#22d3ee', fn: () => runModalOrExit(() => $('dbOpenBtnLaunch')?.click()) },
        { t: 'WEBHOOKS',    s: 'REAL-WORLD HOOKS',   c: '#4ade80', fn: () => runModalOrExit(() => $('webhookModalBtn')?.click()) },
        { t: 'EXIT TO HOME',s: 'LAUNCH SCREEN',      c: '#f43f5e', fn: () => runModalOrExit(() => $('phoneExitBtn')?.click()) }
      ]
    };
  }

  function drawHubCanvas(spec) {
    activeRegions = [];
    hCtx.clearRect(0, 0, CW, CH);
    hCtx.fillStyle = 'rgba(7, 5, 14, 0.94)';
    hCtx.fillRect(0, 0, CW, CH);
    hCtx.strokeStyle = '#f59e0b';
    hCtx.lineWidth = 8;
    hCtx.strokeRect(4, 4, CW - 8, CH - 8);

    const drawBtnBox = (id, x, y, w, h, title, sub, col, fn, isNav = false) => {
      const isHov = hoveredId === id;
      hCtx.fillStyle = isHov ? 'rgba(251, 191, 36, 0.24)' : (isNav ? '#140c1d' : '#0d0917');
      hCtx.fillRect(x, y, w, h);
      hCtx.strokeStyle = isHov ? '#ffffff' : col;
      hCtx.lineWidth = isHov ? 8 : 5;
      hCtx.strokeRect(x, y, w, h);
      if (!isNav) {
        hCtx.fillStyle = col;
        hCtx.fillRect(x, y, w, 14);
      }
      hCtx.fillStyle = '#ffffff';
      hCtx.font = isNav ? '900 32px sans-serif' : '900 34px sans-serif';
      hCtx.textAlign = 'center'; hCtx.textBaseline = 'middle';
      hCtx.fillText(String(title || '').slice(0, 15), x + w / 2, sub ? (y + h * 0.44) : (y + h * 0.52));
      if (sub) {
        hCtx.fillStyle = col;
        hCtx.font = 'bold 21px monospace';
        hCtx.fillText(String(sub).slice(0, 22), x + w / 2, y + h * 0.72);
      }
      if (fn) activeRegions.push({ id, x, y, w, h, fn });
    };

    if (hubPage !== 'root') {
      drawBtnBox('nav_back', 18, 16, 160, 86, '< HUB', '', '#fbbf24', () => { hubPage = 'root'; renderHub(); }, true);
    }
    hCtx.fillStyle = '#fde047'; hCtx.font = '900 34px sans-serif'; hCtx.textAlign = 'center'; hCtx.textBaseline = 'middle';
    hCtx.fillText(String(spec.title || '').slice(0, 22), 422, 46);
    hCtx.fillStyle = '#94a3b8'; hCtx.font = 'bold 20px monospace';
    hCtx.fillText(String(spec.sub || '').slice(0, 30), 422, 82);

    drawBtnBox('nav_pin', 664, 16, 158, 86, attachMode === 'arm' ? 'ARM' : 'PIN', '', attachMode === 'arm' ? '#22d3ee' : '#fbbf24', () => {
      attachMode = attachMode === 'arm' ? 'pin' : 'arm';
      hubNeedsSnap = true;
      onStatus?.(attachMode === 'arm' ? '🦾 Tablet Attached to Left Arm' : '📌 Tablet Pinned in Space');
      renderHub();
    }, true);
    drawBtnBox('nav_close', 836, 16, 170, 86, 'CLOSE', '', '#f43f5e', () => closeHub(), true);

    spec.tiles.forEach((t, i) => {
      if (!t.t) return;
      const col = i % 3, row = Math.floor(i / 3);
      drawBtnBox('tile_' + i, 22 + col * 334, 126 + row * 282, 312, 260, t.t, t.s, t.c || '#fbbf24', t.fn, false);
    });

    laserHits.forEach(lh => { lh.mesh.visible = activeRegions.some(r => r.id === lh.id); });
    hubTex.needsUpdate = true;
  }

  let lastSpec = null;
  function renderHub() {
    lastSpec = getPageSpec();
    drawHubCanvas(lastSpec);
    const titleEl = $('orHubTitle'), subEl = $('orHubSub'), backEl = $('orHubBack'), gridEl = $('orHubGrid');
    if (titleEl) titleEl.textContent = lastSpec.title;
    if (subEl) subEl.textContent = lastSpec.sub;
    if (backEl) backEl.classList.toggle('hidden', hubPage === 'root');
    if (gridEl) {
      gridEl.innerHTML = '';
      lastSpec.tiles.forEach(t => {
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
    hoveredId = '';
    fingerPressed = true;
    lastTileTapMs = performance.now();
    renderHub();
    if (renderer.xr.isPresenting) {
      hubGroup.visible = true;
    } else {
      $('oneRingModal')?.classList.remove('hidden');
    }
    onSound?.(740, 0.08, 'triangle');
    onStatus?.('💍 Left-Arm Holo Tablet Active');
  }

  function closeHub() {
    hubOpen = false;
    hoveredId = '';
    hubGroup.visible = false;
    touchCursor.visible = false;
    hubGroup.position.set(0, -500, 0);
    $('oneRingModal')?.classList.add('hidden');
  }

  function toggleHub() {
    if (hubOpen) { closeHub(); onSound?.(420, 0.06); }
    else openHub('root');
  }

  function registerInteractables(webhookButtons) {
    stubSkeletonHandsApi();
    vrButtons.forEach(b => { if (!webhookButtons.includes(b)) webhookButtons.push(b); });
  }

  // === 3. ZERO-ALLOCATION XR TRACKING, CENTER-SHIFTED LEFT-ARM TABLET & FINGER TOUCH ===
  const headPos = new THREE.Vector3(), headFwd = new THREE.Vector3(), headQuat = new THREE.Quaternion();
  const flatFwd = new THREE.Vector3(), headRight = new THREE.Vector3(), camUp = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0);
  const ringPos = new THREE.Vector3(), ringQuat = new THREE.Quaternion(), midPos = new THREE.Vector3();
  const wristPos = new THREE.Vector3(), rWristPos = new THREE.Vector3();
  const palmNorm = new THREE.Vector3(), toRing = new THREE.Vector3(), toRingDir = new THREE.Vector3(), ringToHead = new THREE.Vector3();
  const rTipPos = new THREE.Vector3(), localTip = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), localOff = new THREE.Vector3();
  const desiredHubPos = new THREE.Vector3(), desiredHubQuat = new THREE.Quaternion(), lookMat = new THREE.Matrix4(), fromHead = new THREE.Vector3();
  const invHubMat = new THREE.Matrix4();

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

  function pulseRightHaptic(session, rightIdx, strength = 0.4, ms = 24) {
    try {
      const act = session?.inputSources?.[rightIdx]?.gamepad?.hapticActuators?.[0];
      if (act?.pulse) act.pulse(strength, ms);
    } catch {}
  }

  function update(now, dt) {
    const isXR = !!renderer.xr.isPresenting;
    if (!isXR) {
      wasPresenting = false;
      ringGroup.visible = false;
      touchCursor.visible = false;
      ringHitMesh.position.set(0, -500, 0);
      ringArmed = false;
      return;
    }
    if (!wasPresenting) {
      wasPresenting = true;
      armSweepCount = 0;
      lastHandSig = '';
      stubSkeletonHandsApi();
      if (!customRingRoot && !ringLoading) loadCustomRingModel(false);
    }

    const { leftIdx, rightIdx, leftIsHand, rightIsHand, session } = findHandsBySide();
    const handSig = leftIdx + ':' + (leftIsHand ? 1 : 0) + ':' + rightIdx + ':' + (rightIsHand ? 1 : 0);
    if (handSig !== lastHandSig) {
      lastHandSig = handSig;
      armSweepCount = 0;
    }

    // Locate right wrist & right index fingertip first (so right-arm buttons get swept even if left hand is down)
    let hasRightTip = false, hasRightWrist = false;
    if (rightIdx >= 0) {
      const rHand = renderer.xr.getHand(rightIdx);
      const rIdxTip = rHand?.joints?.['index-finger-tip'];
      const rWristJ = rHand?.joints?.['wrist'];
      if (rightIsHand && rIdxTip && rIdxTip.visible && rIdxTip.position.lengthSq() > 0.0001) {
        rIdxTip.getWorldPosition(rTipPos); hasRightTip = true;
      }
      if (rightIsHand && rWristJ && rWristJ.visible && rWristJ.position.lengthSq() > 0.0001) {
        rWristJ.getWorldPosition(rWristPos); hasRightWrist = true;
      } else if (!rightIsHand) {
        const rCtrl = renderer.xr.getController(rightIdx);
        if (rCtrl) {
          rCtrl.getWorldPosition(rWristPos); hasRightWrist = true;
          rTipPos.set(0, 0, -0.045).applyMatrix4(rCtrl.matrixWorld); hasRightTip = true;
        }
      }
    }

    let hasLeftWrist = false;
    let anchored = false;
    let palmFacing = false;
    let hasArmAnchor = false;

    camera.getWorldPosition(headPos);
    camera.getWorldDirection(headFwd);
    camera.getWorldQuaternion(headQuat);
    flatFwd.set(headFwd.x, 0, headFwd.z);
    if (flatFwd.lengthSq() < 0.0001) flatFwd.set(0, 0, -1);
    flatFwd.normalize();
    headRight.crossVectors(flatFwd, upY).normalize();
    camUp.set(0, 1, 0).applyQuaternion(headQuat).normalize();

    if (leftIdx >= 0) {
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

        if (wristJoint && wristJoint.visible && wristJoint.position.lengthSq() > 0.0001) {
          wristJoint.getWorldPosition(wristPos);
        } else {
          wristPos.copy(ringPos);
        }
        hasLeftWrist = true;
        desiredHubPos.copy(wristPos)
          .addScaledVector(headRight, 0.13)
          .addScaledVector(upY, 0.09)
          .addScaledVector(flatFwd, 0.04);
        hasArmAnchor = true;
      } else if (!leftIsHand) {
        const lCtrl = renderer.xr.getController(leftIdx);
        if (lCtrl) {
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

          lCtrl.getWorldPosition(wristPos);
          hasLeftWrist = true;
          desiredHubPos.copy(wristPos)
            .addScaledVector(headRight, 0.13)
            .addScaledVector(upY, 0.10)
            .addScaledVector(flatFwd, 0.05);
          hasArmAnchor = true;
        }
      }
    }

    // Sweep & permanently lock legacy arm/wrist buttons right as hands appear (up to 4 passes, <0.15ms each)
    if (armSweepCount < 4 && (hasLeftWrist || hasRightWrist) && now - lastArmSweepMs > 550) {
      lastArmSweepMs = now;
      armSweepCount++;
      const cleared = sweepLegacyArmButtons(hasLeftWrist ? wristPos : null, hasRightWrist ? rWristPos : null);
      if (cleared > 0) onStatus?.('💍 Ring-Only Arms Active (cleared legacy arm buttons)');
    }

    if (!anchored) { ringGroup.visible = false; ringHitMesh.position.set(0, -500, 0); ringArmed = false; return; }

    toRing.copy(ringPos).sub(headPos);
    const distToHead = toRing.length();
    toRingDir.copy(toRing).multiplyScalar(1 / Math.max(0.001, distToHead));
    const inFront = distToHead > 0.14 && distToHead < 0.78 && headFwd.dot(toRingDir) > 0.42;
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

    if (ringArmed || hubOpen) {
      ringHitMesh.position.copy(ringPos);
      if (hasRightTip && now - lastToggleMs > 850) {
        if (rTipPos.distanceTo(ringPos) < (rightIsHand ? 0.042 : 0.058)) {
          lastToggleMs = now;
          pulseRightHaptic(session, rightIdx, 0.5, 30);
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

    if (hubOpen) {
      hubGroup.visible = true;
      if (attachMode === 'arm' && hasArmAnchor) {
        fromHead.copy(desiredHubPos).sub(headPos);
        const dEye = fromHead.length();
        if (dEye > 0.001 && dEye < 0.36) {
          desiredHubPos.copy(headPos).addScaledVector(fromHead, 0.36 / dEye);
        }
        lookMat.lookAt(headPos, desiredHubPos, camUp);
        desiredHubQuat.setFromRotationMatrix(lookMat);
        const smooth = Math.min(1, dt * 14);
        if (hubNeedsSnap) {
          hubGroup.position.copy(desiredHubPos);
          hubGroup.quaternion.copy(desiredHubQuat);
          hubGroup.scale.setScalar(1.0);
          hubNeedsSnap = false;
        } else {
          hubGroup.position.lerp(desiredHubPos, smooth);
          hubGroup.quaternion.slerp(desiredHubQuat, smooth);
          hubGroup.scale.setScalar(1.0);
        }
      } else if (hubNeedsSnap) {
        hubGroup.position.set(headPos.x + flatFwd.x * 0.85, headPos.y - 0.06, headPos.z + flatFwd.z * 0.85);
        lookMat.lookAt(headPos, hubGroup.position, camUp);
        hubGroup.quaternion.setFromRotationMatrix(lookMat);
        hubGroup.scale.setScalar(2.1);
        hubNeedsSnap = false;
      }

      let nextHover = '';
      if (hasRightTip) {
        hubGroup.updateMatrixWorld();
        invHubMat.copy(hubGroup.matrixWorld).invert();
        localTip.copy(rTipPos).applyMatrix4(invHubMat);
        const inXY = Math.abs(localTip.x) <= HUB_W * 0.54 && Math.abs(localTip.y) <= HUB_H * 0.54;
        const inZ = localTip.z > -0.045 && localTip.z < 0.11;
        if (inXY && inZ) {
          touchCursor.visible = true;
          touchCursor.position.set(
            Math.max(-HUB_W * 0.49, Math.min(HUB_W * 0.49, localTip.x)),
            Math.max(-HUB_H * 0.49, Math.min(HUB_H * 0.49, localTip.y)),
            0.008
          );
          const prox = Math.max(0, Math.min(1, 1 - Math.max(0, localTip.z) / 0.10));
          touchCursor.scale.setScalar(1.4 - prox * 0.75);
          touchCursorMat.color.setHex(localTip.z < 0.018 ? 0xfde047 : 0x38bdf8);

          const px = (localTip.x / HUB_W + 0.5) * CW;
          const py = (0.5 - localTip.y / HUB_H) * CH;
          let hitReg = null;
          for (let i = 0; i < activeRegions.length; i++) {
            const r = activeRegions[i];
            if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
              hitReg = r; nextHover = r.id; break;
            }
          }

          if (localTip.z < 0.016 && localTip.z > -0.04) {
            if (!fingerPressed && hitReg && now - lastTileTapMs > 360) {
              fingerPressed = true;
              lastTileTapMs = now;
              pulseRightHaptic(session, rightIdx, 0.45, 24);
              onSound?.(700, 0.05, 'triangle');
              hitReg.fn();
            }
          } else if (localTip.z > 0.032) {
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

      if (nextHover !== hoveredId && lastSpec) {
        hoveredId = nextHover;
        drawHubCanvas(lastSpec);
      }
    } else {
      touchCursor.visible = false;
    }
  }

  $('oneRingPhoneBtn')?.addEventListener('click', () => toggleHub());
  $('oneRingLaunchBtn')?.addEventListener('click', () => toggleHub());
  $('oneRingMicBtn')?.addEventListener('click', () => scarletTerminal?.toggleVoiceCapture());
  $('orHubBack')?.addEventListener('click', () => { hubPage = 'root'; onSound?.(520, 0.05); renderHub(); });
  $('orHubClose')?.addEventListener('click', closeHub);

  stubSkeletonHandsApi();
  loadCustomRingModel(false);

  return { ringGroup, hubGroup, openHub, closeHub, toggleHub, loadCustomRingModel, registerInteractables, update };
}