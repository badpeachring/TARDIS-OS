import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const DB_NAME = 'tardis_scarlet_swatches_v1';
const STORE = 'swatches';

let _loader = null;
function getLoader() {
  if (!_loader) {
    _loader = new GLTFLoader();
    const d = new DRACOLoader();
    d.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    _loader.setDRACOLoader(d);
  }
  return _loader;
}

function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

function imageToDataUrl(img, crop = 'full', maxDim = 512) {
  const iw = img.naturalWidth || img.width || 256;
  const ih = img.naturalHeight || img.height || 256;
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (crop === 'tl') { sw = iw / 2; sh = ih / 2; }
  else if (crop === 'tr') { sx = iw / 2; sw = iw / 2; sh = ih / 2; }
  else if (crop === 'bl') { sy = ih / 2; sw = iw / 2; sh = ih / 2; }
  else if (crop === 'br') { sx = iw / 2; sy = ih / 2; sw = iw / 2; sh = ih / 2; }
  else if (crop === 'center') { sx = iw * 0.25; sy = ih * 0.25; sw = iw * 0.5; sh = ih * 0.5; }
  const sc = Math.min(1, maxDim / Math.max(sw, sh));
  const cw = Math.max(64, Math.round(sw * sc));
  const ch = Math.max(64, Math.round(sh * sc));
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
  return cv.toDataURL('image/jpeg', 0.86);
}

function ensureBoxUVs(geo) {
  if (!geo || geo.attributes.uv) return;
  const pos = geo.attributes.position;
  if (!pos) return;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = norm ? Math.abs(norm.getX(i)) : 0;
    const ny = norm ? Math.abs(norm.getY(i)) : 1;
    const nz = norm ? Math.abs(norm.getZ(i)) : 0;
    if (ny >= nx && ny >= nz) { uvs[i * 2] = x * 0.5; uvs[i * 2 + 1] = z * 0.5; }
    else if (nx >= ny && nx >= nz) { uvs[i * 2] = z * 0.5; uvs[i * 2 + 1] = y * 0.5; }
    else { uvs[i * 2] = x * 0.5; uvs[i * 2 + 1] = y * 0.5; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function makeBlendedTexture(baseMat, swatchImg, mode, opacity, tileScale) {
  const sz = 512;
  const cv = document.createElement('canvas');
  cv.width = sz; cv.height = sz;
  const ctx = cv.getContext('2d');
  const origImg = baseMat?.map?.image;
  if (origImg && origImg.width && origImg.height) {
    try { ctx.drawImage(origImg, 0, 0, sz, sz); } catch {
      ctx.fillStyle = baseMat?.color ? ('#' + baseMat.color.getHexString()) : '#888888';
      ctx.fillRect(0, 0, sz, sz);
    }
  } else {
    ctx.fillStyle = baseMat?.color ? ('#' + baseMat.color.getHexString()) : '#888888';
    ctx.fillRect(0, 0, sz, sz);
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, Number(opacity ?? 0.75)));
  const mapComp = { replace: 'source-over', alpha: 'source-over', multiply: 'multiply', overlay: 'overlay', screen: 'screen' };
  ctx.globalCompositeOperation = mapComp[mode] || 'source-over';
  if (mode === 'replace') ctx.globalAlpha = 1;
  ctx.drawImage(swatchImg, 0, 0, sz, sz);
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const rep = Math.max(0.25, Math.min(16, Number(tileScale || 1)));
  tex.repeat.set(rep, rep);
  tex.needsUpdate = true;
  return tex;
}

export function createScarletMaterials({ graph, onAutoPush, onStatus }) {
  let swatches = [];
  const imgCache = new Map();

  async function loadSwatches() {
    try {
      const db = await openDb();
      swatches = await new Promise(res => {
        const r = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
        r.onsuccess = () => res((r.result || []).sort((a, b) => (b.ts || 0) - (a.ts || 0)));
        r.onerror = () => res([]);
      });
    } catch { swatches = []; }
    return swatches;
  }

  async function saveSwatch({ name, source, dataUrl, crop = 'full' }) {
    const item = { id: 'sw_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 99), name: String(name || 'GLB Texture').slice(0, 28), source: String(source || ''), crop, dataUrl, ts: Date.now() };
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(item);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    swatches.unshift(item);
    return item;
  }

  async function deleteSwatch(id) {
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    swatches = swatches.filter(s => s.id !== id);
    imgCache.delete(id);
  }

  async function extractFromObject3D(root, sourceLabel = 'Scene') {
    const found = [], seen = new Set();
    if (!root) return found;
    root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        ['map', 'emissiveMap'].forEach(slot => {
          const t = m[slot];
          if (!t?.image || seen.has(t.image)) return;
          if ((t.image.width || 0) < 16 || (t.image.height || 0) < 16) return;
          seen.add(t.image);
          try {
            const rawUrl = imageToDataUrl(t.image, 'full', 512);
            found.push({ name: (m.name || o.name || sourceLabel) + (slot === 'emissiveMap' ? ' (Glow)' : ''), source: sourceLabel, image: t.image, dataUrl: rawUrl });
          } catch {}
        });
      });
    });
    return found;
  }

  async function extractFromGlbBuffer(buf, fileName = 'Model.glb') {
    const gltf = await new Promise((res, rej) => getLoader().parse(buf, '', res, rej));
    const root = gltf.scene || gltf.scenes?.[0];
    return extractFromObject3D(root, fileName.replace(/\.[^.]+$/, ''));
  }

  async function saveExtractedCrop(entry, crop = 'full', customName = '') {
    const img = entry.image || await loadImage(entry.dataUrl);
    const dataUrl = imageToDataUrl(img, crop, 512);
    const nm = (customName || entry.name || 'Swatch') + (crop !== 'full' ? ' [' + crop.toUpperCase() + ']' : '');
    return saveSwatch({ name: nm, source: entry.source, dataUrl, crop });
  }

  async function getSwatchImg(swatchId) {
    if (imgCache.has(swatchId)) return imgCache.get(swatchId);
    if (!swatches.length) await loadSwatches();
    const sw = swatches.find(s => s.id === swatchId);
    if (!sw?.dataUrl) return null;
    const img = await loadImage(sw.dataUrl);
    imgCache.set(swatchId, img);
    return img;
  }

  async function paintObject3D(root, { swatchId, mode = 'replace', opacity = 0.8, tileScale = 2 }) {
    if (!root) return 0;
    const img = await getSwatchImg(swatchId);
    if (!img) return 0;
    let count = 0;
    root.traverse(o => {
      if (!o.isMesh || !o.material || o.userData?.isButton || o.userData?.noPaint) return;
      ensureBoxUVs(o.geometry);
      const applyOne = (orig) => {
        const m = orig.clone();
        const blended = makeBlendedTexture(orig, img, mode, opacity, tileScale);
        m.map = blended;
        if (mode === 'replace') m.color?.setHex(0xffffff);
        m.needsUpdate = true;
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(applyOne) : applyOne(o.material);
      count++;
    });
    return count;
  }

  async function applySavedOverrides(spaceKey, editsGroup, worldModelGroup = null) {
    const ovs = graph.getMaterialOverrides(spaceKey);
    if (!ovs.length) return;
    if (!swatches.length) await loadSwatches();
    for (const ov of ovs) {
      let targets = [];
      if (ov.targetType === 'terrain') {
        editsGroup?.traverse(o => { if (o.userData?.isScarletTerrain) targets.push(o); });
      } else if (ov.targetType === 'bunkers') {
        editsGroup?.traverse(o => { if (o.userData?.isScarletBunker) targets.push(o); });
      } else if (ov.targetType === 'world_glb' && worldModelGroup) {
        targets.push(worldModelGroup);
      } else if (ov.targetType === 'all_props') {
        (editsGroup?.children || []).forEach(c => { if (c.userData?.editItem) targets.push(c); });
      } else if (ov.targetId) {
        (editsGroup?.children || []).forEach(c => { if (c.userData?.editItem?.id === ov.targetId) targets.push(c); });
      }
      for (const t of targets) await paintObject3D(t, ov);
    }
  }

  async function applyAndSaveOverride(spaceKey, editsGroup, worldModelGroup, cfg) {
    graph.setMaterialOverride(spaceKey, cfg);
    await applySavedOverrides(spaceKey, editsGroup, worldModelGroup);
    onAutoPush?.();
    onStatus?.('🎨 Applied texture (' + cfg.mode + ') to ' + (cfg.targetLabel || cfg.targetType));
  }

  loadSwatches();
  return {
    loadSwatches,
    getSwatches: () => swatches,
    saveSwatch,
    deleteSwatch,
    extractFromObject3D,
    extractFromGlbBuffer,
    saveExtractedCrop,
    paintObject3D,
    applySavedOverrides,
    applyAndSaveOverride
  };
}