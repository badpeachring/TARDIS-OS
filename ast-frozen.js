import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createSecretDoorPair, createShrinkButton } from './sector-core.js?v=68';

const ORIGIN = new THREE.Vector3(-280, -35, 170);

function makeIceLogTex(title, lines, accent = '#7dd3fc', bg = '#040c18') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 768, 420);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 748, 400);
  ctx.fillStyle = 'rgba(125,211,252,0.08)'; ctx.fillRect(14, 14, 740, 68);
  ctx.fillStyle = accent; ctx.font = '900 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText(title, 28, 58);
  ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 23px sans-serif';
  lines.forEach((ln, i) => ctx.fillText(ln, 28, 128 + i * 48));
  ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace';
  ctx.fillText('TAP FROSTED TERMINAL FOR NEXT RECORDING', 28, 386);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCrackedIceTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const rg = ctx.createRadialGradient(256, 256, 20, 256, 256, 260);
  rg.addColorStop(0.0, '#102a45'); rg.addColorStop(0.55, '#08182e'); rg.addColorStop(1.0, '#040b18');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, 512, 512);
  // Jagged glowing frost fractures across black ice
  ctx.strokeStyle = 'rgba(186,230,253,0.48)'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 28; i++) {
    let x = Math.random() * 512, y = Math.random() * 512;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (Math.random() - 0.5) * 95; y += (Math.random() - 0.5) * 95; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}

function buildGlacierShell(radius, isTop, mat) {
  const geo = isTop
    ? new THREE.SphereGeometry(radius, 22, 12, 0.78, Math.PI * 1.48, 0.36, Math.PI * 0.38)
    : new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.12 - z * 0.1) * Math.cos(y * 0.13 + x * 0.08);
    const s = 1 + n * 0.15;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildFrozenNightmare({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const g = new THREE.Group();
  g.position.copy(ORIGIN);
  roomGroup.add(g);
  const anim = { snow: null, distress: null, beaconRing: null, floodCore: null, cryoRing: null, angelLight: null };

  // Freezing Eerie Abyssal Lighting
  const lIce = new THREE.PointLight(0x7dd3fc, 6.2, 95); lIce.position.set(0, 18, 2); g.add(lIce);
  const lAbyss = new THREE.PointLight(0x0284c7, 5.0, 56); lAbyss.position.set(12, -7, -6); g.add(lAbyss);
  const lDistress = new THREE.PointLight(0xf43f5e, 4.8, 38); lDistress.position.set(-10, 4.5, 8); g.add(lDistress); anim.distress = lDistress;
  const lAngel = new THREE.PointLight(0xbae6fd, 3.8, 24); lAngel.position.set(-14, 3.8, -11); g.add(lAngel); anim.angelLight = lAngel;

  const slateIceMat = new THREE.MeshStandardMaterial({ color: 0x0b1726, roughness: 0.72, metalness: 0.25, flatShading: true, side: THREE.DoubleSide });
  const clearIceMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0369a1, emissiveIntensity: 0.42, transparent: true, opacity: 0.46, roughness: 0.12, metalness: 0.25, side: THREE.DoubleSide });
  const solidIceMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.2 });
  const darkFigMat = new THREE.MeshStandardMaterial({ color: 0x04070f, roughness: 0.9, metalness: 0.1 });
  const hullWhite = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.35 });
  const darkSteel = new THREE.MeshStandardMaterial({ map: tex?.darkMetal, color: 0x1e293b, roughness: 0.42, metalness: 0.75 });
  const iceGlow = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const greenGlow = new THREE.MeshBasicMaterial({ color: 0x34d399 });

  // === 1. HOLLOW JAGGED GLACIER ASTEROID SHELL & HANGING ICE FANGS ===
  const bowl = buildGlacierShell(44, false, slateIceMat); bowl.position.y = 10; g.add(bowl);
  const canopy = buildGlacierShell(43, true, slateIceMat); canopy.position.y = 12; canopy.rotation.y = -0.8; g.add(canopy);
  // Outer Glacier Spikes protruding into space
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(2.6, 15, 5), solidIceMat);
    sp.position.set(Math.cos(a) * 40, -5 + (i % 4) * 6, Math.sin(a) * 40);
    sp.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); g.add(sp);
  }
  // 14 Giant Ceiling Ice Fangs hanging down into the cavern
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3, r = 10 + (i % 3) * 8.5, len = 6.5 + (i % 4) * 3.2;
    const fang = new THREE.Mesh(new THREE.ConeGeometry(1.15, len, 6), clearIceMat);
    fang.rotation.x = Math.PI; fang.position.set(Math.cos(a) * r, 26 - len * 0.4, Math.sin(a) * r); g.add(fang);
  }
  // Pale-Ice Skyward Beacon (visible 330m away from Citadel)
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(18, 0.42, 8, 40), iceGlow);
  beaconRing.rotation.x = Math.PI / 2; beaconRing.position.set(0, 35, 0); g.add(beaconRing); anim.beaconRing = beaconRing;
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  beaconBeam.position.set(0, 94, 0); g.add(beaconBeam);

  // === 2. ARRIVAL FROST OVERLOOK DECK (Y = 26m — SECTOR MAP ARRIVAL) ===
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.9, 12), darkSteel);
  deck.position.set(0, 26.0, 6); g.add(deck); floorMeshes.push(deck);
  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 8, 32), iceGlow);
  deckRim.rotation.x = Math.PI / 2; deckRim.position.set(0, 26.5, 6); g.add(deckRim);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 3.2), new THREE.MeshBasicMaterial({ map: makePanelTex('THE FROZEN NIGHTMARE', 'GLACIAL ABYSS • 2 SECRETS + SHRINK ICE MAZE', '#7dd3fc', '#040c18'), side: THREE.DoubleSide }));
  banner.position.set(0, 30.8, -1.5); g.add(banner);
  const homeBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS CITADEL', 'WARP HOME', '#fbbf24', '#140d05') }));
  homeBtn.position.set(-4.2, 27.9, 1.5); homeBtn.rotation.y = 0.35;
  homeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 21.5, label: 'Asteroid Citadel', resetScale: true }) };
  g.add(homeBtn); interactables.push(homeBtn); pokeables.push(homeBtn);
  const dropBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('FROZEN LAKE', 'DESCEND 26m', '#7dd3fc', '#040c18') }));
  dropBtn.position.set(4.2, 27.9, 1.5); dropBtn.rotation.y = -0.35;
  dropBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ORIGIN.x - 2, y: ORIGIN.y + 0.4, z: ORIGIN.z + 10, label: 'Frozen Abyss Floor', resetScale: true }) };
  g.add(dropBtn); interactables.push(dropBtn); pokeables.push(dropBtn);

  // === 3. CRACKED BLACK-ICE LAKE & DEEP EAST CREVASSE ===
  const iceFloorMat = new THREE.MeshStandardMaterial({ map: makeCrackedIceTex(), roughness: 0.14, metalness: 0.32 });
  // Main West/Center/South Ice Floor (leaves a dramatic open chasm around X=+12, Z=-6!)
  const mainIce = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 54), iceFloorMat);
  mainIce.position.set(-10, -0.6, 0); g.add(mainIce); floorMeshes.push(mainIce);
  const eastRim = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 18), iceFloorMat);
  eastRim.position.set(16, -0.6, 14); g.add(eastRim); floorMeshes.push(eastRim);
  const northRim = new THREE.Mesh(new THREE.BoxGeometry(18, 1.2, 16), iceFloorMat);
  northRim.position.set(16, -0.6, -21); g.add(northRim); floorMeshes.push(northRim);
  // Narrow Frost Bridge crossing over the glowing Crevasse
  const crevBridge = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 22), solidIceMat);
  crevBridge.position.set(16, 0.05, -5); g.add(crevBridge); floorMeshes.push(crevBridge);
  // Deep Crevasse Floor Shelf (Y = -10m — Secret Door #1 hides down here!)
  const crevFloor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.8, 14), iceFloorMat);
  crevFloor.position.set(12, -10.4, -6); g.add(crevFloor); floorMeshes.push(crevFloor);
  const crevGlow = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 12.5), new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
  crevGlow.rotation.x = -Math.PI / 2; crevGlow.position.set(12, -9.95, -6); g.add(crevGlow);

  // === 4. FIVE CREEPY FROZEN SILHOUETTES TRAPPED INSIDE TRANSLUCENT ICE PILLARS ===
  const TOMB_SPOTS = [[-22, 6, 0.8], [-20, -10, 0.4], [-4, -18, 0.1], [6, -19, -0.3], [18, 12, -0.9]];
  TOMB_SPOTS.forEach(([px, pz, ry], i) => {
    const pg = new THREE.Group(); pg.position.set(px, 0, pz); pg.rotation.y = ry;
    // Translucent Glacial Column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.8, 7.5 + (i % 3) * 2.5, 6), clearIceMat);
    col.position.y = 3.75; pg.add(col);
    // Trapped Dark Humanoid Silhouette reaching out inside the ice!
    const fig = new THREE.Group(); fig.position.set(0, 0.6, 0);
    fig.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.15, 8), darkFigMat).translateY(1.1));
    fig.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), darkFigMat).translateY(1.88));
    [-0.28, 0.28].forEach(ax => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), darkFigMat);
      arm.position.set(ax, 1.55, 0.24); arm.rotation.x = -0.95; fig.add(arm);
    });
    // Faint eerie glowing pale eyes
    [-0.06, 0.06].forEach(ex => fig.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), iceGlow).translateX(ex).translateY(1.90).translateZ(0.16)));
    pg.add(fig);
    g.add(pg);
  });

  // === 5. FROZEN WEEPING ANGEL STATUE ON AN ICE DAIS ===
  const aGrp = new THREE.Group(); aGrp.position.set(-14, 0, -11); aGrp.rotation.y = 0.68; g.add(aGrp);
  const frostStone = new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x0e7490, emissiveIntensity: 0.22, roughness: 0.85 });
  aGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 0.7, 8), solidIceMat).translateY(0.35));
  aGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.7, 2.2, 10), frostStone).translateY(1.8));
  aGrp.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), frostStone).translateY(3.12));
  [-0.15, 0.15].forEach(hx => aGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.18), frostStone).translateX(hx).translateY(3.04).translateZ(0.2)));
  [-0.82, 0.82].forEach(wx => { const wg = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.9, 0.14), frostStone); wg.position.set(wx, 2.45, -0.32); wg.rotation.z = wx > 0 ? -0.42 : 0.42; aGrp.add(wg); });
  // Jagged ice shards half-encasing the Angel's base
  for (let k = 0; k < 5; k++) {
    const ka = (k / 5) * Math.PI * 2;
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.8, 5), clearIceMat);
    sh.position.set(Math.cos(ka) * 0.9, 1.1, Math.sin(ka) * 0.9); sh.rotation.z = Math.cos(ka) * 0.3; aGrp.add(sh);
  }

  // === 6. ABANDONED BOWIE BASE ONE CRYO-OUTPOST & HORROR EXPEDITION LOGS ===
  const camp = new THREE.Group(); camp.position.set(-10, 0, 8); camp.rotation.y = 0.45; g.add(camp);
  camp.add(new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 5.2), hullWhite).translateY(1.8).translateZ(-2.6));
  camp.add(new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 5.6), darkSteel).translateY(3.65).translateZ(-2.6));
  // Pulsing Red Distress Beacon on Roof
  camp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.45, 10), redGlow).translateY(4.05).translateZ(-0.2));
  // Frosted Cryo-Coolant Cylinders beside the module
  [-4.2, 4.2].forEach(cx => camp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.6, 12), clearIceMat).translateX(cx).translateY(1.3).translateZ(-1.8)));
  const ICE_LOGS = [
    { t: 'BOWIE CRYO-LOG 01 / 03 • DISTRESS', l: ['Temperature: -194 C. Five crew members froze solid', 'inside the perimeter pillars in under four seconds.', 'Their eyes still track movement through the ice.', 'DO NOT MELT ANY SAMPLE FROM THE EAST CREVASSE.'] },
    { t: 'BOWIE CRYO-LOG 02 / 03 • MICRO-RIFT', l: ['A hairline fissure split the Crystal Geode east of', 'our camp. Sensors detect Martian alloy inside, too', 'small for a human to enter. Use the Shrink Emitter', 'beside the geode to shrink to 14% and map the maze.'] },
    { t: 'BOWIE CRYO-LOG 03 / 03 • 2 SEALED VAULTS', l: ['TWO QUARANTINE HATCHES FOUND BEFORE EVAC:', '• Cryo Breach: Drop 10m DOWN into the glowing', '  cracked Ice Crevasse beneath the east frost bridge.', '• Martian Tomb: Fly 16m UP to the high North Icicle Ledge.'] }
  ];
  let logIdx = 0;
  const logMat = new THREE.MeshBasicMaterial({ map: makeIceLogTex(ICE_LOGS[0].t, ICE_LOGS[0].l), side: THREE.DoubleSide });
  const logScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.75), logMat);
  logScreen.position.set(0, 1.95, 0.12);
  logScreen.userData = {
    isButton: true,
    onActivate: () => {
      logIdx = (logIdx + 1) % ICE_LOGS.length;
      logMat.map?.dispose(); logMat.map = makeIceLogTex(ICE_LOGS[logIdx].t, ICE_LOGS[logIdx].l); logMat.needsUpdate = true;
      onSound?.(520, 0.08, 'triangle');
    }
  };
  camp.add(logScreen); interactables.push(logScreen); pokeables.push(logScreen);

  // === 7. SHRINK RAY MICRO-WORLD: GLACIAL CRYSTAL LABYRINTH (14% SCALE!) ===
  const mazeRoot = new THREE.Group(); mazeRoot.position.set(0.5, 0, 2.5); g.add(mazeRoot);
  // Giant Fractured Ice Geode Dome enclosing the micro-labyrinth (open tiny 0.45m fissure at +Z)
  const geodeShell = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 4.4, 14, 1, true, 0.32, Math.PI * 1.8), clearIceMat);
  geodeShell.position.y = 2.2; geodeShell.rotation.y = -0.32; mazeRoot.add(geodeShell);
  const geodeCap = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.8, 10), solidIceMat); geodeCap.position.y = 5.6; mazeRoot.add(geodeCap);
  const fissureArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 18, Math.PI), iceGlow);
  fissureArch.position.set(0, 0.06, 2.85); mazeRoot.add(fissureArch);
  const mazeSign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.36), new THREE.MeshBasicMaterial({ map: makePanelTex('ICE LABYRINTH', 'SHRINK TO 14% TO ENTER', '#7dd3fc', '#040c18'), side: THREE.DoubleSide }));
  mazeSign.position.set(0, 0.85, 2.9); mazeRoot.add(mazeSign);
  createShrinkButton({ parent: mazeRoot, interactables, pokeables, pos: new THREE.Vector3(-2.6, 0, 2.9), rotY: 0.4, label: 'SHRINK RAY', onAction });
  // Micro-Labyrinth Floor & Translucent Crystal Maze Walls
  const mazeFl = new THREE.Mesh(new THREE.CircleGeometry(2.7, 18), iceFloorMat); mazeFl.rotation.x = -Math.PI / 2; mazeFl.position.y = 0.04; mazeRoot.add(mazeFl); floorMeshes.push(mazeFl);
  [[0, 1.35, 1.8, 0.08], [-1.05, 0.5, 0.08, 1.6], [1.05, 0.5, 0.08, 1.6], [-0.55, -0.75, 1.1, 0.08], [0.85, -0.9, 0.8, 0.08]].forEach(([wx, wz, ww, wd]) => {
    mazeRoot.add(new THREE.Mesh(new THREE.BoxGeometry(ww, 0.52, wd), clearIceMat).translateX(wx).translateY(0.3).translateZ(wz));
  });
  // Tiny Glowing Frost Lanterns & Center Martian Ice Warrior Helmet Shrine
  [[-1.6, 1.2], [1.6, 1.2], [-1.5, -1.2], [1.5, -1.2]].forEach(([lx, lz]) => mazeRoot.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), iceGlow).translateX(lx).translateY(0.35).translateZ(lz)));
  const helmGrp = new THREE.Group(); helmGrp.position.set(0, 0.06, -0.1); mazeRoot.add(helmGrp);
  helmGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 8), solidIceMat).translateY(0.07));
  helmGrp.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshStandardMaterial({ color: 0x15803d, metalness: 0.75, roughness: 0.3 })).translateY(0.32));
  helmGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.16), greenGlow).translateY(0.34).translateZ(0.1));
  const microGrow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex('GROW 100%', 'NORMAL SIZE', '#fde047', '#1a1105') }));
  microGrow.position.set(0, 0.25, -1.85); microGrow.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  mazeRoot.add(microGrow); interactables.push(microGrow); pokeables.push(microGrow);

  // Swirling Zero-G Frost & Snow Drift Particles
  const snCount = 240, snPos = new Float32Array(snCount * 3);
  for (let i = 0; i < snCount; i++) { snPos[i * 3] = (Math.random() - 0.5) * 58; snPos[i * 3 + 1] = -8 + Math.random() * 36; snPos[i * 3 + 2] = (Math.random() - 0.5) * 58; }
  const snGeo = new THREE.BufferGeometry(); snGeo.setAttribute('position', new THREE.BufferAttribute(snPos, 3));
  anim.snow = new THREE.Points(snGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.32, transparent: true, opacity: 0.78 }));
  g.add(anim.snow);

  // === 8. SECRET DOOR #1 (DEEP INSIDE EAST CREVASSE Y=-10m) -> POCKET 5/12: THE WATERS OF MARS VAULT ===
  const s1World = new THREE.Vector3(ORIGIN.x + 12.0, ORIGIN.y - 9.9, ORIGIN.z - 11.4);
  const p1Pos = new THREE.Vector3(-280, -420, 170);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s1World, doorRotY: 0,
    pocketPos: p1Pos, secretId: 'frozen_secret_mars',
    doorHint: 'CRYO BREACH', roomTitle: 'Bowie Base One: The Flood', accent: '#f43f5e', onAction
  });
  const p1 = new THREE.Group(); p1.position.copy(p1Pos); roomGroup.add(p1);
  const p1Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), darkSteel); p1Fl.position.y = -0.15; p1.add(p1Fl); floorMeshes.push(p1Fl);
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x14070d, roughness: 0.72, side: THREE.BackSide })).translateY(3.1));
  p1.add(new THREE.PointLight(0xf43f5e, 5.2, 16).translateY(4.5));
  p1.add(new THREE.PointLight(0x38bdf8, 3.8, 12).translateY(2.2).translateZ(-1.8));
  const fCore = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.6, 16), clearIceMat); fCore.position.set(0, 1.8, -1.8); p1.add(fCore); anim.floodCore = fCore;
  p1.add(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 24), redGlow).rotateX(Math.PI / 2).translateY(0.15).translateZ(-1.8));
  p1.add(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 24), redGlow).rotateX(Math.PI / 2).translateY(3.55).translateZ(-1.8));
  const p1Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeIceLogTex('SECRET 5/12 • WATERS OF MARS', ['"Water always wins. One drop is all it takes."', 'Quarantine Seal: Bowie Base One — Nov 21, 2059.', 'The Time Lord Victorious chose not to cross this line.', 'You found the Deep Ice Crevasse Secret!'], '#f43f5e', '#1a060b'), side: THREE.DoubleSide }));
  p1Plaque.position.set(0, 4.3, -4.95); p1.add(p1Plaque);

  // === 9. SECRET DOOR #2 (HIGH NORTH ICICLE LEDGE Y=+16.5m) -> POCKET 6/12: SKALDAK'S CRYO-TOMB ===
  const highLedge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.7, 6.4), solidIceMat);
  highLedge.position.set(-10, 16.2, -23.5); g.add(highLedge); floorMeshes.push(highLedge);
  const ledgeRim = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.12, 6, 20), greenGlow);
  ledgeRim.rotation.x = Math.PI / 2; ledgeRim.position.set(-10, 16.6, -23.5); g.add(ledgeRim);
  const s2World = new THREE.Vector3(ORIGIN.x - 10.0, ORIGIN.y + 16.6, ORIGIN.z - 25.8);
  const p2Pos = new THREE.Vector3(-240, -420, 170);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s2World, doorRotY: 0,
    pocketPos: p2Pos, secretId: 'frozen_secret_icewarrior',
    doorHint: 'MARTIAN TOMB', roomTitle: 'Skaldak Cryo-Sarcophagus', accent: '#34d399', onAction
  });
  const p2 = new THREE.Group(); p2.position.copy(p2Pos); roomGroup.add(p2);
  const p2Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), darkSteel); p2Fl.position.y = -0.15; p2.add(p2Fl); floorMeshes.push(p2Fl);
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x061611, roughness: 0.72, side: THREE.BackSide })).translateY(3.1));
  p2.add(new THREE.PointLight(0x34d399, 5.4, 16).translateY(4.4));
  // Martian Cryo-Sarcophagus with Armored Ice Warrior Silhouette
  const tomb = new THREE.Group(); tomb.position.set(0, 0, -2.0); p2.add(tomb);
  tomb.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.3, 1.4), clearIceMat).translateY(1.65));
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x166534, metalness: 0.82, roughness: 0.28 });
  tomb.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.65), armorMat).translateY(1.55));
  tomb.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), armorMat).translateY(2.45));
  tomb.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.22), greenGlow).translateY(2.48).translateZ(0.22));
  const cRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 8, 28), greenGlow); cRing.rotation.x = Math.PI / 2; cRing.position.set(0, 3.45, -2.0); p2.add(cRing); anim.cryoRing = cRing;
  const p2Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeIceLogTex('SECRET 6/12 • GRAND MARSHAL SKALDAK', ['"I am Skaldak of Mars. Five thousand years in ice."', 'Martian sonic weapon array locked in stasis.', 'Red Planet fleet frequency: DORMANT.', 'You found the High Icicle Ledge Secret!'], '#34d399', '#04140d'), side: THREE.DoubleSide }));
  p2Plaque.position.set(0, 4.3, -4.95); p2.add(p2Plaque);

  return {
    update: (now, dt) => {
      if (anim.beaconRing) anim.beaconRing.rotation.z += dt * 0.24;
      if (anim.distress) anim.distress.intensity = 2.2 + Math.abs(Math.sin(now * 0.006)) * 5.2;
      if (anim.angelLight) anim.angelLight.intensity = 2.6 + Math.sin(now * 0.011) * 1.4;
      if (anim.floodCore) anim.floodCore.rotation.y += dt * 0.5;
      if (anim.cryoRing) anim.cryoRing.rotation.z -= dt * 0.6;
      if (anim.snow) {
        const arr = anim.snow.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) { arr[i] -= dt * 0.85; if (arr[i] < -8) arr[i] = 28; }
        anim.snow.geometry.attributes.position.needsUpdate = true;
      }
    }
  };
}