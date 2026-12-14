import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// In-App gltf.report Diagnostics, 3D Turntable Viewer & Quest 3 Texture/Pivot Optimizer
export function createGlbInspector({ canvasEl, onReport, onStatus }) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b14);
  const camera = new THREE.PerspectiveCamera(48, 1.5, 0.01, 500);
  camera.position.set(1.6, 1.2, 2.2);
  const controls = new OrbitControls(camera, canvasEl);
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.35));
  const d1 = new THREE.DirectionalLight(0xfffbeb, 1.5); d1.position.set(4, 7, 5); scene.add(d1);
  const d2 = new THREE.DirectionalLight(0x38bdf8, 0.7); d2.position.set(-5, 3, -4); scene.add(d2);
  const grid = new THREE.GridHelper(6, 12, 0x38bdf8, 0x1e293b); scene.add(grid);

  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  loader.setDRACOLoader(draco);

  let currentRoot = null, currentBoxHelper = null, currentBuffer = null, currentName = 'model.glb', currentReport = null;
  let rafId = 0, running = false, autoSpin = true, wireframeOn = false, showBox = false;

  function resize() {
    const w = Math.max(240, canvasEl.clientWidth || 320);
    const h = Math.max(200, canvasEl.clientHeight || 240);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function start() {
    if (running) return;
    running = true; resize();
    const loop = () => {
      if (!running) return;
      rafId = requestAnimationFrame(loop);
      if (currentRoot && autoSpin) currentRoot.rotation.y += 0.008;
      if (currentBoxHelper && currentBoxHelper.visible) currentBoxHelper.update();
      controls.update();
      renderer.render(scene, camera);
    };
    loop();
  }
  function stop() { running = false; if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

  function disposeCurrent() {
    if (currentBoxHelper) { scene.remove(currentBoxHelper); currentBoxHelper.geometry?.dispose(); currentBoxHelper.material?.dispose(); currentBoxHelper = null; }
    if (currentRoot) {
      scene.remove(currentRoot);
      currentRoot.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
            ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'].forEach(k => m[k]?.dispose?.());
            m.dispose();
          });
        }
      });
      currentRoot = null;
    }
  }

  function analyzeScene(root, byteLength, fileName) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const seenTex = new Set();
    let triangles = 0, vertices = 0, meshCount = 0, maxTexDim = 0, vramBytes = 0;
    const subParts = [];

    root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      meshCount++;
      const geo = o.geometry;
      const posAttr = geo.attributes.position;
      const vCnt = posAttr ? posAttr.count : 0;
      const tCnt = geo.index ? Math.floor(geo.index.count / 3) : Math.floor(vCnt / 3);
      vertices += vCnt; triangles += tCnt;
      subParts.push({ name: o.name || ('Mesh_' + meshCount), tris: tCnt, mesh: o });
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (!m) return;
        ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'].forEach(k => {
          const t = m[k];
          if (t && t.image && !seenTex.has(t)) {
            seenTex.add(t);
            const w = t.image.width || 0, h = t.image.height || 0;
            maxTexDim = Math.max(maxTexDim, w, h);
            // Uncompressed RGBA + mipmaps (~1.33x) in Quest GPU VRAM
            vramBytes += w * h * 4 * 1.33;
          }
        });
      });
    });
    // Add rough geometry buffer VRAM
    vramBytes += vertices * 32 + triangles * 12;
    const vramMb = +(vramBytes / (1024 * 1024)).toFixed(2);
    const fileKb = Math.round(byteLength / 1024);
    let grade = 'OPTIMAL';
    if (triangles > 90000 || vramMb > 64 || maxTexDim > 2048) grade = 'HEAVY (OPTIMIZE)';
    else if (triangles > 30000 || vramMb > 24 || maxTexDim > 1024) grade = 'CAUTION';
    return {
      fileName, fileKb, triangles, vertices, meshCount,
      texCount: seenTex.size, maxTexDim, vramMb, grade,
      dimsM: [+size.x.toFixed(3), +size.y.toFixed(3), +size.z.toFixed(3)],
      dimsMm: [Math.round(size.x * 1000), Math.round(size.y * 1000), Math.round(size.z * 1000)],
      subParts
    };
  }

  function frameModel(root) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(0.05, size.x, size.y, size.z);
    // Center X/Z and place bottom flush on grid Y=0 for viewing
    root.position.set(-center.x, -box.min.y, -center.z);
    controls.target.set(0, size.y * 0.5, 0);
    camera.position.set(maxDim * 1.25, maxDim * 0.95, maxDim * 1.45);
    controls.update();
  }

  function applyViewFlags() {
    if (!currentRoot) return;
    currentRoot.traverse(o => {
      if (o.isMesh && o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.wireframe = wireframeOn; });
      }
    });
    if (currentBoxHelper) currentBoxHelper.visible = showBox;
  }

  function loadBuffer(arrayBuffer, fileName = 'scan.glb') {
    return new Promise((resolve, reject) => {
      onStatus?.('Inspecting ' + fileName + '...');
      currentBuffer = arrayBuffer;
      currentName = fileName;
      loader.parse(arrayBuffer, '', gltf => {
        disposeCurrent();
        const wrap = new THREE.Group();
        const model = gltf.scene || gltf.scenes?.[0];
        wrap.add(model);
        const report = analyzeScene(model, arrayBuffer.byteLength, fileName);
        frameModel(model);
        currentRoot = wrap;
        scene.add(wrap);
        currentBoxHelper = new THREE.BoxHelper(wrap, 0x38bdf8);
        currentBoxHelper.visible = showBox;
        scene.add(currentBoxHelper);
        applyViewFlags();
        currentReport = report;
        onReport?.(report);
        onStatus?.('Loaded ' + fileName + ' • ' + report.grade);
        start();
        resolve(report);
      }, err => {
        onStatus?.('GLB Parse Error: ' + (err?.message || err));
        reject(err);
      });
    });
  }

  function downscaleTexture(tex, maxDim) {
    if (!tex || !tex.image) return tex;
    const w = tex.image.width || 0, h = tex.image.height || 0;
    if (w <= maxDim && h <= maxDim) return tex;
    const scale = maxDim / Math.max(w, h);
    const nw = Math.max(16, Math.round(w * scale)), nh = Math.max(16, Math.round(h * scale));
    const cv = document.createElement('canvas'); cv.width = nw; cv.height = nh;
    const ctx = cv.getContext('2d');
    ctx.drawImage(tex.image, 0, 0, nw, nh);
    const nt = new THREE.CanvasTexture(cv);
    nt.colorSpace = tex.colorSpace;
    nt.wrapS = tex.wrapS; nt.wrapT = tex.wrapT;
    nt.flipY = tex.flipY;
    nt.needsUpdate = true;
    return nt;
  }

  async function optimizeForQuest(maxTexDim = 1024) {
    if (!currentRoot || !currentReport) throw new Error('Load a .glb first.');
    const beforeKb = currentReport.fileKb, beforeVram = currentReport.vramMb;
    onStatus?.('Optimizing textures <= ' + maxTexDim + 'px & grounding pivot...');
    const texCache = new Map();
    currentRoot.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'].forEach(k => {
          const t = m[k];
          if (t && t.image) {
            if (!texCache.has(t)) texCache.set(t, downscaleTexture(t, maxTexDim));
            m[k] = texCache.get(t);
          }
        });
        m.needsUpdate = true;
      });
    });
    const exporter = new GLTFExporter();
    const outBuf = await new Promise((resolve, reject) => {
      exporter.parse(currentRoot, res => {
        if (res instanceof ArrayBuffer) resolve(res);
        else resolve(new TextEncoder().encode(JSON.stringify(res)).buffer);
      }, reject, { binary: true });
    });
    const newReport = await loadBuffer(outBuf, currentName.replace(/\.glb$/i, '') + '_q3.glb');
    onStatus?.('Optimized! ' + beforeKb + 'KB -> ' + newReport.fileKb + 'KB | VRAM ' + beforeVram + 'MB -> ' + newReport.vramMb + 'MB');
    return { buffer: outBuf, fileName: currentName, report: newReport, beforeKb, beforeVram };
  }

  return {
    start, stop, resize, loadBuffer, optimizeForQuest,
    getBuffer: () => currentBuffer,
    getName: () => currentName,
    getReport: () => currentReport,
    toggleWireframe: () => { wireframeOn = !wireframeOn; applyViewFlags(); return wireframeOn; },
    toggleSpin: () => { autoSpin = !autoSpin; return autoSpin; },
    toggleBox: () => { showBox = !showBox; applyViewFlags(); return showBox; }
  };
}