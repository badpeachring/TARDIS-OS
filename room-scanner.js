import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { makePanelTex } from './textures.js?v=31';

const LABEL_COLORS = {
  floor: 0x34d399,
  ceiling: 0x60a5fa,
  wall: 0x22d3ee,
  table: 0xfbbf24,
  desk: 0xfbbf24,
  couch: 0xf472b6,
  bed: 0xa78bfa,
  door: 0xfb923c,
  window: 0x7dd3fc
};

function colorForLabel(lbl) {
  const low = String(lbl || '').toLowerCase();
  for (const k of Object.keys(LABEL_COLORS)) {
    if (low.includes(k)) return LABEL_COLORS[k];
  }
  return 0x38bdf8;
}

export function createRoomScanner({ onStatus }) {
  const group = new THREE.Group();
  group.visible = false;
  const planeMap = new Map();
  const meshMap = new Map();
  const stats = { planes: 0, meshes: 0, floorSqFt: 0, wallCount: 0, active: false };

  function disposeEntry(e) {
    group.remove(e.root);
    e.root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      }
    });
  }

  function buildPlaneVisual(xrPlane) {
    const poly = xrPlane.polygon;
    if (!poly || poly.length < 3) return null;
    const root = new THREE.Group();
    const shape = new THREE.Shape();
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, area = 0;
    for (let i = 0; i < poly.length; i++) {
      const pt = poly[i], nxt = poly[(i + 1) % poly.length];
      if (i === 0) shape.moveTo(pt.x, -pt.z); else shape.lineTo(pt.x, -pt.z);
      if (pt.x < minX) minX = pt.x; if (pt.x > maxX) maxX = pt.x;
      if (pt.z < minZ) minZ = pt.z; if (pt.z > maxZ) maxZ = pt.z;
      area += pt.x * nxt.z - nxt.x * pt.z;
    }
    shape.closePath();
    area = Math.abs(area) * 0.5;
    const wM = maxX - minX, dM = maxZ - minZ;
    const lbl = xrPlane.semanticLabel || xrPlane.orientation || 'plane';
    const col = colorForLabel(lbl);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);

    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
    fill.userData = { isScanSurface: true, label: lbl };
    root.add(fill);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.92 }));
    root.add(edges);

    // Floating Stark Dimension Tag
    const sqFt = (area * 10.7639).toFixed(0);
    const wFt = (wM * 3.28084).toFixed(1), dFt = (dM * 3.28084).toFixed(1);
    const hexStr = '#' + col.toString(16).padStart(6, '0');
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.24),
      new THREE.MeshBasicMaterial({ map: makePanelTex(String(lbl).toUpperCase().slice(0, 12), wFt + 'x' + dFt + 'ft (' + sqFt + 'sf)', hexStr, '#040c14'), side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    tag.position.set((minX + maxX) * 0.5, 0.04, (minZ + maxZ) * 0.5);
    tag.rotation.x = -Math.PI / 2;
    root.add(tag);

    return { root, fill, area, label: String(lbl).toLowerCase(), lastChangedTime: xrPlane.lastChangedTime };
  }

  function buildMeshVisual(xrMesh) {
    if (!xrMesh.vertices || !xrMesh.indices || !xrMesh.vertices.length) return null;
    const root = new THREE.Group();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(xrMesh.vertices), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(xrMesh.indices), 1));
    geo.computeVertexNormals();
    const lbl = xrMesh.semanticLabel || 'mesh';
    const col = colorForLabel(lbl);
    const solid = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.18, roughness: 0.7, side: THREE.DoubleSide }));
    solid.userData = { isScanSurface: true, label: lbl };
    const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.48 }));
    root.add(solid, wire);
    return { root, solid, label: String(lbl).toLowerCase(), lastChangedTime: xrMesh.lastChangedTime };
  }

  function update(frame, refSpace) {
    if (!frame || !refSpace || !stats.active) return;
    try {
      // 1. Track WebXR Planes (Floors, Walls, Tables, Doors)
      const detectedPlanes = frame.detectedPlanes;
      if (detectedPlanes) {
        for (const [key, entry] of planeMap.entries()) {
          if (!detectedPlanes.has(key)) { disposeEntry(entry); planeMap.delete(key); }
        }
        let floorAreaM2 = 0, walls = 0;
        detectedPlanes.forEach(xrPlane => {
          let entry = planeMap.get(xrPlane);
          if (!entry || entry.lastChangedTime !== xrPlane.lastChangedTime) {
            if (entry) disposeEntry(entry);
            entry = buildPlaneVisual(xrPlane);
            if (entry) { group.add(entry.root); planeMap.set(xrPlane, entry); }
          }
          if (entry) {
            const pose = frame.getPose(xrPlane.planeSpace, refSpace);
            if (pose) {
              const p = pose.transform.position, q = pose.transform.orientation;
              entry.root.position.set(p.x, p.y, p.z);
              entry.root.quaternion.set(q.x, q.y, q.z, q.w);
              entry.root.visible = true;
            }
            if (entry.label.includes('floor') || (entry.label === 'horizontal' && entry.root.position.y < 0.35)) floorAreaM2 += entry.area;
            if (entry.label.includes('wall') || entry.label === 'vertical') walls++;
          }
        });
        stats.planes = planeMap.size;
        stats.wallCount = walls;
        stats.floorSqFt = Math.round(floorAreaM2 * 10.7639);
      }

      // 2. Track WebXR 3D Room & Furniture Meshes
      const detectedMeshes = frame.detectedMeshes;
      if (detectedMeshes) {
        for (const [key, entry] of meshMap.entries()) {
          if (!detectedMeshes.has(key)) { disposeEntry(entry); meshMap.delete(key); }
        }
        detectedMeshes.forEach(xrMesh => {
          let entry = meshMap.get(xrMesh);
          if (!entry || entry.lastChangedTime !== xrMesh.lastChangedTime) {
            if (entry) disposeEntry(entry);
            entry = buildMeshVisual(xrMesh);
            if (entry) { group.add(entry.root); meshMap.set(xrMesh, entry); }
          }
          if (entry) {
            const pose = frame.getPose(xrMesh.meshSpace, refSpace);
            if (pose) {
              const p = pose.transform.position, q = pose.transform.orientation;
              entry.root.position.set(p.x, p.y, p.z);
              entry.root.quaternion.set(q.x, q.y, q.z, q.w);
              entry.root.visible = true;
            }
          }
        });
        stats.meshes = meshMap.size;
      }
    } catch {}
  }

  async function triggerQuestCapture(session) {
    stats.active = true;
    group.visible = true;
    if (session && typeof session.initiateRoomCapture === 'function') {
      try {
        onStatus?.('Launching Quest Room Scan...');
        await session.initiateRoomCapture();
        onStatus?.('Room Scan Synced!');
        return true;
      } catch (err) {
        onStatus?.('Scan Active (Using Existing Map)');
        return false;
      }
    }
    onStatus?.('Live Spatial Mesh Overlay ON');
    return false;
  }

  function setVisible(on) {
    stats.active = on;
    group.visible = on;
  }

  function buildCleanExportGroup() {
    const expGrp = new THREE.Group();
    expGrp.name = 'Quest_Scanned_Room';
    const matCache = new Map();
    const getMat = (col) => {
      if (!matCache.has(col)) matCache.set(col, new THREE.MeshStandardMaterial({ color: col, roughness: 0.72, metalness: 0.1, side: THREE.DoubleSide }));
      return matCache.get(col);
    };
    const addEntry = (e, srcMesh) => {
      if (!srcMesh || !srcMesh.geometry) return;
      const m = new THREE.Mesh(srcMesh.geometry.clone(), getMat(colorForLabel(e.label)));
      m.name = e.label || 'surface';
      m.position.copy(e.root.position);
      m.quaternion.copy(e.root.quaternion);
      expGrp.add(m);
    };
    if (meshMap.size > 0) meshMap.forEach(e => addEntry(e, e.solid));
    else planeMap.forEach(e => addEntry(e, e.fill));
    return expGrp;
  }

  function exportGlbBuffer() {
    return new Promise((resolve, reject) => {
      const expGrp = buildCleanExportGroup();
      if (!expGrp.children.length) return reject(new Error('No scanned walls/meshes yet. Run Scan Room in Passthrough first.'));
      const exporter = new GLTFExporter();
      exporter.parse(expGrp, (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else resolve(new TextEncoder().encode(JSON.stringify(res)).buffer);
      }, (err) => reject(err), { binary: true });
    });
  }

  function getSummary() {
    if (!stats.planes && !stats.meshes) return 'No scan data — tap SCAN ROOM';
    return 'Floor ' + stats.floorSqFt + 'sf | ' + stats.planes + 'P / ' + stats.meshes + 'M';
  }

  return { group, stats, update, triggerQuestCapture, setVisible, exportGlbBuffer, getSummary };
}