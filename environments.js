import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createChalkboardSystem } from './chalkboard.js?v=31';
import { makePanelTex } from './textures.js?v=31';
import { buildWebToolsRoom } from './web-tools-room.js?v=52';
import { buildAsteroidHome } from './asteroid-home.js?v=70';

export const MOODS = {
  capaldi:  { name: 'Capaldi Amber', fog: 0x0d0805, hemiTop: 0xffddb0, hemiBot: 0x1a1008, core: 0xf59e0b, accent: 0x38bdf8, rotor: 0xfbbf24, wallTint: 0xffffff },
  midnight: { name: 'Deep Space',    fog: 0x050914, hemiTop: 0x93c5fd, hemiBot: 0x0b1120, core: 0x38bdf8, accent: 0xf59e0b, rotor: 0x22d3ee, wallTint: 0xdbeafe },
  golden:   { name: 'Sunset Study',  fog: 0x160a04, hemiTop: 0xfde68a, hemiBot: 0x291206, core: 0xf97316, accent: 0xfbbf24, rotor: 0xfb923c, wallTint: 0xffedd5 },
  focus:    { name: 'Clean Lab',     fog: 0x081016, hemiTop: 0xd1fae5, hemiBot: 0x0f172a, core: 0x34d399, accent: 0x38bdf8, rotor: 0x10b981, wallTint: 0xecfdf5 }
};

// Preserves framebuffer alpha = 1.0 in immersive-ar so transparent glass/rings NEVER bleed passthrough
function lockAlpha(mat) {
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.SrcAlphaFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  mat.blendEquationAlpha = THREE.AddEquation;
  return mat;
}

// Opaque 360-degree Seal Dome guarantees ZERO passthrough bleed at any wall corner or seam
function sealRoomBackdrop(scene, roomGroup, hex, fogDensity, radius = 56) {
  if (!scene.background) scene.background = new THREE.Color(hex);
  else scene.background.setHex(hex);
  scene.fog = new THREE.FogExp2(hex, fogDensity);
  const sealDome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 16),
    new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide, fog: false })
  );
  roomGroup.add(sealDome);
}

let tardisTemplatePromise = null;
function readVaultTardisBuf() {
  return new Promise(resolve => {
    try {
      const scans = window.TardisGraph?.getScans?.('all') || [];
      const match = scans.find(s => String(s.name || '').toLowerCase().includes('tardis'));
      if (!match?.dbKey) return resolve(null);
      const req = indexedDB.open('tardis_loft_db', 1);
      req.onsuccess = () => {
        try {
          const g = req.result.transaction('files', 'readonly').objectStore('files').get(match.dbKey);
          g.onsuccess = () => resolve(g.result || null); g.onerror = () => resolve(null);
        } catch { resolve(null); }
      };
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
function loadTardisTemplate() {
  if (!tardisTemplatePromise) {
    tardisTemplatePromise = new Promise(async resolve => {
      const finish = (gltf) => {
        const wrap = new THREE.Group(), model = gltf.scene;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
        const sc = 3.35 / Math.max(0.01, size.y);
        model.scale.multiplyScalar(sc); model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
        model.traverse(o => { if (o.isMesh && o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'].forEach(k => { if (m[k]) m[k].userData = { ...(m[k].userData || {}), shared: true }; }); }); } });
        wrap.add(model); resolve(wrap);
      };
      const loader = new GLTFLoader();
      const buf = await readVaultTardisBuf();
      if (buf) { loader.parse(buf, '', finish, () => loader.load('./tardis.glb?v=63', finish, undefined, () => resolve(null))); return; }
      loader.load('./tardis.glb?v=63', gltf => {
        const wrap = new THREE.Group();
        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const sc = 3.35 / Math.max(0.01, size.y);
        model.scale.multiplyScalar(sc);
        model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
        model.traverse(o => {
          if (o.isMesh && o.material) {
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            ms.forEach(m => {
              ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(k => {
                if (m[k]) m[k].userData = { ...(m[k].userData || {}), shared: true };
              });
            });
          }
        });
        wrap.add(model);
        resolve(wrap);
      }, undefined, () => resolve(null));
    });
  }
  return tardisTemplatePromise;
}

function buildPoliceBox({ labelTop, labelSub, onEnter }) {
  const g = new THREE.Group();
  // Procedural fallback shown only while tardis.glb is downloading
  const fallback = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: 0x123266, roughness: 0.42, metalness: 0.18 });
  const whiteGlow = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.85, 1.55), blue); body.position.y = 1.425; fallback.add(body);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), whiteGlow); lamp.position.y = 3.15; fallback.add(lamp);
  g.add(fallback);

  // Floating destination sign cleanly above the TARDIS roof so the doors stay unobstructed
  const destPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.52), new THREE.MeshBasicMaterial({ map: makePanelTex(labelTop, labelSub, '#38bdf8', '#091426'), side: THREE.DoubleSide }));
  destPlate.position.set(0, 3.82, 0); g.add(destPlate);
  const doorHit = new THREE.Mesh(new THREE.BoxGeometry(1.85, 3.35, 1.85), lockAlpha(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })));
  doorHit.position.set(0, 1.675, 0);
  doorHit.userData = { isButton: true, onActivate: onEnter }; g.add(doorHit);

  // Swap in the cached custom tardis.glb model automatically
  loadTardisTemplate().then(tpl => {
    if (!tpl || !g.parent) return;
    const clone = tpl.clone(true);
    clone.traverse(o => {
      if (o.isMesh) {
        o.geometry = o.geometry.clone();
        o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
      }
    });
    fallback.visible = false;
    g.add(clone);
  });
  return { group: g, doorHit };
}

export function buildSpaceEnvironment({ scene, roomGroup, space, graph, tex, onAction, onSound, onMountTableMap }) {
  const interactables = [], pokeables = [], floorMeshes = [], chalkboards = [];
  const state = graph.getState();
  const mood = MOODS[state.settings.mood] || MOODS.capaldi;
  const anim = { rotor: null, pistons: [], rings: [], motes: null, fruitOrbs: [], coreLight: null, planet: null, holoTable: null };

  if (space.type === 'tardis') {
    sealRoomBackdrop(scene, roomGroup, mood.fog, 0.018);
    const R = 9.0, H = 8.0, SIDES = 12;
    let consoleHoloSpin = true;

    // Warm Layered Capaldi Lighting
    roomGroup.add(new THREE.HemisphereLight(mood.hemiTop, mood.hemiBot, 1.15));
    const coreLight = new THREE.PointLight(mood.core, 5.8, 24, 1.25); coreLight.position.set(0, 3.4, 0); roomGroup.add(coreLight); anim.coreLight = coreLight;
    const studyLight = new THREE.PointLight(0xffb454, 2.8, 13); studyLight.position.set(-4.8, 2.8, -2.5); roomGroup.add(studyLight);
    const boardLight = new THREE.PointLight(0xfff1c1, 2.6, 10); boardLight.position.set(3.5, 2.9, -2.1); roomGroup.add(boardLight);
    const upperLight = new THREE.PointLight(0xf59e0b, 3.0, 18); upperLight.position.set(0, 6.4, 0); roomGroup.add(upperLight);

    // Solid Overlapped Floor & Sub-Deck Seal
    const mainFloor = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.6, 0.16, SIDES), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.5, metalness: 0.5 }));
    mainFloor.position.y = -0.08; roomGroup.add(mainFloor); floorMeshes.push(mainFloor);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.72, 0.08, 24), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x3a2e25, roughness: 0.45, metalness: 0.6 }));
    dais.position.y = 0.03; roomGroup.add(dais);
    const daisTrim = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.045, 8, 48), new THREE.MeshBasicMaterial({ color: mood.core }));
    daisTrim.rotation.x = Math.PI / 2; daisTrim.position.y = 0.07; roomGroup.add(daisTrim);

    // Upper Mezzanine Balcony Ring & Brass Balustrade
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a046, roughness: 0.28, metalness: 0.85 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0x9a5b2c, roughness: 0.35, metalness: 0.78 });
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.62 });
    const mezzShape = new THREE.Shape(); mezzShape.absarc(0, 0, R + 0.2, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, 0, 5.85, 0, Math.PI * 2, true); mezzShape.holes.push(hole);
    const mezzGeo = new THREE.ExtrudeGeometry(mezzShape, { depth: 0.2, bevelEnabled: false, curveSegments: 28 }); mezzGeo.rotateX(Math.PI / 2);
    const mezz = new THREE.Mesh(mezzGeo, new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x3b332c, roughness: 0.48, metalness: 0.6 }));
    mezz.position.y = 4.0; roomGroup.add(mezz);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(5.95, 0.048, 8, 56), brassMat); rail.rotation.x = Math.PI / 2; rail.position.y = 4.98; roomGroup.add(rail);
    const underGlow = new THREE.Mesh(new THREE.TorusGeometry(5.96, 0.04, 8, 56), new THREE.MeshBasicMaterial({ color: mood.core })); underGlow.rotation.x = Math.PI / 2; underGlow.position.y = 3.78; roomGroup.add(underGlow);
    const balInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.024, 0.024, 1.0, 6), brassMat, 48);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      dummy.position.set(Math.sin(a) * 5.95, 4.48, Math.cos(a) * 5.95); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      balInst.setMatrixAt(i, dummy.matrix);
    }
    roomGroup.add(balInst);

    // Twin Curved Capaldi Staircases leading up to the Mezzanine Gallery
    const stepGeo = new THREE.BoxGeometry(1.15, 0.09, 0.34);
    const stepMat = new THREE.MeshStandardMaterial({ map: tex.grateFloor, color: 0x7c5838, roughness: 0.5, metalness: 0.65 });
    const stairSteps = new THREE.InstancedMesh(stepGeo, stepMat, 32);
    let sIdx = 0;
    [0.85, -0.85].forEach(dirSign => {
      for (let st = 0; st < 16; st++) {
        const t = st / 15;
        const a = Math.PI + dirSign * (0.28 + t * 0.92);
        dummy.position.set(Math.sin(a) * 6.55, 0.22 + t * 3.62, Math.cos(a) * 6.55);
        dummy.rotation.set(0, a + Math.PI / 2, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        stairSteps.setMatrixAt(sIdx++, dummy.matrix);
      }
    });
    roomGroup.add(stairSteps);

    // Watertight Overlapping Outer Walls + Sweeping Overhead Capaldi Ribs + 3-Row Glowing Roundels
    const wallW = 2 * R * Math.sin(Math.PI / SIDES) + 0.85;
    const wallMat = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: mood.wallTint, roughness: 0.55, metalness: 0.45 });
    const roundelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 18); roundelGeo.rotateX(Math.PI / 2);
    const roundelMat = new THREE.MeshStandardMaterial({ map: tex.roundelGlow, emissive: mood.core, emissiveIntensity: 0.65, roughness: 0.3 });
    const roundels = new THREE.InstancedMesh(roundelGeo, roundelMat, SIDES * 9);
    const sharedWallGeo = new THREE.BoxGeometry(wallW, H + 2.4, 0.36);
    const sharedRibGeo = new THREE.BoxGeometry(0.32, H + 0.6, 0.44);
    const archGeo = new THREE.BoxGeometry(0.24, 0.28, 4.9);
    let rIdx = 0;
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2, dist = R * Math.cos(Math.PI / SIDES);
      const wall = new THREE.Mesh(sharedWallGeo, wallMat);
      wall.position.set(Math.sin(a) * (dist + 0.08), H / 2 - 0.6, Math.cos(a) * (dist + 0.08)); wall.rotation.y = a; roomGroup.add(wall);
      const cornerA = a + Math.PI / SIDES;
      const rib = new THREE.Mesh(sharedRibGeo, copperMat);
      rib.position.set(Math.sin(cornerA) * (dist - 0.12), H / 2, Math.cos(cornerA) * (dist - 0.12)); rib.rotation.y = cornerA; roomGroup.add(rib);
      // Sweeping overhead structural copper arch into the ceiling dome
      const arch = new THREE.Mesh(archGeo, copperMat);
      arch.position.set(Math.sin(cornerA) * 5.8, H - 0.85, Math.cos(cornerA) * 5.8);
      arch.rotation.order = 'YXZ'; arch.rotation.y = cornerA; arch.rotation.x = 0.34;
      roomGroup.add(arch);
      for (let row = 0; row < 3; row++) {
        for (let col = -1; col <= 1; col++) {
          const ly = row === 0 ? 6.2 : (row === 1 ? 5.15 : 2.35);
          if (i === 6 && row === 2) dummy.position.set(0, -50, 0);
          else {
            const off = dist - 0.12;
            dummy.position.set(Math.sin(a) * off + Math.cos(a) * (col * 1.24), ly, Math.cos(a) * off - Math.sin(a) * (col * 1.24));
          }
          dummy.rotation.set(0, a, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
          roundels.setMatrixAt(rIdx++, dummy.matrix);
        }
      }
    }
    roomGroup.add(roundels);
    const ceil = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.8, R + 0.8, 0.35, SIDES), new THREE.MeshStandardMaterial({ color: 0x100b08, roughness: 0.9 }));
    ceil.position.y = H + 0.15; roomGroup.add(ceil);
    const domeTrim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.08, 8, 48), copperMat);
    domeTrim.rotation.x = Math.PI / 2; domeTrim.position.y = H - 0.1; roomGroup.add(domeTrim);

    // Capaldi Bookshelves (Lower Study Bays + Upper Mezzanine Library)
    const bookSlots = [], bookColors = [0x7f1d1d, 0x1e3a5f, 0x14532d, 0x92400e, 0x581c87, 0xb45309, 0x334155, 0x831843, 0xd97706];
    [{ wallIdx: 7, yBase: 0.05 }, { wallIdx: 8, yBase: 0.05 }, { wallIdx: 9, yBase: 0.05 }, { wallIdx: 2, yBase: 4.02 }, { wallIdx: 4, yBase: 4.02 }, { wallIdx: 8, yBase: 4.02 }, { wallIdx: 10, yBase: 4.02 }].forEach(bay => {
      const a = (bay.wallIdx / SIDES) * Math.PI * 2, dist = R * Math.cos(Math.PI / SIDES) - 0.36;
      const caseGrp = new THREE.Group(); caseGrp.position.set(Math.sin(a) * dist, bay.yBase, Math.cos(a) * dist); caseGrp.rotation.y = a + Math.PI;
      const backP = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 0.08), woodMat); backP.position.set(0, 1.55, -0.18); caseGrp.add(backP);
      for (let s = 0; s < 5; s++) {
        const sy = 0.28 + s * 0.56;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.36), woodMat); plank.position.set(0, sy, 0); caseGrp.add(plank);
        for (let b = 0; b < 11; b++) {
          const bx = -1.08 + b * 0.21 + (Math.sin(b * 3.1 + s) * 0.02);
          const wp = new THREE.Vector3(bx, sy + 0.19, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), a + Math.PI).add(caseGrp.position);
          bookSlots.push({ pos: wp, rotY: a + Math.PI, scaleY: 0.78 + ((b + s) % 4) * 0.11, color: bookColors[(b * 3 + s * 5 + bay.wallIdx) % bookColors.length] });
        }
      }
      roomGroup.add(caseGrp);
    });
    const booksInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.065, 0.32, 0.22), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), bookSlots.length);
    const colTmp = new THREE.Color();
    bookSlots.forEach((bk, i) => { dummy.position.copy(bk.pos); dummy.rotation.set(0, bk.rotY, 0); dummy.scale.set(1.4, bk.scaleY, 1); dummy.updateMatrix(); booksInst.setMatrixAt(i, dummy.matrix); booksInst.setColorAt(i, colTmp.setHex(bk.color)); });
    roomGroup.add(booksInst);

    const mountBuiltin = (bid, label, grp) => {
      if (graph.isBuiltinHidden(space.id, bid)) return false;
      const tr = graph.getBuiltinTransform(space.id, bid);
      if (tr?.pos) grp.position.set(tr.pos[0], tr.pos[1], tr.pos[2]);
      if (typeof tr?.rotY === 'number') grp.rotation.y = tr.rotY;
      grp.userData.editItem = { kind: 'builtin', id: bid, label, root: grp };
      roomGroup.add(grp);
      return true;
    };
    // Cozy Capaldi Armchair & Green Banker Lamp Nook
    const nook = new THREE.Group(); nook.position.set(-4.8, 0, -2.5); nook.rotation.y = 0.72;
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.02, 20), new THREE.MeshStandardMaterial({ color: 0x4c1d24, roughness: 0.92 })); rug.position.y = 0.01; nook.add(rug);
    const leather = new THREE.MeshStandardMaterial({ color: 0x5c2b1c, roughness: 0.55 });
    nook.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.88), leather).translateY(0.24));
    nook.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 0.22), leather).translateY(0.68).translateZ(-0.36));
    [-0.44, 0.44].forEach(x => nook.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.88), leather).translateX(x).translateY(0.38)));
    nook.add(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.64, 12), woodMat).translateX(0.92).translateY(0.32).translateZ(-0.1));
    nook.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.36, 10), brassMat).translateX(0.92).translateY(0.82).translateZ(-0.1));
    nook.add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x166534, emissiveIntensity: 0.7, side: THREE.DoubleSide })).translateX(0.92).translateY(1.04).translateZ(-0.1));
    mountBuiltin('armchair_nook', 'Armchair Nook', nook);

    // Persistent Capaldi Chalkboard
    const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound });
    cb.group.position.set(3.95, 0, -2.55); cb.group.rotation.y = -0.82;
    if (mountBuiltin('main_chalkboard', 'Main Chalkboard', cb.group)) {
      chalkboards.push(cb.boardApi); cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });
    }

    // Glowing Destination Tree (Front-Left)
    const treeGrp = new THREE.Group(); treeGrp.position.set(-3.45, 0, 1.85); treeGrp.rotation.y = 0.7;
    treeGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.36, 12), brassMat).translateY(0.18));
    treeGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 1.55, 10), woodMat).translateY(1.05));
    const destList = graph.getSpaces().filter(s => s.id !== 'console_room');
    const branchMat = new THREE.MeshStandardMaterial({ color: 0x8a6032, roughness: 0.55, metalness: 0.35 });
    destList.forEach((ds, idx) => {
      const a = (idx / Math.max(1, destList.length)) * Math.PI * 2 + 0.35, rad = 0.68 + (idx % 2) * 0.2, by = 1.75 + (idx % 3) * 0.22;
      const fx = Math.sin(a) * rad, fz = Math.cos(a) * rad;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.045, Math.hypot(rad, by - 1.55), 6), branchMat);
      br.position.set(fx * 0.5, 1.55 + (by - 1.55) * 0.5, fz * 0.5); br.lookAt(fx, by, fz); br.rotateX(Math.PI / 2); treeGrp.add(br);
      const isSel = ds.id === state.selectedDestId;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(isSel ? 0.155 : 0.115, 14, 14), new THREE.MeshStandardMaterial({ color: ds.color, emissive: ds.color, emissiveIntensity: isSel ? 1.1 : 0.45 }));
      orb.position.set(fx, by, fz); orb.userData = { isButton: true, baseY: by, phase: idx * 1.4, onActivate: () => onAction('select_dest', ds.id) };
      treeGrp.add(orb); interactables.push(orb); pokeables.push(orb); anim.fruitOrbs.push(orb);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.22), new THREE.MeshBasicMaterial({ map: makePanelTex(ds.name.slice(0, 15), isSel ? 'LOCKED' : 'SELECT', ds.color, '#0a0806'), side: THREE.DoubleSide }));
      tag.position.set(fx, by + 0.25, fz); tag.rotation.y = a; treeGrp.add(tag);
    });
    if (!mountBuiltin('dest_tree', 'Destination Tree', treeGrp)) {
      interactables.length = Math.max(0, interactables.length - destList.length);
    }

    // Control Room Hologram Map Table (Front-Right)
    const holoIsland = new THREE.Group(); holoIsland.position.set(3.55, 0, 2.05); holoIsland.rotation.y = -0.78;
    holoIsland.add(new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.86, 1.45), woodMat).translateY(0.43));
    holoIsland.add(new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 1.56), brassMat).translateY(0.88));
    const hPad = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 1.34), new THREE.MeshBasicMaterial({ color: 0x061b29 }));
    hPad.rotation.x = -Math.PI / 2; hPad.position.y = 0.915; holoIsland.add(hPad);
    const hGrid = new THREE.GridHelper(1.38, 10, 0x22d3ee, 0x0e4466); hGrid.position.y = 0.92; holoIsland.add(hGrid);
    const consoleDiorama = new THREE.Group(); consoleDiorama.position.set(0, 0.94, 0); holoIsland.add(consoleDiorama);
    anim.holoTable = consoleDiorama;
    const hLbl = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.24), new THREE.MeshBasicMaterial({ map: makePanelTex('HOLOGRAM TABLE', 'VIEW & JUMP INTO SCANS', '#22d3ee', '#04101a'), side: THREE.DoubleSide }));
    hLbl.position.set(0, 1.92, 0); holoIsland.add(hLbl);
    let hChoices = [], hIdx = 0;
    const buildHChoices = () => {
      const l = [{ id: 'loft_standalone', name: 'SCANNED LOFT', dbKey: 'loft_glb', jumpAction: 'jump_loft' }];
      graph.getSpaces().forEach(s => { if (s.type === 'glb_world') l.push({ id: s.id, name: s.name, dbKey: s.dbKey, jumpAction: 'warp_direct' }); });
      l.push({ id: 'web_tools', name: 'WEB TOOLS LOFT', dbKey: null, jumpAction: 'warp_direct' });
      hChoices = l;
    };
    const refreshHTable = () => {
      buildHChoices(); hIdx = (hIdx + hChoices.length) % hChoices.length;
      const cur = hChoices[hIdx];
      hLbl.material.map?.dispose();
      hLbl.material.map = makePanelTex(cur.name.slice(0, 18).toUpperCase(), 'HOLOGRAM PREVIEW • JUMP IN', '#22d3ee', '#04101a');
      hLbl.material.needsUpdate = true;
      onMountTableMap?.(consoleDiorama, cur);
    };
    const addHBtn = (x, t, s, c, fn) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.05, 0.16), new THREE.MeshBasicMaterial({ map: makePanelTex(t, s, c, '#07131e') }));
      b.position.set(x, 0.92, 0.78); b.rotation.x = 0.4; b.userData = { isButton: true, onActivate: fn };
      holoIsland.add(b); interactables.push(b); pokeables.push(b);
    };
    addHBtn(-0.64, '< PREV', 'SCAN', '#38bdf8', () => { hIdx--; onSound?.(520, 0.05); refreshHTable(); });
    addHBtn(-0.21, 'NEXT >', 'SCAN', '#38bdf8', () => { hIdx++; onSound?.(520, 0.05); refreshHTable(); });
    addHBtn(0.22, 'JUMP IN', 'ENTER 1:1', '#4ade80', () => {
      const cur = hChoices[hIdx]; if (!cur) return;
      onSound?.(760, 0.1);
      if (cur.jumpAction === 'jump_loft') onAction('jump_loft');
      else onAction('warp_direct', cur.id);
    });
    addHBtn(0.64, 'SPIN', 'ROTATE', '#fbbf24', () => { consoleHoloSpin = !consoleHoloSpin; onSound?.(480, 0.05); });
    if (mountBuiltin('holo_table', 'Hologram Table', holoIsland)) refreshHTable();

    // Police Box Doors across Console
    const targetDest = graph.getSpace(state.selectedDestId);
    const pBox = buildPoliceBox({ labelTop: 'STEP OUTSIDE', labelSub: targetDest.name, onEnter: () => onAction('enter_dest') });
    pBox.group.position.set(0, 0, -7.75);
    if (mountBuiltin('police_box', 'Police Box Doors', pBox.group)) { interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit); }

    // Detailed 6-Panel Hexagonal Capaldi Console with Brass Dials & Throttle
    const consoleRoot = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.18, 0.88, 6), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x2a2420, roughness: 0.4, metalness: 0.68 }));
    ped.position.y = 0.44; ped.rotation.y = Math.PI / 6; consoleRoot.add(ped);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 8, 6), brassMat);
    rimRing.rotation.x = Math.PI / 2; rimRing.rotation.z = Math.PI / 6; rimRing.position.y = 0.95; consoleRoot.add(rimRing);
    const pShape = new THREE.Shape(); pShape.moveTo(-0.37, -0.30); pShape.lineTo(0.37, -0.30); pShape.lineTo(0.72, 0.33); pShape.lineTo(-0.72, 0.33); pShape.closePath();
    const panelGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.055, bevelEnabled: false }); panelGeo.rotateX(Math.PI / 2);
    const panelMat = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x352b23, roughness: 0.4, metalness: 0.68 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.35, metalness: 0.78 });
    const dialGlow = new THREE.MeshBasicMaterial({ color: mood.core });
    const ledGlow = new THREE.MeshBasicMaterial({ color: mood.accent });
    function buildConsolePanel(panelIdx, setupFn) {
      const pRoot = new THREE.Group(); pRoot.rotation.y = panelIdx * (Math.PI / 3);
      const desk = new THREE.Group(); desk.position.set(0, 1.07, 0.96); desk.rotation.x = 0.36; desk.add(new THREE.Mesh(panelGeo, panelMat));
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.72), brassMat); rib.position.set(0.55, 0.015, 0.015); rib.rotation.y = -0.49; desk.add(rib);
      // Decorative Brass Analog Gauges & Indicator LEDs along upper edge
      [-0.22, 0.22].forEach(gx => {
        const gRing = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.025, 12), brassMat); gRing.position.set(gx, 0.018, -0.23); desk.add(gRing);
        const gFace = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), dialGlow); gFace.rotation.x = -Math.PI / 2; gFace.position.set(gx, 0.032, -0.23); desk.add(gFace);
      });
      [-0.08, 0, 0.08].forEach(lx => desk.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), ledGlow).translateX(lx).translateY(0.02).translateZ(-0.23)));
      const addKey = (x, z, w, d, title, sub, accentHex, fn) => {
        const kGrp = new THREE.Group(); kGrp.position.set(x, 0.008, z);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.044, d), bezelMat); bezel.position.y = 0.022; bezel.userData = { isButton: true, onActivate: fn }; kGrp.add(bezel);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.028, d - 0.028), new THREE.MeshBasicMaterial({ map: makePanelTex(title, sub, accentHex, '#100c09') }));
        face.rotation.x = -Math.PI / 2; face.position.y = 0.046; kGrp.add(face); desk.add(kGrp); interactables.push(bezel); pokeables.push(bezel);
      };
      setupFn(desk, addKey); pRoot.add(desk); consoleRoot.add(pRoot);
    }
    buildConsolePanel(0, (d, k) => {
      k(-0.24, -0.06, 0.36, 0.15, '< PREV', 'DEST', '#38bdf8', () => onAction('prev_dest'));
      k(0.24, -0.06, 0.36, 0.15, 'NEXT >', 'DEST', '#38bdf8', () => onAction('next_dest'));
      k(0, 0.14, 0.66, 0.18, 'ENGAGE FLIGHT', targetDest.name.slice(0, 16), '#fbbf24', () => onAction('engage_flight'));
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), brassMat); stalk.position.set(-0.46, 0.08, 0.12); stalk.rotation.x = -0.3; d.add(stalk);
      d.add(new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), dialGlow).translateX(-0.46).translateY(0.16).translateZ(0.09));
    });
    buildConsolePanel(1, (d, k) => { k(0, -0.06, 0.56, 0.16, 'STEP OUTSIDE', 'WARP NOW', '#fb7185', () => onAction('enter_dest')); k(0, 0.14, 0.62, 0.18, '+ FORGE ROOM', 'NEW PROJECT', '#34d399', () => onAction('forge_space')); });
    buildConsolePanel(2, (d, k) => { k(0, -0.06, 0.56, 0.16, 'MOOD LIGHT', mood.name, '#f59e0b', () => onAction('cycle_mood')); k(0, 0.14, 0.62, 0.18, 'AMBIENT HUM', state.settings.ambientAudio ? 'ON' : 'OFF', '#a78bfa', () => onAction('toggle_audio')); });
    buildConsolePanel(3, (d, k) => { k(0, -0.06, 0.56, 0.16, 'PASSTHROUGH', 'MIXED REALITY', '#34d399', () => onAction('toggle_passthrough')); k(0, 0.14, 0.62, 0.18, 'WEB TOOLS', 'HACKING LOFT', '#f472b6', () => onAction('warp_direct', 'web_tools')); });
    buildConsolePanel(4, (d, k) => { k(0, -0.06, 0.56, 0.16, 'SEATED BOOST', state.settings.seatedBoost > 0.1 ? 'ON' : 'OFF', '#34d399', () => onAction('toggle_seated')); k(0, 0.14, 0.62, 0.18, 'TURN MODE', state.settings.smoothTurn ? 'SMOOTH' : 'SNAP 30', '#38bdf8', () => onAction('toggle_turn')); });
    buildConsolePanel(5, (d, k) => { k(0, -0.06, 0.56, 0.16, 'BACKUP DATA', 'EXPORT JSON', '#fbbf24', () => onAction('backup_data')); k(0, 0.14, 0.62, 0.18, 'MASTER SCREEN', 'OPEN / CLOSE', '#38bdf8', () => onAction('toggle_tablet')); });
    roomGroup.add(consoleRoot);

    // Alpha-Locked Time Rotor, Copper Struts & Spinning Overhead Gallifreyan Rings
    const glassCol = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 5.4, 24), lockAlpha(new THREE.MeshStandardMaterial({ color: mood.rotor, transparent: true, opacity: 0.28, roughness: 0.12, metalness: 0.25, depthWrite: false })));
    glassCol.position.y = 3.75; roomGroup.add(glassCol);
    [0, 1, 2, 3].forEach(k => {
      const sa = (k / 4) * Math.PI * 2 + Math.PI / 4;
      roomGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.6, 8), copperMat).translateX(Math.sin(sa) * 0.48).translateY(3.8).translateZ(Math.cos(sa) * 0.48));
    });
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), new THREE.MeshStandardMaterial({ color: mood.rotor, emissive: mood.rotor, emissiveIntensity: 1.6 }));
    coreCrystal.position.y = 2.6; roomGroup.add(coreCrystal); anim.rotor = coreCrystal;
    for (let p = 0; p < 3; p++) {
      const pa = (p / 3) * Math.PI * 2;
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), new THREE.MeshStandardMaterial({ color: mood.accent, emissive: mood.accent, emissiveIntensity: 0.9 }));
      piston.position.set(Math.sin(pa) * 0.22, 2.5, Math.cos(pa) * 0.22); roomGroup.add(piston); anim.pistons.push(piston);
    }
    [2.1, 3.05, 4.0].forEach((rr, idx) => {
      const ringMesh = new THREE.Mesh(new THREE.PlaneGeometry(rr * 2, rr * 2), lockAlpha(new THREE.MeshBasicMaterial({ map: tex.gallifreyRing, transparent: true, opacity: 0.85 - idx * 0.14, side: THREE.DoubleSide, depthWrite: false })));
      ringMesh.rotation.x = Math.PI / 2; ringMesh.position.y = 5.4 + idx * 0.6; roomGroup.add(ringMesh); anim.rings.push(ringMesh);
    });
    const mPos = new Float32Array(160 * 3);
    for (let i = 0; i < 160; i++) { const a = Math.random() * Math.PI * 2, rad = 1.8 + Math.random() * 6.5; mPos[i * 3] = Math.sin(a) * rad; mPos[i * 3 + 1] = 0.4 + Math.random() * 6.2; mPos[i * 3 + 2] = Math.cos(a) * rad; }
    const mGeo = new THREE.BufferGeometry(); mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    anim.motes = new THREE.Points(mGeo, lockAlpha(new THREE.PointsMaterial({ color: 0xfde68a, size: 0.045, transparent: true, opacity: 0.65, depthWrite: false }))); roomGroup.add(anim.motes);

    return {
      interactables, pokeables, floorMeshes, chalkboards,
      spawn: new THREE.Vector3(0, 0, 3.8), bounds: { minR: 1.68, maxR: 8.2, loftAccess: false },
      update: (now, dt, warpPower) => {
        const spd = 1 + warpPower * 7.5;
        if (anim.rotor) { anim.rotor.rotation.y += dt * 0.9 * spd; anim.rotor.position.y = 2.6 + Math.sin(now * 0.0024 * spd) * (0.42 + warpPower * 0.35); }
        anim.pistons.forEach((p, idx) => { p.position.y = 2.5 + Math.sin(now * 0.0032 * spd + idx * 2.1) * (0.55 + warpPower * 0.4); });
        anim.rings.forEach((rg, idx) => { rg.rotation.z += dt * (idx % 2 === 0 ? 0.14 : -0.19) * spd; });
        anim.fruitOrbs.forEach(o => { o.position.y = o.userData.baseY + Math.sin(now * 0.0025 + o.userData.phase) * 0.035; });
        if (anim.motes) anim.motes.rotation.y += dt * 0.03 * spd;
        if (anim.holoTable && consoleHoloSpin) anim.holoTable.rotation.y += dt * 0.35;
        if (anim.coreLight) anim.coreLight.intensity = 5.8 + Math.sin(now * 0.008) * warpPower * 5.0;
      }
    };
  }

  if (space.type === 'asteroid_home') {
    return buildAsteroidHome({ scene, roomGroup, graph, tex, buildPoliceBox, lockAlpha, sealRoomBackdrop, onAction, onSound });
  }

  if (space.type === 'web_tools') {
    sealRoomBackdrop(scene, roomGroup, 0x0d0718, 0.02);
    return buildWebToolsRoom({ scene, roomGroup, graph, tex, buildPoliceBox, onAction, onSound, onMountTableMap });
  }

  if (space.type === 'glb_world') {
    sealRoomBackdrop(scene, roomGroup, 0x0b101b, 0.008);
    roomGroup.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.35));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.15); sun.position.set(10, 18, 10); roomGroup.add(sun);
    const wf = new THREE.Mesh(new THREE.CircleGeometry(30, 32), lockAlpha(new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.18, depthWrite: false })));
    wf.rotation.x = -Math.PI / 2; wf.position.y = -0.02; roomGroup.add(wf); floorMeshes.push(wf);
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(0, 0, 4.8); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 1.6), bounds: { minR: 0, maxR: 28 }, update: () => {} };
  }

  if (space.type === 'park') {
    sealRoomBackdrop(scene, roomGroup, 0x050a18, 0.022);
    roomGroup.add(new THREE.HemisphereLight(0x93c5fd, 0x0b1f14, 0.85));
    const moonLight = new THREE.DirectionalLight(0xdbeafe, 1.1); moonLight.position.set(12, 18, -14); roomGroup.add(moonLight);
    const meadow = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.2, 36), new THREE.MeshStandardMaterial({ color: 0x0f2618, roughness: 0.95 })); meadow.position.y = -0.1; roomGroup.add(meadow); floorMeshes.push(meadow);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 18), new THREE.MeshBasicMaterial({ color: 0xfef9c3 })); moon.position.set(16, 22, -26); roomGroup.add(moon);
    const sPos = new Float32Array(400 * 3); for (let i = 0; i < 400; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.46; sPos[i * 3] = Math.cos(th) * Math.sin(ph) * 42; sPos[i * 3 + 1] = Math.cos(ph) * 42 + 4; sPos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * 42; }
    const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); roomGroup.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16 })));
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 1.8, 7), new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.9 }), 40);
    const coneInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.45, 5.4, 8), new THREE.MeshStandardMaterial({ color: 0x113622, roughness: 0.88 }), 40);
    const d = new THREE.Object3D(); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2 + (i % 3) * 0.08, rad = 9.5 + (i % 5) * 2.4, sc = 0.8 + (i % 4) * 0.25; d.position.set(Math.sin(a) * rad, 0.9 * sc, Math.cos(a) * rad); d.scale.set(sc, sc, sc); d.updateMatrix(); trunkInst.setMatrixAt(i, d.matrix); d.position.set(Math.sin(a) * rad, 3.8 * sc, Math.cos(a) * rad); d.updateMatrix(); coneInst.setMatrixAt(i, d.matrix); }
    roomGroup.add(trunkInst, coneInst);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.65), new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.8 })); bench.position.set(0, 0.25, -4.5); roomGroup.add(bench);
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') }); pBox.group.position.set(0, 0, 4.8); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 1.5), bounds: { minR: 0, maxR: 15 }, update: () => {} };
  }

  if (space.type === 'space') {
    sealRoomBackdrop(scene, roomGroup, 0x02030a, 0.01);
    roomGroup.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.95));
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 0.18, 28), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.45, metalness: 0.6 })); deck.position.y = -0.09; roomGroup.add(deck); floorMeshes.push(deck);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(9.35, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); rail.rotation.x = Math.PI / 2; rail.position.y = 1.02; roomGroup.add(rail);
    const planet = new THREE.Group(); planet.position.set(0, 5, -24);
    planet.add(new THREE.Mesh(new THREE.SphereGeometry(7.2, 24, 24), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1e3a8a, emissiveIntensity: 0.45 })));
    const pRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 13.5, 40), lockAlpha(new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }))); pRing.rotation.set(1.25, 0.2, 0.25); planet.add(pRing);
    roomGroup.add(planet); anim.planet = planet;
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') }); pBox.group.position.set(0, 0, 6.2); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 2.2), bounds: { minR: 0, maxR: 8.8 }, update: (now, dt) => { if (anim.planet) anim.planet.rotation.y += dt * 0.04; } };
  }

  sealRoomBackdrop(scene, roomGroup, 0x0c0f16, 0.03);
  roomGroup.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 1.0));
  const l1 = new THREE.PointLight(0xfbbf24, 3.8, 18); l1.position.set(0, 3.6, 0); roomGroup.add(l1);
  const R = 7.4, H = 4.8;
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 0.14, 8), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.55, metalness: 0.4 })); fl.position.y = -0.07; roomGroup.add(fl); floorMeshes.push(fl);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H + 1.0, 8, 1, true), new THREE.MeshStandardMaterial({ map: tex.darkMetal, side: THREE.BackSide, roughness: 0.65 })); wall.position.y = H / 2; roomGroup.add(wall);
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x11151f })); ceil.position.y = H; roomGroup.add(ceil);
  const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound }); cb.group.position.set(0, 0, -4.6); roomGroup.add(cb.group); chalkboards.push(cb.boardApi); cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });
  const titleSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.55), new THREE.MeshBasicMaterial({ map: makePanelTex(space.name.toUpperCase(), 'PERSISTENT PROJECT SANCTUARY', space.color || '#38bdf8', '#090d16') })); titleSign.position.set(0, 3.25, -4.55); roomGroup.add(titleSign);
  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') }); pBox.group.position.set(0, 0, 5.4); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
  return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 1.4), bounds: { minR: 0, maxR: 6.6 }, update: () => {} };
}