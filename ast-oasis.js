import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createSecretDoorPair, createShrinkButton } from './sector-core.js?v=69';

const ORIGIN = new THREE.Vector3(-240, 45, -190);

function makeLoreTex(title, lines, accent = '#34d399', bg = '#041410') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 768, 420);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 748, 400);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(14, 14, 740, 68);
  ctx.fillStyle = accent; ctx.font = '900 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText(title, 28, 58);
  ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 23px sans-serif';
  lines.forEach((ln, i) => ctx.fillText(ln, 28, 128 + i * 48));
  ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace';
  ctx.fillText('TAP TERMINAL TO CYCLE EXPEDITION LOGS', 28, 386);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeAlienFallTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, 'rgba(16,185,129,0.16)');
  g.addColorStop(0.25, 'rgba(45,212,191,0.72)');
  g.addColorStop(0.50, 'rgba(204,251,241,0.92)');
  g.addColorStop(0.75, 'rgba(56,189,248,0.72)');
  g.addColorStop(1.0, 'rgba(16,185,129,0.16)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.5)' : 'rgba(52,211,153,0.4)';
    ctx.fillRect(20 + Math.random() * 216, Math.random() * 512, 3 + Math.random() * 6, 40 + Math.random() * 120);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2.2);
  return t;
}

function makeMossTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#082620'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 360; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 6 + Math.random() * 26;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(52,211,153,0.22)' : (i % 5 === 1 ? 'rgba(34,211,238,0.16)' : (i % 5 === 2 ? 'rgba(168,85,247,0.15)' : 'rgba(4,20,18,0.45)'));
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
  return t;
}

function buildHollowGeodeBowl(radius, isTop, rockMat) {
  const geo = isTop
    ? new THREE.SphereGeometry(radius, 22, 12, 0.72, Math.PI * 1.56, 0.42, Math.PI * 0.34)
    : new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.11 + z * 0.09) * Math.cos(y * 0.12 - x * 0.06);
    const s = 1 + n * 0.12;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, rockMat);
}

export function buildAlienOasis({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const g = new THREE.Group();
  g.position.copy(ORIGIN);
  roomGroup.add(g);
  const anim = { jellies: [], spores: null, fallTex: null, akhatenRing: null, leafOrb: null, calCore: null, beaconRing: null };

  // Dedicated Oasis Lighting
  const lMain = new THREE.PointLight(0x34d399, 6.5, 95); lMain.position.set(0, 18, 0); g.add(lMain);
  const lLagoon = new THREE.PointLight(0x22d3ee, 5.2, 60); lLagoon.position.set(8, 5, -8); g.add(lLagoon);
  const lMush = new THREE.PointLight(0xe879f9, 4.2, 48); lMush.position.set(-12, 7, -4); g.add(lMush);

  const caveRockMat = new THREE.MeshStandardMaterial({ color: 0x16222c, roughness: 0.9, metalness: 0.15, flatShading: true, side: THREE.DoubleSide });
  const mossMat = new THREE.MeshStandardMaterial({ map: makeMossTex(), roughness: 0.85, metalness: 0.08 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x2e1a47, roughness: 0.78, metalness: 0.12 });
  const jadeGlow = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const pinkGlow = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
  const goldGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const darkMetal = new THREE.MeshStandardMaterial({ map: tex?.darkMetal, color: 0x1e293b, roughness: 0.4, metalness: 0.75 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.88 });

  // === 1. HOLLOW GEODE ASTEROID SHELL (OPEN CANYON MOUTH + SKYLIGHT CRATER) ===
  const lowerBowl = buildHollowGeodeBowl(42, false, caveRockMat);
  lowerBowl.position.y = 10; g.add(lowerBowl);
  const upperArch = buildHollowGeodeBowl(41, true, caveRockMat);
  upperArch.position.y = 12; upperArch.rotation.y = 2.2; g.add(upperArch);
  // Outer glowing emerald crystal spires protruding from the asteroid hull
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const cMat = new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x34d399 : 0x22d3ee, emissive: i % 2 === 0 ? 0x059669 : 0x0284c7, emissiveIntensity: 0.9, roughness: 0.2 });
    const sp = new THREE.Mesh(new THREE.ConeGeometry(2.4, 12, 5), cMat);
    sp.position.set(Math.cos(a) * 39, -6 + (i % 4) * 5, Math.sin(a) * 39);
    sp.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15); g.add(sp);
  }
  // Skyward Emerald Beacon & Docking Halo overhead (visible from Citadel 309m away)
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(18, 0.42, 8, 40), jadeGlow);
  beaconRing.rotation.x = Math.PI / 2; beaconRing.position.set(0, 34, 0); g.add(beaconRing); anim.beaconRing = beaconRing;
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  beaconBeam.position.set(0, 92, 0); g.add(beaconBeam);

  // === 2. CANOPY OVERLOOK LANDING DECK (Y = 26.5m — SECTOR MAP ARRIVAL POINT) ===
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.9, 12), darkMetal);
  deck.position.set(0, 26.0, 6); g.add(deck); floorMeshes.push(deck);
  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 8, 32), jadeGlow);
  deckRim.rotation.x = Math.PI / 2; deckRim.position.set(0, 26.5, 6); g.add(deckRim);
  const titleBanner = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.2), new THREE.MeshBasicMaterial({ map: makePanelTex('THE ALIEN OASIS', 'BIOLUMINESCENT ARK • 2 SECRETS + SHRINK VILLAGE', '#34d399', '#041410'), side: THREE.DoubleSide }));
  titleBanner.position.set(0, 30.8, -1.5); g.add(titleBanner);
  // Return-to-Citadel & Drop-to-Jungle quick buttons on Arrival Deck
  const retBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS CITADEL', 'WARP HOME', '#fbbf24', '#140d05') }));
  retBtn.position.set(-4.2, 27.9, 1.5); retBtn.rotation.y = 0.35;
  retBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 21.5, label: 'Asteroid Citadel', resetScale: true }) };
  g.add(retBtn); interactables.push(retBtn); pokeables.push(retBtn);
  const dropBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('JUNGLE FLOOR', 'DESCEND 26m', '#34d399', '#041410') }));
  dropBtn.position.set(4.2, 27.9, 1.5); dropBtn.rotation.y = -0.35;
  dropBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ORIGIN.x, y: ORIGIN.y + 0.4, z: ORIGIN.z + 10, label: 'Oasis Jungle Floor', resetScale: true }) };
  g.add(dropBtn); interactables.push(dropBtn); pokeables.push(dropBtn);

  // === 3. JUNGLE FLOOR, LUMINOUS LAGOON & 26m BIOLUMINESCENT WATERFALL ===
  const jFloor = new THREE.Mesh(new THREE.CylinderGeometry(31, 33, 1.4, 24), mossMat);
  jFloor.position.y = -0.7; g.add(jFloor); floorMeshes.push(jFloor);
  // Glowing Teal Lagoon on the East/North side
  const lagoon = new THREE.Mesh(new THREE.CircleGeometry(13.5, 28), new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.72, roughness: 0.12, metalness: 0.3 }));
  lagoon.rotation.x = -Math.PI / 2; lagoon.position.set(9.5, 0.08, -7.5); g.add(lagoon);
  const lagoonRim = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.22, 8, 36), cyanGlow);
  lagoonRim.rotation.x = Math.PI / 2; lagoonRim.position.set(9.5, 0.12, -7.5); g.add(lagoonRim);
  // Stepping-Stone Lily Pads across the Lagoon
  [[4, -4], [7.5, -6], [10.5, -9], [13, -11]].forEach(([lx, lz]) => {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.2, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.5 }));
    pad.position.set(lx, 0.14, lz); g.add(pad); floorMeshes.push(pad);
  });
  // 26m Cascading Alien Waterfall (Secret Door #1 hides DIRECTLY BEHIND this curtain!)
  const fallTex = makeAlienFallTex(); anim.fallTex = fallTex;
  const fallMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 26.5), new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.84, side: THREE.DoubleSide, depthWrite: false }));
  fallMesh.position.set(14.0, 13.2, -11.6); fallMesh.rotation.y = -0.22; g.add(fallMesh);
  const splash = new THREE.Mesh(new THREE.RingGeometry(1.4, 3.8, 22), new THREE.MeshBasicMaterial({ color: 0xccfbf1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  splash.rotation.x = -Math.PI / 2; splash.position.set(14.0, 0.14, -11.4); g.add(splash);

  // === 4. EIGHT TOWERING BIOLUMINESCENT SPORE-TREES & 16 GIANT MUSHROOMS ===
  const TREE_SPOTS = [
    [-18, 10, 21, 0x34d399], [-22, -6, 17, 0x22d3ee], [-12, -20, 19, 0xa78bfa], [4, -22, 16, 0x34d399],
    [21, -4, 18, 0xf472b6],  [19, 12, 15, 0x22d3ee],  [5, 20, 16, 0x34d399],   [-7, 21, 14, 0xc084fc]
  ];
  TREE_SPOTS.forEach(([tx, tz, th, hex], idx) => {
    const tg = new THREE.Group(); tg.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.65, th, 8), barkMat); trunk.position.y = th / 2; tg.add(trunk);
    const capMat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.72, roughness: 0.3, side: THREE.DoubleSide });
    const cap = new THREE.Mesh(new THREE.ConeGeometry(5.2 + (idx % 3) * 1.4, 3.8, 12, 1, true), capMat);
    cap.position.y = th + 0.6; tg.add(cap);
    // Walkable glowing canopy ring (fun perch for Zero-G landing!)
    const perch = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 2.2, 0.35, 10), capMat);
    perch.position.y = th - 0.6; tg.add(perch); floorMeshes.push(perch);
    // Hanging neon tendril vines
    for (let v = 0; v < 4; v++) {
      const va = (v / 4) * Math.PI * 2 + idx;
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.8 + (v % 2) * 2.2, 5), new THREE.MeshBasicMaterial({ color: hex }));
      vine.position.set(Math.cos(va) * 3.4, th - 3.6, Math.sin(va) * 3.4); tg.add(vine);
    }
    g.add(tg);
  });

  const mushCols = [0xf472b6, 0x34d399, 0x22d3ee, 0xc084fc];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2, r = 13 + (i % 3) * 5.2, mh = 2.2 + (i % 4) * 1.1;
    const mx = Math.cos(a) * r, mz = Math.sin(a) * r;
    if (Math.hypot(mx - 10, mz + 8) < 11) continue;
    const mc = mushCols[i % mushCols.length];
    const mg = new THREE.Group(); mg.position.set(mx, 0, mz);
    mg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, mh, 7), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })).translateY(mh / 2));
    mg.add(new THREE.Mesh(new THREE.SphereGeometry(1.15 + (i % 3) * 0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: mc, emissive: mc, emissiveIntensity: 0.65, roughness: 0.25 })).translateY(mh - 0.2));
    g.add(mg);
  }

  // === 5. TEN FLOATING BIOLUMINESCENT SKY-JELLIES (LIVING ALIEN WILDLIFE) ===
  for (let i = 0; i < 10; i++) {
    const jg = new THREE.Group();
    const col = mushCols[i % mushCols.length];
    const jMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.85, transparent: true, opacity: 0.68, side: THREE.DoubleSide });
    jg.add(new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), jMat));
    for (let t = 0; t < 4; t++) {
      const ta = (t / 4) * Math.PI * 2;
      const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.01, 2.8, 5), new THREE.MeshBasicMaterial({ color: col }));
      tent.position.set(Math.cos(ta) * 0.55, -1.4, Math.sin(ta) * 0.55); jg.add(tent);
    }
    const a = (i / 10) * Math.PI * 2, rad = 6 + (i % 3) * 6.5, baseY = 6.5 + (i % 4) * 4.2;
    jg.position.set(Math.cos(a) * rad, baseY, Math.sin(a) * rad);
    jg.userData = { baseY, phase: i * 1.15, orbitR: rad, orbitA: a, speed: 0.08 + (i % 3) * 0.04 };
    g.add(jg); anim.jellies.push(jg);
  }

  // Floating Firefly Spore Motes
  const spCount = 200, spPos = new Float32Array(spCount * 3);
  for (let i = 0; i < spCount; i++) { spPos[i * 3] = (Math.random() - 0.5) * 48; spPos[i * 3 + 1] = 0.8 + Math.random() * 26; spPos[i * 3 + 2] = (Math.random() - 0.5) * 48; }
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  anim.spores = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0x6ee7b7, size: 0.35, transparent: true, opacity: 0.8 }));
  g.add(anim.spores);

  // === 6. EXPEDITION RESEARCH CAMP + DOCTOR WHO LORE TERMINAL + SONIC RELIC ===
  const camp = new THREE.Group(); camp.position.set(-2.5, 0, 7.5); camp.rotation.y = 0.25; g.add(camp);
  // Camp table & glowing specimen jars
  camp.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.1), darkMetal).translateY(0.92));
  [[-1.1,-0.45],[1.1,-0.45],[-1.1,0.45],[1.1,0.45]].forEach(([x,z]) => camp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.92,6), brassMat).translateX(x).translateY(0.46).translateZ(z)));
  [-0.7, -0.35].forEach((jx, i) => {
    camp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 10), new THREE.MeshStandardMaterial({ color: i === 0 ? 0x34d399 : 0xf472b6, emissive: i === 0 ? 0x34d399 : 0xf472b6, emissiveIntensity: 0.8, transparent: true, opacity: 0.72 })).translateX(jx).translateY(1.14).translateZ(-0.15));
  });
  // Left-behind Sonic Screwdriver Relic resting on the table!
  const sonic = new THREE.Group(); sonic.position.set(0.55, 1.0, 0.12); sonic.rotation.set(0, 0.4, Math.PI / 2);
  sonic.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 10), brassMat));
  sonic.add(new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), cyanGlow).translateY(0.14));
  camp.add(sonic);
  // Interactive Multi-Page Doctor Who Lore Hologram Terminal
  const LORE_PAGES = [
    { t: 'AKHATEN ARK LOG 01 / 03', l: ['Seed-pod "Leaf of Akhaten" crashed here 400 cycles ago.', 'A single leaf holding infinite memory ignited this', 'bioluminescent jungle inside a dead basalt asteroid.', 'Zero-G sky-jellies evolved directly from the spores.'] },
    { t: 'AKHATEN ARK LOG 02 / 03', l: ['A traveler in a blue box visited last Tuesday.', 'Left a prototype Shrink Emitter by the crystal mushroom', 'and warned: "The tiny Spore-Folk built a whole city', 'inside that stalk. Shrink down to 14% to say hello!"'] },
    { t: 'AKHATEN ARK LOG 03 / 03', l: ['SPATIAL FRACTURE SCAN (2 SECRET DOORS DETECTED):', '• Fracture A: Behind the 26m bioluminescent waterfall.', '• Fracture B: Deep inside the Mother Spore-Tree roots', '  along the south-west rim (look for the mossy grotto).'] }
  ];
  let loreIdx = 0;
  const loreMat = new THREE.MeshBasicMaterial({ map: makeLoreTex(LORE_PAGES[0].t, LORE_PAGES[0].l), side: THREE.DoubleSide });
  const loreScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.42), loreMat);
  loreScreen.position.set(0, 2.05, -0.45);
  loreScreen.userData = {
    isButton: true,
    onActivate: () => {
      loreIdx = (loreIdx + 1) % LORE_PAGES.length;
      loreMat.map?.dispose(); loreMat.map = makeLoreTex(LORE_PAGES[loreIdx].t, LORE_PAGES[loreIdx].l); loreMat.needsUpdate = true;
      onSound?.(740, 0.07);
    }
  };
  camp.add(loreScreen); interactables.push(loreScreen); pokeables.push(loreScreen);

  // === 7. SHRINK RAY MICRO-WORLD: THE SPORE-FOLK VILLAGE (14% SCALE!) ===
  const microRoot = new THREE.Group(); microRoot.position.set(-10.5, 0, -5.5); g.add(microRoot);
  // Giant Hollow Crystal Mushroom House (outer dome with a tiny 0.45m archway!)
  const bigStalk = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 5.2, 16, 1, true, 0.35, Math.PI * 1.78), new THREE.MeshStandardMaterial({ color: 0x3b1f5e, emissive: 0x1e1038, emissiveIntensity: 0.4, roughness: 0.5, side: THREE.DoubleSide }));
  bigStalk.position.y = 2.6; bigStalk.rotation.y = -0.35; microRoot.add(bigStalk);
  const bigCap = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.2, 16), new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7e22ce, emissiveIntensity: 0.65, roughness: 0.25 }));
  bigCap.position.y = 6.4; microRoot.add(bigCap);
  // Glowing tiny micro-archway rim at floor level (walk right through at 14% scale!)
  const microArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 20, Math.PI), goldGlow);
  microArch.position.set(0, 0.06, 2.68); microRoot.add(microArch);
  const microSign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.36), new THREE.MeshBasicMaterial({ map: makePanelTex('SPORE-FOLK CITY', 'SHRINK TO 14% TO ENTER', '#fde047', '#1a0a2e'), side: THREE.DoubleSide }));
  microSign.position.set(0, 0.85, 2.75); microRoot.add(microSign);
  // Shrink Ray Pedestal right beside the tiny archway
  createShrinkButton({ parent: microRoot, interactables, pokeables, pos: new THREE.Vector3(2.8, 0, 2.8), rotY: -0.45, label: 'SHRINK RAY', onAction });

  // Miniature Village Interior (Feels HUGE when shrunk to 14%!)
  const microFloor = new THREE.Mesh(new THREE.CircleGeometry(2.55, 20), new THREE.MeshStandardMaterial({ color: 0x0e2a24, emissive: 0x064e3b, emissiveIntensity: 0.4 }));
  microFloor.rotation.x = -Math.PI / 2; microFloor.position.y = 0.04; microRoot.add(microFloor); floorMeshes.push(microFloor);
  // 6 Tiny Mushroom Cottages with warm amber windows
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.6, r = 1.55;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (cz > 1.2 && Math.abs(cx) < 0.9) continue;
    const hut = new THREE.Group(); hut.position.set(cx, 0.04, cz); hut.lookAt(0, 0.04, 0);
    hut.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 8), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })).translateY(0.17));
    hut.add(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 8), new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf472b6 : 0x22d3ee, emissive: i % 2 === 0 ? 0xdb2777 : 0x0284c7, emissiveIntensity: 0.6 })).translateY(0.42));
    hut.add(new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.12), goldGlow).translateY(0.18).translateZ(0.20));
    microRoot.add(hut);
  }
  // Microscopic Golden Mini-TARDIS Monument in the Village Square!
  const miniT = new THREE.Group(); miniT.position.set(0, 0.04, -0.2); microRoot.add(miniT);
  miniT.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.06, 12), brassMat).translateY(0.03));
  miniT.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x1e40af, emissiveIntensity: 0.5 })).translateY(0.27));
  miniT.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), goldGlow).translateY(0.52));
  const welcomeMicro = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.34), new THREE.MeshBasicMaterial({ map: makePanelTex('WELCOME GIANT!', 'SPORE-FOLK SQUARE • POP 412', '#34d399', '#051a14'), side: THREE.DoubleSide }));
  welcomeMicro.position.set(0, 0.78, -0.2); microRoot.add(welcomeMicro);
  // Tiny Grow-Back Button inside the village so you can restore normal size anytime
  const growBtn = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex('GROW 100%', 'NORMAL SIZE', '#fde047', '#1a1105') }));
  growBtn.position.set(0, 0.24, -1.75); growBtn.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  microRoot.add(growBtn); interactables.push(growBtn); pokeables.push(growBtn);

  // === 8. SECRET DOOR #1 (BEHIND WATERFALL) -> POCKET ROOM #1: THE RING OF AKHATEN ===
  const secret1DoorWorld = new THREE.Vector3(ORIGIN.x + 14.0, ORIGIN.y + 0.1, ORIGIN.z - 13.4);
  const pocket1Pos = new THREE.Vector3(-240, -420, -190);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: secret1DoorWorld, doorRotY: -0.2,
    pocketPos: pocket1Pos, secretId: 'oasis_secret_akhaten',
    doorHint: 'AKHATEN RIFT', roomTitle: 'Vault of Infinite Stories', accent: '#fde047', onAction
  });
  // Sealed Pocket Dimension #1 Shell & Golden Memory Leaf Altar
  const p1 = new THREE.Group(); p1.position.copy(pocket1Pos); roomGroup.add(p1);
  const p1Floor = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.3, 10.4), darkMetal); p1Floor.position.y = -0.15; p1.add(p1Floor); floorMeshes.push(p1Floor);
  const p1Shell = new THREE.Mesh(new THREE.BoxGeometry(10.4, 6.4, 10.4), new THREE.MeshStandardMaterial({ color: 0x160f06, roughness: 0.7, side: THREE.BackSide })); p1Shell.position.y = 3.1; p1.add(p1Shell);
  p1.add(new THREE.PointLight(0xfde047, 5.5, 16).translateY(4.4));
  // Floating Spinning Sun-Ring Altar & The Most Important Leaf in Human History
  const akRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.09, 10, 40), goldGlow); akRing.position.set(0, 2.3, -1.8); p1.add(akRing); anim.akhatenRing = akRing;
  p1.add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.85, 1.1, 8), brassMat).translateY(0.55).translateZ(-1.8));
  const leafOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.4 }));
  leafOrb.position.set(0, 1.8, -1.8); p1.add(leafOrb); anim.leafOrb = leafOrb;
  const akPlaque = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.2), new THREE.MeshBasicMaterial({ map: makeLoreTex('SECRET 1/12 • RING OF AKHATEN', ['"That leaf isn\'t just the past — it\'s a whole', 'future that never happened. Infinite stories,', 'infinite days that never got lived."', 'You found the Oasis Waterfall Secret!'], '#fde047', '#1a1104'), side: THREE.DoubleSide }));
  akPlaque.position.set(0, 3.6, -4.85); p1.add(akPlaque);

  // === 9. SECRET DOOR #2 (MOTHER SPORE-TREE ROOT GROTTO) -> POCKET ROOM #2: NODE 4022 LIBRARY ===
  // Mossy Root Grotto hiding Door #2 on the south-west rim
  const grotto = new THREE.Group(); grotto.position.set(-18, 0, 10); g.add(grotto);
  grotto.add(new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.9, 8, 14, Math.PI), barkMat).translateY(0.8).translateZ(1.0));
  const secret2DoorWorld = new THREE.Vector3(ORIGIN.x - 18.0, ORIGIN.y + 0.1, ORIGIN.z + 9.2);
  const pocket2Pos = new THREE.Vector3(-200, -420, -190);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: secret2DoorWorld, doorRotY: 0.35,
    pocketPos: pocket2Pos, secretId: 'oasis_secret_library',
    doorHint: 'ROOT HATCH', roomTitle: 'Node 4022: Hidden Library', accent: '#38bdf8', onAction
  });
  // Sealed Pocket Dimension #2 Shell — Silence in the Library Alcove
  const p2 = new THREE.Group(); p2.position.copy(pocket2Pos); roomGroup.add(p2);
  const p2Floor = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.3, 10.4), new THREE.MeshStandardMaterial({ map: tex?.walnutWood, roughness: 0.65 })); p2Floor.position.y = -0.15; p2.add(p2Floor); floorMeshes.push(p2Floor);
  const p2Shell = new THREE.Mesh(new THREE.BoxGeometry(10.4, 6.4, 10.4), new THREE.MeshStandardMaterial({ color: 0x0c1322, roughness: 0.75, side: THREE.BackSide })); p2Shell.position.y = 3.1; p2.add(p2Shell);
  p2.add(new THREE.PointLight(0x38bdf8, 4.8, 16).translateY(4.4));
  // Flanking Glowing Bookshelves
  [-4.6, 4.6].forEach(bx => {
    p2.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.8, 7.6), new THREE.MeshStandardMaterial({ map: tex?.walnutWood, roughness: 0.7 })).translateX(bx).translateY(2.4));
    for (let s = 0; s < 4; s++) p2.add(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 7.2), cyanGlow).translateX(bx).translateY(0.9 + s * 1.1));
  });
  // River Song's Blue TARDIS Diary on a Lectern + Floating CAL Data Core
  p2.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.05, 8), brassMat).translateY(0.52).translateZ(-1.6));
  const diary = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.56), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x1e3a8a, emissiveIntensity: 0.6 }));
  diary.position.set(0, 1.12, -1.6); diary.rotation.x = 0.25; p2.add(diary);
  const calCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true }));
  calCore.position.set(0, 2.7, -1.6); p2.add(calCore); anim.calCore = calCore;
  const libPlaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeLoreTex('SECRET 2/12 • NODE 4022 ALCOVE', ['"Spoilers, Sweetie." — River Song\'s Diary', 'Count the shadows. Never step into a double shadow.', '4,022 worlds saved inside the Library Hard Drive.', 'You found the Mother Tree Root Secret!'], '#38bdf8', '#06111f'), side: THREE.DoubleSide }));
  libPlaque.position.set(0, 4.2, -4.85); p2.add(libPlaque);

  return {
    update: (now, dt) => {
      if (anim.fallTex) anim.fallTex.offset.y += dt * 1.1;
      if (anim.beaconRing) anim.beaconRing.rotation.z += dt * 0.28;
      if (anim.spores) anim.spores.rotation.y += dt * 0.025;
      if (anim.akhatenRing) { anim.akhatenRing.rotation.y += dt * 0.4; anim.akhatenRing.rotation.x += dt * 0.18; }
      if (anim.leafOrb) { anim.leafOrb.rotation.y += dt * 0.9; anim.leafOrb.position.y = 1.8 + Math.sin(now * 0.003) * 0.14; }
      if (anim.calCore) { anim.calCore.rotation.y -= dt * 0.55; anim.calCore.rotation.x += dt * 0.25; }
      anim.jellies.forEach(j => {
        j.userData.orbitA += dt * j.userData.speed;
        j.position.x = Math.cos(j.userData.orbitA) * j.userData.orbitR;
        j.position.z = Math.sin(j.userData.orbitA) * j.userData.orbitR;
        j.position.y = j.userData.baseY + Math.sin(now * 0.0018 + j.userData.phase) * 1.4;
        const pulse = 1 + Math.sin(now * 0.0035 + j.userData.phase) * 0.09;
        j.scale.set(pulse, 1 / pulse, pulse);
      });
    }
  };
}