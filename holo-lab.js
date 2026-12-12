import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

function makeGearGeo(outerR, innerR, teeth, thickness) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step, a1 = a0 + step * 0.25, a2 = a0 + step * 0.5, a3 = a0 + step * 0.75;
    const p0x = Math.cos(a0) * innerR, p0y = Math.sin(a0) * innerR;
    if (i === 0) shape.moveTo(p0x, p0y); else shape.lineTo(p0x, p0y);
    shape.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
  }
  shape.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, innerR * 0.34, 0, Math.PI * 2, true); shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

function makeWatchDialTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d'), cx = 256, cy = 256;
  const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
  g.addColorStop(0, '#0f2342'); g.addColorStop(1, '#040a16');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 250, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, cy, 238, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHr = i % 5 === 0;
    ctx.strokeStyle = isHr ? '#fbbf24' : '#94a3b8';
    ctx.lineWidth = isHr ? 6 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (isHr ? 192 : 212), cy + Math.sin(a) * (isHr ? 192 : 212));
    ctx.lineTo(cx + Math.cos(a) * 228, cy + Math.sin(a) * 228);
    ctx.stroke();
  }
  ctx.fillStyle = '#fde68a'; ctx.font = 'bold 28px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('GALLIFREY', cx, 152);
  ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 18px monospace';
  ctx.fillText('CHRONOMETER MK-V', cx, 368);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHoloLab({ onStatus, onSound }) {
  const group = new THREE.Group();
  const loader = new GLTFLoader();
  const assemblies = [];
  let activeAsm = null;
  let inspectedPartName = 'None';
  const grabs = new Map(); // ctrl -> { asm, part, localOffset, startQuatInv }
  let twoHand = null;

  function registerParts(asm, customParts) {
    const parts = [];
    if (customParts) {
      customParts.forEach(p => {
        p.mesh.userData.holoAsm = asm;
        p.mesh.userData.partName = p.name;
        p.mesh.userData.homePos = p.mesh.position.clone();
        p.mesh.userData.explodeVec = p.explodeVec.clone();
        p.mesh.userData.spinSpeed = p.spinSpeed || 0;
        p.mesh.userData.oscillate = !!p.oscillate;
        p.mesh.userData.pulled = false;
        p.mesh.traverse(ch => { if (ch.isMesh) { ch.userData.holoAsm = asm; ch.userData.partRoot = p.mesh; ch.userData.partName = p.name; } });
        parts.push(p.mesh);
      });
    } else {
      const box = new THREE.Box3().setFromObject(asm.root);
      const center = box.getCenter(new THREE.Vector3());
      const size = Math.max(0.25, box.getSize(new THREE.Vector3()).length());
      let idx = 0;
      asm.root.traverse(ch => {
        if (!ch.isMesh) return;
        const b = new THREE.Box3().setFromObject(ch);
        const c = b.getCenter(new THREE.Vector3());
        const dir = c.sub(center);
        if (dir.lengthSq() < 0.0001) dir.set(Math.cos(idx * 1.7), 0.35 + (idx % 3) * 0.25, Math.sin(idx * 1.7));
        dir.normalize().multiplyScalar(size * (0.45 + (idx % 4) * 0.14));
        ch.userData.holoAsm = asm;
        ch.userData.partRoot = ch;
        ch.userData.partName = ch.name || ('Part #' + (++idx));
        ch.userData.homePos = ch.position.clone();
        ch.userData.explodeVec = dir;
        ch.userData.pulled = false;
        parts.push(ch);
      });
    }
    asm.parts = parts;
  }

  function spawnBuiltInWatch(spawnPos) {
    const root = new THREE.Group();
    root.position.copy(spawnPos);
    const steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.22 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.35 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a046, metalness: 0.88, roughness: 0.24 });
    const copper = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.82, roughness: 0.3 });
    const ruby = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 0.55, roughness: 0.1 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.2 });
    const dialMat = new THREE.MeshStandardMaterial({ map: makeWatchDialTex(), roughness: 0.4, metalness: 0.2 });

    const parts = [];
    const addP = (name, mesh, pos, expVec, opts = {}) => {
      mesh.position.set(pos[0], pos[1], pos[2]);
      root.add(mesh);
      parts.push({ name, mesh, explodeVec: new THREE.Vector3(expVec[0], expVec[1], expVec[2]), ...opts });
    };

    // 1. Sapphire Crystal Dome
    const crystal = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.012, 28), glass); crystal.rotation.x = Math.PI / 2;
    addP('Sapphire Crystal', crystal, [0, 0, 0.056], [0, 0, 0.42]);
    // 2. Fluted Gold Bezel
    addP('Fluted Bezel', new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.016, 12, 36), brass), [0, 0, 0.044], [0, 0, 0.32]);
    // 3. Hour, Minute & Second Hands
    const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.004), brass); hHand.geometry.translate(0, 0.032, 0);
    addP('Hour Hand', hHand, [0, 0, 0.038], [0, 0.08, 0.26], { spinSpeed: -0.08 });
    const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.125, 0.004), steel); mHand.geometry.translate(0, 0.048, 0);
    addP('Minute Hand', mHand, [0, 0, 0.041], [0.06, 0.04, 0.29], { spinSpeed: -0.45 });
    const sHand = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.135, 0.004), ruby); sHand.geometry.translate(0, 0.045, 0);
    addP('Sweeping Second Hand', sHand, [0, 0, 0.044], [-0.06, 0.04, 0.31], { spinSpeed: -1.8 });
    // 4. Sunburst Dial
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.154, 0.008, 32), dialMat); dial.rotation.x = Math.PI / 2;
    addP('Chronometer Dial', dial, [0, 0, 0.028], [0, 0, 0.19]);
    // 5. Titanium Watch Case + Lugs
    const caseGrp = new THREE.Group();
    const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.024, 12, 32), steel); caseGrp.add(cRing);
    [[-0.085, 0.19], [0.085, 0.19], [-0.085, -0.19], [0.085, -0.19]].forEach(([x, y]) => { const lug = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.068, 0.038), steel); lug.position.set(x, y, 0); caseGrp.add(lug); });
    addP('Titanium Case Body', caseGrp, [0, 0, 0.005], [0, 0, 0.08]);
    // 6. Winding Crown
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.034, 14), brass); crown.rotation.z = Math.PI / 2;
    addP('Winding Crown', crown, [0.205, 0, 0.005], [0.24, 0, 0.08]);
    // 7. Mainspring Barrel
    const barrel = new THREE.Mesh(makeGearGeo(0.058, 0.048, 22, 0.022), brass);
    addP('Mainspring Barrel', barrel, [-0.055, 0.052, 0.004], [-0.18, 0.16, -0.02], { spinSpeed: 0.35 });
    // 8. Center Wheel Gear
    addP('Center Drive Gear', new THREE.Mesh(makeGearGeo(0.052, 0.043, 18, 0.014), copper), [0, 0, 0.0], [0, 0, -0.06], { spinSpeed: -0.75 });
    // 9. Third Wheel Gear
    addP('Third Train Gear', new THREE.Mesh(makeGearGeo(0.042, 0.034, 16, 0.012), brass), [0.065, 0.048, -0.004], [0.18, 0.14, -0.10], { spinSpeed: 1.4 });
    // 10. Escape Wheel
    addP('Escapement Wheel', new THREE.Mesh(makeGearGeo(0.036, 0.026, 12, 0.010), steel), [0.068, -0.052, -0.008], [0.20, -0.15, -0.14], { spinSpeed: -3.2 });
    // 11. Oscillating Balance Wheel + Ruby Jewel
    const balGrp = new THREE.Group();
    balGrp.add(new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 24), brass));
    balGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.006, 0.006), brass));
    balGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12), ruby).rotateX(Math.PI / 2));
    addP('Ruby Balance Wheel', balGrp, [-0.056, -0.058, -0.012], [-0.20, -0.16, -0.18], { oscillate: true });
    // 12. Brass Movement Bridge Plate
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.010, 24), darkSteel); bridge.rotation.x = Math.PI / 2;
    addP('Movement Mainplate', bridge, [0, 0, -0.024], [0, 0, -0.24]);
    // 13. Automatic Winding Skeleton Rotor
    const rotShape = new THREE.Shape(); rotShape.absarc(0, 0, 0.135, 0, Math.PI, false); rotShape.lineTo(0, 0); rotShape.closePath();
    const rotGeo = new THREE.ExtrudeGeometry(rotShape, { depth: 0.012, bevelEnabled: false });
    addP('Automatic Rotor Weight', new THREE.Mesh(rotGeo, brass), [0, 0, -0.040], [0, -0.10, -0.32], { spinSpeed: 0.65 });
    // 14. Exhibition Caseback
    const backGrp = new THREE.Group();
    backGrp.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 10, 32), steel));
    const bGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.008, 24), glass); bGlass.rotation.x = Math.PI / 2; backGrp.add(bGlass);
    addP('Exhibition Caseback', backGrp, [0, 0, -0.056], [0, 0, -0.44]);

    const asm = { id: 'holo_' + Date.now().toString(36), name: 'Mechanical Watch', root, parts: [], explodeTarget: 0, explodeCur: 0, xray: false, isWatch: true };
    registerParts(asm, parts);
    group.add(root);
    assemblies.push(asm);
    activeAsm = asm;
    inspectedPartName = 'Watch (14 Parts)';
    onSound?.(760, 0.1);
    onStatus?.('Spawned 14-Part Watch!');
    return asm;
  }

  function spawnGlbHologram(buf, name, spawnPos) {
    loader.parse(buf, '', gltf => {
      const root = new THREE.Group();
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = Math.max(0.01, box.getSize(new THREE.Vector3()).length());
      const center = box.getCenter(new THREE.Vector3());
      const normScale = 0.55 / size;
      model.scale.setScalar(normScale);
      model.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
      root.add(model);
      root.position.copy(spawnPos);
      const cleanName = String(name || 'Hologram').split('.')[0].slice(0, 18);
      const asm = { id: 'holo_' + Date.now().toString(36), name: cleanName, root, parts: [], explodeTarget: 0, explodeCur: 0, xray: false, isWatch: false };
      registerParts(asm, null);
      group.add(root);
      assemblies.push(asm);
      activeAsm = asm;
      inspectedPartName = cleanName + ' (' + asm.parts.length + ' parts)';
      onSound?.(820, 0.1);
      onStatus?.('Loaded ' + cleanName + ' (' + asm.parts.length + 'p)');
    }, err => onStatus?.('Holo GLB err'));
  }

  function cloneActive() {
    if (!activeAsm) return null;
    const root = activeAsm.root.clone(true);
    root.position.x += 0.42;
    root.position.y += 0.05;
    const asm = { id: 'holo_' + Date.now().toString(36), name: activeAsm.name + ' Copy', root, parts: [], explodeTarget: activeAsm.explodeTarget, explodeCur: activeAsm.explodeCur, xray: activeAsm.xray, isWatch: activeAsm.isWatch };
    // Copy per-part metadata cleanly from source parts
    const srcParts = activeAsm.parts;
    const clonedParts = [];
    const walk = (srcNode, dstNode) => {
      const idx = srcParts.indexOf(srcNode);
      if (idx !== -1) {
        dstNode.userData = {
          holoAsm: asm, partRoot: dstNode, partName: srcNode.userData.partName,
          homePos: srcNode.userData.homePos.clone(), explodeVec: srcNode.userData.explodeVec.clone(),
          spinSpeed: srcNode.userData.spinSpeed || 0, oscillate: !!srcNode.userData.oscillate, pulled: false
        };
        dstNode.traverse(ch => { if (ch.isMesh) { ch.userData.holoAsm = asm; ch.userData.partRoot = dstNode; ch.userData.partName = dstNode.userData.partName; } });
        clonedParts.push(dstNode);
      }
      for (let i = 0; i < Math.min(srcNode.children.length, dstNode.children.length); i++) walk(srcNode.children[i], dstNode.children[i]);
    };
    walk(activeAsm.root, root);
    asm.parts = clonedParts;
    group.add(root); assemblies.push(asm); activeAsm = asm;
    onSound?.(880, 0.08); onStatus?.('Cloned -> ' + assemblies.length + ' Holograms');
    return asm;
  }

  function adjustExplode(delta) {
    if (!activeAsm) return;
    activeAsm.explodeTarget = Math.max(0, Math.min(1, +(activeAsm.explodeTarget + delta).toFixed(2)));
    onSound?.(520 + activeAsm.explodeTarget * 320, 0.06);
    onStatus?.('Explode: ' + Math.round(activeAsm.explodeTarget * 100) + '%');
  }
  function toggleXray() {
    if (!activeAsm) return;
    activeAsm.xray = !activeAsm.xray;
    activeAsm.root.traverse(o => {
      if (o.isMesh && o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(m => { m.wireframe = activeAsm.xray; });
      }
    });
    onSound?.(640, 0.07); onStatus?.('X-Ray: ' + (activeAsm.xray ? 'ON' : 'OFF'));
  }
  function scaleActive(factor) {
    if (!activeAsm) return;
    const s = Math.max(0.25, Math.min(4.0, activeAsm.root.scale.x * factor));
    activeAsm.root.scale.setScalar(s);
    onSound?.(580, 0.05); onStatus?.('Scale: ' + Math.round(s * 100) + '%');
  }
  function resetActive() {
    if (!activeAsm) return;
    activeAsm.explodeTarget = 0;
    activeAsm.parts.forEach(p => { p.userData.pulled = false; p.position.copy(p.userData.homePos); });
    onSound?.(480, 0.08); onStatus?.('Reassembled ' + activeAsm.name);
  }
  function deleteActive() {
    if (!activeAsm) return;
    group.remove(activeAsm.root);
    const idx = assemblies.indexOf(activeAsm);
    if (idx !== -1) assemblies.splice(idx, 1);
    activeAsm = assemblies[assemblies.length - 1] || null;
    inspectedPartName = activeAsm ? activeAsm.name : 'None';
    onSound?.(280, 0.08); onStatus?.('Deleted Hologram');
  }

  // Grabbing (Single Hand Move/Pull Part + Two-Hand Tony Stark Explode & Scale!)
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), qCtrl = new THREE.Quaternion(), mInv = new THREE.Matrix4();
  function tryGrab(ctrl, raycaster) {
    if (!assemblies.length) return false;
    let targetMesh = null;
    // 1. Direct proximity grab (bare hand / close controller)
    ctrl.getWorldPosition(vA);
    let bestDist = 0.28;
    for (const asm of assemblies) {
      for (const p of asm.parts) {
        p.getWorldPosition(vB);
        const d = vA.distanceTo(vB);
        if (d < bestDist) { bestDist = d; targetMesh = p; }
      }
    }
    // 2. Raycast grab from a distance
    if (!targetMesh && raycaster) {
      const hits = raycaster.intersectObjects(assemblies.map(a => a.root), true).filter(h => h.object.isMesh && h.object.userData?.holoAsm);
      if (hits.length) targetMesh = hits[0].object.userData.partRoot || hits[0].object;
    }
    if (!targetMesh) return false;
    const asm = targetMesh.userData.holoAsm;
    activeAsm = asm;
    const grabSinglePart = asm.explodeCur > 0.15 && grabs.size === 0;
    const targetObj = grabSinglePart ? targetMesh : asm.root;
    if (grabSinglePart) targetMesh.userData.pulled = true;
    inspectedPartName = grabSinglePart ? targetMesh.userData.partName : asm.name;
    // Store local offset in controller space
    ctrl.updateMatrixWorld();
    mInv.copy(ctrl.matrixWorld).invert();
    const relPos = targetObj.getWorldPosition(new THREE.Vector3()).applyMatrix4(mInv);
    const relQuat = ctrl.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(targetObj.getWorldQuaternion(new THREE.Quaternion()));
    grabs.set(ctrl, { asm, obj: targetObj, isPart: grabSinglePart, relPos, relQuat });
    // Check if BOTH hands are grabbing same assembly -> Two-Hand Explode & Scale!
    if (grabs.size === 2) {
      const entries = Array.from(grabs.entries());
      if (entries[0][1].asm === entries[1][1].asm) {
        entries[0][0].getWorldPosition(vA); entries[1][0].getWorldPosition(vB);
        twoHand = { asm, c0: entries[0][0], c1: entries[1][0], startDist: Math.max(0.08, vA.distanceTo(vB)), startScale: asm.root.scale.x, startExp: asm.explodeTarget };
      }
    }
    onSound?.(680, 0.05);
    onStatus?.('Grabbed: ' + inspectedPartName);
    return true;
  }
  function releaseGrab(ctrl) {
    if (!grabs.has(ctrl)) return;
    grabs.delete(ctrl);
    if (grabs.size < 2) twoHand = null;
  }

  function update(now, dt) {
    // Two-Hand Tony Stark Explode + Scale Gesture
    if (twoHand) {
      twoHand.c0.getWorldPosition(vA); twoHand.c1.getWorldPosition(vB);
      const dist = vA.distanceTo(vB);
      const ratio = dist / twoHand.startDist;
      twoHand.asm.root.scale.setScalar(THREE.MathUtils.clamp(twoHand.startScale * ratio, 0.3, 3.8));
      twoHand.asm.explodeTarget = THREE.MathUtils.clamp(twoHand.startExp + (dist - twoHand.startDist) * 2.2, 0, 1);
    } else {
      for (const [ctrl, g] of grabs.entries()) {
        ctrl.updateMatrixWorld();
        const worldP = g.relPos.clone().applyMatrix4(ctrl.matrixWorld);
        const worldQ = ctrl.getWorldQuaternion(qCtrl).multiply(g.relQuat);
        if (g.isPart && g.obj.parent) {
          g.obj.parent.worldToLocal(worldP);
          g.obj.position.copy(worldP);
        } else {
          g.obj.position.copy(worldP);
          g.obj.quaternion.copy(worldQ);
        }
      }
    }
    // Smooth Explode Animation + Live Watch Gear Motion
    for (const asm of assemblies) {
      asm.explodeCur += (asm.explodeTarget - asm.explodeCur) * Math.min(1, dt * 8);
      for (const p of asm.parts) {
        if (!p.userData.pulled) {
          p.position.copy(p.userData.homePos).addScaledVector(p.userData.explodeVec, asm.explodeCur);
        }
        if (p.userData.spinSpeed) p.rotation.z += dt * p.userData.spinSpeed;
        if (p.userData.oscillate) p.rotation.z = Math.sin(now * 0.018) * 0.9;
      }
    }
  }

  function exportActiveGlb() {
    if (!activeAsm) return onStatus?.('No active hologram');
    const exp = new GLTFExporter();
    exp.parse(activeAsm.root, res => {
      const blob = res instanceof ArrayBuffer ? new Blob([res], { type: 'model/gltf-binary' }) : new Blob([JSON.stringify(res)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = activeAsm.name.split(' ').join('_') + '.glb'; a.click();
      onStatus?.('Exported ' + activeAsm.name + '.glb');
    }, () => onStatus?.('Export failed'), { binary: true });
  }

  return {
    group, assemblies,
    getActive: () => activeAsm,
    getInspectedName: () => inspectedPartName,
    spawnBuiltInWatch, spawnGlbHologram, cloneActive, adjustExplode, toggleXray, scaleActive, resetActive, deleteActive,
    tryGrab, releaseGrab, update, exportActiveGlb
  };
}