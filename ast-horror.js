import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createSecretDoorPair, createShrinkButton } from './sector-core.js?v=70';

const ORIGIN = new THREE.Vector3(250, -55, 210);

function makeHorrorLogTex(title, lines, accent = '#f43f5e', bg = '#120408') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 768, 420);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 748, 400);
  ctx.fillStyle = 'rgba(244,63,94,0.10)'; ctx.fillRect(14, 14, 740, 68);
  ctx.fillStyle = accent; ctx.font = '900 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText(title, 28, 58);
  ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 23px sans-serif';
  lines.forEach((ln, i) => ctx.fillText(ln, 28, 128 + i * 48));
  ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace';
  ctx.fillText('TAP BLOOD-STAINED TERMINAL FOR NEXT TAPE', 28, 386);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeTallyWallTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#141118'); g.addColorStop(0.5, '#1d1721'); g.addColorStop(1, '#0d0a10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  // Cracked crypt stone masonry
  ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 5;
  for (let y = 0; y < 512; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  for (let x = 0; x < 512; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  // Scratchy Silence Tally Mark Clusters (||||/) etched everywhere
  ctx.strokeStyle = 'rgba(248,250,252,0.58)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  for (let cl = 0; cl < 18; cl++) {
    const bx = 26 + (cl % 6) * 80 + (cl % 3) * 6, by = 36 + Math.floor(cl / 6) * 155 + (cl % 2) * 24;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath(); ctx.moveTo(bx + k * 9, by); ctx.lineTo(bx + k * 9 - 2, by + 34); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(bx - 5, by + 30); ctx.lineTo(bx + 34, by + 4); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(244,63,94,0.42)'; ctx.font = '900 22px monospace';
  ctx.fillText('COUNT THE SHADOWS', 24, 246);
  ctx.fillText('DO NOT BLINK', 290, 412);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}

function buildCryptShell(radius, isTop, mat) {
  const geo = isTop
    ? new THREE.SphereGeometry(radius, 22, 12, 0.72, Math.PI * 1.54, 0.38, Math.PI * 0.36)
    : new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.13 + z * 0.11) * Math.cos(y * 0.12 - x * 0.09);
    const s = 1 + n * 0.16;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildAngelStatue(stoneMat) {
  const a = new THREE.Group();
  a.add(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 0.5, 8), stoneMat).translateY(0.25));
  a.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.64, 2.0, 10), stoneMat).translateY(1.5));
  a.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), stoneMat).translateY(2.74));
  [-0.14, 0.14].forEach(hx => a.add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.36, 0.16), stoneMat).translateX(hx).translateY(2.68).translateZ(0.18)));
  [-0.78, 0.78].forEach(wx => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.8, 0.12), stoneMat);
    w.position.set(wx, 2.1, -0.3); w.rotation.z = wx > 0 ? -0.44 : 0.44; a.add(w);
  });
  return a;
}

export function buildHorrorCatacomb({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const g = new THREE.Group();
  g.position.copy(ORIGIN);
  roomGroup.add(g);
  const anim = { flickers: [], angels: [], beaconRing: null, dust: null, eyeDrive: null, pitSeal: null, droid: null };

  // Creepy Flickering Crimson & Sodium-Amber Crypt Lighting
  const lMain = new THREE.PointLight(0xf43f5e, 5.2, 85); lMain.position.set(0, 16, 0); g.add(lMain); anim.flickers.push({ l: lMain, base: 4.5, spd: 0.007, amp: 1.8 });
  const lWest = new THREE.PointLight(0xf59e0b, 4.4, 42); lWest.position.set(-14, 5, -4); g.add(lWest); anim.flickers.push({ l: lWest, base: 3.2, spd: 0.019, amp: 2.6 });
  const lPit = new THREE.PointLight(0xdc2626, 5.0, 36); lPit.position.set(0, -5, -2); g.add(lPit); anim.flickers.push({ l: lPit, base: 4.0, spd: 0.005, amp: 1.5 });
  const lEast = new THREE.PointLight(0xa855f7, 3.8, 36); lEast.position.set(13, 4.5, 2); g.add(lEast);

  const cryptRockMat = new THREE.MeshStandardMaterial({ color: 0x130d14, roughness: 0.92, metalness: 0.14, flatShading: true, side: THREE.DoubleSide });
  const tallyWallMat = new THREE.MeshStandardMaterial({ map: makeTallyWallTex(), roughness: 0.85, metalness: 0.15 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x1e1a24, roughness: 0.88, metalness: 0.18 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.78 });
  const angelStone = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
  const darkIron = new THREE.MeshStandardMaterial({ map: tex?.darkMetal, color: 0x18181b, roughness: 0.48, metalness: 0.8 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.82 });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const amberGlow = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x020204, transparent: true, opacity: 0.86, side: THREE.DoubleSide });

  // === 1. HOLLOW OBSIDIAN-AND-BONE CATACOMB ASTEROID SHELL ===
  const lowerBowl = buildCryptShell(44, false, cryptRockMat); lowerBowl.position.y = 10; g.add(lowerBowl);
  const upperVault = buildCryptShell(43, true, cryptRockMat); upperVault.position.y = 12; upperVault.rotation.y = 0.6; g.add(upperVault);
  // Outer Crimson Obsidian Horns protruding into space
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(2.3, 14, 5), new THREE.MeshStandardMaterial({ color: 0x260811, emissive: 0x9f1239, emissiveIntensity: 0.65, roughness: 0.4 }));
    horn.position.set(Math.cos(a) * 40, -5 + (i % 4) * 6, Math.sin(a) * 40);
    horn.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15); g.add(horn);
  }
  // Skyward Crimson Beacon (visible 331m away from Citadel)
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(18, 0.42, 8, 40), redGlow);
  beaconRing.rotation.x = Math.PI / 2; beaconRing.position.set(0, 35, 0); g.add(beaconRing); anim.beaconRing = beaconRing;
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
  beaconBeam.position.set(0, 94, 0); g.add(beaconBeam);

  // === 2. ARRIVAL CRYPT OVERLOOK DECK (Y = 26m — SECTOR MAP ARRIVAL) ===
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.9, 12), darkIron);
  deck.position.set(0, 26.0, 6); g.add(deck); floorMeshes.push(deck);
  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 8, 32), redGlow);
  deckRim.rotation.x = Math.PI / 2; deckRim.position.set(0, 26.5, 6); g.add(deckRim);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 3.2), new THREE.MeshBasicMaterial({ map: makePanelTex('THE HORROR CATACOMB', 'SHADOW LABYRINTH • 2 SECRETS + SHRINK TUNNEL', '#f43f5e', '#140409'), side: THREE.DoubleSide }));
  banner.position.set(0, 30.8, -1.5); g.add(banner);
  const homeBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS CITADEL', 'WARP HOME', '#fbbf24', '#140d05') }));
  homeBtn.position.set(-4.2, 27.9, 1.5); homeBtn.rotation.y = 0.35;
  homeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 21.5, label: 'Asteroid Citadel', resetScale: true }) };
  g.add(homeBtn); interactables.push(homeBtn); pokeables.push(homeBtn);
  const dropBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('ENTER CRYPT', 'DESCEND 26m', '#f43f5e', '#1a0409') }));
  dropBtn.position.set(4.2, 27.9, 1.5); dropBtn.rotation.y = -0.35;
  dropBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ORIGIN.x, y: ORIGIN.y + 0.4, z: ORIGIN.z + 12, label: 'Catacomb Nave', resetScale: true }) };
  g.add(dropBtn); interactables.push(dropBtn); pokeables.push(dropBtn);

  // === 3. CRYPT NAVE FLOOR WITH OPEN SUNKEN OSSUARY PIT (Y = -7.5m) ===
  // 4 Floor Slabs framing a 9m x 9m open Ossuary Pit in the center (X=0, Z=-2)
  [[-16, -2, 23, 52], [16, -2, 23, 52], [0, 14, 10, 23], [0, -18, 10, 23]].forEach(([fx, fz, fw, fd]) => {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(fw, 1.0, fd), darkStone);
    sl.position.set(fx, -0.5, fz); g.add(sl); floorMeshes.push(sl);
  });
  // Shattered Iron Grate Bars partially spanning the Pit Rim
  for (let bx = -4; bx <= 4; bx += 2) {
    if (bx === 0) continue; // Wide gap to drop straight down!
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 8.8), darkIron).translateX(bx).translateY(-0.08).translateZ(-2));
  }
  const pitRim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.3, 0.3), redGlow); pitRim.position.set(0, 0.08, 2.5); g.add(pitRim);
  // Sunken Ossuary Pit Floor (Y = -7.5m — Secret Door #1 hides down here!)
  const pitFl = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.8, 11.5), darkStone);
  pitFl.position.set(0, -7.9, -2); g.add(pitFl); floorMeshes.push(pitFl);
  // Eerie Bone Pillars lining the Pit Walls
  [[-4.8, -6.5], [4.8, -6.5], [-4.8, 2.2], [4.8, 2.2]].forEach(([px, pz]) => {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 7.6, 8), boneMat).translateX(px).translateY(-3.8).translateZ(pz));
  });

  // === 4. SILENCE TALLY-MARK STONE LABYRINTH WALLS & GOTHIC ARCHES ===
  const WALLS = [
    [-11, -12, 12, 7.5, 0.9, 0], [11, -12, 12, 7.5, 0.9, 0],
    [-21, -2, 0.9, 7.5, 22, 0],  [21, -2, 0.9, 7.5, 22, 0],
    [-9, 8, 10, 7.5, 0.9, 0],    [9, 8, 10, 7.5, 0.9, 0]
  ];
  WALLS.forEach(([wx, wz, ww, wh, wd]) => {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), tallyWallMat).translateX(wx).translateY(wh / 2).translateZ(wz));
  });
  // Towering Gothic Vault Rib Arches soaring over the Catacomb
  [-14, -4, 6].forEach(az => {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.55, 8, 24, Math.PI), darkStone);
    arch.position.set(0, 0.5, az); g.add(arch);
  });

  // === 5. VASHTA NERADA DOUBLE-SHADOW WING & CRACKED SPACESUIT SKELETON (WEST WING) ===
  const suit = new THREE.Group(); suit.position.set(-16.5, 0, -4.5); suit.rotation.y = 1.1; g.add(suit);
  const suitMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
  suit.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.45), suitMat).translateY(0.65));
  suit.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })).translateY(1.38));
  // Glowing Skull inside the cracked visor!
  suit.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfef3c7 })).translateY(1.38).translateZ(0.14));
  // Eerie DOUBLE SHADOWS stretching away across the stone floor
  [-0.38, 0.38].forEach(ang => {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 4.8), shadowMat);
    sh.rotation.x = -Math.PI / 2; sh.rotation.z = ang; sh.position.set(Math.sin(ang) * 2.1, 0.04, 2.5); suit.add(sh);
  });
  const suitSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.72), new THREE.MeshBasicMaterial({ map: makePanelTex('WHO TURNED OUT', 'THE LIGHTS? (2 SHADOWS)', '#fbbf24', '#160903'), side: THREE.DoubleSide }));
  suitSign.position.set(0, 2.3, 0); suit.add(suitSign);

  // === 6. THREE CREEPING WEEPING ANGEL STATUES IN CRYPT ALCOVES ===
  [[-15, 3, 2.2], [15, -8, -1.8], [-12, -16, 0.5]].forEach(([ax, az, ry], idx) => {
    const ang = buildAngelStatue(angelStone);
    ang.position.set(ax, 0, az); ang.rotation.y = ry;
    ang.userData = { baseY: ry, phase: idx * 1.9 };
    g.add(ang); anim.angels.push(ang);
  });

  // === 7. INTERACTIVE 3-PAGE HORROR EXPEDITION TERMINAL ===
  const HORROR_LOGS = [
    { t: 'CRYPT TAPE 01 / 03 • TALLY MARKS', l: ['Day 3: We keep waking up with black marker tally marks', 'scratched across our forearms and the stone corridors.', 'Nobody remembers drawing them. Whatever lives in', 'these vaults erases itself the instant you look away.'] },
    { t: 'CRYPT TAPE 02 / 03 • THE RAT-TUNNEL', l: ['We hear metallic ticking inside the East Mausoleum.', 'The iron floor grate is only 16 inches tall — too small', 'to crawl inside. Use the Shrink Ray beside the grate', 'to drop to 14% scale and see what\'s ticking in there.'] },
    { t: 'CRYPT TAPE 03 / 03 • 2 FORBIDDEN VAULTS', l: ['DO NOT OPEN EITHER SEALED CHAMBER:', '• Confessional Hatch: Drop straight down through the', '  broken center floor grate into the Ossuary Pit (-7.5m).', '• Abyss Airlock: Fly 16m UP to the North Belfry Rafters.'] }
  ];
  let logIdx = 0;
  const logMat = new THREE.MeshBasicMaterial({ map: makeHorrorLogTex(HORROR_LOGS[0].t, HORROR_LOGS[0].l), side: THREE.DoubleSide });
  const logScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.65), logMat);
  logScreen.position.set(0, 2.1, 8.2); logScreen.rotation.y = Math.PI;
  logScreen.userData = {
    isButton: true,
    onActivate: () => {
      logIdx = (logIdx + 1) % HORROR_LOGS.length;
      logMat.map?.dispose(); logMat.map = makeHorrorLogTex(HORROR_LOGS[logIdx].t, HORROR_LOGS[logIdx].l); logMat.needsUpdate = true;
      onSound?.(290, 0.09, 'sawtooth');
    }
  };
  g.add(logScreen); interactables.push(logScreen); pokeables.push(logScreen);

  // === 8. SHRINK RAY MICRO-WORLD: THE CLOCKWORK RAT-TUNNEL (14% SCALE!) ===
  const ratRoot = new THREE.Group(); ratRoot.position.set(14.5, 0, 2.5); ratRoot.rotation.y = -Math.PI / 2; g.add(ratRoot);
  // Cracked Stone Mausoleum Enclosure with tiny 0.44m arched rat-tunnel opening at +Z
  const mausWall = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.8, 4.2, 12, 1, true, 0.34, Math.PI * 1.78), darkStone);
  mausWall.position.y = 2.1; mausWall.rotation.y = -0.34; ratRoot.add(mausWall);
  ratRoot.add(new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.2, 8), darkIron).translateY(5.3));
  const ratArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 18, Math.PI), redGlow);
  ratArch.position.set(0, 0.06, 2.65); ratRoot.add(ratArch);
  const ratSign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), new THREE.MeshBasicMaterial({ map: makePanelTex('CLOCKWORK TUNNEL', 'SHRINK TO 14% TO ENTER', '#f43f5e', '#1a0409'), side: THREE.DoubleSide }));
  ratSign.position.set(0, 0.85, 2.7); ratRoot.add(ratSign);
  createShrinkButton({ parent: ratRoot, interactables, pokeables, pos: new THREE.Vector3(-2.5, 0, 2.6), rotY: 0.45, label: 'SHRINK RAY', onAction });
  // Micro-Crypt Interior: Tiny Bone Pillars, Red Lanterns & Spinning Clockwork Repair Droid!
  const ratFl = new THREE.Mesh(new THREE.CircleGeometry(2.55, 16), darkStone); ratFl.rotation.x = -Math.PI / 2; ratFl.position.y = 0.04; ratRoot.add(ratFl); floorMeshes.push(ratFl);
  [[-1.1, 1.0], [1.1, 1.0], [-1.1, -0.8], [1.1, -0.8]].forEach(([px, pz]) => {
    ratRoot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.72, 6), boneMat).translateX(px).translateY(0.4).translateZ(pz));
    ratRoot.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), redGlow).translateX(px).translateY(0.8).translateZ(pz));
  });
  const droid = new THREE.Group(); droid.position.set(0, 0.06, -0.2); ratRoot.add(droid);
  droid.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.48, 8), new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.6 })).translateY(0.24));
  droid.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), boneMat).translateY(0.58));
  droid.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 16), brassMat).translateY(0.32).translateZ(0.16));
  anim.droid = droid;
  const microGrow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex('GROW 100%', 'NORMAL SIZE', '#fde047', '#1a1105') }));
  microGrow.position.set(0, 0.24, -1.75); microGrow.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  ratRoot.add(microGrow); interactables.push(microGrow); pokeables.push(microGrow);

  // Drifting Crimson Ash Motes
  const dCount = 190, dPos = new Float32Array(dCount * 3);
  for (let i = 0; i < dCount; i++) { dPos[i * 3] = (Math.random() - 0.5) * 52; dPos[i * 3 + 1] = -6 + Math.random() * 30; dPos[i * 3 + 2] = (Math.random() - 0.5) * 52; }
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  anim.dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0xfb7185, size: 0.28, transparent: true, opacity: 0.72 }));
  g.add(anim.dust);

  // === 9. SECRET DOOR #1 (SUNKEN OSSUARY PIT Y=-7.5m) -> POCKET 7/12: THE SILENCE CONFESSIONAL ===
  const s1World = new THREE.Vector3(ORIGIN.x, ORIGIN.y - 7.45, ORIGIN.z - 6.8);
  const p1Pos = new THREE.Vector3(250, -420, 210);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s1World, doorRotY: 0,
    pocketPos: p1Pos, secretId: 'horror_secret_silence',
    doorHint: 'CONFESSIONAL', roomTitle: 'The Silence Confessional', accent: '#e2e8f0', onAction
  });
  const p1 = new THREE.Group(); p1.position.copy(p1Pos); roomGroup.add(p1);
  const p1Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), darkIron); p1Fl.position.y = -0.15; p1.add(p1Fl); floorMeshes.push(p1Fl);
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ map: makeTallyWallTex(), roughness: 0.85, side: THREE.BackSide })).translateY(3.1));
  p1.add(new THREE.PointLight(0x94a3b8, 5.2, 16).translateY(4.5));
  // Floating Eye-Drive Hologram Ring + Tall Shadowy Silence Monolith
  const mono = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.5 })); mono.position.set(0, 1.4, -2.1); p1.add(mono);
  p1.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), boneMat).translateY(3.05).translateZ(-2.1));
  const eyeDrv = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 8, 28), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); eyeDrv.position.set(0, 2.5, -2.1); p1.add(eyeDrv); anim.eyeDrive = eyeDrv;
  const p1Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeHorrorLogTex('SECRET 7/12 • SILENCE CONFESSIONAL', ['"Silence will fall when the question is asked."', 'EYE-DRIVE ACTIVE: Memory lock engaged.', 'If you see tally marks on your arm, DO NOT BLINK.', 'You found the Sunken Ossuary Pit Secret!'], '#e2e8f0', '#090b10'), side: THREE.DoubleSide }));
  p1Plaque.position.set(0, 4.3, -4.95); p1.add(p1Plaque);

  // === 10. SECRET DOOR #2 (HIGH NORTH BELFRY RAFTERS Y=+16.5m) -> POCKET 8/12: THE IMPOSSIBLE PIT ===
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.7, 6.4), darkStone);
  belfry.position.set(0, 16.2, -21.5); g.add(belfry); floorMeshes.push(belfry);
  const belRim = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.12, 6, 20), redGlow); belRim.rotation.x = Math.PI / 2; belRim.position.set(0, 16.6, -21.5); g.add(belRim);
  const s2World = new THREE.Vector3(ORIGIN.x, ORIGIN.y + 16.6, ORIGIN.z - 23.8);
  const p2Pos = new THREE.Vector3(290, -420, 210);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s2World, doorRotY: 0,
    pocketPos: p2Pos, secretId: 'horror_secret_pit',
    doorHint: 'ABYSS SEAL', roomTitle: 'The Impossible Planet Pit', accent: '#f97316', onAction
  });
  const p2 = new THREE.Group(); p2.position.copy(p2Pos); roomGroup.add(p2);
  const p2Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), darkIron); p2Fl.position.y = -0.15; p2.add(p2Fl); floorMeshes.push(p2Fl);
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x160504, roughness: 0.8, side: THREE.BackSide })).translateY(3.1));
  p2.add(new THREE.PointLight(0xf97316, 6.0, 16).translateY(2.2));
  // Glowing Ancient Trapdoor Seal over a Fiery Crimson Abyss
  const seal = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 10, 36), amberGlow); seal.rotation.x = Math.PI / 2; seal.position.set(0, 0.12, -1.6); p2.add(seal); anim.pitSeal = seal;
  p2.add(new THREE.Mesh(new THREE.CircleGeometry(2.5, 28), new THREE.MeshBasicMaterial({ color: 0xb91c1c, transparent: true, opacity: 0.72 })).rotateX(-Math.PI / 2).translateY(0.06).translateZ(-1.6));
  const p2Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeHorrorLogTex('SECRET 8/12 • THE IMPOSSIBLE PIT', ['"The Beast and his armies shall rise from the pit."', 'WARNING: Gravity funnel stabilized above Krop Tor.', 'Unreadable pre-universe runes glowing red-hot.', 'You found the High Belfry Rafters Secret!'], '#f97316', '#1a0602'), side: THREE.DoubleSide }));
  p2Plaque.position.set(0, 4.3, -4.95); p2.add(p2Plaque);

  return {
    update: (now, dt) => {
      if (anim.beaconRing) anim.beaconRing.rotation.z -= dt * 0.28;
      if (anim.eyeDrive) { anim.eyeDrive.rotation.y += dt * 0.7; anim.eyeDrive.rotation.x += dt * 0.35; }
      if (anim.pitSeal) anim.pitSeal.rotation.z += dt * 0.32;
      if (anim.droid) anim.droid.rotation.y += dt * 0.85;
      anim.flickers.forEach((f, i) => {
        const st = Math.sin(now * f.spd + i * 2.3) * Math.cos(now * f.spd * 2.7);
        f.l.intensity = Math.max(0.4, f.base + st * f.amp);
      });
      anim.angels.forEach(a => { a.rotation.y = a.userData.baseY + Math.sin(now * 0.0008 + a.userData.phase) * 0.28; });
      if (anim.dust) {
        const arr = anim.dust.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) { arr[i] += dt * 0.45; if (arr[i] > 24) arr[i] = -6; }
        anim.dust.geometry.attributes.position.needsUpdate = true;
      }
    }
  };
}