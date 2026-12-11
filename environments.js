import * as THREE from 'three';
import { createChalkboardSystem } from './chalkboard.js';
import { makePanelTex } from './textures.js';

export const MOODS = {
  capaldi:  { name: 'Capaldi Amber', fog: 0x0b0806, hemiTop: 0xffe4b5, hemiBot: 0x1a120b, core: 0xf59e0b, accent: 0x38bdf8, rotor: 0xfbbf24, wallTint: 0xffffff },
  midnight: { name: 'Deep Space',    fog: 0x050914, hemiTop: 0x93c5fd, hemiBot: 0x0b1120, core: 0x38bdf8, accent: 0xf59e0b, rotor: 0x22d3ee, wallTint: 0xdbeafe },
  golden:   { name: 'Sunset Study',  fog: 0x140a05, hemiTop: 0xfde68a, hemiBot: 0x291206, core: 0xf97316, accent: 0xfbbf24, rotor: 0xfb923c, wallTint: 0xffedd5 },
  focus:    { name: 'Clean Lab',     fog: 0x081016, hemiTop: 0xd1fae5, hemiBot: 0x0f172a, core: 0x34d399, accent: 0x38bdf8, rotor: 0x10b981, wallTint: 0xecfdf5 }
};

function buildPoliceBox({ labelTop, labelSub, onEnter }) {
  const g = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: 0x123266, roughness: 0.42, metalness: 0.18 });
  const darkBlue = new THREE.MeshStandardMaterial({ color: 0x0a1e40, roughness: 0.48 });
  const whiteGlow = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a34a, roughness: 0.25, metalness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.75, 1.45), blue); body.position.y = 1.42; g.add(body);
  [[-0.78, -0.73], [0.78, -0.73], [-0.78, 0.73], [0.78, 0.73]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.16), darkBlue); p.position.set(x, 1.45, z); g.add(p);
  });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 1.66), darkBlue); roof.position.y = 2.9; g.add(roof);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.36, 4), blue); cap.rotation.y = Math.PI / 4; cap.position.y = 3.16; g.add(cap);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), whiteGlow); lamp.position.y = 3.45; g.add(lamp);
  [-0.36, 0.36].forEach(x => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), whiteGlow); w.position.set(x, 2.15, 0.735); g.add(w); });
  [-0.1, 0.1].forEach(x => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), brass); h.position.set(x, 1.25, 0.76); g.add(h); });
  const header = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.24), new THREE.MeshBasicMaterial({ map: makePanelTex('POLICE PUBLIC CALL BOX', '', '#ffffff', '#050814') }));
  header.position.set(0, 2.7, 0.75); g.add(header);
  const destPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.56), new THREE.MeshBasicMaterial({ map: makePanelTex(labelTop, labelSub, '#38bdf8', '#091426') }));
  destPlate.position.set(0, 1.38, 0.75); g.add(destPlate);
  const doorHit = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.5, 0.14), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0 }));
  doorHit.position.set(0, 1.35, 0.74); doorHit.userData = { isButton: true, onActivate: onEnter }; g.add(doorHit);
  return { group: g, doorHit };
}

function buildScanCalibratorPanel(onAction, interactables, pokeables) {
  const grp = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.02, 0.06), new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.38, metalness: 0.75 }));
  grp.add(frame);
  const title = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.18), new THREE.MeshBasicMaterial({ map: makePanelTex('SCAN ALIGNMENT CALIBRATOR', 'SAVES LIVE', '#fbbf24', '#0b0806') }));
  title.position.set(0, 0.39, 0.036); grp.add(title);
  const rows = [
    [ ['LEFT -X', '#38bdf8', { dx: -0.25 }], ['RIGHT +X', '#38bdf8', { dx: 0.25 }], ['FLOOR -Y', '#34d399', { dy: -0.08 }], ['FLOOR +Y', '#34d399', { dy: 0.08 }] ],
    [ ['BACK -Z', '#38bdf8', { dz: -0.25 }], ['FWD +Z', '#38bdf8', { dz: 0.25 }], ['TURN -15°', '#fbbf24', { drotY: -15 }], ['TURN +15°', '#fbbf24', { drotY: 15 }] ],
    [ ['SCALE -5%', '#c084fc', { dscale: -0.05 }], ['SCALE +5%', '#c084fc', { dscale: 0.05 }], ['FLIP 180°', '#fb7185', { flip: true }], ['RESET', '#94a3b8', { reset: true }] ]
  ];
  rows.forEach((row, r) => {
    row.forEach(([lbl, hex, delta], c) => {
      const x = -0.54 + c * 0.36, y = 0.14 - r * 0.24;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.045), new THREE.MeshStandardMaterial({ map: makePanelTex(lbl, '', hex, '#120d0a'), emissive: hex, emissiveIntensity: 0.22 }));
      pad.position.set(x, y, 0.045);
      pad.userData = { isButton: true, onActivate: () => onAction('nudge_scan', delta) };
      grp.add(pad); interactables.push(pad); pokeables.push(pad);
    });
  });
  return grp;
}

function buildLoftWingPlaceholder({ woodMat, brassMat, floorMeshes }) {
  const g = new THREE.Group();
  // Warm Hardwood Loft Living Room Extension (z = 8.65 to z = 16.5)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.12, 8.2), new THREE.MeshStandardMaterial({ map: woodMat.map, color: 0xa67c52, roughness: 0.55, metalness: 0.08 }));
  floor.position.set(0, -0.06, 12.6); g.add(floor); floorMeshes.push(floor);
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x3b221a, roughness: 0.88 });
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 8.2), brickMat); sideL.position.set(-4.4, 2.2, 12.6); g.add(sideL);
  const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 8.2), brickMat); sideR.position.set(4.4, 2.2, 12.6); g.add(sideR);
  const backW = new THREE.Mesh(new THREE.BoxGeometry(8.9, 4.4, 0.22), brickMat); backW.position.set(0, 2.2, 16.65); g.add(backW);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.2, 8.2), new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.85 })); ceil.position.set(0, 4.45, 12.6); g.add(ceil);
  // Exposed Timber Ceiling Beams & Warm Edison Pendants
  [10.2, 12.4, 14.6].forEach(z => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 0.24), woodMat); beam.position.set(0, 4.25, z); g.add(beam);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6), brassMat); cord.position.set(0, 3.75, z); g.add(cord);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffe4a1 })); bulb.position.set(0, 3.28, z); g.add(bulb);
  });
  const loftLight = new THREE.PointLight(0xffb86b, 4.2, 14); loftLight.position.set(0, 3.1, 12.4); g.add(loftLight);
  // Cozy Living Room Rug + Cognac Sectional Sofa + Coffee Table
  const rug = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.025, 3.6), new THREE.MeshStandardMaterial({ color: 0x3b2824, roughness: 0.95 })); rug.position.set(0, 0.015, 12.6); g.add(rug);
  const leather = new THREE.MeshStandardMaterial({ color: 0x6b351e, roughness: 0.55 });
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.44, 1.02), leather); sofaBase.position.set(0, 0.23, 14.3); g.add(sofaBase);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.86, 0.24), leather); sofaBack.position.set(0, 0.62, 14.72); g.add(sofaBack);
  const chaise = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.44, 2.0), leather); chaise.position.set(-1.12, 0.23, 13.6); g.add(chaise);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.85), woodMat); tableTop.position.set(0.35, 0.42, 12.35); g.add(tableTop);
  const tableLegs = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.38, 0.68), new THREE.MeshStandardMaterial({ color: 0x171412, metalness: 0.8, roughness: 0.35 })); tableLegs.position.set(0.35, 0.2, 12.35); g.add(tableLegs);
  // Industrial Back Loft Window Glow + Upload Plaque
  [-2.1, 2.1].forEach(x => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.2), new THREE.MeshBasicMaterial({ color: 0x16243d }));
    pane.position.set(x, 2.35, 16.52); pane.rotation.y = Math.PI; g.add(pane);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.72), new THREE.MeshBasicMaterial({ map: makePanelTex('YOUR LOFT SANCTUARY', 'Upload scans/loft.spz or .glb to fuse real loft', '#fbbf24', '#120d0a') }));
  plaque.position.set(0, 2.45, 16.51); plaque.rotation.y = Math.PI; g.add(plaque);
  return g;
}

export function buildSpaceEnvironment({ scene, roomGroup, space, graph, tex, onAction, onSound, onLog }) {
  const interactables = [], pokeables = [], floorMeshes = [], chalkboards = [];
  const state = graph.getState();
  const mood = MOODS[state.settings.mood] || MOODS.capaldi;
  const anim = { rotor: null, pistons: [], rings: [], motes: null, fruitOrbs: [], coreLight: null, planet: null };

  if (space.type === 'tardis') {
    const isWrap = state.loft?.mode === 'wrap';
    scene.background.setHex(mood.fog);
    scene.fog = new THREE.FogExp2(mood.fog, isWrap ? 0.012 : 0.022);
    const R = 9.0, H = 7.8, SIDES = 12;
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a046, roughness: 0.24, metalness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.6 });

    roomGroup.add(new THREE.HemisphereLight(mood.hemiTop, mood.hemiBot, isWrap ? 1.15 : 0.92));
    const coreLight = new THREE.PointLight(mood.core, 5.5, 24, 1.3);
    coreLight.position.set(0, 3.3, 0); roomGroup.add(coreLight); anim.coreLight = coreLight;

    const scanAnchor = new THREE.Group();
    roomGroup.add(scanAnchor);
    let placeholderGroup = null;
    let hasLoadedScan = false;

    if (!isWrap) {
      const studyLight = new THREE.PointLight(0xffb454, 2.8, 12); studyLight.position.set(-4.8, 2.6, -2.5); roomGroup.add(studyLight);
      const boardLight = new THREE.PointLight(0xfff1c1, 2.6, 9); boardLight.position.set(3.4, 2.8, -1.9); roomGroup.add(boardLight);
      const pitFloor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.2, SIDES), new THREE.MeshBasicMaterial({ color: 0x050304 })); pitFloor.position.y = -1.7; roomGroup.add(pitFloor);
      [2.1, 3.6, 5.2].forEach((rad, i) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color: i === 1 ? mood.accent : mood.core }));
        ring.rotation.x = Math.PI / 2; ring.position.y = -0.8 - i * 0.22; roomGroup.add(ring);
      });
      const mainFloor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.12, SIDES), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.45, metalness: 0.6 }));
      mainFloor.position.y = -0.06; roomGroup.add(mainFloor); floorMeshes.push(mainFloor);

      // Upper Mezzanine Balcony + Rail
      const mezzShape = new THREE.Shape(); mezzShape.absarc(0, 0, R - 0.05, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0, 0, 5.9, 0, Math.PI * 2, true); mezzShape.holes.push(hole);
      const mezzGeo = new THREE.ExtrudeGeometry(mezzShape, { depth: 0.18, bevelEnabled: false, curveSegments: 32 }); mezzGeo.rotateX(Math.PI / 2);
      const mezz = new THREE.Mesh(mezzGeo, new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x3b332c, roughness: 0.45, metalness: 0.65 })); mezz.position.y = 3.95; roomGroup.add(mezz);
      const rail = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.045, 10, 64), brassMat); rail.rotation.x = Math.PI / 2; rail.position.y = 4.92; roomGroup.add(rail);
      const underGlow = new THREE.Mesh(new THREE.TorusGeometry(6.02, 0.035, 8, 64), new THREE.MeshBasicMaterial({ color: mood.core })); underGlow.rotation.x = Math.PI / 2; underGlow.position.y = 3.74; roomGroup.add(underGlow);
      const balInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), brassMat, 48);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; dummy.position.set(Math.sin(a) * 6.0, 4.42, Math.cos(a) * 6.0); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); balInst.setMatrixAt(i, dummy.matrix); }
      roomGroup.add(balInst);

      // Outer Walls — OPEN Lower Wall i===0 into the Grand Seamless Loft Archway!
      const wallW = 2 * R * Math.sin(Math.PI / SIDES) + 0.08;
      const wallMat = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: mood.wallTint, roughness: 0.52, metalness: 0.48 });
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x6b4c2d, roughness: 0.34, metalness: 0.8 });
      const roundelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.07, 18); roundelGeo.rotateX(Math.PI / 2);
      const roundelMat = new THREE.MeshStandardMaterial({ map: tex.roundelGlow, emissive: mood.core, emissiveIntensity: 0.55, roughness: 0.3 });
      const roundels = new THREE.InstancedMesh(roundelGeo, roundelMat, SIDES * 6);
      let rIdx = 0;
      for (let i = 0; i < SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2, dist = R * Math.cos(Math.PI / SIDES);
        if (i === 0) {
          // Upper Mezzanine Header Wall above the open Loft Archway
          const topW = new THREE.Mesh(new THREE.BoxGeometry(wallW, H - 3.9, 0.22), wallMat);
          topW.position.set(0, 3.9 + (H - 3.9) / 2, dist); roomGroup.add(topW);
          // Copper & Walnut Loft Archway Frame + Threshold Strip
          const archLint = new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.2, 0.28, 0.52), brassMat); archLint.position.set(0, 3.82, dist - 0.05); roomGroup.add(archLint);
          const archGlow = new THREE.Mesh(new THREE.BoxGeometry(wallW - 0.4, 0.06, 0.1), new THREE.MeshBasicMaterial({ color: 0xfde68a })); archGlow.position.set(0, 3.66, dist - 0.05); roomGroup.add(archGlow);
          const thresh = new THREE.Mesh(new THREE.BoxGeometry(wallW - 0.1, 0.04, 0.42), brassMat); thresh.position.set(0, 0.015, dist); roomGroup.add(thresh);
          const archSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.42), new THREE.MeshBasicMaterial({ map: makePanelTex('LOFT LIVING WING', 'WALK STRAIGHT THROUGH', '#fbbf24', '#120c08') }));
          archSign.position.set(0, 4.18, dist - 0.14); archSign.rotation.y = Math.PI; roomGroup.add(archSign);
        } else {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(wallW, H, 0.2), wallMat);
          wall.position.set(Math.sin(a) * dist, H / 2, Math.cos(a) * dist); wall.rotation.y = a; roomGroup.add(wall);
        }
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, H, 0.36), ribMat);
        rib.position.set(Math.sin(a + Math.PI / SIDES) * (dist - 0.1), H / 2, Math.cos(a + Math.PI / SIDES) * (dist - 0.1));
        rib.rotation.y = a + Math.PI / SIDES; roomGroup.add(rib);
        for (let row = 0; row < 2; row++) {
          for (let col = -1; col <= 1; col++) {
            if ((i === 6 && row === 1) || (i === 0 && row === 1)) dummy.position.set(0, -50, 0);
            else {
              const off = dist - 0.14;
              dummy.position.set(Math.sin(a) * off + Math.cos(a) * (col * 1.28), row === 0 ? 5.65 : 2.35, Math.cos(a) * off - Math.sin(a) * (col * 1.28));
            }
            dummy.rotation.set(0, a, 0); dummy.updateMatrix(); roundels.setMatrixAt(rIdx++, dummy.matrix);
          }
        }
      }
      roomGroup.add(roundels);
      const ceil = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.2, SIDES), new THREE.MeshStandardMaterial({ color: 0x110d0a, roughness: 0.9 })); ceil.position.y = H + 0.1; roomGroup.add(ceil);

      // Bookshelves & Cozy Armchair Nook
      const bookSlots = [], bookColors = [0x7f1d1d, 0x1e3a5f, 0x14532d, 0x92400e, 0x581c87, 0xb45309, 0x334155, 0x831843, 0xd97706];
      [{ wallIdx: 7, yBase: 0.05 }, { wallIdx: 8, yBase: 0.05 }, { wallIdx: 9, yBase: 0.05 }, { wallIdx: 2, yBase: 3.96 }, { wallIdx: 4, yBase: 3.96 }, { wallIdx: 8, yBase: 3.96 }, { wallIdx: 10, yBase: 3.96 }].forEach(bay => {
        const a = (bay.wallIdx / SIDES) * Math.PI * 2, dist = R * Math.cos(Math.PI / SIDES) - 0.38;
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
      const booksInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.065, 0.32, 0.22), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }), bookSlots.length);
      const colTmp = new THREE.Color();
      bookSlots.forEach((bk, i) => { dummy.position.copy(bk.pos); dummy.rotation.set(0, bk.rotY, 0); dummy.scale.set(1.4, bk.scaleY, 1); dummy.updateMatrix(); booksInst.setMatrixAt(i, dummy.matrix); booksInst.setColorAt(i, colTmp.setHex(bk.color)); });
      roomGroup.add(booksInst);

      const nook = new THREE.Group(); nook.position.set(-4.8, 0, -2.5); nook.rotation.y = 0.72;
      const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0x4c1d24, roughness: 0.92 })); rug.position.y = 0.01; nook.add(rug);
      const leather = new THREE.MeshStandardMaterial({ color: 0x5c2b1c, roughness: 0.5 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.88), leather); seat.position.set(0, 0.24, 0); nook.add(seat);
      const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 0.22), leather); chairBack.position.set(0, 0.68, -0.36); nook.add(chairBack);
      [-0.44, 0.44].forEach(x => { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.88), leather); arm.position.set(x, 0.38, 0); nook.add(arm); });
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.64, 14), woodMat); tbl.position.set(0.92, 0.32, -0.1); nook.add(tbl);
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.36, 10), brassMat); lampBase.position.set(0.92, 0.82, -0.1); nook.add(lampBase);
      const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x166534, emissiveIntensity: 0.7, side: THREE.DoubleSide })); lampShade.position.set(0.92, 1.04, -0.1); nook.add(lampShade);
      roomGroup.add(nook);

      // Built-in Cozy Loft Living Room Placeholder behind the open Archway (auto-hides once real Loft scan loads!)
      placeholderGroup = buildLoftWingPlaceholder({ woodMat, brassMat, floorMeshes });
      roomGroup.add(placeholderGroup);
    } else {
      // FULL LOFT WRAP MODE: Invisible walk plane + subtle copper dais so Console sits right inside your scanned Loft!
      const wrapFloor = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 0.05, 32), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0 }));
      wrapFloor.position.y = -0.025; roomGroup.add(wrapFloor); floorMeshes.push(wrapFloor);
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 0.06, 24), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.4, metalness: 0.7 }));
      dais.position.y = 0.02; roomGroup.add(dais);
      placeholderGroup = new THREE.GridHelper(18, 36, 0xfbbf24, 0x33281d);
      roomGroup.add(placeholderGroup);
    }

    const daisTrim = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.045, 10, 48), new THREE.MeshBasicMaterial({ color: mood.core }));
    daisTrim.rotation.x = Math.PI / 2; daisTrim.position.y = 0.05; roomGroup.add(daisTrim);

    // Persistent Capaldi Chalkboard
    const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound, onLog });
    cb.group.position.set(3.95, 0, -2.35); cb.group.rotation.y = -0.85; roomGroup.add(cb.group);
    chalkboards.push(cb.boardApi); cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });

    // Glowing Destination Tree (Left-Front of Console)
    const treeGrp = new THREE.Group(); treeGrp.position.set(-3.45, 0, 1.85); treeGrp.rotation.y = 0.7;
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.36, 12), brassMat); planter.position.y = 0.18; treeGrp.add(planter);
    const treeTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 1.55, 10), woodMat); treeTrunk.position.y = 1.05; treeGrp.add(treeTrunk);
    const destList = graph.getSpaces().filter(s => s.id !== 'console_room');
    const branchMat = new THREE.MeshStandardMaterial({ color: 0x8a6032, roughness: 0.55, metalness: 0.35 });
    destList.forEach((ds, idx) => {
      const a = (idx / Math.max(1, destList.length)) * Math.PI * 2 + 0.35, rad = 0.68 + (idx % 2) * 0.2, by = 1.75 + (idx % 3) * 0.22;
      const fx = Math.sin(a) * rad, fz = Math.cos(a) * rad;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.045, Math.hypot(rad, by - 1.55), 6), branchMat);
      br.position.set(fx * 0.5, 1.55 + (by - 1.55) * 0.5, fz * 0.5); br.lookAt(fx, by, fz); br.rotateX(Math.PI / 2); treeGrp.add(br);
      const isSel = ds.id === state.selectedDestId;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(isSel ? 0.155 : 0.115, 18, 18), new THREE.MeshStandardMaterial({ color: ds.color, emissive: ds.color, emissiveIntensity: isSel ? 1.1 : 0.45, roughness: 0.2, metalness: 0.3 }));
      orb.position.set(fx, by, fz); orb.userData = { isButton: true, baseY: by, phase: idx * 1.4, onActivate: () => onAction('select_dest', ds.id) };
      treeGrp.add(orb); interactables.push(orb); pokeables.push(orb); anim.fruitOrbs.push(orb);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.22), new THREE.MeshBasicMaterial({ map: makePanelTex(ds.name.slice(0, 16), isSel ? 'LOCKED' : 'SELECT', ds.color, '#0a0806'), side: THREE.DoubleSide }));
      tag.position.set(fx, by + 0.25, fz); tag.rotation.y = a; treeGrp.add(tag);
    });
    roomGroup.add(treeGrp);

    // Toggleable In-VR Scan Calibrator (near Loft Archway)
    const calPanel = buildScanCalibratorPanel(onAction, interactables, pokeables);
    calPanel.position.set(2.55, 1.55, 6.4); calPanel.rotation.y = Math.PI - 0.35; calPanel.visible = false;
    roomGroup.add(calPanel);

    // Police Box Doors across Console
    const targetDest = graph.getSpace(state.selectedDestId);
    const pBox = buildPoliceBox({ labelTop: 'STEP OUTSIDE', labelSub: targetDest.name, onEnter: () => onAction('enter_dest') });
    pBox.group.position.set(0, 0, isWrap ? -4.8 : -7.75); roomGroup.add(pBox.group);
    interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

    // TRUE 6-PANEL FLUSH HEXAGONAL CAPALDI CONSOLE
    const consoleRoot = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.16, 0.88, 6), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x2a2420, roughness: 0.38, metalness: 0.72 }));
    ped.position.y = 0.44; ped.rotation.y = Math.PI / 6; consoleRoot.add(ped);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.042, 10, 6), brassMat); rimRing.rotation.x = Math.PI / 2; rimRing.rotation.z = Math.PI / 6; rimRing.position.y = 0.94; consoleRoot.add(rimRing);
    const pShape = new THREE.Shape(); pShape.moveTo(-0.37, -0.30); pShape.lineTo(0.37, -0.30); pShape.lineTo(0.72, 0.33); pShape.lineTo(-0.72, 0.33); pShape.closePath();
    const panelGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }); panelGeo.rotateX(Math.PI / 2);
    const panelMat = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x352b23, roughness: 0.38, metalness: 0.72 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.32, metalness: 0.82 });

    function buildConsolePanel(panelIdx, setupFn) {
      const pRoot = new THREE.Group(); pRoot.rotation.y = panelIdx * (Math.PI / 3);
      const desk = new THREE.Group(); desk.position.set(0, 1.07, 0.96); desk.rotation.x = 0.36;
      desk.add(new THREE.Mesh(panelGeo, panelMat));
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.075, 0.72), brassMat); rib.position.set(0.55, 0.015, 0.015); rib.rotation.y = -0.49; desk.add(rib);
      const addKey = (x, z, w, d, title, sub, accentHex, fn) => {
        const kGrp = new THREE.Group(); kGrp.position.set(x, 0.008, z);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.044, d), bezelMat); bezel.position.y = 0.022; bezel.userData = { isButton: true, onActivate: fn }; kGrp.add(bezel);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.028, d - 0.028), new THREE.MeshStandardMaterial({ map: makePanelTex(title, sub, accentHex, '#100c09'), emissive: accentHex, emissiveIntensity: 0.28, roughness: 0.25 }));
        face.rotation.x = -Math.PI / 2; face.position.y = 0.046; kGrp.add(face);
        desk.add(kGrp); interactables.push(bezel); pokeables.push(bezel);
      };
      setupFn(desk, addKey); pRoot.add(desk); consoleRoot.add(pRoot);
    }
    buildConsolePanel(0, (desk, addKey) => {
      addKey(-0.24, -0.09, 0.38, 0.16, '< PREV', 'DEST', '#38bdf8', () => onAction('prev_dest'));
      addKey(0.24, -0.09, 0.38, 0.16, 'NEXT >', 'DEST', '#38bdf8', () => onAction('next_dest'));
      addKey(0, 0.13, 0.68, 0.19, 'ENGAGE FLIGHT', targetDest.name.slice(0, 16), '#fbbf24', () => onAction('engage_flight'));
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.2), bezelMat); slot.position.set(-0.46, 0.01, 0.12); desk.add(slot);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), brassMat); stalk.position.set(-0.46, 0.08, 0.12); stalk.rotation.x = -0.3; desk.add(stalk);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5, roughness: 0.2 })); knob.position.set(-0.46, 0.16, 0.09); desk.add(knob);
    });
    buildConsolePanel(1, (desk, addKey) => {
      addKey(0, -0.08, 0.58, 0.17, 'STEP OUTSIDE', 'WARP NOW', '#fb7185', () => onAction('enter_dest'));
      addKey(0, 0.13, 0.64, 0.18, '+ FORGE SCAN', 'NEW ROOM', '#c084fc', () => onAction('forge_scan_room'));
    });
    buildConsolePanel(2, (desk, addKey) => {
      addKey(0, -0.08, 0.58, 0.17, 'MOOD LIGHT', mood.name, '#f59e0b', () => onAction('cycle_mood'));
      addKey(0, 0.13, 0.64, 0.18, 'AMBIENT HUM', state.settings.ambientAudio ? 'ON' : 'OFF', '#a78bfa', () => onAction('toggle_audio'));
    });
    buildConsolePanel(3, (desk, addKey) => {
      addKey(0, -0.08, 0.58, 0.17, 'LOFT MODE', isWrap ? 'FULL WRAP' : 'ARCH WING', '#fbbf24', () => onAction('toggle_loft_mode'));
      addKey(0, 0.13, 0.64, 0.18, 'ALIGN LOFT', 'CALIBRATOR', '#38bdf8', () => { calPanel.visible = !calPanel.visible; onSound?.(540, 0.07); });
    });
    buildConsolePanel(4, (desk, addKey) => {
      addKey(0, -0.08, 0.58, 0.17, 'SEATED BOOST', state.settings.seatedBoost > 0.1 ? 'ON' : 'OFF', '#34d399', () => onAction('toggle_seated'));
      addKey(0, 0.13, 0.64, 0.18, 'TURN MODE', state.settings.smoothTurn ? 'SMOOTH' : 'SNAP 30', '#38bdf8', () => onAction('toggle_turn'));
    });
    buildConsolePanel(5, (desk, addKey) => {
      addKey(0, -0.08, 0.58, 0.17, 'BACKUP DATA', 'EXPORT JSON', '#fbbf24', () => onAction('backup_data'));
      addKey(0, 0.13, 0.64, 0.18, 'WRIST HUD', 'FPS & LOGS', '#38bdf8', () => onAction('toggle_hud'));
    });
    roomGroup.add(consoleRoot);

    // Time Rotor & Spinning Gallifreyan Rings
    const glassCol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, isWrap ? 3.2 : 5.2, 24), new THREE.MeshPhysicalMaterial({ color: mood.rotor, transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0.15 }));
    glassCol.position.y = isWrap ? 2.65 : 3.65; roomGroup.add(glassCol);
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), new THREE.MeshStandardMaterial({ color: mood.rotor, emissive: mood.rotor, emissiveIntensity: 1.6 }));
    coreCrystal.position.y = 2.4; roomGroup.add(coreCrystal); anim.rotor = coreCrystal;
    for (let p = 0; p < 3; p++) {
      const pa = (p / 3) * Math.PI * 2;
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 10), new THREE.MeshStandardMaterial({ color: mood.accent, emissive: mood.accent, emissiveIntensity: 0.9 }));
      piston.position.set(Math.sin(pa) * 0.22, 2.35, Math.cos(pa) * 0.22); roomGroup.add(piston); anim.pistons.push(piston);
    }
    if (!isWrap) {
      [2.1, 3.05, 4.0].forEach((rr, idx) => {
        const ringMesh = new THREE.Mesh(new THREE.PlaneGeometry(rr * 2, rr * 2), new THREE.MeshBasicMaterial({ map: tex.gallifreyRing, transparent: true, opacity: 0.82 - idx * 0.14, side: THREE.DoubleSide, depthWrite: false }));
        ringMesh.rotation.x = Math.PI / 2; ringMesh.position.y = 5.35 + idx * 0.58; roomGroup.add(ringMesh); anim.rings.push(ringMesh);
      });
    }
    const mPos = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) { const a = Math.random() * Math.PI * 2, rad = 1.8 + Math.random() * 6.5; mPos[i * 3] = Math.sin(a) * rad; mPos[i * 3 + 1] = 0.4 + Math.random() * 5.8; mPos[i * 3 + 2] = Math.cos(a) * rad; }
    const mGeo = new THREE.BufferGeometry(); mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    anim.motes = new THREE.Points(mGeo, new THREE.PointsMaterial({ color: 0xfde68a, size: 0.045, transparent: true, opacity: 0.65 }));
    roomGroup.add(anim.motes);

    return {
      interactables, pokeables, floorMeshes, chalkboards, scanAnchor,
      onScanLoaded: (loaded) => { hasLoadedScan = !!loaded; if (placeholderGroup) placeholderGroup.visible = !loaded; },
      spawn: new THREE.Vector3(0, 0, 3.8),
      canWalk: (x, z) => {
        const r = Math.hypot(x, z);
        if (r < 1.66) return false;
        if (isWrap) return r <= 20;
        if (r <= 8.2) return true;
        if (Math.abs(x) <= 2.2 && z >= 7.2 && z <= 9.8) return true;
        const wingW = hasLoadedScan ? 13 : 4.15, wingMaxZ = hasLoadedScan ? 26 : 16.1;
        return Math.abs(x) <= wingW && z >= 8.7 && z <= wingMaxZ;
      },
      update: (now, dt, warpPower) => {
        const spd = 1 + warpPower * 7.5;
        if (anim.rotor) { anim.rotor.rotation.y += dt * 0.9 * spd; anim.rotor.position.y = 2.4 + Math.sin(now * 0.0024 * spd) * (0.4 + warpPower * 0.35); }
        anim.pistons.forEach((p, idx) => { p.position.y = 2.35 + Math.sin(now * 0.0032 * spd + idx * 2.1) * (0.5 + warpPower * 0.4); });
        anim.rings.forEach((rg, idx) => { rg.rotation.z += dt * (idx % 2 === 0 ? 0.14 : -0.19) * spd; });
        anim.fruitOrbs.forEach(o => { o.position.y = o.userData.baseY + Math.sin(now * 0.0025 + o.userData.phase) * 0.035; });
        if (anim.motes) anim.motes.rotation.y += dt * 0.03 * spd;
        if (anim.coreLight) anim.coreLight.intensity = 5.5 + Math.sin(now * 0.008) * warpPower * 5.0;
      }
    };
  }

  // === DEDICATED SCANNED REAL-WORLD ROOM (e.g. THE ASYLUM PROJECT) ===
  if (space.type === 'scan_room') {
    scene.background.setHex(0x090a0f);
    scene.fog = new THREE.FogExp2(0x090a0f, 0.012);
    roomGroup.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 1.1));
    const workLight = new THREE.PointLight(0xffe4b5, 3.2, 22); workLight.position.set(0, 4.2, 0); roomGroup.add(workLight);

    const walkPlane = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.08, 32), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0 }));
    walkPlane.position.y = -0.04; roomGroup.add(walkPlane); floorMeshes.push(walkPlane);

    const scanAnchor = new THREE.Group(); roomGroup.add(scanAnchor);
    const placeholderGroup = new THREE.Group();
    const grid = new THREE.GridHelper(18, 36, 0xc084fc, 0x1f2433); placeholderGroup.add(grid);
    const bayFloor = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 0.1, 24), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x1a1e28, roughness: 0.75 }));
    bayFloor.position.y = -0.06; placeholderGroup.add(bayFloor);
    const hintFile = (space.autoCandidates && space.autoCandidates[0]) || 'scans/asylum.spz';
    const holoBanner = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), new THREE.MeshBasicMaterial({ map: makePanelTex(space.name.toUpperCase(), `Upload ${hintFile} or .glb via App Forge`, space.color || '#c084fc', '#0b0914') }));
    holoBanner.position.set(0, 2.35, -3.5); placeholderGroup.add(holoBanner);
    roomGroup.add(placeholderGroup);

    // Persistent Project Chalkboard + In-VR Scan Calibrator + Return Police Box
    const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound, onLog });
    cb.group.position.set(3.4, 0, 2.2); cb.group.rotation.y = -2.1; roomGroup.add(cb.group);
    chalkboards.push(cb.boardApi); cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });

    const calPanel = buildScanCalibratorPanel(onAction, interactables, pokeables);
    calPanel.position.set(-2.4, 1.45, 3.6); calPanel.rotation.y = 2.45; roomGroup.add(calPanel);

    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console + Loft', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(0, 0, 5.2); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group);
    interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

    return {
      interactables, pokeables, floorMeshes, chalkboards, scanAnchor,
      onScanLoaded: (loaded) => { placeholderGroup.visible = !loaded; },
      spawn: new THREE.Vector3(0, 0, 2.1),
      canWalk: (x, z) => Math.hypot(x, z) <= 23,
      update: () => {}
    };
  }

  if (space.type === 'park') {
    scene.background.setHex(0x050a18); scene.fog = new THREE.FogExp2(0x050a18, 0.022);
    roomGroup.add(new THREE.HemisphereLight(0x93c5fd, 0x0b1f14, 0.75));
    const moonLight = new THREE.DirectionalLight(0xdbeafe, 1.1); moonLight.position.set(12, 18, -14); roomGroup.add(moonLight);
    const meadow = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.2, 40), new THREE.MeshStandardMaterial({ color: 0x0f2618, roughness: 0.95 })); meadow.position.y = -0.1; roomGroup.add(meadow); floorMeshes.push(meadow);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfef9c3 })); moon.position.set(16, 22, -26); roomGroup.add(moon);
    const sPos = new Float32Array(500 * 3); for (let i = 0; i < 500; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.46; sPos[i * 3] = Math.cos(th) * Math.sin(ph) * 42; sPos[i * 3 + 1] = Math.cos(ph) * 42 + 4; sPos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * 42; }
    const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); roomGroup.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16 })));
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 1.8, 7), new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.9 }), 44);
    const coneInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.45, 5.4, 8), new THREE.MeshStandardMaterial({ color: 0x113622, roughness: 0.88 }), 44);
    const d = new THREE.Object3D();
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2 + (i % 3) * 0.08, rad = 9.5 + (i % 5) * 2.4, sc = 0.8 + (i % 4) * 0.25; d.position.set(Math.sin(a) * rad, 0.9 * sc, Math.cos(a) * rad); d.scale.set(sc, sc, sc); d.updateMatrix(); trunkInst.setMatrixAt(i, d.matrix); d.position.set(Math.sin(a) * rad, 3.8 * sc, Math.cos(a) * rad); d.updateMatrix(); coneInst.setMatrixAt(i, d.matrix); }
    roomGroup.add(trunkInst, coneInst);
    const fPos = new Float32Array(120 * 3); for (let i = 0; i < 120; i++) { fPos[i * 3] = (Math.random() - 0.5) * 18; fPos[i * 3 + 1] = 0.5 + Math.random() * 3.8; fPos[i * 3 + 2] = (Math.random() - 0.5) * 18; }
    const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); anim.motes = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xfef08a, size: 0.09 })); roomGroup.add(anim.motes);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.65), new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.8 })); bench.position.set(0, 0.25, -4.5); roomGroup.add(bench);
    const lanternLight = new THREE.PointLight(0xfbbf24, 3.5, 14); lanternLight.position.set(2.2, 2.5, -3.5); roomGroup.add(lanternLight);
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console + Loft', onEnter: () => onAction('return_tardis') }); pBox.group.position.set(0, 0, 4.8); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 1.5), canWalk: (x, z) => Math.hypot(x, z) <= 15, update: (now, dt) => { if (anim.motes) { anim.motes.rotation.y += dt * 0.06; anim.motes.position.y = Math.sin(now * 0.0014) * 0.25; } } };
  }

  if (space.type === 'space') {
    scene.background.setHex(0x02030a); scene.fog = new THREE.FogExp2(0x02030a, 0.01);
    roomGroup.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.9));
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 0.18, 32), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.42, metalness: 0.7 })); deck.position.y = -0.09; roomGroup.add(deck); floorMeshes.push(deck);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(9.35, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); rail.rotation.x = Math.PI / 2; rail.position.y = 1.02; roomGroup.add(rail);
    const planet = new THREE.Group(); planet.position.set(0, 5, -24);
    planet.add(new THREE.Mesh(new THREE.SphereGeometry(7.2, 32, 32), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1e3a8a, emissiveIntensity: 0.45, roughness: 0.6 })));
    const pRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 13.5, 48), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.48, side: THREE.DoubleSide })); pRing.rotation.set(1.25, 0.2, 0.25); planet.add(pRing);
    roomGroup.add(planet); anim.planet = planet;
    const sPos = new Float32Array(700 * 3); for (let i = 0; i < 700; i++) { const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI; sPos[i * 3] = Math.cos(a) * Math.cos(b) * 52; sPos[i * 3 + 1] = Math.sin(b) * 52; sPos[i * 3 + 2] = Math.sin(a) * Math.cos(b) * 52; }
    const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); roomGroup.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.18 })));
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console + Loft', onEnter: () => onAction('return_tardis') }); pBox.group.position.set(0, 0, 6.2); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 2.2), canWalk: (x, z) => Math.hypot(x, z) <= 8.8, update: (now, dt) => { if (anim.planet) anim.planet.rotation.y += dt * 0.04; } };
  }

  // Default Project Studio
  scene.background.setHex(0x0c0f16); scene.fog = new THREE.FogExp2(0x0c0f16, 0.03);
  roomGroup.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.95));
  const l1 = new THREE.PointLight(0xfbbf24, 3.8, 18); l1.position.set(0, 3.6, 0); roomGroup.add(l1);
  const R = 7.4, H = 4.8;
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.12, 8), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.55, metalness: 0.45 })); fl.position.y = -0.06; roomGroup.add(fl); floorMeshes.push(fl);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 8, 1, true), new THREE.MeshStandardMaterial({ map: tex.darkMetal, side: THREE.BackSide, roughness: 0.65 })); wall.position.y = H / 2; roomGroup.add(wall);
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.15, 8), new THREE.MeshStandardMaterial({ color: 0x11151f })); ceil.position.y = H; roomGroup.add(ceil);
  const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound, onLog }); cb.group.position.set(0, 0, -4.6); roomGroup.add(cb.group); chalkboards.push(cb.boardApi); cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });
  const titleSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.55), new THREE.MeshBasicMaterial({ map: makePanelTex(space.name.toUpperCase(), 'PERSISTENT PROJECT SANCTUARY', space.color || '#38bdf8', '#090d16') })); titleSign.position.set(0, 3.25, -4.55); roomGroup.add(titleSign);
  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console + Loft', onEnter: () => onAction('return_tardis') }); pBox.group.position.set(0, 0, 5.4); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
  return { interactables, pokeables, floorMeshes, chalkboards, spawn: new THREE.Vector3(0, 0, 1.4), canWalk: (x, z) => Math.hypot(x, z) <= 6.6, update: () => {} };
}