import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

let sparkRenderer = null;
let sparkModPromise = null;
let gltfLoader = null;

function getGltfLoader() {
  if (!gltfLoader) {
    gltfLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    gltfLoader.setDRACOLoader(draco);
  }
  return gltfLoader;
}

async function ensureSpark(renderer, scene) {
  if (!sparkModPromise) sparkModPromise = import('@sparkjsdev/spark');
  const mod = await sparkModPromise;
  if (!sparkRenderer) {
    const SR = mod.SparkRenderer || mod.NewSparkRenderer;
    sparkRenderer = new SR({ renderer });
    scene.add(sparkRenderer);
  }
  return mod;
}

export function isSplatName(name = '') {
  return /\.(spz|ply|splat|ksplat|sog|rad)(\?.*)?$/i.test(name);
}

export async function probeAvailableScan(primaryUrl, candidates = []) {
  const list = [primaryUrl, ...candidates].filter(Boolean);
  for (const url of list) {
    if (/^(blob:|https?:)/i.test(url)) return url;
    try {
      const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      if (r.ok) return url;
    } catch {}
  }
  return null;
}

export async function loadRoomScan({ url, file, renderer, scene, onStatus }) {
  const label = file ? file.name : url;
  if (!label) return null;
  const splatMode = isSplatName(label);

  if (splatMode) {
    onStatus?.(`Loading photorealistic splat: ${label}...`);
    const mod = await ensureSpark(renderer, scene);
    const opts = { lod: true };
    if (file) {
      opts.fileBytes = new Uint8Array(await file.arrayBuffer());
      opts.fileName = file.name;
    } else {
      opts.url = url;
    }
    const splatMesh = new mod.SplatMesh(opts);
    if (splatMesh.initialized) { try { await splatMesh.initialized; } catch {} }
    onStatus?.(`Photorealistic Splat Active: ${label}`);
    return {
      kind: 'splat', label, object: splatMesh, floorTargets: [],
      dispose: () => { try { splatMesh.dispose?.(); } catch {} }
    };
  }

  onStatus?.(`Loading 3D mesh scan: ${label}...`);
  const loader = getGltfLoader();
  const gltf = await new Promise((resolve, reject) => {
    if (file) {
      file.arrayBuffer().then(buf => loader.parse(buf, '', resolve, reject)).catch(reject);
    } else {
      loader.load(url, resolve, undefined, reject);
    }
  });
  const root = gltf.scene || gltf.scenes?.[0];
  const floorTargets = [];
  root.traverse(obj => {
    if (obj.isMesh) {
      floorTargets.push(obj);
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { m.side = THREE.DoubleSide; });
      }
    }
  });
  onStatus?.(`3D Mesh Scan Active: ${label}`);
  return {
    kind: 'mesh', label, object: root, floorTargets,
    dispose: () => {
      root.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => {
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach(k => m[k]?.dispose?.());
            m.dispose();
          });
        }
      });
    }
  };
}

export function applyScanTransform(anchor, t) {
  if (!anchor || !t) return;
  anchor.position.set(t.x || 0, t.y || 0, t.z || 0);
  anchor.rotation.set(THREE.MathUtils.degToRad(t.rotX || 0), THREE.MathUtils.degToRad(t.rotY || 0), 0);
  const sc = Math.max(0.2, Math.min(4.0, t.scale || 1));
  anchor.scale.set(sc, sc, sc);
}