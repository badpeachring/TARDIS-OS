import * as THREE from 'three';

let _patched = false;
const _invMat = new THREE.Matrix4();
const _localRay = new THREE.Ray();
const _hitPt = new THREE.Vector3();
const NOOP = () => {};

let _frameStamp = 0;
let _frameRayMs = 0;

function patchThreeRaycasters() {
  if (_patched) return;
  _patched = true;

  const origMeshRaycast = THREE.Mesh.prototype.raycast;
  THREE.Mesh.prototype.raycast = function (raycaster, intersects) {
    if (!this.visible) return;
    const geo = this.geometry;
    if (!geo) return;

    if (raycaster && raycaster._exactTerrain) {
      return origMeshRaycast.call(this, raycaster, intersects);
    }

    const ud = this.userData || {};
    const needExact = !!(ud.isUiPanel || ud.isChalkboard || ud.isButton || ud.isOneRingUI || ud.edenId || ud.holoAsm);

    // Hard 2.5ms per-frame CPU budget on decorative scenery so hand lasers can never stall Quest 3
    if (!needExact) {
      const now = performance.now();
      if (now - _frameStamp > 8) { _frameStamp = now; _frameRayMs = 0; }
      if (_frameRayMs > 2.5) return;
      const t0 = now;
      let triCount = geo.userData._triCount;
      if (triCount === undefined) {
        const idx = geo.index;
        const pos = geo.attributes?.position;
        triCount = idx ? (idx.count / 3) : (pos ? pos.count / 3 : 0);
        geo.userData._triCount = triCount;
      }
      if (ud.fastRaycast || triCount > 1500) {
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (geo.boundingBox && this.matrixWorld.determinant() !== 0) {
          _invMat.copy(this.matrixWorld).invert();
          _localRay.copy(raycaster.ray).applyMatrix4(_invMat);
          if (_localRay.intersectBox(geo.boundingBox, _hitPt)) {
            _hitPt.applyMatrix4(this.matrixWorld);
            const dist = raycaster.ray.origin.distanceTo(_hitPt);
            if (dist >= raycaster.near && dist <= raycaster.far) {
              intersects.push({ distance: dist, point: _hitPt.clone(), object: this, face: null, faceIndex: 0 });
            }
          }
        }
        _frameRayMs += (performance.now() - t0);
        return;
      }
      origMeshRaycast.call(this, raycaster, intersects);
      _frameRayMs += (performance.now() - t0);
      return;
    }

    return origMeshRaycast.call(this, raycaster, intersects);
  };

  THREE.Points.prototype.raycast = NOOP;

  const origInstRaycast = THREE.InstancedMesh.prototype.raycast;
  THREE.InstancedMesh.prototype.raycast = function (raycaster, intersects) {
    if (!this.visible || !this.userData?.isButton) return;
    return origInstRaycast.call(this, raycaster, intersects);
  };
}

export function installVrPerfGuard({ scene, camera, renderer, skeletonHands = null }) {
  patchThreeRaycasters();
  let xrApplied = false;
  const basicMatPool = new Map();

  // Floating 3D VR error toast (only mounts if an uncaught exception actually happens inside VR)
  let errMesh = null, errCanvas = null, errTex = null, errHideAt = 0, lastErrMsg = '';
  function showVrError(msg) {
    if (!renderer?.xr?.isPresenting || !camera) return;
    const clean = String(msg || 'Runtime Error').slice(0, 120);
    if (clean === lastErrMsg && performance.now() < errHideAt - 2000) return;
    lastErrMsg = clean;
    if (!errCanvas) {
      errCanvas = document.createElement('canvas'); errCanvas.width = 768; errCanvas.height = 144;
      errTex = new THREE.CanvasTexture(errCanvas); errTex.colorSpace = THREE.SRGBColorSpace; errTex.generateMipmaps = false;
      errMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.12),
        new THREE.MeshBasicMaterial({ map: errTex, transparent: true, opacity: 0.94, depthTest: false })
      );
      errMesh.position.set(0, 0.16, -0.78);
      errMesh.renderOrder = 1000;
      errMesh.raycast = NOOP;
      errMesh.userData.isOneRingUI = true;
      camera.add(errMesh);
    }
    const g = errCanvas.getContext('2d');
    g.fillStyle = 'rgba(48, 6, 16, 0.94)'; g.fillRect(0, 0, 768, 144);
    g.strokeStyle = '#f43f5e'; g.lineWidth = 6; g.strokeRect(4, 4, 760, 136);
    g.fillStyle = '#fda4af'; g.font = '900 22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('VR HAND / RUNTIME ERROR CAUGHT', 384, 38);
    g.fillStyle = '#ffffff'; g.font = 'bold 20px monospace';
    g.fillText(clean.slice(0, 56), 384, 82);
    if (clean.length > 56) g.fillText(clean.slice(56, 112), 384, 112);
    errTex.needsUpdate = true;
    errMesh.visible = true;
    errHideAt = performance.now() + 8000;
  }

  window.addEventListener('error', e => {
    showVrError((e.message || 'Error') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : ''));
  });

  // Wrap skeletonHands.update in crash guard so an error inside hand tracking can never skip renderer.render()
  if (skeletonHands && typeof skeletonHands.update === 'function' && !skeletonHands.__safeWrapped) {
    const origUp = skeletonHands.update.bind(skeletonHands);
    skeletonHands.__safeWrapped = true;
    skeletonHands.update = function (...args) {
      try { return origUp(...args); }
      catch (e) { showVrError('Hands: ' + (e?.message || e)); }
    };
  }

  // Convert heavy PBR hand bone/joint meshes to unlit pooled materials & block self-raycasts
  function optimizeHandMeshes() {
    const roots = [];
    if (skeletonHands?.group?.isObject3D) roots.push(skeletonHands.group);
    if (renderer?.xr) {
      for (let i = 0; i < 2; i++) {
        try { const h = renderer.xr.getHand(i); if (h) roots.push(h); } catch {}
      }
    }
    roots.forEach(root => {
      root.traverse(o => {
        if (!o.isMesh || o.userData?.isOneRingUI) return;
        if (o.userData?.isButton || o.userData?.isUiPanel) return;
        o.raycast = NOOP;
        o.castShadow = false;
        o.receiveShadow = false;
        const m = o.material;
        if (m && !Array.isArray(m) && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.map) {
          const hex = m.color ? m.color.getHex() : 0xdbeafe;
          const op = typeof m.opacity === 'number' ? +m.opacity.toFixed(2) : 1;
          const key = hex + '_' + (m.transparent ? op : 1);
          let fast = basicMatPool.get(key);
          if (!fast) {
            fast = new THREE.MeshBasicMaterial({ color: hex, transparent: !!m.transparent, opacity: op });
            basicMatPool.set(key, fast);
          }
          o.material = fast;
        }
      });
    });
  }

  function applyXrTuning() {
    if (!renderer) return;
    try {
      if (renderer.shadowMap) renderer.shadowMap.enabled = false;
      if (typeof renderer.xr?.setFoveation === 'function') renderer.xr.setFoveation(1.0);
    } catch {}
    optimizeHandMeshes();
    setTimeout(optimizeHandMeshes, 800);
  }

  renderer?.xr?.addEventListener?.('sessionstart', () => {
    xrApplied = true;
    applyXrTuning();
    const s = renderer.xr.getSession();
    s?.addEventListener?.('inputsourceschange', () => setTimeout(optimizeHandMeshes, 350));
  });
  renderer?.xr?.addEventListener?.('sessionend', () => {
    xrApplied = false;
    if (errMesh) errMesh.visible = false;
  });

  function update(now) {
    if (renderer?.xr?.isPresenting) {
      if (!xrApplied) { xrApplied = true; applyXrTuning(); }
      if (errMesh?.visible && now > errHideAt) errMesh.visible = false;
    }
  }

  return { update, applyXrTuning, optimizeHandMeshes, showVrError };
}