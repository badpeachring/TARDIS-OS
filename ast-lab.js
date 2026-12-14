import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createSecretDoorPair, createShrinkButton } from './sector-core.js?v=69';

const ORIGIN = new THREE.Vector3(30, -90, -340);

function makeLabLogTex(title, lines, accent = '#22d3ee', bg = '#04121a') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 768, 420);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 748, 400);
  ctx.fillStyle = 'rgba(34,211,238,0.10)'; ctx.fillRect(14, 14, 740, 68);
  ctx.fillStyle = accent; ctx.font = '900 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText(title, 28, 58);
  ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 23px sans-serif';
  lines.forEach((ln, i) => ctx.fillText(ln, 28, 128 + i * 48));
  ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace';
  ctx.fillText('TAP LAB CLIPBOARD FOR NEXT LOG ENTRY', 28, 386);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRvSideTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e7dec8'; ctx.fillRect(0, 0, 512, 256);
  // Iconic retro desert stripes (brown, rust orange, warm gold)
  ctx.fillStyle = '#78350f'; ctx.fillRect(0, 128, 512, 24);
  ctx.fillStyle = '#c2410c'; ctx.fillRect(0, 152, 512, 18);
  ctx.fillStyle = '#eab308'; ctx.fillRect(0, 170, 512, 14);
  // Windows & side door outline
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(36, 48, 110, 62); ctx.fillRect(190, 48, 130, 62); ctx.fillRect(390, 48, 86, 62);
  ctx.strokeStyle = '#57534e'; ctx.lineWidth = 5;
  ctx.strokeRect(334, 46, 44, 198);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeLabTileTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cbd5e1'; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(51,65,85,0.28)'; ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  ctx.fillStyle = '#b91c1c'; ctx.fillRect(0, 448, 512, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
}

function makeCashStackTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#166534'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#15803d' : '#14532d';
    ctx.fillRect(0, y, 256, 12);
  }
  // Paper currency straps
  ctx.fillStyle = '#fef08a'; ctx.fillRect(92, 0, 28, 256); ctx.fillRect(196, 0, 24, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}

function buildMesaShell(radius, isTop, mat) {
  const geo = isTop
    ? new THREE.SphereGeometry(radius, 22, 12, 0.72, Math.PI * 1.54, 0.38, Math.PI * 0.36)
    : new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.11 + z * 0.09) * Math.cos(y * 0.12 - x * 0.08);
    const s = 1 + n * 0.15;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildHazmatFigure(yellowMat, darkMat) {
  const h = new THREE.Group();
  h.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.92, 8), yellowMat).translateY(0.46));
  h.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.72, 8), yellowMat).translateY(1.26));
  h.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), yellowMat).translateY(1.78));
  // Respirator visor & pink/black twin filters
  h.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.12), darkMat).translateY(1.80).translateZ(0.18));
  [-0.1, 0.1].forEach(fx => h.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.4 })).rotateX(Math.PI / 2).translateX(fx).translateY(1.70).translateZ(0.23)));
  return h;
}

export function buildBlueSkyLab({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const g = new THREE.Group();
  g.position.copy(ORIGIN);
  roomGroup.add(g);
  const anim = { beaconRing: null, smoke: null, ductFan: null, fly: null, pollosCrest: null, crystalPulse: null };

  // Crisp Superlab Fluorescent + Electric Cyan Crystal Lighting
  const lFluoro = new THREE.PointLight(0xe0f2fe, 6.2, 92); lFluoro.position.set(0, 14, -4); g.add(lFluoro);
  const lBlue = new THREE.PointLight(0x22d3ee, 5.5, 58); lBlue.position.set(4, 4.5, -6); g.add(lBlue);
  const lMesa = new THREE.PointLight(0xf59e0b, 4.4, 52); lMesa.position.set(-14, 6.5, 11); g.add(lMesa);

  const mesaRockMat = new THREE.MeshStandardMaterial({ color: 0x5c2c18, roughness: 0.92, metalness: 0.08, flatShading: true, side: THREE.DoubleSide });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.2 });
  const redSteel = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.72 });
  const stainless = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.9 });
  const darkSteel = new THREE.MeshStandardMaterial({ map: tex?.darkMetal, color: 0x1e293b, roughness: 0.44, metalness: 0.78 });
  const yellowSuit = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.48, metalness: 0.12 });
  const barrelBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.2 });
  const labWallMat = new THREE.MeshStandardMaterial({ map: makeLabTileTex(), roughness: 0.55, metalness: 0.15 });
  const cyanCrystal = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 0.95, roughness: 0.12, metalness: 0.25 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const yellowGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const floorGrate = new THREE.MeshStandardMaterial({ map: tex?.grateFloor, color: 0xb91c1c, roughness: 0.52, metalness: 0.65 });

  // === 1. HOLLOW NEW MEXICO RED-MESA ASTEROID CRAG & BEACON ===
  const bowl = buildMesaShell(44, false, mesaRockMat); bowl.position.y = 10; g.add(bowl);
  const arch = buildMesaShell(43, true, mesaRockMat); arch.position.y = 12; arch.rotation.y = 2.4; g.add(arch);
  // Outer glowing cyan crystal veins jutting from the desert asteroid
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const cr = new THREE.Mesh(new THREE.ConeGeometry(2.2, 12, 5), cyanCrystal);
    cr.position.set(Math.cos(a) * 40, -6 + (i % 4) * 5, Math.sin(a) * 40);
    cr.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15); g.add(cr);
  }
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(18, 0.42, 8, 40), cyanGlow);
  beaconRing.rotation.x = Math.PI / 2; beaconRing.position.set(0, 35, 0); g.add(beaconRing); anim.beaconRing = beaconRing;
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
  beaconBeam.position.set(0, 94, 0); g.add(beaconBeam);

  // === 2. ARRIVAL SUPERLAB DOCKING DECK (Y = 26m — SECTOR MAP ARRIVAL) ===
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.9, 12), darkSteel);
  deck.position.set(0, 26.0, 6); g.add(deck); floorMeshes.push(deck);
  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 8, 32), cyanGlow);
  deckRim.rotation.x = Math.PI / 2; deckRim.position.set(0, 26.5, 6); g.add(deckRim);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 3.2), new THREE.MeshBasicMaterial({ map: makePanelTex('THE BLUE SKY LAB', '99.1% SUPERLAB • 2 SECRETS + THE FLY DUCT', '#22d3ee', '#04121a'), side: THREE.DoubleSide }));
  banner.position.set(0, 30.8, -1.5); g.add(banner);
  const homeBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS CITADEL', 'WARP HOME', '#fbbf24', '#140d05') }));
  homeBtn.position.set(-4.2, 27.9, 1.5); homeBtn.rotation.y = 0.35;
  homeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 21.5, label: 'Asteroid Citadel', resetScale: true }) };
  g.add(homeBtn); interactables.push(homeBtn); pokeables.push(homeBtn);
  const dropBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('ENTER SUPERLAB', 'DESCEND 26m', '#22d3ee', '#04121a') }));
  dropBtn.position.set(4.2, 27.9, 1.5); dropBtn.rotation.y = -0.35;
  dropBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ORIGIN.x, y: ORIGIN.y + 0.4, z: ORIGIN.z + 10, label: 'Blue Sky Superlab', resetScale: true }) };
  g.add(dropBtn); interactables.push(dropBtn); pokeables.push(dropBtn);

  // === 3. MAIN SUPERLAB FLOOR, TILED WALLS & 6.4m CRIMSON MEZZANINE CATWALK ===
  const labFloor = new THREE.Mesh(new THREE.CylinderGeometry(31, 33, 1.2, 24), concreteMat);
  labFloor.position.y = -0.6; g.add(labFloor); floorMeshes.push(labFloor);
  // Industrial Tiled Back & Side Superlab Walls
  g.add(new THREE.Mesh(new THREE.BoxGeometry(36, 11.5, 0.6), labWallMat).translateY(5.75).translateZ(-21.2));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 11.5, 24), labWallMat).translateX(-20.5).translateY(5.75).translateZ(-9));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 11.5, 24), labWallMat).translateX(20.5).translateY(5.75).translateZ(-9));
  // Crimson Structural I-Beam Columns & Overhead Fluorescent Strip Lights
  [-16, -6, 6, 16].forEach(cx => {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 11.5, 0.45), redSteel).translateX(cx).translateY(5.75).translateZ(-13.5));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.35), new THREE.MeshBasicMaterial({ color: 0xf8fafc })).translateX(cx).translateY(11.1).translateZ(-6));
  });
  // Walkable/Flyable 6.4m Crimson-Grate Mezzanine Catwalk along the North Wall
  const mezz = new THREE.Mesh(new THREE.BoxGeometry(34, 0.4, 6.8), floorGrate);
  mezz.position.set(0, 6.2, -17.4); g.add(mezz); floorMeshes.push(mezz);
  const mezzRail = new THREE.Mesh(new THREE.BoxGeometry(34, 0.14, 0.14), redSteel);
  mezzRail.position.set(0, 7.3, -14.1); g.add(mezzRail);

  // === 4. TWIN GIANT STAINLESS REACTION VATS, PIPING & 99.1% BLUE CRYSTAL TABLE ===
  [-5.5, 5.5].forEach((vx, idx) => {
    const vg = new THREE.Group(); vg.position.set(vx, 0, -9.5); g.add(vg);
    vg.add(new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 6.4, 18), stainless).translateY(3.6));
    vg.add(new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), stainless).translateY(6.8));
    vg.add(new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.12, 8, 28), redSteel).rotateX(Math.PI / 2).translateY(1.4));
    vg.add(new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.12, 8, 28), redSteel).rotateX(Math.PI / 2).translateY(5.6));
    // Glowing cyan liquid sight-glass gauge
    vg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.6, 10), cyanGlow).translateY(3.8).translateZ(2.32));
    // Overhead connector pipe
    if (idx === 0) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 11.2, 10), stainless).rotateZ(Math.PI / 2).translateY(8.4).translateZ(-9.5));
  });
  // Central Cooling Workbench with Gleaming Trays of 99.1% Blue Sky Crystals
  const bench = new THREE.Group(); bench.position.set(0, 0, -2.5); g.add(bench);
  bench.add(new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 2.1), stainless).translateY(1.05));
  [[-2.4,-0.9],[2.4,-0.9],[-2.4,0.9],[2.4,0.9]].forEach(([x,z]) => bench.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,1.05,8), stainless).translateX(x).translateY(0.52).translateZ(z)));
  const crysGrp = new THREE.Group(); bench.add(crysGrp); anim.crystalPulse = crysGrp;
  [-1.6, 0, 1.6].forEach(tx => {
    bench.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 1.45), darkSteel).translateX(tx).translateY(1.16));
    for (let c = 0; c < 5; c++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 + (c % 3) * 0.05, 0), cyanCrystal);
      shard.position.set(tx + ((c % 3) - 1) * 0.28, 1.28, (c < 3 ? -0.25 : 0.28));
      shard.rotation.set(c * 0.5, c * 0.9, 0.3); crysGrp.add(shard);
    }
  });
  const puritySign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.72), new THREE.MeshBasicMaterial({ map: makePanelTex('99.1% PURE BLUE SKY', 'METEBELIS-III CRYSTAL GRADE', '#22d3ee', '#04121a'), side: THREE.DoubleSide }));
  puritySign.position.set(0, 2.35, -0.8); bench.add(puritySign);

  // Two Yellow Hazmat Figures + Blue Industrial Supply Barrels
  const h1 = buildHazmatFigure(yellowSuit, darkSteel); h1.position.set(-3.4, 0, -2.2); h1.rotation.y = 0.8; g.add(h1);
  const h2 = buildHazmatFigure(yellowSuit, darkSteel); h2.position.set(3.4, 0, -2.4); h2.rotation.y = -0.9; g.add(h2);
  [[-14, -10], [-15.2, -10.8], [-13.5, -11.6], [14, -9], [15.2, -10]].forEach(([bx, bz]) => {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), barrelBlue).translateX(bx).translateY(0.58).translateZ(bz));
  });

  // === 5. ICONIC DESERT RV ('THE KRYSTAL SHIP') ON THE SOUTH-WEST MESA SHELF ===
  const rv = new THREE.Group(); rv.position.set(-14.5, 0, 10.5); rv.rotation.y = 0.58; g.add(rv);
  const rvSideMat = new THREE.MeshStandardMaterial({ map: makeRvSideTex(), roughness: 0.65 });
  const rvCream = new THREE.MeshStandardMaterial({ color: 0xe7dec8, roughness: 0.65 });
  rv.add(new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.8, 2.6), [rvCream, rvCream, rvCream, darkSteel, rvSideMat, rvSideMat]).translateY(1.85));
  // Front Windshield & Bumper
  rv.add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.05), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 })).rotateY(Math.PI / 2).translateX(3.92).translateY(2.25));
  [[-2.4, -1.28], [-2.4, 1.28], [2.4, -1.28], [2.4, 1.28]].forEach(([wx, wz]) => {
    rv.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.28, 12), darkSteel).rotateX(Math.PI / 2).translateX(wx).translateY(0.5).translateZ(wz));
  });
  // Bent Rooftop Vent Chimney + Rising Faint Cyan Smoke Plume
  rv.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.2, 8), stainless).translateX(-1.5).translateY(3.75));
  const smCount = 48, smPos = new Float32Array(smCount * 3);
  for (let i = 0; i < smCount; i++) { smPos[i * 3] = -1.5 + (Math.random() - 0.5) * 1.4; smPos[i * 3 + 1] = 4.3 + Math.random() * 6.5; smPos[i * 3 + 2] = (Math.random() - 0.5) * 1.4; }
  const smGeo = new THREE.BufferGeometry(); smGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3));
  anim.smoke = new THREE.Points(smGeo, new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.62, transparent: true, opacity: 0.45 }));
  rv.add(anim.smoke);

  // === 6. INTERACTIVE 3-PAGE CROSSOVER LORE TERMINAL ===
  const LAB_LOGS = [
    { t: 'LAB LOG 01 / 03 • 99.1% METEBELIS', l: ['"Say my name." — "Heisenberg?" — "You\'re goddamn right."', 'Our RV drove straight through a Time-Vortex tear on a', 'desert road and landed inside this red-mesa asteroid.', 'Turns out Metebelis-III blue crystals refine to 99.1%!'] },
    { t: 'LAB LOG 02 / 03 • CONTAMINATION!', l: ['ALERT: There is a FLY inside the East Ventilation Duct!', 'We are NOT cooking another crystal until it is caught.', 'Tap the Shrink Ray by the east floor vent to shrink to', '14% scale and explore the micro-duct fan shaft!'] },
    { t: 'LAB LOG 03 / 03 • 2 HIDDEN DOORS', l: ['TWO SECRET ACCESS HATCHES IN THIS SUPERLAB:', '• Pollos Hatch: Behind the industrial silver laundry', '  machines & blue barrels in the far back-west corner.', '• Cash Vault: Up on the 6.4m North-East Mezzanine deck.'] }
  ];
  let logIdx = 0;
  const logMat = new THREE.MeshBasicMaterial({ map: makeLabLogTex(LAB_LOGS[0].t, LAB_LOGS[0].l), side: THREE.DoubleSide });
  const logScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.65), logMat);
  logScreen.position.set(0, 2.2, 6.2); logScreen.rotation.y = Math.PI;
  logScreen.userData = {
    isButton: true,
    onActivate: () => {
      logIdx = (logIdx + 1) % LAB_LOGS.length;
      logMat.map?.dispose(); logMat.map = makeLabLogTex(LAB_LOGS[logIdx].t, LAB_LOGS[logIdx].l); logMat.needsUpdate = true;
      onSound?.(700, 0.07);
    }
  };
  g.add(logScreen); interactables.push(logScreen); pokeables.push(logScreen);

  // === 7. SHRINK RAY MICRO-WORLD: 'THE FLY' VENTILATION DUCT (14% SCALE!) ===
  const ductRoot = new THREE.Group(); ductRoot.position.set(14.8, 0, 5.5); ductRoot.rotation.y = -Math.PI / 2; g.add(ductRoot);
  // Stainless Steel HVAC Intake Box with tiny 0.42m open duct entrance at +Z
  const ductBox = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 3.2, 4, 1, true, 0.25, Math.PI * 1.85), stainless);
  ductBox.position.y = 1.6; ductBox.rotation.y = Math.PI / 4 - 0.15; ductRoot.add(ductBox);
  ductRoot.add(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.25, 3.6), darkSteel).translateY(3.25));
  const ductArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 18, Math.PI), cyanGlow);
  ductArch.position.set(0, 0.06, 1.82); ductRoot.add(ductArch);
  const ductSign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), new THREE.MeshBasicMaterial({ map: makePanelTex('THE FLY VENT DUCT', 'SHRINK TO 14% TO ENTER', '#fde047', '#1a1105'), side: THREE.DoubleSide }));
  ductSign.position.set(0, 0.85, 1.86); ductRoot.add(ductSign);
  createShrinkButton({ parent: ductRoot, interactables, pokeables, pos: new THREE.Vector3(-2.4, 0, 1.8), rotY: 0.4, label: 'SHRINK RAY', onAction });
  // Micro-Duct Floor, Spinning Exhaust Fan & Giant Buzzing Golden Fly!
  const ductFl = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 3.4), darkSteel); ductFl.position.y = 0.04; ductRoot.add(ductFl); floorMeshes.push(ductFl);
  const fanGrp = new THREE.Group(); fanGrp.position.set(0, 0.55, -1.45); ductRoot.add(fanGrp); anim.ductFan = fanGrp;
  for (let b = 0; b < 4; b++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.02), redSteel);
    bl.rotation.z = (b / 4) * Math.PI; fanGrp.add(bl);
  }
  // Giant Golden Fly (massive at 14% scale!) buzzing around the duct
  const fly = new THREE.Group(); fly.position.set(0, 0.42, 0); ductRoot.add(fly); anim.fly = fly;
  fly.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3 })));
  fly.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), redGlow).translateZ(0.08));
  [-0.09, 0.09].forEach(wx => fly.add(new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72, side: THREE.DoubleSide })).rotateX(-Math.PI / 2).translateX(wx).translateY(0.05)));
  const microGrow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex('GROW 100%', 'NORMAL SIZE', '#fde047', '#1a1105') }));
  microGrow.position.set(0.9, 0.24, -1.25); microGrow.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  ductRoot.add(microGrow); interactables.push(microGrow); pokeables.push(microGrow);

  // === 8. SECRET DOOR #1 (BEHIND LAUNDRY MACHINES) -> POCKET 9/12: LOS POLLOS OFFICE ===
  // Two Industrial Silver Laundry Washer Cabinets concealing the back-west alcove
  [-18.8, -14.2].forEach(wx => {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 1.5), stainless).translateX(wx).translateY(1.1).translateZ(-13.4));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 8, 18), darkSteel).translateX(wx).translateY(1.15).translateZ(-12.62));
  });
  const s1World = new THREE.Vector3(ORIGIN.x - 16.5, ORIGIN.y + 0.1, ORIGIN.z - 15.2);
  const p1Pos = new THREE.Vector3(30, -420, -340);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s1World, doorRotY: 0,
    pocketPos: p1Pos, secretId: 'lab_secret_pollos',
    doorHint: 'LAUNDRY LIFT', roomTitle: 'Los Pollos Executive Office', accent: '#fde047', onAction
  });
  const p1 = new THREE.Group(); p1.position.copy(p1Pos); roomGroup.add(p1);
  const p1Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), new THREE.MeshStandardMaterial({ map: tex?.walnutWood, roughness: 0.55 })); p1Fl.position.y = -0.15; p1.add(p1Fl); floorMeshes.push(p1Fl);
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x2b1906, roughness: 0.72, side: THREE.BackSide })).translateY(3.1));
  p1.add(new THREE.PointLight(0xfde047, 5.4, 16).translateY(4.5));
  // Immaculate Mahogany Executive Desk + Yellow & Red Pollos Wall Crest
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.9, 1.3), new THREE.MeshStandardMaterial({ map: tex?.walnutWood, roughness: 0.45 })).translateY(0.45).translateZ(-2.2));
  const crest = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.14, 10, 28), yellowGlow); crest.position.set(0, 3.2, -4.8); p1.add(crest); anim.pollosCrest = crest;
  p1.add(new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), new THREE.MeshBasicMaterial({ color: 0xdc2626 })).translateY(3.2).translateZ(-4.85));
  const p1Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeLabLogTex('SECRET 9/12 • LOS POLLOS HERMANOS', ['"Welcome to Los Pollos Hermanos. Is everything', 'to your satisfaction?" — Regional Manager.', 'Hidden freight lift beneath the industrial dryers.', 'You found the Superlab Laundry Secret!'], '#fde047', '#1f1204'), side: THREE.DoubleSide }));
  p1Plaque.position.set(0, 1.9, -4.75); p1.add(p1Plaque);

  // === 9. SECRET DOOR #2 (6.4m NORTH-EAST MEZZANINE) -> POCKET 10/12: CASH MOUNTAIN VAULT ===
  const s2World = new THREE.Vector3(ORIGIN.x + 13.5, ORIGIN.y + 6.45, ORIGIN.z - 19.4);
  const p2Pos = new THREE.Vector3(70, -420, -340);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s2World, doorRotY: 0,
    pocketPos: p2Pos, secretId: 'lab_secret_cash',
    doorHint: 'STORAGE UNIT', roomTitle: 'The Cash Mountain Locker', accent: '#4ade80', onAction
  });
  const p2 = new THREE.Group(); p2.position.copy(p2Pos); roomGroup.add(p2);
  const p2Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), concreteMat); p2Fl.position.y = -0.15; p2.add(p2Fl); floorMeshes.push(p2Fl);
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x11181c, roughness: 0.85, side: THREE.BackSide })).translateY(3.1));
  p2.add(new THREE.PointLight(0x4ade80, 5.2, 16).translateY(4.6));
  // Massive Stacked Pallet Pyramid of Crisp Green Cash Bundles
  const cashMat = new THREE.MeshStandardMaterial({ map: makeCashStackTex(), roughness: 0.72 });
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.3, 3.2), cashMat).translateY(0.65).translateZ(-2.0));
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 2.4), cashMat).translateY(1.85).translateZ(-2.0));
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.6), cashMat).translateY(2.82).translateZ(-2.0));
  const p2Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeLabLogTex('SECRET 10/12 • STORAGE LOCKER 14', ['"Mexico. All\'s I\'m sayin\'." — Reasonably Happy.', 'Estimated Count: More than the Bank of Karabraxos.', 'Do not attempt to weigh this pallet in zero gravity.', 'You found the Mezzanine Catwalk Secret!'], '#4ade80', '#051a0d'), side: THREE.DoubleSide }));
  p2Plaque.position.set(0, 4.4, -4.95); p2.add(p2Plaque);

  return {
    update: (now, dt) => {
      if (anim.beaconRing) anim.beaconRing.rotation.z += dt * 0.28;
      if (anim.ductFan) anim.ductFan.rotation.z += dt * 3.2;
      if (anim.pollosCrest) anim.pollosCrest.rotation.z -= dt * 0.4;
      if (anim.fly) {
        const t = now * 0.004;
        anim.fly.position.set(Math.sin(t) * 0.75, 0.45 + Math.sin(t * 2.3) * 0.16, Math.sin(t * 2) * 0.52);
        anim.fly.rotation.y = Math.cos(t) * 1.4;
      }
      if (anim.smoke) {
        const arr = anim.smoke.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) { arr[i] += dt * 0.95; if (arr[i] > 10.8) arr[i] = 4.3; }
        anim.smoke.geometry.attributes.position.needsUpdate = true;
      }
    }
  };
}