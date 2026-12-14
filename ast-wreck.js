import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createSecretDoorPair, createShrinkButton } from './sector-core.js?v=67';

const ORIGIN = new THREE.Vector3(260, 70, -160);

function makeLogTex(title, lines, accent = '#fbbf24', bg = '#120c05') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 768, 420);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 748, 400);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(14, 14, 740, 68);
  ctx.fillStyle = accent; ctx.font = '900 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText(title, 28, 58);
  ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 23px sans-serif';
  lines.forEach((ln, i) => ctx.fillText(ln, 28, 128 + i * 48));
  ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace';
  ctx.fillText('TAP BLACK-BOX TERMINAL FOR NEXT LOG', 28, 386);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeHullTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1e2430'); g.addColorStop(0.5, '#2b3344'); g.addColorStop(1, '#141821');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(217,164,65,0.34)'; ctx.lineWidth = 4;
  for (let y = 0; y < 512; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  for (let x = 0; x < 512; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  // Scorch marks & luxury portholes
  for (let i = 0; i < 16; i++) {
    const x = 64 + (i % 4) * 128, y = 96 + Math.floor(i / 4) * 128;
    ctx.fillStyle = i % 3 === 0 ? '#090d14' : '#fbbf24';
    ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 4; ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}

function makeCircuitTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#04121c'; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#0e7490'; ctx.lineWidth = 4;
  for (let i = 32; i < 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 6;
  for (let i = 0; i < 14; i++) {
    const x = 32 + (i % 7) * 64, y = 32 + Math.floor(i / 7) * 256;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 48, y + 48); ctx.lineTo(x + 48, y + 160); ctx.stroke();
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}

function buildSplitCrag(radius, rockMat) {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.1 + z * 0.08) * Math.cos(y * 0.12 - x * 0.07);
    if (y > -6 && Math.abs(z + 4) < 8) { y -= 9; } // Carve dramatic crash impact trench
    else if (y > 2) { y = -1.5 + n * 2.2; }
    else { y = y * 0.92 + n * 3.2; x *= 1 + n * 0.14; z *= 1 + n * 0.14; }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, rockMat);
}

export function buildCrashedStarliner({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const g = new THREE.Group();
  g.position.copy(ORIGIN);
  roomGroup.add(g);
  const anim = { coreRings: [], strobeLights: [], debris: [], cybermat: null, holoGlobe: null, beaconRing: null, angelCage: null };

  // Dramatic Wreckage Lighting (Emergency Amber + Warp Cyan + Impact Glow)
  const lAmb = new THREE.PointLight(0xf59e0b, 6.2, 85); lAmb.position.set(8, 12, 8); g.add(lAmb); anim.strobeLights.push(lAmb);
  const lCore = new THREE.PointLight(0x22d3ee, 6.8, 72); lCore.position.set(-10, 7, -15); g.add(lCore);
  const lTrench = new THREE.PointLight(0xf97316, 4.5, 42); lTrench.position.set(0, -3, -5); g.add(lTrench);

  const hullMat = new THREE.MeshStandardMaterial({ map: makeHullTex(), roughness: 0.44, metalness: 0.72, side: THREE.DoubleSide });
  const darkSteel = new THREE.MeshStandardMaterial({ map: tex?.darkMetal, color: 0x1a202c, roughness: 0.42, metalness: 0.78, side: THREE.DoubleSide });
  const goldTrim = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x784408, emissiveIntensity: 0.25, roughness: 0.26, metalness: 0.9 });
  const floorGrate = new THREE.MeshStandardMaterial({ map: tex?.grateFloor, color: 0x94a3b8, roughness: 0.5, metalness: 0.55 });
  const crimsonVelvet = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.8 });
  const amberGlow = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.24, roughness: 0.1, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false });

  // === 1. SHATTERED IMPACT CRAG & MOLTEN SCAR ===
  const crag = buildSplitCrag(38, rockMat);
  crag.position.set(0, -4, -3); g.add(crag);
  const scar = new THREE.Mesh(new THREE.PlaneGeometry(46, 7.5), new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.42, side: THREE.DoubleSide }));
  scar.rotation.x = -Math.PI / 2; scar.position.set(0, -6.2, -5); g.add(scar);
  // Skyward Amber Salvage Beacon (visible 313m away from Citadel)
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(17, 0.42, 8, 40), amberGlow);
  beaconRing.rotation.x = Math.PI / 2; beaconRing.position.set(0, 35, 0); g.add(beaconRing); anim.beaconRing = beaconRing;
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  beaconBeam.position.set(0, 94, 0); g.add(beaconBeam);

  // === 2. ARRIVAL SALVAGE DOCKING DECK (Y = 26m — SECTOR MAP LANDING) ===
  const dock = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.9, 12), darkSteel);
  dock.position.set(0, 26.0, 6); g.add(dock); floorMeshes.push(dock);
  const dockRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 8, 32), amberGlow);
  dockRim.rotation.x = Math.PI / 2; dockRim.position.set(0, 26.5, 6); g.add(dockRim);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.2), new THREE.MeshBasicMaterial({ map: makePanelTex('SS BYZANTIUM-TITANIC', 'CRASHED STARLINER • 2 SECRETS + MICRO-CORE', '#fbbf24', '#140c04'), side: THREE.DoubleSide }));
  banner.position.set(0, 30.8, -1.5); g.add(banner);
  const homeBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS CITADEL', 'WARP HOME', '#38bdf8', '#06111f') }));
  homeBtn.position.set(-4.2, 27.9, 1.5); homeBtn.rotation.y = 0.35;
  homeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 21.5, label: 'Asteroid Citadel', resetScale: true }) };
  g.add(homeBtn); interactables.push(homeBtn); pokeables.push(homeBtn);
  const boardBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('BOARD BRIDGE', 'DESCEND TO HULL', '#fbbf24', '#140c04') }));
  boardBtn.position.set(4.2, 27.9, 1.5); boardBtn.rotation.y = -0.35;
  boardBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ORIGIN.x + 8, y: ORIGIN.y + 1.4, z: ORIGIN.z + 3, label: 'Starliner Bridge', resetScale: true }) };
  g.add(boardBtn); interactables.push(boardBtn); pokeables.push(boardBtn);

  // === 3. BOW HALF: GRAND PROMENADE & CRACKED BRIDGE ATRIUM (LOCAL X=+8, Z=+6) ===
  const bow = new THREE.Group(); bow.position.set(8, 1.0, 6); g.add(bow);
  // Main Walkable Promenade Deck
  const bowFloor = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.6, 22), floorGrate);
  bowFloor.position.set(0, -0.3, 2); bow.add(bowFloor); floorMeshes.push(bowFloor);
  // Luxury Crimson Carpet Runner down the Promenade
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 18.5), crimsonVelvet);
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.03, 2); bow.add(carpet);
  // Curved Hull Ribs & Torn Ceiling Plating (open at rear Z=-9 for fly-in)
  for (let rz = -7; rz <= 9; rz += 4) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.38, 8, 22, Math.PI), darkSteel);
    rib.position.set(0, 0.2, rz); bow.add(rib);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.08, 6, 20, Math.PI), rz % 8 === 0 ? goldTrim : amberGlow);
    trim.position.set(0, 0.2, rz); bow.add(trim);
  }
  // Lower Side Hull Walls with Portholes
  [-6.3, 6.3].forEach(sx => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 21), hullMat);
    sw.position.set(sx, 2.2, 2); bow.add(sw);
  });
  // Pointed Golden Armored Prow + Panoramic Cracked Bridge Viewport at Z=+13
  const prowKeel = new THREE.Mesh(new THREE.ConeGeometry(7.2, 10, 4), hullMat);
  prowKeel.rotation.set(Math.PI / 2, Math.PI / 4, 0); prowKeel.position.set(0, 0.5, 16.5); bow.add(prowKeel);
  const bridgeGlass = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 4.4), glassMat);
  bridgeGlass.position.set(0, 3.6, 12.6); bow.add(bridgeGlass);
  // Captain's Chair, Helm Console & Spinning Holographic Star-Globe
  const helm = new THREE.Group(); helm.position.set(0, 0, 8.2); bow.add(helm);
  helm.add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 1.05, 8), darkSteel).translateY(0.52));
  helm.add(new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 24), goldTrim).rotateX(Math.PI / 2).translateY(1.06));
  const hGlobe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 1), new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true }));
  hGlobe.position.y = 2.0; helm.add(hGlobe); anim.holoGlobe = hGlobe;
  // Captain's Chair
  const chair = new THREE.Group(); chair.position.set(0, 0, 5.2); bow.add(chair);
  chair.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.46, 0.9), crimsonVelvet).translateY(0.45));
  chair.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.25, 0.22), crimsonVelvet).translateY(1.1).translateZ(-0.38));
  chair.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 0.35, 8), goldTrim).translateY(0.18));
  // Warning Emergency Beacons
  [-4.5, 4.5].forEach(bx => bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), redGlow).translateX(bx).translateY(5.6).translateZ(8.5)));

  // Interactive 3-Page Black-Box Flight Recorder Terminal
  const WRECK_LOGS = [
    { t: 'BLACK BOX 01 / 03 • MAYDAY', l: ['Vessel: Luxury Starliner SS BYZANTIUM-TITANIC.', 'Midshipman Frame reporting: Saboteur dropped our', 'shields right as three rogue meteors struck amidships.', 'Hull sheared clean in two across this asteroid trench.'] },
    { t: 'BLACK BOX 02 / 03 • CORE BREACH', l: ['Cross the twisted catwalk into the Stern Engine Bay.', 'Our Mainframe Logic Rack cracked open on impact —', 'a Time-Tech Shrink Emitter is mounted beside the vent.', 'Shrink to 14% to inspect the living micro-circuit city!'] },
    { t: 'BLACK BOX 03 / 03 • SEALED VAULTS', l: ['TWO EMERGENCY BULKHEADS LOCKED ON IMPACT:', '• Stowaway Hatch: Fly UNDER the Bow Prow keel ledge.', '• Vault 0 Hatch: Fly INSIDE the giant hollow Starboard', '  Exhaust Thruster Bell at the rear of the Stern Bay.'] }
  ];
  let logIdx = 0;
  const logMat = new THREE.MeshBasicMaterial({ map: makeLogTex(WRECK_LOGS[0].t, WRECK_LOGS[0].l), side: THREE.DoubleSide });
  const logScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.52), logMat);
  logScreen.position.set(-4.2, 2.1, 4.5); logScreen.rotation.y = 0.72;
  logScreen.userData = {
    isButton: true,
    onActivate: () => {
      logIdx = (logIdx + 1) % WRECK_LOGS.length;
      logMat.map?.dispose(); logMat.map = makeLogTex(WRECK_LOGS[logIdx].t, WRECK_LOGS[logIdx].l); logMat.needsUpdate = true;
      onSound?.(680, 0.07);
    }
  };
  bow.add(logScreen); interactables.push(logScreen); pokeables.push(logScreen);

  // === 4. TWISTED EMERGENCY CATWALK ACROSS THE IMPACT TRENCH ===
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 16.5), floorGrate);
  catwalk.position.set(-1.2, 0.8, -5.2); catwalk.rotation.y = 0.82; catwalk.rotation.z = 0.05;
  g.add(catwalk); floorMeshes.push(catwalk);
  const catRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 16.2), amberGlow);
  catRail.position.set(-2.5, 1.9, -4.1); catRail.rotation.y = 0.82; g.add(catRail);

  // === 5. STERN HALF: SPARKING WARP CORE ENGINE BAY (LOCAL X=-10, Z=-15) ===
  const stern = new THREE.Group(); stern.position.set(-10, 0.5, -15); g.add(stern);
  const stFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.65, 18), floorGrate);
  stFloor.position.y = -0.32; stern.add(stFloor); floorMeshes.push(stFloor);
  // Broken Rear Hull Walls & Ribs
  for (let rz = -7; rz <= 7; rz += 4.6) {
    const sRib = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.42, 8, 20, Math.PI), darkSteel);
    sRib.position.set(0, 0.2, rz); stern.add(sRib);
  }
  const backBulk = new THREE.Mesh(new THREE.BoxGeometry(16.2, 8.6, 0.5), hullMat);
  backBulk.position.set(0, 4.3, -9.2); stern.add(backBulk);
  // Exposed Pulsing Anti-Gravity Warp Core in the center of the Engine Bay
  const coreCol = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 11.5, 16), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.58 }));
  coreCol.position.set(0, 5.6, -2.5); stern.add(coreCol);
  [2.2, 4.8, 7.4].forEach((ry, idx) => {
    const rg = new THREE.Mesh(new THREE.TorusGeometry(2.35 + idx * 0.25, 0.16, 8, 32), idx % 2 === 0 ? cyanGlow : amberGlow);
    rg.rotation.x = Math.PI / 2 + (idx === 1 ? 0.22 : -0.18); rg.position.set(0, ry, -2.5);
    stern.add(rg); anim.coreRings.push(rg);
  });
  // Giant 7m-Wide Hollow Starboard Exhaust Thruster Bell (Secret Door #2 hides INSIDE!)
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 2.8, 7.2, 16, 1, true), darkSteel);
  bell.rotation.x = Math.PI / 2; bell.position.set(-7.5, 3.2, -9.5); stern.add(bell);
  const bellRim = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.16, 8, 28), amberGlow);
  bellRim.position.set(-7.5, 3.2, -5.9); stern.add(bellRim);
  const bellFloor = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.3, 6.8), floorGrate);
  bellFloor.position.set(-7.5, 0.4, -9.2); stern.add(bellFloor); floorMeshes.push(bellFloor);

  // === 6. SHRINK RAY MICRO-WORLD: SUB-QUANTUM CIRCUITRY CORE (14% SCALE!) ===
  const chipRoot = new THREE.Group(); chipRoot.position.set(4.8, 0, 2.2); stern.add(chipRoot);
  // Cracked-open Mainframe Rack Housing with tiny 0.45m micro-portal arch
  const rackBox = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 3.6), darkSteel);
  rackBox.position.set(0, 1.6, -1.8); chipRoot.add(rackBox);
  // Hollow Front Bay where the microchip city sits
  const chipFloor = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 3.4), new THREE.MeshStandardMaterial({ map: makeCircuitTex(), emissive: 0x0e7490, emissiveIntensity: 0.55 }));
  chipFloor.position.set(0, 0.05, 0.2); chipRoot.add(chipFloor); floorMeshes.push(chipFloor);
  const microGate = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 18, Math.PI), cyanGlow);
  microGate.position.set(0, 0.08, 1.92); chipRoot.add(microGate);
  const chipSign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), new THREE.MeshBasicMaterial({ map: makePanelTex('MICRO-CIRCUIT BAY', 'SHRINK TO 14% TO ENTER', '#22d3ee', '#04121c'), side: THREE.DoubleSide }));
  chipSign.position.set(0, 0.86, 1.98); chipRoot.add(chipSign);
  createShrinkButton({ parent: chipRoot, interactables, pokeables, pos: new THREE.Vector3(-2.4, 0, 1.8), rotY: 0.35, label: 'SHRINK RAY', onAction });
  // Towering Gold-Trace Capacitor Monoliths & Fiber-Optic Data Bridges inside the Micro-Bay
  [[-1.1, 0.8], [1.1, 0.8], [-1.1, -0.7], [1.1, -0.7], [-0.45, -1.1], [0.45, -1.1]].forEach(([cx, cz], i) => {
    const capH = 0.55 + (i % 3) * 0.24;
    chipRoot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, capH, 10), i % 2 === 0 ? darkSteel : goldTrim).translateX(cx).translateY(0.08 + capH / 2).translateZ(cz));
    chipRoot.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 6, 14), i % 2 === 0 ? cyanGlow : amberGlow).rotateX(Math.PI / 2).translateX(cx).translateY(0.08 + capH).translateZ(cz));
  });
  // Centerpiece Golden Gallifreyan CPU Chip + Hovering Micro-Cybermat Drone
  const cpu = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.52), goldTrim); cpu.position.set(0, 0.15, 0.05); chipRoot.add(cpu);
  const cybermat = new THREE.Group(); cybermat.position.set(0, 0.42, 0.05); chipRoot.add(cybermat);
  cybermat.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.18, 6, 10), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })).rotateZ(Math.PI / 2));
  cybermat.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), redGlow).translateX(0.12));
  anim.cybermat = cybermat;
  const microGrowBtn = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex('GROW 100%', 'NORMAL SIZE', '#fde047', '#1a1105') }));
  microGrowBtn.position.set(0, 0.26, -1.25); microGrowBtn.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  chipRoot.add(microGrowBtn); interactables.push(microGrowBtn); pokeables.push(microGrowBtn);

  // Floating Zero-G Hull Debris Chunks orbiting the crash site
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, rad = 22 + (i % 4) * 5.5;
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(2.4 + (i % 3), 0.35, 1.8 + (i % 2)), i % 2 === 0 ? hullMat : goldTrim);
    chunk.position.set(Math.cos(a) * rad, 8 + (i % 5) * 4.2, Math.sin(a) * rad);
    chunk.rotation.set(i * 0.6, i * 0.9, i * 0.4);
    chunk.userData = { rx: 0.12 + (i % 3) * 0.08, ry: 0.15 + (i % 2) * 0.1 };
    g.add(chunk); anim.debris.push(chunk);
  }

  // === 7. SECRET DOOR #1 (UNDER BOW PROW KEEL) -> POCKET 3/12: TITANIC STAR-DUST LOUNGE ===
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 5.2), floorGrate);
  ledge.position.set(8, -5.6, 17.5); g.add(ledge); floorMeshes.push(ledge);
  const secret1World = new THREE.Vector3(ORIGIN.x + 8, ORIGIN.y - 5.4, ORIGIN.z + 15.8);
  const pocket1Pos = new THREE.Vector3(260, -420, -160);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: secret1World, doorRotY: 0,
    pocketPos: pocket1Pos, secretId: 'wreck_secret_titanic',
    doorHint: 'STOWAWAY HATCH', roomTitle: 'Astrid Star-Dust Salon', accent: '#fde047', onAction
  });
  const p1 = new THREE.Group(); p1.position.copy(pocket1Pos); roomGroup.add(p1);
  const p1Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), crimsonVelvet); p1Fl.position.y = -0.15; p1.add(p1Fl); floorMeshes.push(p1Fl);
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x1a0d08, roughness: 0.65, side: THREE.BackSide })).translateY(3.1));
  p1.add(new THREE.PointLight(0xfde047, 5.8, 16).translateY(4.5));
  // Golden Heavenly Host Angel Statue on a Marble Pedestal
  const host = new THREE.Group(); host.position.set(0, 0, -2.0); p1.add(host);
  host.add(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.8, 10), darkSteel).translateY(0.4));
  host.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 2.0, 10), goldTrim).translateY(1.8));
  host.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), goldTrim).translateY(3.05));
  host.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 20), amberGlow).rotateX(Math.PI / 2).translateY(3.48));
  [-0.75, 0.75].forEach(wx => { const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.08), goldTrim); w.position.set(wx, 2.35, -0.22); w.rotation.z = wx > 0 ? -0.35 : 0.35; host.add(w); });
  const p1Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeLogTex('SECRET 3/12 • STARSHIP TITANIC', ['"Allons-y, Alonso!" — Midshipman Frame', 'Golden Host Guard offline. Astrid\'s star-dust', 'still shimmers across the galaxy in eternal flight.', 'You found the Under-Prow Stowaway Secret!'], '#fde047', '#1a0e04'), side: THREE.DoubleSide }));
  p1Plaque.position.set(0, 4.1, -4.95); p1.add(p1Plaque);

  // === 8. SECRET DOOR #2 (INSIDE STARBOARD THRUSTER BELL) -> POCKET 4/12: BYZANTIUM VAULT 0 ===
  const secret2World = new THREE.Vector3(ORIGIN.x - 17.5, ORIGIN.y + 1.0, ORIGIN.z - 27.2);
  const pocket2Pos = new THREE.Vector3(300, -420, -160);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: secret2World, doorRotY: 0,
    pocketPos: pocket2Pos, secretId: 'wreck_secret_angel',
    doorHint: 'VAULT 0 HATCH', roomTitle: 'Byzantium Vault 0', accent: '#f43f5e', onAction
  });
  const p2 = new THREE.Group(); p2.position.copy(pocket2Pos); roomGroup.add(p2);
  const p2Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), floorGrate); p2Fl.position.y = -0.15; p2.add(p2Fl); floorMeshes.push(p2Fl);
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x0d0f18, roughness: 0.78, side: THREE.BackSide })).translateY(3.1));
  const vLight = new THREE.PointLight(0xf43f5e, 5.2, 16); vLight.position.set(0, 4.6, -1.2); p2.add(vLight); anim.strobeLights.push(vLight);
  // Quantum Containment Cage holding a Stone Weeping Angel
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.92, metalness: 0.05 });
  const angel = new THREE.Group(); angel.position.set(0, 0, -1.8); p2.add(angel);
  angel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 1.9, 10), stoneMat).translateY(0.95));
  angel.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), stoneMat).translateY(2.12));
  [-0.14, 0.14].forEach(hx => angel.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.16), stoneMat).translateX(hx).translateY(2.04).translateZ(0.18)));
  [-0.7, 0.7].forEach(wx => { const wg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.65, 0.12), stoneMat); wg.position.set(wx, 1.55, -0.3); wg.rotation.z = wx > 0 ? -0.42 : 0.42; angel.add(wg); });
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 3.4, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true }));
  cage.position.set(0, 1.7, -1.8); p2.add(cage); anim.angelCage = cage;
  const p2Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeLogTex('SECRET 4/12 • BYZANTIUM VAULT 0', ['WARNING: QUANTUM-LOCKED ENTITY CONTAINED.', '"Don\'t blink. Blink and you\'re dead.', 'That which holds the image of an Angel', 'becomes itself an Angel." — Thruster Secret Found!'], '#f43f5e', '#1a060b'), side: THREE.DoubleSide }));
  p2Plaque.position.set(0, 4.3, -4.95); p2.add(p2Plaque);

  return {
    update: (now, dt) => {
      if (anim.beaconRing) anim.beaconRing.rotation.z -= dt * 0.3;
      if (anim.holoGlobe) anim.holoGlobe.rotation.y += dt * 0.45;
      if (anim.angelCage) anim.angelCage.rotation.y += dt * 0.25;
      anim.coreRings.forEach((r, i) => { r.rotation.z += dt * (i % 2 === 0 ? 0.95 : -1.25); });
      anim.debris.forEach(d => { d.rotation.x += dt * d.userData.rx; d.rotation.y += dt * d.userData.ry; });
      if (anim.cybermat) {
        const t = now * 0.0022;
        anim.cybermat.position.set(Math.cos(t) * 0.72, 0.42 + Math.sin(t * 2) * 0.08, Math.sin(t) * 0.72);
        anim.cybermat.rotation.y = -t;
      }
      anim.strobeLights.forEach((l, i) => { l.intensity = 4.2 + Math.sin(now * 0.008 + i * 2.1) * 1.8; });
    }
  };
}