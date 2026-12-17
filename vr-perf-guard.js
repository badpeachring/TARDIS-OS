import * as THREE from 'three';

let _patched = false;
const _invMat = new THREE.Matrix4();
const _localRay = new THREE.Ray();
const _hitPt = new THREE.Vector3();

function patchThreeRaycasters() {
  if (_patched) return;
  _patched = true;

  const origMeshRaycast = THREE.Mesh.prototype.raycast;
  THREE.Mesh.prototype.raycast = function (raycaster, intersects) {
    if (!this.visible) return;
    const geo = this.geometry;
    if (!geo) return;

    // Allow one-time exact terrain height probes during world mount
    if (raycaster && raycaster._exactTerrain) {
      return origMeshRaycast.call(this, raycaster, intersects);
    }

    let triCount = geo.userData._triCount;
    if (triCount === undefined) {
      const idx = geo.index;
      const pos = geo.attributes?.position;
      triCount = idx ? (idx.count / 3) : (pos ? pos.count / 3 : 0);
      geo.userData._triCount = triCount;
    }

    const ud = this.userData || {};
    const needExact = !!(ud.isUiPanel || ud.isChalkboard || ud.isButton || ud.isOneRingUI || ud.edenId || ud.holoAsm);

    // Fast O(1) bounding-box intersection for high-poly scenery (eliminates invisible-barrier CPU freezes)
    if (!needExact && (ud.fastRaycast || triCount > 4000)) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox) return;
      if (this.matrixWorld.determinant() === 0) return;
      _invMat.copy(this.matrixWorld).invert();
      _localRay.copy(raycaster.ray).applyMatrix4(_invMat);
      if (_localRay.intersectBox(geo.boundingBox, _hitPt)) {
        _hitPt.applyMatrix4(this.matrixWorld);
        const dist = raycaster.ray.origin.distanceTo(_hitPt);
        if (dist >= raycaster.near && dist <= raycaster.far) {
          intersects.push({ distance: dist, point: _hitPt.clone(), object: this, face: null, faceIndex: 0 });
        }
      }
      return;
    }

    return origMeshRaycast.call(this, raycaster, intersects);
  };

  // Never raycast starfields, snow, dust, or nebula particle clouds
  THREE.Points.prototype.raycast = function () {};

  // Skip raycasting non-interactive InstancedMeshes (forests, asteroid shards, roundels, books)
  const origInstRaycast = THREE.InstancedMesh.prototype.raycast;
  THREE.InstancedMesh.prototype.raycast = function (raycaster, intersects) {
    if (!this.visible || !this.userData?.isButton) return;
    return origInstRaycast.call(this, raycaster, intersects);
  };
}

export function installVrPerfGuard({ scene, camera, renderer }) {
  patchThreeRaycasters();
  let xrApplied = false;

  function applyXrTuning() {
    if (!renderer) return;
    try {
      if (renderer.shadowMap) renderer.shadowMap.enabled = false;
      if (typeof renderer.xr?.setFoveation === 'function') renderer.xr.setFoveation(1.0);
    } catch {}
  }

  renderer?.xr?.addEventListener?.('sessionstart', () => {
    xrApplied = true;
    applyXrTuning();
  });
  renderer?.xr?.addEventListener?.('sessionend', () => {
    xrApplied = false;
  });

  function update() {
    if (renderer?.xr?.isPresenting && !xrApplied) {
      xrApplied = true;
      applyXrTuning();
    }
  }

  return { update, applyXrTuning };
}