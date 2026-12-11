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
  const blue = new THREE.MeshStandardMaterial({ color: 0x123266, roughness: 0.45, metalness: 0.15 });
  const darkBlue = new THREE.MeshStandardMaterial({ color: 0x0a1e40, roughness: 0.5 });
  const whiteGlow = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a34a, roughness: 0.3, metalness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.75, 1.45), blue);
  body.position.y = 1.42;
  g.add(body);
  // Corner Pillars
  [[-0.78, -0.73], [0.78, -0.73], [-0.78, 0.73], [0.78, 0.73]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.16), darkBlue);
    p.position.set(x, 1.45, z);
    g.add(p);
  });
  // Stepped Roof & Lantern
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 1.66), darkBlue);
  roof.position.y = 2.9;
  g.add(roof);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.36, 4), blue);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 3.16;
  g.add(cap);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), whiteGlow);
  lamp.position.y = 3.45;
  g.add(lamp);

  // Glowing Window Panes on Front
  [-0.36, 0.36].forEach(x => {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), whiteGlow);
    win.position.set(x, 2.15, 0.735);
    g.add(win);
  });
  // Brass Handles
  [-0.1, 0.1].forEach(x => {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), brass);
    h.position.set(x, 1.25, 0.76);
    g.add(h);
  });
  // POLICE BOX Sign + Destination Readout
  const header = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48, 0.24),
    new THREE.MeshBasicMaterial({ map: makePanelTex('POLICE PUBLIC CALL BOX', '', '#ffffff', '#050814') })
  );
  header.position.set(0, 2.7, 0.75);
  g.add(header);

  const destPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 0.56),
    new THREE.MeshBasicMaterial({ map: makePanelTex(labelTop, labelSub, '#38bdf8', '#091426') })
  );
  destPlate.position.set(0, 1.38, 0.75);
  g.add(destPlate);

  // Interactive Door Hitbox
  const doorHit = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 2.5, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 })
  );
  doorHit.position.set(0, 1.35, 0.74);
  doorHit.userData = { isButton: true, onActivate: onEnter };
  g.add(doorHit);

  return { group: g, doorHit, destPlate };
}

export function buildSpaceEnvironment({ scene, roomGroup, space, graph, tex, onAction, onSound, onLog }) {
  const interactables = [], pokeables = [], floorMeshes = [], chalkboards = [];
  const state = graph.getState();
  const mood = MOODS[state.settings.mood] || MOODS.capaldi;
  const anim = { rotor: null, pistons: [], rings: [], motes: null, holoTree: null, coreLight: null, planet: null };

  if (space.type === 'tardis') {
    scene.background.setHex(mood.fog);
    scene.fog = new THREE.FogExp2(mood.fog, 0.026);
    const R = 9.0, H = 7.8, SIDES = 12;

    // Lights
    const hemi = new THREE.HemisphereLight(mood.hemiTop, mood.hemiBot, 0.95);
    roomGroup.add(hemi);
    const coreLight = new THREE.PointLight(mood.core, 5.5, 22, 1.3);
    coreLight.position.set(0, 3.3, 0);
    roomGroup.add(coreLight);
    anim.coreLight = coreLight;

    const studyLight = new THREE.PointLight(0xffb454, 2.8, 12);
    studyLight.position.set(-4.8, 2.6, -2.5);
    roomGroup.add(studyLight);
    const boardLight = new THREE.PointLight(0xfff1c1, 2.6, 9);
    boardLight.position.set(3.4, 2.8, -1.9);
    roomGroup.add(boardLight);

    // Sub-Deck Glowing Pit (visible under console edge)
    const pitFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, 0.2, SIDES),
      new THREE.MeshBasicMaterial({ color: 0x050304 })
    );
    pitFloor.position.y = -1.7;
    roomGroup.add(pitFloor);
    [2.1, 3.6, 5.2].forEach((rad, i) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.04, 8, 48),
        new THREE.MeshBasicMaterial({ color: i === 1 ? mood.accent : mood.core })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.8 - i * 0.22;
      roomGroup.add(ring);
    });

    // Main Circular Grated Copper/Steel Floor
    const mainFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, 0.12, SIDES),
      new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.62, metalness: 0.45 })
    );
    mainFloor.position.y = -0.06;
    roomGroup.add(mainFloor);
    floorMeshes.push(mainFloor);

    // Illuminated Console Ring Trim
    const daisTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.045, 10, 48),
      new THREE.MeshBasicMaterial({ color: mood.core })
    );
    daisTrim.rotation.x = Math.PI / 2;
    daisTrim.position.y = 0.02;
    roomGroup.add(daisTrim);

    // Upper Mezzanine Balcony Ring (y = 3.85)
    const mezzShape = new THREE.Shape();
    mezzShape.absarc(0, 0, R - 0.05, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 5.9, 0, Math.PI * 2, true);
    mezzShape.holes.push(hole);
    const mezzGeo = new THREE.ExtrudeGeometry(mezzShape, { depth: 0.18, bevelEnabled: false, curveSegments: 32 });
    mezzGeo.rotateX(Math.PI / 2);
    const mezz = new THREE.Mesh(mezzGeo, new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x3b332c, roughness: 0.55, metalness: 0.5 }));
    mezz.position.y = 3.95;
    roomGroup.add(mezz);

    // Upper Balcony Handrail & Instanced Balusters
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89643, roughness: 0.32, metalness: 0.82 });
    const rail = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.045, 10, 64), brassMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 4.92;
    roomGroup.add(rail);
    const underGlow = new THREE.Mesh(new THREE.TorusGeometry(6.02, 0.035, 8, 64), new THREE.MeshBasicMaterial({ color: mood.core }));
    underGlow.rotation.x = Math.PI / 2;
    underGlow.position.y = 3.74;
    roomGroup.add(underGlow);

    const balGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6);
    const balInst = new THREE.InstancedMesh(balGeo, brassMat, 48);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      dummy.position.set(Math.sin(a) * 6.0, 4.42, Math.cos(a) * 6.0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      balInst.setMatrixAt(i, dummy.matrix);
    }
    roomGroup.add(balInst);

    // Outer Walls + Ceiling Dome + Sweeping Structural Ribs + Glowing Roundels
    const wallW = 2 * R * Math.sin(Math.PI / SIDES) + 0.08;
    const wallMat = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: mood.wallTint, roughness: 0.6, metalness: 0.4 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x5c4228, roughness: 0.4, metalness: 0.72 });
    const roundelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.07, 18);
    roundelGeo.rotateX(Math.PI / 2);
    const roundelMat = new THREE.MeshStandardMaterial({ map: tex.roundelGlow, emissive: mood.core, emissiveIntensity: 0.55, roughness: 0.35 });
    const roundels = new THREE.InstancedMesh(roundelGeo, roundelMat, SIDES * 6);
    let rIdx = 0;

    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const dist = R * Math.cos(Math.PI / SIDES);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(wallW, H, 0.2), wallMat);
      wall.position.set(Math.sin(a) * dist, H / 2, Math.cos(a) * dist);
      wall.rotation.y = a;
      roomGroup.add(wall);

      // Vertical & Sweeping Arch Rib at each corner
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, H, 0.36), ribMat);
      rib.position.set(Math.sin(a + Math.PI / SIDES) * (dist - 0.1), H / 2, Math.cos(a + Math.PI / SIDES) * (dist - 0.1));
      rib.rotation.y = a + Math.PI / SIDES;
      roomGroup.add(rib);

      // Glowing Roundels (skip the Police Box door wall i===6)
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col <= 1; col++) {
          const lx = col * 1.28;
          const ly = row === 0 ? 5.65 : 2.35;
          if (i === 6 && row === 1) {
            dummy.position.set(0, -50, 0);
          } else {
            const off = dist - 0.14;
            dummy.position.set(Math.sin(a) * off + Math.cos(a) * lx, ly, Math.cos(a) * off - Math.sin(a) * lx);
          }
          dummy.rotation.set(0, a, 0);
          dummy.updateMatrix();
          roundels.setMatrixAt(rIdx++, dummy.matrix);
        }
      }
    }
    roomGroup.add(roundels);

    // Ceiling Cap
    const ceil = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.2, SIDES), new THREE.MeshStandardMaterial({ color: 0x110d0a, roughness: 0.9 }));
    ceil.position.y = H + 0.1;
    roomGroup.add(ceil);

    // Capaldi Bookshelves (Lower Study Bays + Upper Mezzanine) with 360 Instanced Books
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.7 });
    const bookGeo = new THREE.BoxGeometry(0.065, 0.32, 0.22);
    const bookMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    const bookSlots = [];
    const bookColors = [0x7f1d1d, 0x1e3a5f, 0x14532d, 0x92400e, 0x581c87, 0xb45309, 0x334155, 0x831843, 0xd97706];
    const shelfBays = [
      { wallIdx: 7, yBase: 0.05 }, { wallIdx: 8, yBase: 0.05 }, { wallIdx: 9, yBase: 0.05 },
      { wallIdx: 2, yBase: 3.96 }, { wallIdx: 4, yBase: 3.96 }, { wallIdx: 8, yBase: 3.96 }, { wallIdx: 10, yBase: 3.96 }
    ];
    shelfBays.forEach(bay => {
      const a = (bay.wallIdx / SIDES) * Math.PI * 2;
      const dist = R * Math.cos(Math.PI / SIDES) - 0.38;
      const caseGrp = new THREE.Group();
      caseGrp.position.set(Math.sin(a) * dist, bay.yBase, Math.cos(a) * dist);
      caseGrp.rotation.y = a + Math.PI;
      const backP = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 0.08), woodMat);
      backP.position.set(0, 1.55, -0.18);
      caseGrp.add(backP);
      for (let s = 0; s < 5; s++) {
        const sy = 0.28 + s * 0.56;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.36), woodMat);
        plank.position.set(0, sy, 0);
        caseGrp.add(plank);
        for (let b = 0; b < 11; b++) {
          const bx = -1.08 + b * 0.21 + (Math.sin(b * 3.1 + s) * 0.02);
          const worldPt = new THREE.Vector3(bx, sy + 0.19, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), a + Math.PI).add(caseGrp.position);
          bookSlots.push({ pos: worldPt, rotY: a + Math.PI, scaleY: 0.78 + ((b + s) % 4) * 0.11, color: bookColors[(b * 3 + s * 5 + bay.wallIdx) % bookColors.length] });
        }
      }
      roomGroup.add(caseGrp);
    });
    const booksInst = new THREE.InstancedMesh(bookGeo, bookMat, bookSlots.length);
    const colTmp = new THREE.Color();
    bookSlots.forEach((bk, i) => {
      dummy.position.copy(bk.pos);
      dummy.rotation.set(0, bk.rotY, 0);
      dummy.scale.set(1.4, bk.scaleY, 1);
      dummy.updateMatrix();
      booksInst.setMatrixAt(i, dummy.matrix);
      booksInst.setColorAt(i, colTmp.setHex(bk.color));
    });
    roomGroup.add(booksInst);

    // Cozy Capaldi Armchair & Warm Banker's Lamp Nook (left side)
    const nook = new THREE.Group();
    nook.position.set(-4.6, 0, -2.5);
    nook.rotation.y = 0.72;
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0x4c1d24, roughness: 0.95 }));
    rug.position.y = 0.01;
    nook.add(rug);
    const leather = new THREE.MeshStandardMaterial({ color: 0x5c2b1c, roughness: 0.6 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.88), leather);
    seat.position.set(0, 0.24, 0); nook.add(seat);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 0.22), leather);
    chairBack.position.set(0, 0.68, -0.36); nook.add(chairBack);
    [-0.44, 0.44].forEach(x => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.88), leather);
      arm.position.set(x, 0.38, 0); nook.add(arm);
    });
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.64, 14), woodMat);
    tbl.position.set(0.92, 0.32, -0.1); nook.add(tbl);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.36, 10), brassMat);
    lampBase.position.set(0.92, 0.82, -0.1); nook.add(lampBase);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x166534, emissiveIntensity: 0.7, side: THREE.DoubleSide }));
    lampShade.position.set(0.92, 1.04, -0.1); nook.add(lampShade);
    roomGroup.add(nook);

    // Usable Persistent Capaldi Chalkboard Station (right-front of console)
    const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound, onLog });
    cb.group.position.set(3.85, 0, -2.35);
    cb.group.rotation.y = -0.85;
    roomGroup.add(cb.group);
    chalkboards.push(cb.boardApi);
    cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });

    // Iconic Blue Police Box Doors across the Console
    const targetDest = graph.getSpace(state.selectedDestId);
    const pBox = buildPoliceBox({
      labelTop: 'STEP OUTSIDE',
      labelSub: targetDest.name,
      onEnter: () => onAction('enter_dest')
    });
    pBox.group.position.set(0, 0, -7.75);
    roomGroup.add(pBox.group);
    interactables.push(pBox.doorHit);
    pokeables.push(pBox.doorHit);

    // Central Hexagonal Capaldi Console + Time Rotor + Overhead Spinning Gallifreyan Rings
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 0.82, 6), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x2c2623, roughness: 0.45, metalness: 0.65 }));
    ped.position.y = 0.41;
    roomGroup.add(ped);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.18, 0.34, 6), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x3b3026, roughness: 0.4, metalness: 0.7 }));
    deck.position.y = 0.96;
    roomGroup.add(deck);
    const deckRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.045, 8, 6), brassMat);
    deckRing.rotation.x = Math.PI / 2; deckRing.rotation.z = Math.PI / 6; deckRing.position.y = 1.12;
    roomGroup.add(deckRing);

    // Central Time Rotor Column
    const glassCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 5.2, 24),
      new THREE.MeshPhysicalMaterial({ color: mood.rotor, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.1 })
    );
    glassCol.position.y = 3.65;
    roomGroup.add(glassCol);
    const coreCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 1),
      new THREE.MeshStandardMaterial({ color: mood.rotor, emissive: mood.rotor, emissiveIntensity: 1.6 })
    );
    coreCrystal.position.y = 2.6;
    roomGroup.add(coreCrystal);
    anim.rotor = coreCrystal;

    for (let p = 0; p < 3; p++) {
      const pa = (p / 3) * Math.PI * 2;
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 10), new THREE.MeshStandardMaterial({ color: mood.accent, emissive: mood.accent, emissiveIntensity: 0.9 }));
      piston.position.set(Math.sin(pa) * 0.22, 2.5, Math.cos(pa) * 0.22);
      roomGroup.add(piston);
      anim.pistons.push(piston);
    }

    // 3 Giant Spinning Overhead Gallifreyan Rings
    [2.1, 3.05, 4.0].forEach((rr, idx) => {
      const ringMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(rr * 2, rr * 2),
        new THREE.MeshBasicMaterial({ map: tex.gallifreyRing, transparent: true, opacity: 0.82 - idx * 0.14, side: THREE.DoubleSide, depthWrite: false })
      );
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 5.35 + idx * 0.58;
      roomGroup.add(ringMesh);
      anim.rings.push(ringMesh);
    });

    // Mini Holographic Destination Tree floating above Panel 0
    const holoTree = new THREE.Group();
    holoTree.position.set(0, 1.56, 0.95);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.34, 8), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7 }));
    trunk.position.y = 0.16;
    holoTree.add(trunk);
    const destList = graph.getSpaces().filter(s => s.id !== 'console_room');
    destList.forEach((ds, idx) => {
      const a = (idx / Math.max(1, destList.length)) * Math.PI * 2;
      const isSel = ds.id === state.selectedDestId;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(isSel ? 0.065 : 0.042, 12, 12),
        new THREE.MeshBasicMaterial({ color: ds.color })
      );
      orb.position.set(Math.sin(a) * 0.24, 0.34 + (idx % 2) * 0.1, Math.cos(a) * 0.24);
      orb.userData = { isButton: true, onActivate: () => onAction('select_dest', ds.id) };
      holoTree.add(orb);
      interactables.push(orb);
      pokeables.push(orb);
    });
    roomGroup.add(holoTree);
    anim.holoTree = holoTree;

    // Console Buttons around the 6 Sides (facing the user naturally)
    function addConsoleBtn(angle, radius, title, sub, accentHex, fn) {
      const grp = new THREE.Group();
      grp.position.set(Math.sin(angle) * radius, 1.15, Math.cos(angle) * radius);
      grp.rotation.set(-0.34, angle, 0);
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.06, 0.2),
        new THREE.MeshStandardMaterial({ map: makePanelTex(title, sub, accentHex, '#120d0a'), emissive: accentHex, emissiveIntensity: 0.25 })
      );
      pad.userData = { isButton: true, onActivate: fn };
      grp.add(pad);
      roomGroup.add(grp);
      interactables.push(pad);
      pokeables.push(pad);
    }
    addConsoleBtn(0.0, 1.05, 'ENGAGE FLIGHT', targetDest.name.slice(0, 16), '#fbbf24', () => onAction('engage_flight'));
    addConsoleBtn(-0.46, 1.06, '< PREV', 'DESTINATION', '#38bdf8', () => onAction('prev_dest'));
    addConsoleBtn(0.46, 1.06, 'NEXT >', 'DESTINATION', '#38bdf8', () => onAction('next_dest'));
    addConsoleBtn(1.15, 1.06, '+ FORGE ROOM', 'NEW PROJECT', '#34d399', () => onAction('forge_space'));
    addConsoleBtn(1.85, 1.06, 'MOOD LIGHT', mood.name, '#f59e0b', () => onAction('cycle_mood'));
    addConsoleBtn(2.55, 1.06, 'AMBIENT HUM', state.settings.ambientAudio ? 'ON' : 'OFF', '#a78bfa', () => onAction('toggle_audio'));
    addConsoleBtn(-1.15, 1.06, 'STEP OUTSIDE', 'WARP NOW', '#fb7185', () => onAction('enter_dest'));
    addConsoleBtn(-1.85, 1.06, 'SEATED BOOST', state.settings.seatedBoost > 0.1 ? 'ON' : 'OFF', '#34d399', () => onAction('toggle_seated'));
    addConsoleBtn(-2.55, 1.06, 'TURN MODE', state.settings.smoothTurn ? 'SMOOTH' : 'SNAP 30', '#38bdf8', () => onAction('toggle_turn'));

    // Floating Warm Artron Dust Motes
    const mPos = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = 1.8 + Math.random() * 6.5;
      mPos[i * 3] = Math.sin(a) * rad;
      mPos[i * 3 + 1] = 0.4 + Math.random() * 6.2;
      mPos[i * 3 + 2] = Math.cos(a) * rad;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    anim.motes = new THREE.Points(mGeo, new THREE.PointsMaterial({ color: 0xfde68a, size: 0.045, transparent: true, opacity: 0.68 }));
    roomGroup.add(anim.motes);

    return {
      interactables, pokeables, floorMeshes, chalkboards,
      spawn: new THREE.Vector3(0, 0, 3.8),
      bounds: { minR: 1.65, maxR: 8.1 },
      update: (now, dt, warpPower) => {
        const spd = 1 + warpPower * 7.5;
        if (anim.rotor) {
          anim.rotor.rotation.y += dt * 0.9 * spd;
          anim.rotor.position.y = 2.6 + Math.sin(now * 0.0024 * spd) * (0.42 + warpPower * 0.35);
        }
        anim.pistons.forEach((p, idx) => {
          p.position.y = 2.5 + Math.sin(now * 0.0032 * spd + idx * 2.1) * (0.55 + warpPower * 0.4);
        });
        anim.rings.forEach((rg, idx) => {
          rg.rotation.z += dt * (idx % 2 === 0 ? 0.14 : -0.19) * spd;
        });
        if (anim.holoTree) anim.holoTree.rotation.y += dt * 0.45;
        if (anim.motes) anim.motes.rotation.y += dt * 0.03 * spd;
        if (anim.coreLight) anim.coreLight.intensity = 5.5 + Math.sin(now * 0.008) * warpPower * 5.0;
      }
    };
  }

  if (space.type === 'park') {
    scene.background.setHex(0x050a18);
    scene.fog = new THREE.FogExp2(0x050a18, 0.022);
    roomGroup.add(new THREE.HemisphereLight(0x93c5fd, 0x0b1f14, 0.75));
    const moonLight = new THREE.DirectionalLight(0xdbeafe, 1.1);
    moonLight.position.set(12, 18, -14);
    roomGroup.add(moonLight);

    const meadow = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.2, 40), new THREE.MeshStandardMaterial({ color: 0x0f2618, roughness: 0.95 }));
    meadow.position.y = -0.1;
    roomGroup.add(meadow);
    floorMeshes.push(meadow);

    // Full Moon + Starfield
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    moon.position.set(16, 22, -26);
    roomGroup.add(moon);
    const sPos = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.46;
      sPos[i * 3] = Math.cos(th) * Math.sin(ph) * 42;
      sPos[i * 3 + 1] = Math.cos(ph) * 42 + 4;
      sPos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * 42;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    roomGroup.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16 })));

    // 44 Instanced Pine Trees around Clearing
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 1.8, 7), new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.9 }), 44);
    const coneInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.45, 5.4, 8), new THREE.MeshStandardMaterial({ color: 0x113622, roughness: 0.88 }), 44);
    const d = new THREE.Object3D();
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2 + (i % 3) * 0.08;
      const rad = 9.5 + (i % 5) * 2.4;
      const sc = 0.8 + (i % 4) * 0.25;
      d.position.set(Math.sin(a) * rad, 0.9 * sc, Math.cos(a) * rad); d.scale.set(sc, sc, sc); d.updateMatrix();
      trunkInst.setMatrixAt(i, d.matrix);
      d.position.set(Math.sin(a) * rad, 3.8 * sc, Math.cos(a) * rad); d.updateMatrix();
      coneInst.setMatrixAt(i, d.matrix);
    }
    roomGroup.add(trunkInst, coneInst);

    // Glowing Fireflies
    const fPos = new Float32Array(120 * 3);
    for (let i = 0; i < 120; i++) {
      fPos[i * 3] = (Math.random() - 0.5) * 18;
      fPos[i * 3 + 1] = 0.5 + Math.random() * 3.8;
      fPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    anim.motes = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xfef08a, size: 0.09 }));
    roomGroup.add(anim.motes);

    // Wooden Park Bench & Lantern
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.65), new THREE.MeshStandardMaterial({ map: tex.walnutWood, roughness: 0.8 }));
    bench.position.set(0, 0.25, -4.5); roomGroup.add(bench);
    const lanternLight = new THREE.PointLight(0xfbbf24, 3.5, 14);
    lanternLight.position.set(2.2, 2.5, -3.5); roomGroup.add(lanternLight);

    // Return Police Box
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(0, 0, 4.8);
    pBox.group.rotation.y = Math.PI;
    roomGroup.add(pBox.group);
    interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

    return {
      interactables, pokeables, floorMeshes, chalkboards,
      spawn: new THREE.Vector3(0, 0, 1.5),
      bounds: { minR: 0, maxR: 15 },
      update: (now, dt) => { if (anim.motes) { anim.motes.rotation.y += dt * 0.06; anim.motes.position.y = Math.sin(now * 0.0014) * 0.25; } }
    };
  }

  if (space.type === 'space') {
    scene.background.setHex(0x02030a);
    scene.fog = new THREE.FogExp2(0x02030a, 0.01);
    roomGroup.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.9));
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 0.18, 32), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.45, metalness: 0.65 }));
    deck.position.y = -0.09;
    roomGroup.add(deck);
    floorMeshes.push(deck);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(9.35, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    rail.rotation.x = Math.PI / 2; rail.position.y = 1.02;
    roomGroup.add(rail);

    // Giant Ringed Planet in Vista
    const planet = new THREE.Group();
    planet.position.set(0, 5, -24);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(7.2, 32, 32), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1e3a8a, emissiveIntensity: 0.45, roughness: 0.6 }));
    planet.add(sphere);
    const pRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 13.5, 48), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.48, side: THREE.DoubleSide }));
    pRing.rotation.set(1.25, 0.2, 0.25);
    planet.add(pRing);
    roomGroup.add(planet);
    anim.planet = planet;

    const sPos = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI;
      sPos[i * 3] = Math.cos(a) * Math.cos(b) * 52;
      sPos[i * 3 + 1] = Math.sin(b) * 52;
      sPos[i * 3 + 2] = Math.sin(a) * Math.cos(b) * 52;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    roomGroup.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.18 })));

    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(0, 0, 6.2); pBox.group.rotation.y = Math.PI;
    roomGroup.add(pBox.group);
    interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

    return {
      interactables, pokeables, floorMeshes, chalkboards,
      spawn: new THREE.Vector3(0, 0, 2.2),
      bounds: { minR: 0, maxR: 8.8 },
      update: (now, dt) => { if (anim.planet) anim.planet.rotation.y += dt * 0.04; }
    };
  }

  // Default: Custom Project Sanctuary / Maker Studio (each has its OWN persistent Chalkboard!)
  scene.background.setHex(0x0c0f16);
  scene.fog = new THREE.FogExp2(0x0c0f16, 0.03);
  roomGroup.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.95));
  const l1 = new THREE.PointLight(0xfbbf24, 3.8, 18); l1.position.set(0, 3.6, 0); roomGroup.add(l1);
  const R = 7.4, H = 4.8;
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.12, 8), new THREE.MeshStandardMaterial({ map: tex.grateFloor, roughness: 0.65, metalness: 0.3 }));
  fl.position.y = -0.06; roomGroup.add(fl); floorMeshes.push(fl);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 8, 1, true), new THREE.MeshStandardMaterial({ map: tex.darkMetal, side: THREE.BackSide, roughness: 0.7 }));
  wall.position.y = H / 2; roomGroup.add(wall);
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.15, 8), new THREE.MeshStandardMaterial({ color: 0x11151f }));
  ceil.position.y = H; roomGroup.add(ceil);

  // Dedicated Room Chalkboard (saves independently under space.id)
  const cb = createChalkboardSystem({ boardId: space.id, graph, woodTex: tex.walnutWood, onSound, onLog });
  cb.group.position.set(0, 0, -4.6);
  roomGroup.add(cb.group);
  chalkboards.push(cb.boardApi);
  cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });

  const titleSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.55), new THREE.MeshBasicMaterial({ map: makePanelTex(space.name.toUpperCase(), 'PERSISTENT PROJECT SANCTUARY', space.color || '#38bdf8', '#090d16') }));
  titleSign.position.set(0, 3.25, -4.55); roomGroup.add(titleSign);

  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
  pBox.group.position.set(0, 0, 5.4); pBox.group.rotation.y = Math.PI;
  roomGroup.add(pBox.group);
  interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

  return {
    interactables, pokeables, floorMeshes, chalkboards,
    spawn: new THREE.Vector3(0, 0, 1.4),
    bounds: { minR: 0, maxR: 6.6 },
    update: () => {}
  };
}