import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { getApps } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';

const HW_DB = 'tardis_heavy_worlds_v1';
const HW_STORE = 'blobs';
const DRV_TOK_KEY = 'tardis_drive_tok_v1';
const DRV_FOLDER_NAME = 'TARDIS-OS-Vault';
const CHUNK_BYTES = 8 * 1024 * 1024;

let _loader = null;
let _meshoptReady = false;
async function getHeavyLoader() {
  if (!_loader) {
    _loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    _loader.setDRACOLoader(draco);
  }
  if (!_meshoptReady) {
    _meshoptReady = true;
    try {
      const mod = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js');
      if (mod?.MeshoptDecoder) _loader.setMeshoptDecoder(mod.MeshoptDecoder);
    } catch {}
  }
  return _loader;
}

function openHwDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(HW_DB, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(HW_STORE)) db.createObjectStore(HW_STORE);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function saveHeavyBlob(key, blob) {
  const db = await openHwDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(HW_STORE, 'readwrite');
    tx.objectStore(HW_STORE).put(blob, key);
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  });
}

export async function readHeavyBlob(key) {
  if (!key) return null;
  try {
    const db = await openHwDb();
    return await new Promise(res => {
      const r = db.transaction(HW_STORE, 'readonly').objectStore(HW_STORE).get(key);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => res(null);
    });
  } catch { return null; }
}

async function parseDriveErr(res, prefix) {
  let detail = '';
  try {
    const j = await res.json();
    detail = j?.error?.message || j?.error?.errors?.[0]?.reason || '';
  } catch {}
  if (res.status === 401) {
    try { sessionStorage.removeItem(DRV_TOK_KEY); } catch {}
    return prefix + ': Session expired — tap Reconnect 5TB Drive.';
  }
  if (res.status === 403) {
    if (/disabled|not been used|accessNotConfigured/i.test(detail)) {
      return 'Drive API is OFF on skill-tree-4cffd — enable Google Drive API in Cloud Console first.';
    }
    if (/insufficient|scope|permission/i.test(detail)) {
      try { sessionStorage.removeItem(DRV_TOK_KEY); } catch {}
      return 'Missing Drive permission — tap Reconnect 5TB Drive and check the Drive box.';
    }
    return 'Drive 403: ' + (detail || 'Enable Google Drive API or tap Reconnect 5TB Drive.');
  }
  return prefix + ' (HTTP ' + res.status + (detail ? ': ' + detail : '') + ')';
}

async function reconnectDriveWithScopes() {
  const app = getApps()[0];
  if (!app) throw new Error('Firebase app not initialized.');
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive.file');
  provider.addScope('https://www.googleapis.com/auth/drive.readonly');
  provider.setCustomParameters({ prompt: 'consent' });
  const res = await signInWithPopup(auth, provider);
  const cred = GoogleAuthProvider.credentialFromResult(res);
  if (!cred?.accessToken) throw new Error('Google did not return a Drive access token.');
  try { sessionStorage.setItem(DRV_TOK_KEY, cred.accessToken); } catch {}
  return cred.accessToken;
}

async function getDriveToken() {
  let tok = sessionStorage.getItem(DRV_TOK_KEY) || '';
  if (!tok) tok = await reconnectDriveWithScopes();
  return tok;
}

async function getVaultFolderId(tok) {
  const q = `name='${DRV_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&fields=files(id,name)', {
    headers: { Authorization: 'Bearer ' + tok }
  });
  if (!r.ok) throw new Error(await parseDriveErr(r, 'Drive Vault lookup'));
  const d = await r.json();
  if (d.files?.length) return d.files[0].id;
  const cr = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRV_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
  });
  if (!cr.ok) throw new Error(await parseDriveErr(cr, 'Create Vault folder'));
  return (await cr.json()).id;
}

function downscaleTexInPlace(tex, maxDim) {
  if (!tex?.image) return;
  const w = tex.image.width || 0, h = tex.image.height || 0;
  if (w <= maxDim && h <= maxDim) return;
  try {
    const sc = maxDim / Math.max(w, h);
    const nw = Math.max(32, Math.round(w * sc)), nh = Math.max(32, Math.round(h * sc));
    const cv = document.createElement('canvas'); cv.width = nw; cv.height = nh;
    cv.getContext('2d').drawImage(tex.image, 0, 0, nw, nh);
    tex.image = cv;
    tex.needsUpdate = true;
  } catch {}
}

export function createHeavyWorldLoader({ graph, cloudVault, renderer, onAutoPush, onRebuild, onStatus, onSound }) {
  let activeSpace = null;
  let activeGroup = null;
  let loadToken = 0;

  function setProgressBanner(text, show = true) {
    const bar = document.getElementById('heavyLoadBar');
    const txt = document.getElementById('heavyLoadTxt');
    if (bar) bar.classList.toggle('hidden', !show);
    if (txt && text) txt.textContent = text;
    if (text) onStatus?.(text);
  }

  async function uploadBlobChunked(fileName, blob, onProg) {
    const tok = await getDriveToken();
    const folderId = await getVaultFolderId(tok);
    const total = blob.size;
    const mbTot = (total / 1048576).toFixed(1);
    onProg?.(`Initializing ${mbTot} MB upload to 5TB Drive...`);

    const initRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + tok,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'model/gltf-binary',
        'X-Upload-Content-Length': String(total)
      },
      body: JSON.stringify({ name: fileName, parents: [folderId] })
    });
    if (!initRes.ok) throw new Error(await parseDriveErr(initRes, 'Drive upload init'));
    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) throw new Error('Missing Drive resumable URL.');

    let offset = 0;
    let meta = null;
    while (offset < total) {
      const end = Math.min(offset + CHUNK_BYTES, total);
      const chunk = blob.slice(offset, end);
      const range = `bytes ${offset}-${end - 1}/${total}`;
      let ok = false, lastErr = '';
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          const r = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'model/gltf-binary', 'Content-Range': range },
            body: chunk
          });
          if (r.status === 308) { ok = true; break; }
          if (r.ok) { meta = await r.json(); ok = true; break; }
          lastErr = 'HTTP ' + r.status;
        } catch (e) { lastErr = e.message; }
        await new Promise(rs => setTimeout(rs, attempt * 1000));
      }
      if (!ok) throw new Error(`Chunk upload failed at ${(offset / 1048576).toFixed(0)} MB (${lastErr})`);
      offset = end;
      const pct = Math.round((offset / total) * 100);
      onProg?.(`Uploading ${fileName}: ${(offset / 1048576).toFixed(1)} / ${mbTot} MB (${pct}%)`);
    }
    if (!meta?.id) throw new Error('Drive upload did not return file ID.');
    return meta.id;
  }

  async function downloadBlobStreaming(fileId, label, onProg) {
    const tok = await getDriveToken();
    onProg?.(`Connecting to 5TB Drive for ${label}...`);
    const res = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', {
      headers: { Authorization: 'Bearer ' + tok }
    });
    if (!res.ok) throw new Error(await parseDriveErr(res, 'Drive download'));
    const total = Number(res.headers.get('Content-Length') || 0);
    if (!res.body?.getReader) return await res.blob();
    const reader = res.body.getReader();
    const parts = [];
    let got = 0, lastUi = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.byteLength;
      const now = performance.now();
      if (now - lastUi > 220) {
        lastUi = now;
        const mb = (got / 1048576).toFixed(1);
        const pct = total > 0 ? ` (${Math.round((got / total) * 100)}%)` : '';
        onProg?.(`Streaming ${label}: ${mb}${total > 0 ? ' / ' + (total / 1048576).toFixed(1) : ''} MB${pct}`);
      }
    }
    return new Blob(parts, { type: 'model/gltf-binary' });
  }

  async function listDriveVaultGlbs() {
    const tok = await getDriveToken();
    const q = `(name contains '.glb' or name contains '.gltf') and trashed=false`;
    const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&pageSize=100&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime)', {
      headers: { Authorization: 'Bearer ' + tok }
    });
    if (!r.ok) throw new Error(await parseDriveErr(r, 'Drive scan'));
    const d = await r.json();
    return (d.files || []).filter(f => /\.(glb|gltf)$/i.test(f.name)).map(f => ({
      id: f.id,
      name: f.name,
      sizeBytes: Number(f.size || 0),
      sizeMb: +(Number(f.size || 0) / 1048576).toFixed(1)
    }));
  }

  function registerHeavyWorld({ name, heavyKey, driveFileId, sizeMb, url = '' }) {
    const clean = String(name || 'Heavy World').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 28);
    const sp = graph.addImportedWorld(clean, '', driveFileId || '');
    sp.isHeavy = true;
    sp.heavyKey = heavyKey || '';
    sp.driveFileId = driveFileId || '';
    sp.url = url || '';
    sp.sizeMb = Number(sizeMb || 0);
    sp.worldScale = 1;
    sp.yOffset = 0;
    sp.dbKey = '';
    try { graph.setSetting?.('heavySyncTs', Date.now()); } catch {}
    return sp;
  }

  async function funnelHeavyWorldFile(file, onProg) {
    const mb = +(file.size / 1048576).toFixed(1);
    const key = 'hw_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 99);
    onProg?.(`Caching ${file.name} (${mb} MB) locally...`);
    let cached = false;
    try { await saveHeavyBlob(key, file); cached = true; } catch { cached = false; }
    let fid = '';
    const hasTok = !!(sessionStorage.getItem(DRV_TOK_KEY) || cloudVault?.hasDriveToken?.());
    if (hasTok) {
      try {
        fid = await uploadBlobChunked('world_' + file.name, file, onProg);
      } catch (e) {
        if (!cached) throw e;
        onProg?.('Saved locally (Drive skipped: ' + e.message + ')');
      }
    } else if (!cached) {
      throw new Error('File too large for local cache alone — tap Reconnect 5TB Drive first.');
    }
    const sp = registerHeavyWorld({ name: file.name, heavyKey: cached ? key : '', driveFileId: fid, sizeMb: mb });
    await onAutoPush?.();
    onSound?.(820, 0.12, 'triangle');
    return sp;
  }

  async function linkDriveWorld(driveFile) {
    const sp = registerHeavyWorld({
      name: driveFile.name,
      heavyKey: 'hw_drv_' + driveFile.id.slice(0, 12),
      driveFileId: driveFile.id,
      sizeMb: driveFile.sizeMb
    });
    await onAutoPush?.();
    onSound?.(760, 0.1, 'triangle');
    return sp;
  }

  function applySpaceTransform(sp, grp) {
    if (!sp || !grp) return;
    const sc = Number(sp.worldScale || 1);
    const yOff = Number(sp.yOffset || 0);
    grp.scale.setScalar(sc);
    grp.position.y = yOff;
  }

  function adjustScale(mult) {
    if (!activeSpace || !activeGroup) return onStatus?.('Enter a Heavy World first to scale it.');
    if (mult === 0) activeSpace.worldScale = 1;
    else activeSpace.worldScale = Math.max(0.05, Math.min(20, +(Number(activeSpace.worldScale || 1) * mult).toFixed(3)));
    applySpaceTransform(activeSpace, activeGroup);
    try { graph.setSetting?.('heavySyncTs', Date.now()); } catch {}
    onAutoPush?.();
    onSound?.(640, 0.06);
    onStatus?.(`🌍 World Scale: ${Math.round(activeSpace.worldScale * 100)}%`);
  }

  function adjustHeight(deltaM) {
    if (!activeSpace || !activeGroup) return onStatus?.('Enter a Heavy World first.');
    activeSpace.yOffset = +(Number(activeSpace.yOffset || 0) + deltaM).toFixed(2);
    applySpaceTransform(activeSpace, activeGroup);
    try { graph.setSetting?.('heavySyncTs', Date.now()); } catch {}
    onAutoPush?.();
    onStatus?.(`🌍 World Elevation: ${activeSpace.yOffset}m`);
  }

  async function mountForSpace(space, editsGroup, env) {
    activeSpace = null; activeGroup = null;
    const myTok = ++loadToken;
    if (!space?.isHeavy) { setProgressBanner('', false); return; }
    if (env?.bounds) env.bounds.maxR = 360;
    if (env) env.isFreeRoamSpace = true;
    const mbTag = space.sizeMb ? ` (${space.sizeMb} MB)` : '';
    setProgressBanner(`🌍 Loading ${space.name}${mbTag}...`, true);
    try {
      let blob = space.heavyKey ? await readHeavyBlob(space.heavyKey) : null;
      if (!blob && space.driveFileId) {
        blob = await downloadBlobStreaming(space.driveFileId, space.name, m => { if (myTok === loadToken) setProgressBanner(m, true); });
        if (blob && space.heavyKey) { try { await saveHeavyBlob(space.heavyKey, blob); } catch {} }
      }
      if (!blob && space.url) {
        setProgressBanner(`Streaming ${space.name} from URL...`, true);
        const r = await fetch(space.url);
        if (!r.ok) throw new Error('URL HTTP ' + r.status);
        blob = await r.blob();
      }
      if (!blob) throw new Error('World not cached — tap Reconnect 5TB Drive to stream it.');
      if (myTok !== loadToken) return;

      setProgressBanner(`⚙️ Parsing 3D geometry (${(blob.size / 1048576).toFixed(1)} MB)...`, true);
      const loader = await getHeavyLoader();
      const blobUrl = URL.createObjectURL(blob);
      let gltf;
      try {
        gltf = await new Promise((res, rej) => loader.load(blobUrl, res, undefined, rej));
      } finally {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      }
      if (myTok !== loadToken) return;

      const root = gltf.scene || gltf.scenes?.[0];
      if (!root) throw new Error('GLB contained no scene.');

      const maxTex = renderer?.xr?.isPresenting ? 1024 : 2048;
      const seenTex = new Set();
      let floorAdded = 0;
      root.traverse(o => {
        if (!o.isMesh) return;
        o.frustumCulled = true;
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(k => {
              const t = m[k];
              if (t && !seenTex.has(t)) { seenTex.add(t); downscaleTexInPlace(t, maxTex); }
            });
          });
        }
      });

      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxSpan = Math.max(size.x, size.y, size.z);
      let autoSc = 1;
      if (maxSpan > 480) autoSc = 140 / maxSpan;
      else if (maxSpan > 0.001 && maxSpan < 4) autoSc = 18 / maxSpan;

      const inner = new THREE.Group();
      root.scale.multiplyScalar(autoSc);
      root.position.set(-center.x * autoSc, -box.min.y * autoSc, -center.z * autoSc);
      inner.add(root);

      inner.updateMatrixWorld(true);
      root.traverse(o => {
        if (!o.isMesh || floorAdded >= 24 || !env?.floorMeshes) return;
        const b = new THREE.Box3().setFromObject(o);
        const s = b.getSize(new THREE.Vector3());
        if (s.x * s.z > 9 && s.y < 12) { env.floorMeshes.push(o); floorAdded++; }
      });

      applySpaceTransform(space, inner);
      editsGroup.add(inner);
      activeSpace = space; activeGroup = inner;
      setProgressBanner('', false);
      onSound?.(780, 0.1, 'triangle');
      onStatus?.(`🌍 ${space.name} Ready (${Math.round(size.x * autoSc)}m × ${Math.round(size.z * autoSc)}m)!`);
    } catch (e) {
      setProgressBanner('❌ ' + (e.message || 'Heavy world load failed'), true);
      setTimeout(() => setProgressBanner('', false), 8000);
    }
  }

  return {
    reconnectDriveWithScopes, funnelHeavyWorldFile, listDriveVaultGlbs, linkDriveWorld, registerHeavyWorld,
    mountForSpace, adjustScale, adjustHeight,
    isHeavyActive: () => !!activeSpace
  };
}