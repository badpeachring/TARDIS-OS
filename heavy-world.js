import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { getApps } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const HW_DB = 'tardis_heavy_worlds_v1';
const HW_STORE = 'blobs';
const DRV_TOK_KEY = 'tardis_drive_tok_v1';
const DRV_TOK_LOCAL = 'tardis_drive_tok_v2';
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

function readLegacyLoftBuf(dbKey) {
  if (!dbKey) return Promise.resolve(null);
  return new Promise(res => {
    try {
      const req = indexedDB.open('tardis_loft_db', 1);
      req.onsuccess = () => {
        try {
          const g = req.result.transaction('files', 'readonly').objectStore('files').get(dbKey);
          g.onsuccess = () => res(g.result || null);
          g.onerror = () => res(null);
        } catch { res(null); }
      };
      req.onerror = () => res(null);
    } catch { res(null); }
  });
}

function saveLocalToken(tok, exp) {
  if (!tok) return;
  const expiresAt = exp || (Date.now() + 52 * 60 * 1000);
  try { sessionStorage.setItem(DRV_TOK_KEY, tok); } catch {}
  try { localStorage.setItem(DRV_TOK_LOCAL, JSON.stringify({ tok, exp: expiresAt })); } catch {}
}

function clearLocalToken() {
  try { sessionStorage.removeItem(DRV_TOK_KEY); } catch {}
  try { localStorage.removeItem(DRV_TOK_LOCAL); } catch {}
}

function readValidLocalToken() {
  try {
    const raw = localStorage.getItem(DRV_TOK_LOCAL);
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj?.tok && Number(obj.exp || 0) > Date.now() + 15000) {
        try { sessionStorage.setItem(DRV_TOK_KEY, obj.tok); } catch {}
        return obj.tok;
      }
    }
  } catch {}
  return sessionStorage.getItem(DRV_TOK_KEY) || '';
}

async function relayTokenToCloud(tok) {
  try {
    const app = getApps()[0];
    if (!app || !tok) return;
    const u = getAuth(app).currentUser;
    if (!u) return;
    const exp = Date.now() + 52 * 60 * 1000;
    await setDoc(doc(getFirestore(app), 'users', u.uid, 'tardis', 'drive_relay'), { tok, exp, updatedAt: Date.now() });
  } catch {}
}

async function pullRelayedTokenFromCloud() {
  try {
    const app = getApps()[0];
    if (!app) return '';
    const u = getAuth(app).currentUser;
    if (!u) return '';
    const snap = await getDoc(doc(getFirestore(app), 'users', u.uid, 'tardis', 'drive_relay'));
    if (!snap.exists()) return '';
    const d = snap.data();
    if (d?.tok && Number(d.exp || 0) > Date.now() + 15000) {
      saveLocalToken(d.tok, d.exp);
      return d.tok;
    }
  } catch {}
  return '';
}

async function parseDriveErr(res, prefix) {
  let detail = '';
  try {
    const j = await res.json();
    detail = j?.error?.message || j?.error?.errors?.[0]?.reason || '';
  } catch {}
  if (res.status === 401) {
    clearLocalToken();
    return prefix + ': Drive token expired — tap Reconnect Drive on phone or Quest 2D.';
  }
  if (res.status === 403) {
    if (/disabled|not been used|accessNotConfigured/i.test(detail)) {
      return 'Drive API is OFF on skill-tree-4cffd — enable Google Drive API on Skill Tree.';
    }
    if (/insufficient|scope|permission/i.test(detail)) {
      clearLocalToken();
      return 'Missing Drive permission — tap Reconnect Drive and check the Drive box.';
    }
    return 'Drive 403: ' + (detail || 'Enable Drive API on Skill Tree or tap Reconnect Drive.');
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
  saveLocalToken(cred.accessToken);
  await relayTokenToCloud(cred.accessToken);
  return cred.accessToken;
}

async function getDriveToken(allowPopup = true) {
  let tok = readValidLocalToken();
  if (tok) return tok;
  tok = await pullRelayedTokenFromCloud();
  if (tok) return tok;
  if (!allowPopup) {
    throw new Error('Drive session expired for VR — tap Reconnect Drive on your phone (or exit VR > Worlds > Cache).');
  }
  return await reconnectDriveWithScopes();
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
  const oldImg = tex.image;
  const w = oldImg.width || 0, h = oldImg.height || 0;
  if (w <= maxDim && h <= maxDim) return;
  try {
    const sc = maxDim / Math.max(w, h);
    const nw = Math.max(32, Math.round(w * sc)), nh = Math.max(32, Math.round(h * sc));
    const cv = document.createElement('canvas'); cv.width = nw; cv.height = nh;
    cv.getContext('2d').drawImage(oldImg, 0, 0, nw, nh);
    tex.image = cv;
    tex.needsUpdate = true;
    if (typeof oldImg.close === 'function') { try { oldImg.close(); } catch {} }
  } catch {}
}

function disposeObject3DDeep(root) {
  if (!root) return;
  root.traverse(o => {
    if (o.geometry) { try { o.geometry.dispose(); } catch {} }
    if (o.material) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(k => {
          const t = m[k];
          if (t) {
            if (t.image && typeof t.image.close === 'function') { try { t.image.close(); } catch {} }
            try { t.dispose(); } catch {}
          }
        });
        try { m.dispose(); } catch {}
      });
    }
  });
}

export function createHeavyWorldLoader({ graph, cloudVault, renderer, camera = null, onAutoPush, onRebuild, onStatus, onSound }) {
  let activeSpace = null;
  let activeGroup = null;
  let loadToken = 0;
  let vrHudMesh = null;
  let vrHudCanvas = null;
  let vrHudTex = null;

  function ensureVrHud(parentGroup) {
    if (!parentGroup) return null;
    if (!vrHudCanvas) {
      vrHudCanvas = document.createElement('canvas');
      vrHudCanvas.width = 768; vrHudCanvas.height = 220;
      vrHudTex = new THREE.CanvasTexture(vrHudCanvas);
      vrHudTex.colorSpace = THREE.SRGBColorSpace;
      vrHudTex.generateMipmaps = false;
    }
    if (!vrHudMesh) {
      vrHudMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 0.44),
        new THREE.MeshBasicMaterial({ map: vrHudTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthTest: false })
      );
      vrHudMesh.renderOrder = 999;
      vrHudMesh.userData.noPaint = true;
    }
    if (vrHudMesh.parent !== parentGroup) parentGroup.add(vrHudMesh);
    return vrHudMesh;
  }

  function drawVrHud(text, isErr = false) {
    if (!vrHudCanvas || !vrHudTex) return;
    const g = vrHudCanvas.getContext('2d');
    g.fillStyle = isErr ? 'rgba(42, 6, 16, 0.95)' : 'rgba(12, 6, 22, 0.94)';
    g.fillRect(0, 0, 768, 220);
    g.strokeStyle = isErr ? '#f43f5e' : '#e879f9';
    g.lineWidth = 8; g.strokeRect(6, 6, 756, 208);
    g.fillStyle = isErr ? '#fda4af' : '#f0abfc';
    g.font = '900 28px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(isErr ? 'HEAVY WORLD STREAM ERROR' : '5TB DRIVE • HEAVY WORLD STREAM', 384, 52);
    g.fillStyle = '#ffffff'; g.font = 'bold 24px sans-serif';
    const words = String(text || '').split(' ');
    let line = '', y = 112;
    for (const w of words) {
      const test = line ? (line + ' ' + w) : w;
      if (g.measureText(test).width > 700 && line) {
        g.fillText(line, 384, y); line = w; y += 34;
      } else line = test;
    }
    if (line) g.fillText(line, 384, y);
    vrHudTex.needsUpdate = true;
  }

  function setProgressBanner(text, show = true, parentForVr = null, isErr = false) {
    const bar = document.getElementById('heavyLoadBar');
    const txt = document.getElementById('heavyLoadTxt');
    if (bar) bar.classList.toggle('hidden', !show);
    if (txt && text) txt.textContent = text;
    if (text) onStatus?.(text);
    if (renderer?.xr?.isPresenting) {
      if (show && parentForVr) {
        const m = ensureVrHud(parentForVr);
        if (m) {
          drawVrHud(text, isErr);
          m.position.set(0, 1.85, -0.8);
          m.visible = true;
        }
      } else if (vrHudMesh) {
        vrHudMesh.visible = false;
      }
    } else if (vrHudMesh) {
      vrHudMesh.visible = false;
    }
  }

  async function uploadBlobChunked(fileName, blob, onProg) {
    const tok = await getDriveToken(!renderer?.xr?.isPresenting);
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
    await relayTokenToCloud(tok);
    return meta.id;
  }

  async function downloadBlobStreaming(fileId, label, onProg, allowPopup = true) {
    let tok = await getDriveToken(allowPopup);
    onProg?.(`Connecting to 5TB Drive for ${label}...`);
    const dlUrl = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&acknowledgeAbuse=true';
    let res = await fetch(dlUrl, { headers: { Authorization: 'Bearer ' + tok } });
    if (res.status === 401) {
      clearLocalToken();
      tok = await pullRelayedTokenFromCloud();
      if (!tok && allowPopup) tok = await reconnectDriveWithScopes();
      if (tok) res = await fetch(dlUrl, { headers: { Authorization: 'Bearer ' + tok } });
    }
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
      if (now - lastUi > 240) {
        lastUi = now;
        const mb = (got / 1048576).toFixed(1);
        const pct = total > 0 ? ` (${Math.round((got / total) * 100)}%)` : '';
        onProg?.(`Streaming ${label}: ${mb}${total > 0 ? ' / ' + (total / 1048576).toFixed(1) : ''} MB${pct}`);
      }
    }
    const outBlob = new Blob(parts, { type: 'model/gltf-binary' });
    parts.length = 0;
    return outBlob;
  }

  async function listDriveVaultGlbs() {
    const tok = await getDriveToken(true);
    const q = `(name contains '.glb' or name contains '.gltf') and trashed=false`;
    const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&pageSize=100&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime)', {
      headers: { Authorization: 'Bearer ' + tok }
    });
    if (!r.ok) throw new Error(await parseDriveErr(r, 'Drive scan'));
    const d = await r.json();
    return (d.files || []).filter(f => /\.(glb|gltf)$/i.test(f.name)).map(f => ({
      id: f.id, name: f.name, sizeBytes: Number(f.size || 0), sizeMb: +(Number(f.size || 0) / 1048576).toFixed(1)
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
    try {
      fid = await uploadBlobChunked('world_' + file.name, file, onProg);
    } catch (e) {
      if (!cached) throw e;
      onProg?.('Saved locally ONLY (Drive upload failed: ' + e.message + ' — tap Push to Drive in Worlds tab)');
    }
    const sp = registerHeavyWorld({ name: file.name, heavyKey: cached ? key : '', driveFileId: fid, sizeMb: mb });
    await onAutoPush?.();
    onSound?.(820, 0.12, 'triangle');
    return sp;
  }

  async function pushLocalWorldToDrive(space, onProg) {
    if (!space) throw new Error('Missing world');
    let blob = space.heavyKey ? await readHeavyBlob(space.heavyKey) : null;
    if (!blob && space.dbKey) {
      const buf = await readLegacyLoftBuf(space.dbKey);
      if (buf) blob = new Blob([buf], { type: 'model/gltf-binary' });
    }
    if (!blob) throw new Error('File is not stored on this device — run Push to Drive on the phone where you uploaded it.');
    const fid = await uploadBlobChunked('world_' + space.name.replace(/[^a-z0-9_-]+/gi, '_') + '.glb', blob, onProg);
    space.driveFileId = fid;
    space.isHeavy = true;
    space.sizeMb = space.sizeMb || +(blob.size / 1048576).toFixed(1);
    if (!space.heavyKey) {
      const nk = 'hw_' + Date.now().toString(36);
      try { await saveHeavyBlob(nk, blob); space.heavyKey = nk; } catch {}
    }
    space.dbKey = '';
    try { graph.setSetting?.('heavySyncTs', Date.now()); } catch {}
    await onAutoPush?.();
    onSound?.(820, 0.12, 'triangle');
    return fid;
  }

  async function precacheWorldOnDevice(space, onProg) {
    if (!space) throw new Error('Missing world');
    const key = space.heavyKey || ('hw_drv_' + String(space.driveFileId || space.id).slice(0, 12));
    const existing = await readHeavyBlob(key);
    if (existing) { onProg?.(`✅ ${space.name} is already cached on this device!`); return existing; }
    if (!space.driveFileId && !space.url) throw new Error('No 5TB Drive file linked yet — tap Push to Drive on your phone first.');
    let blob;
    if (space.driveFileId) {
      blob = await downloadBlobStreaming(space.driveFileId, space.name, onProg, !renderer?.xr?.isPresenting);
    } else {
      onProg?.(`Downloading ${space.name}...`);
      const r = await fetch(space.url);
      if (!r.ok) throw new Error('URL HTTP ' + r.status);
      blob = await r.blob();
    }
    onProg?.(`Saving ${space.name} (${(blob.size / 1048576).toFixed(1)} MB) to device cache...`);
    await saveHeavyBlob(key, blob);
    space.heavyKey = key;
    space.isHeavy = true;
    space.sizeMb = space.sizeMb || +(blob.size / 1048576).toFixed(1);
    space.dbKey = '';
    try { graph.setSetting?.('heavySyncTs', Date.now()); } catch {}
    onSound?.(840, 0.1, 'triangle');
    onProg?.(`✅ Cached ${space.name} on this device — ready for instant VR!`);
    return blob;
  }

  async function hasLocalCache(space) {
    if (!space) return false;
    if (space.heavyKey && await readHeavyBlob(space.heavyKey)) return true;
    if (space.dbKey && await readLegacyLoftBuf(space.dbKey)) return true;
    return false;
  }

  async function syncRemoteHeavyWorlds(silent = true) {
    try {
      const app = getApps()[0];
      if (!app) return 0;
      const u = getAuth(app).currentUser;
      if (!u) return 0;
      await pullRelayedTokenFromCloud();
      const snap = await getDoc(doc(getFirestore(app), 'users', u.uid, 'tardis', 'main'));
      if (!snap.exists() || !snap.data()?.stateJson) return 0;
      const remoteState = JSON.parse(snap.data().stateJson);
      const remoteSpaces = (remoteState?.spaces || []).filter(s => s.type === 'glb_world' || s.isHeavy);
      const localSpaces = graph.getSpaces();
      let addedOrUpdated = 0;
      for (const rs of remoteSpaces) {
        const match = localSpaces.find(ls => ls.id === rs.id || (rs.driveFileId && ls.driveFileId === rs.driveFileId));
        if (!match) {
          localSpaces.push({ ...rs });
          addedOrUpdated++;
        } else {
          if (rs.driveFileId && !match.driveFileId) { match.driveFileId = rs.driveFileId; addedOrUpdated++; }
          if (rs.isHeavy && !match.isHeavy) { match.isHeavy = true; match.dbKey = ''; addedOrUpdated++; }
          if (rs.heavyKey && !match.heavyKey) match.heavyKey = rs.heavyKey;
          if (rs.sizeMb && !match.sizeMb) match.sizeMb = rs.sizeMb;
        }
      }
      if (addedOrUpdated > 0) {
        try { graph.setSetting?.('heavySyncTs', Date.now()); } catch {}
        if (!silent) onStatus?.(`☁️ Synced ${addedOrUpdated} world(s) from Cloud Vault!`);
      }
      return addedOrUpdated;
    } catch { return 0; }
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
    if (mult === 0) { activeSpace.worldScale = 1; activeSpace.yOffset = 0; }
    else activeSpace.worldScale = Math.max(0.05, Math.min(25, +(Number(activeSpace.worldScale || 1) * mult).toFixed(3)));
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

  function openUpSkyBackdrop(editsGroup) {
    const scn = editsGroup?.parent;
    if (!scn) return;
    // Remove/expand any cramped 56m sealDome and murky fog so mountains render cleanly to the horizon
    scn.fog = null;
    if (!scn.background) scn.background = new THREE.Color(0x6fa8dc);
    else scn.background.setHex(0x6fa8dc);
    scn.traverse(o => {
      if (o.isMesh && o.geometry?.type === 'SphereGeometry' && o.material?.side === THREE.BackSide) {
        const r = o.geometry.parameters?.radius || 0;
        if (r > 0 && r < 250) o.visible = false;
      }
    });
    if (camera && camera.far < 2400) {
      camera.far = 2500;
      camera.updateProjectionMatrix();
    }
  }

  async function mountForSpace(space, editsGroup, env) {
    if (activeGroup) { disposeObject3DDeep(activeGroup); activeGroup = null; }
    activeSpace = null;
    const myTok = ++loadToken;
    if (!space?.isHeavy) { setProgressBanner('', false); return; }
    if (env?.bounds) env.bounds.maxR = 650;
    if (env) env.isFreeRoamSpace = true;
    openUpSkyBackdrop(editsGroup);

    const inVR = !!renderer?.xr?.isPresenting;
    const mbTag = space.sizeMb ? ` (${space.sizeMb} MB)` : '';
    setProgressBanner(`Loading ${space.name}${mbTag}...`, true, editsGroup, false);
    try {
      const cacheKey = space.heavyKey || ('hw_drv_' + String(space.driveFileId || space.id).slice(0, 12));
      let blob = await readHeavyBlob(cacheKey);
      if (!blob && space.dbKey) {
        const legacyBuf = await readLegacyLoftBuf(space.dbKey);
        if (legacyBuf) blob = new Blob([legacyBuf], { type: 'model/gltf-binary' });
      }
      if (!blob && space.driveFileId) {
        blob = await downloadBlobStreaming(
          space.driveFileId,
          space.name,
          m => { if (myTok === loadToken) setProgressBanner(m, true, editsGroup, false); },
          !inVR
        );
        try { await saveHeavyBlob(cacheKey, blob); space.heavyKey = cacheKey; } catch {}
      }
      if (!blob && space.url) {
        setProgressBanner(`Streaming ${space.name} from URL...`, true, editsGroup, false);
        const r = await fetch(space.url);
        if (!r.ok) throw new Error('URL HTTP ' + r.status);
        blob = await r.blob();
      }
      if (!blob) {
        throw new Error(space.driveFileId
          ? 'Not cached on Quest yet — tap Reconnect Drive on phone, or exit VR > Worlds > Cache.'
          : 'This world is phone-only (not in 5TB Drive) — open Worlds on your phone & tap Push to Drive.');
      }
      if (myTok !== loadToken) return;

      const sizeMb = +(blob.size / 1048576).toFixed(1);
      setProgressBanner(`Parsing ${space.name} (${sizeMb} MB) for ${inVR ? 'Quest 3 VR' : '2D'}...`, true, editsGroup, false);
      const loader = await getHeavyLoader();
      const blobUrl = URL.createObjectURL(blob);
      blob = null;
      let gltf;
      try {
        gltf = await new Promise((res, rej) => loader.load(blobUrl, res, undefined, rej));
      } finally {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      }
      if (myTok !== loadToken) { disposeObject3DDeep(gltf?.scene); return; }

      const root = gltf.scene || gltf.scenes?.[0];
      if (!root) throw new Error('GLB contained no 3D scene.');

      // Inspect mesh count & texture count FIRST so terrain/mountain color maps stay crisp (2048px!)
      let meshCount = 0;
      const colorMaps = new Set();
      const secMaps = new Set();
      root.traverse(o => {
        if (!o.isMesh) return;
        meshCount++;
        o.frustumCulled = true;
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
            if (m.map) colorMaps.add(m.map);
            if (m.emissiveMap) colorMaps.add(m.emissiveMap);
            ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(k => { if (m[k]) secMaps.add(m[k]); });
          });
        }
      });

      const maxColorDim = colorMaps.size <= 6 ? 2048 : (colorMaps.size <= 16 ? 1024 : (inVR ? 768 : 1024));
      const maxSecDim = inVR ? 512 : 1024;
      const tuneTex = (t, dim) => {
        downscaleTexInPlace(t, dim);
        if (inVR) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      };
      colorMaps.forEach(t => tuneTex(t, maxColorDim));
      secMaps.forEach(t => tuneTex(t, maxSecDim));

      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxSpan = Math.max(0.001, size.x, size.y, size.z);
      const minDim = Math.min(size.x, size.y, size.z);
      const isSphericalDome = (minDim / maxSpan > 0.72) && meshCount <= 6;

      let autoSc = 1;
      if (isSphericalDome) {
        autoSc = 180 / maxSpan;
      } else if (maxSpan < 45) {
        autoSc = 120 / maxSpan;
      } else if (maxSpan > 900) {
        autoSc = 360 / maxSpan;
      }

      // Ensure spherical sky/VR domes render cleanly from inside with bright un-darkened colors
      if (isSphericalDome) {
        root.traverse(o => {
          if (!o.isMesh || !o.material) return;
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
            m.side = THREE.DoubleSide;
            if (typeof m.metalness === 'number' && m.metalness > 0.4) m.metalness = 0.05;
            m.needsUpdate = true;
          });
        });
      }

      const inner = new THREE.Group();
      root.scale.multiplyScalar(autoSc);
      if (isSphericalDome) {
        root.position.set(-center.x * autoSc, -center.y * autoSc, -center.z * autoSc);
      } else {
        root.position.set(-center.x * autoSc, -box.min.y * autoSc, -center.z * autoSc);
        // One-time exact terrain height probe at spawn (0, z=1.6), then switch all meshes to O(1) fastRaycast
        root.updateMatrixWorld(true);
        const rc = new THREE.Raycaster(new THREE.Vector3(0, size.y * autoSc + 60, 1.6), new THREE.Vector3(0, -1, 0));
        rc._exactTerrain = true;
        const hits = rc.intersectObject(root, true);
        if (hits.length) {
          root.position.y -= hits[0].point.y;
        }
      }
      root.traverse(o => { if (o.isMesh) o.userData.fastRaycast = true; });
      inner.add(root);

      // Use a single 2-triangle invisible proxy floor for per-frame walking/gravity (zero CPU freeze)
      if (env?.floorMeshes && !isSphericalDome) {
        const proxyFloor = new THREE.Mesh(
          new THREE.PlaneGeometry(800, 800),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxyFloor.rotation.x = -Math.PI / 2;
        proxyFloor.position.y = -0.04;
        proxyFloor.userData.noPaint = true;
        inner.add(proxyFloor);
        env.floorMeshes.push(proxyFloor);
      }

      applySpaceTransform(space, inner);
      editsGroup.add(inner);
      try { if (renderer && editsGroup?.parent && camera) renderer.compile(editsGroup.parent, camera); } catch {}
      activeSpace = space; activeGroup = inner;
      setProgressBanner('', false, editsGroup, false);
      onSound?.(780, 0.1, 'triangle');
      const wM = Math.round(size.x * autoSc), dM = Math.round(size.z * autoSc);
      onStatus?.(`🌍 ${space.name} Ready (${wM}m × ${dM}m • ${maxColorDim}px tex)!`);
    } catch (e) {
      setProgressBanner('❌ ' + (e.message || 'Heavy world load failed'), true, editsGroup, true);
      setTimeout(() => { if (myTok === loadToken) setProgressBanner('', false, editsGroup, false); }, 12000);
    }
  }

  try {
    const fbApp = getApps()[0];
    if (fbApp) {
      onAuthStateChanged(getAuth(fbApp), async (u) => {
        if (!u) return;
        const localTok = sessionStorage.getItem(DRV_TOK_KEY) || '';
        if (localTok) await relayTokenToCloud(localTok);
        await syncRemoteHeavyWorlds(true);
      });
    }
  } catch {}

  return {
    reconnectDriveWithScopes, funnelHeavyWorldFile, pushLocalWorldToDrive, precacheWorldOnDevice,
    hasLocalCache, syncRemoteHeavyWorlds, listDriveVaultGlbs, linkDriveWorld, registerHeavyWorld,
    mountForSpace, adjustScale, adjustHeight,
    isHeavyActive: () => !!activeSpace
  };
}