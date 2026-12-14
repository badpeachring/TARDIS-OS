import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createSecretDoorPair, createShrinkButton } from './sector-core.js?v=71';

const ORIGIN = new THREE.Vector3(20, 125, 290);

function makeVelvetLogTex(title, lines, accent = '#ec4899', bg = '#160510') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 768, 420);
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 748, 400);
  ctx.fillStyle = 'rgba(236,72,153,0.12)'; ctx.fillRect(14, 14, 740, 68);
  ctx.fillStyle = accent; ctx.font = '900 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText(title, 28, 58);
  ctx.fillStyle = '#fdf2f8'; ctx.font = 'bold 23px sans-serif';
  lines.forEach((ln, i) => ctx.fillText(ln, 28, 128 + i * 48));
  ctx.fillStyle = '#f9a8d4'; ctx.font = 'bold 18px monospace';
  ctx.fillText('TAP VELVET CONSOLE FOR NEXT VIP ENTRY', 28, 386);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeTuftedVelvetTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 30, 256, 256, 320);
  g.addColorStop(0, '#500724'); g.addColorStop(0.6, '#2e0415'); g.addColorStop(1, '#14020a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(244,114,182,0.18)'; ctx.lineWidth = 3;
  for (let i = -512; i <= 1024; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 512, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, 512); ctx.lineTo(i + 512, 0); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(250,204,21,0.55)';
  for (let y = 32; y < 512; y += 64) {
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}

function buildVelvetShell(radius, isTop, mat) {
  const geo = isTop
    ? new THREE.SphereGeometry(radius, 22, 12, 0.72, Math.PI * 1.54, 0.38, Math.PI * 0.36)
    : new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.11 - z * 0.09) * Math.cos(y * 0.12 + x * 0.07);
    const s = 1 + n * 0.14;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildStAndrewsFrame(leatherMat, goldMat, neonMat) {
  const f = new THREE.Group();
  f.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 1.6), leatherMat).translateY(0.16));
  const beamGeo = new THREE.BoxGeometry(0.24, 3.1, 0.18);
  const b1 = new THREE.Mesh(beamGeo, leatherMat); b1.position.set(0, 1.75, 0); b1.rotation.z = 0.62; f.add(b1);
  const b2 = new THREE.Mesh(beamGeo, leatherMat); b2.position.set(0, 1.75, 0); b2.rotation.z = -0.62; f.add(b2);
  // Brass cuff rings at the four X-frame tips
  [[-0.82, 2.85], [0.82, 2.85], [-0.82, 0.65], [0.82, 0.65]].forEach(([cx, cy]) => {
    f.add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 16), goldMat).translateX(cx).translateY(cy).translateZ(0.14));
  });
  // Subtle neon backlight halo behind frame
  f.add(new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.05, 8, 28), neonMat).translateY(1.75).translateZ(-0.28));
  return f;
}

export function buildVelvetSanctum({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const g = new THREE.Group();
  g.position.copy(ORIGIN);
  roomGroup.add(g);
  const anim = { beaconRing: null, chandelier: null, swings: [], sparkles: null, discoBall: null, trophy: null, vortexBand: null, moodLight: null };

  // Moody Crimson, Hot-Magenta & Warm Rose-Gold Penthouse Lighting
  const lMain = new THREE.PointLight(0xec4899, 6.2, 92); lMain.position.set(0, 15, 0); g.add(lMain); anim.moodLight = lMain;
  const lDais = new THREE.PointLight(0xfbbf24, 4.6, 48); lDais.position.set(0, 6.5, -2); g.add(lDais);
  const lBar = new THREE.PointLight(0xf43f5e, 4.8, 44); lBar.position.set(-14, 4.5, -5); g.add(lBar);
  const lEast = new THREE.PointLight(0xc084fc, 4.4, 44); lEast.position.set(14, 4.5, 4); g.add(lEast);

  const shellRockMat = new THREE.MeshStandardMaterial({ color: 0x160918, roughness: 0.88, metalness: 0.18, flatShading: true, side: THREE.DoubleSide });
  const velvetFloorMat = new THREE.MeshStandardMaterial({ map: makeTuftedVelvetTex(), roughness: 0.82, metalness: 0.12 });
  const crimsonPlush = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.72, metalness: 0.08 });
  const darkLeather = new THREE.MeshStandardMaterial({ color: 0x18101c, roughness: 0.34, metalness: 0.38 });
  const roseGold = new THREE.MeshStandardMaterial({ color: 0xe5a96b, emissive: 0x7c2d12, emissiveIntensity: 0.25, roughness: 0.24, metalness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x784408, emissiveIntensity: 0.28, roughness: 0.22, metalness: 0.92 });
  const silkDrape = new THREE.MeshStandardMaterial({ color: 0xbe185d, emissive: 0x4c0519, emissiveIntensity: 0.35, transparent: true, opacity: 0.56, side: THREE.DoubleSide });
  const pinkGlow = new THREE.MeshBasicMaterial({ color: 0xec4899 });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const goldGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // === 1. HOLLOW AMETHYST-OBSIDIAN PENTHOUSE ASTEROID & BEACON ===
  const bowl = buildVelvetShell(44, false, shellRockMat); bowl.position.y = 10; g.add(bowl);
  const dome = buildVelvetShell(43, true, shellRockMat); dome.position.y = 12; dome.rotation.y = 2.6; g.add(dome);
  // Outer Glowing Rose-Quartz Crystal Spires jutting from the asteroid
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const cMat = new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xec4899 : 0xc084fc, emissive: i % 2 === 0 ? 0x9d174d : 0x6b21a8, emissiveIntensity: 0.85, roughness: 0.2 });
    const sp = new THREE.Mesh(new THREE.ConeGeometry(2.3, 13, 5), cMat);
    sp.position.set(Math.cos(a) * 40, -5 + (i % 4) * 5.5, Math.sin(a) * 40);
    sp.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15); g.add(sp);
  }
  // Skyward Hot-Magenta Beacon (visible 316m away from Citadel)
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(18, 0.42, 8, 40), pinkGlow);
  beaconRing.rotation.x = Math.PI / 2; beaconRing.position.set(0, 35, 0); g.add(beaconRing); anim.beaconRing = beaconRing;
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  beaconBeam.position.set(0, 94, 0); g.add(beaconBeam);

  // === 2. ARRIVAL VIP OVERLOOK DECK (Y = 26m — SECTOR MAP ARRIVAL) ===
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.9, 12), darkLeather);
  deck.position.set(0, 26.0, 6); g.add(deck); floorMeshes.push(deck);
  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 8, 32), pinkGlow);
  deckRim.rotation.x = Math.PI / 2; deckRim.position.set(0, 26.5, 6); g.add(deckRim);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 3.2), new THREE.MeshBasicMaterial({ map: makePanelTex('THE VELVET SANCTUM', '51ST-CENTURY LOUNGE • 2 SECRETS + CABARET BOX', '#ec4899', '#160510'), side: THREE.DoubleSide }));
  banner.position.set(0, 30.8, -1.5); g.add(banner);
  const homeBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS CITADEL', 'WARP HOME', '#fbbf24', '#140d05') }));
  homeBtn.position.set(-4.2, 27.9, 1.5); homeBtn.rotation.y = 0.35;
  homeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 21.5, label: 'Asteroid Citadel', resetScale: true }) };
  g.add(homeBtn); interactables.push(homeBtn); pokeables.push(homeBtn);
  const dropBtn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('ENTER SANCTUM', 'DESCEND 26m', '#ec4899', '#1a0411') }));
  dropBtn.position.set(4.2, 27.9, 1.5); dropBtn.rotation.y = -0.35;
  dropBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ORIGIN.x, y: ORIGIN.y + 0.4, z: ORIGIN.z + 12, label: 'Velvet Sanctum Floor', resetScale: true }) };
  g.add(dropBtn); interactables.push(dropBtn); pokeables.push(dropBtn);

  // === 3. MAIN TUFTED VELVET FLOOR & CENTERPIECE CRIMSON CANOPY DAIS ===
  const mainFl = new THREE.Mesh(new THREE.CylinderGeometry(31, 33, 1.2, 24), velvetFloorMat);
  mainFl.position.y = -0.6; g.add(mainFl); floorMeshes.push(mainFl);
  // Centerpiece Circular Canopy Lounge Bed (X=0, Z=-2)
  const dais = new THREE.Group(); dais.position.set(0, 0, -2); g.add(dais);
  const dBase = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.55, 24), darkLeather); dBase.position.y = 0.275; dais.add(dBase); floorMeshes.push(dBase);
  dais.add(new THREE.Mesh(new THREE.TorusGeometry(5.7, 0.10, 8, 36), pinkGlow).rotateX(Math.PI / 2).translateY(0.56));
  // Plush Circular Crimson Mattress & Scattered Pillows
  dais.add(new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.9, 0.65, 24), crimsonPlush).translateY(0.85));
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * Math.PI * 2;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.34, 0.62), p % 2 === 0 ? darkLeather : roseGold);
    pil.position.set(Math.cos(pa) * 2.75, 1.28, Math.sin(pa) * 2.75); pil.rotation.y = -pa; dais.add(pil);
  }
  // Four Rose-Gold Canopy Columns + Draped Silk Curtains + Crown Halo
  for (let c = 0; c < 4; c++) {
    const ca = (c / 4) * Math.PI * 2 + Math.PI / 4;
    dais.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7.6, 10), roseGold).translateX(Math.cos(ca) * 4.9).translateY(4.3).translateZ(Math.sin(ca) * 4.9));
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 7.0), silkDrape);
    drape.position.set(Math.cos(ca) * 4.75, 4.3, Math.sin(ca) * 4.75); drape.rotation.y = -ca + Math.PI / 2; dais.add(drape);
  }
  dais.add(new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.16, 8, 32), roseGold).rotateX(Math.PI / 2).translateY(8.05));
  // Spinning Neon-Crimson & Rose-Gold Chandelier suspended overhead
  const chand = new THREE.Group(); chand.position.set(0, 11.2, -2); g.add(chand); anim.chandelier = chand;
  [3.6, 2.2, 1.0].forEach((r, idx) => {
    chand.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 8, 32), idx % 2 === 0 ? pinkGlow : goldGlow).rotateX(Math.PI / 2).translateY(-idx * 0.75));
  });
  chand.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), redGlow).translateY(-2.2));

  // === 4. TWO SUSPENDED ZERO-G VELVET SWINGS & TWO ST. ANDREW'S X-FRAMES ===
  // Arched Gilded Truss spanning over the South-East & South-West Swing Lounges
  [[-11.5, 4.5, 0.45], [11.5, -8.5, -0.55]].forEach(([sx, sz, ry], idx) => {
    const sg = new THREE.Group(); sg.position.set(sx, 0, sz); sg.rotation.y = ry; g.add(sg);
    // Arch Truss Frame
    sg.add(new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.18, 8, 22, Math.PI), roseGold).translateY(2.8));
    [-3.4, 3.4].forEach(px => sg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.8, 8), roseGold).translateX(px).translateY(1.4)));
    // Swaying Velvet Swing Rig
    const pivot = new THREE.Group(); pivot.position.set(0, 6.1, 0); sg.add(pivot);
    [-0.75, 0.75].forEach(cx => pivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.5, 6), goldMat).translateX(cx).translateY(-2.25)));
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.92), crimsonPlush).translateY(-4.5));
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 0.96), pinkGlow).translateY(-4.64));
    pivot.userData = { phase: idx * 2.1 }; anim.swings.push(pivot);
  });
  // Flanking St. Andrew's X-Frame Stages on North-West & North-East Alcoves
  [[-15.5, -12.5, 0.65], [16.0, -11.5, -0.68]].forEach(([fx, fz, ry]) => {
    const xf = buildStAndrewsFrame(darkLeather, goldMat, redGlow);
    xf.position.set(fx, 0, fz); xf.rotation.y = ry; g.add(xf);
  });

  // === 5. CAPTAIN JACK'S 51ST-CENTURY VIP BAR (WEST WING) ===
  const bar = new THREE.Group(); bar.position.set(-14.5, 0, -2.5); bar.rotation.y = Math.PI / 2; g.add(bar);
  bar.add(new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.15, 1.1), darkLeather).translateY(0.58));
  bar.add(new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 1.3), roseGold).translateY(1.18));
  bar.add(new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.08, 0.08), pinkGlow).translateY(0.15).translateZ(0.58));
  // Glowing Back-Bar Bottle Wall (hides Secret Door #1 directly behind it!)
  bar.add(new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 0.35), darkLeather).translateY(1.8).translateZ(-2.6));
  const bCols = [0xec4899, 0x38bdf8, 0xfde047, 0xc084fc, 0x34d399];
  for (let b = 0; b < 10; b++) {
    const bm = new THREE.MeshStandardMaterial({ color: bCols[b % bCols.length], emissive: bCols[b % bCols.length], emissiveIntensity: 0.9, roughness: 0.15 });
    bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 8), bm).translateX(-2.4 + b * 0.52).translateY(2.15).translateZ(-2.3));
  }
  const barSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.85), new THREE.MeshBasicMaterial({ map: makePanelTex('CAPTAIN JACK VIP BAR', '51ST CENTURY SPIRITS • NO MONSTERS', '#ec4899', '#1a0411'), side: THREE.DoubleSide }));
  barSign.position.set(0, 3.9, -2.35); bar.add(barSign);
  // 4 Velvet Bar Stools
  [-2.4, -0.8, 0.8, 2.4].forEach(sx => {
    bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 8), roseGold).translateX(sx).translateY(0.39).translateZ(1.1));
    bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.12, 12), crimsonPlush).translateX(sx).translateY(0.8).translateZ(1.1));
  });

  // === 6. INTERACTIVE 3-PAGE CAPTAIN JACK HARKNESS LORE TERMINAL ===
  const VELVET_LOGS = [
    { t: 'HARKNESS VIP LOG 01 / 03 • WELCOME', l: ['"Hello. Captain Jack Harkness. And who might YOU be?"', 'Every Time Agent needs a private penthouse at the edge', 'of two colliding black holes. Zero gravity makes the', 'velvet swings twice as fun — just watch the chandelier.'] },
    { t: 'HARKNESS VIP LOG 02 / 03 • CABARET BOX', l: ['See that giant gilded music box on the East Lounge floor?', 'A 51st-century miniaturization lounge sits inside.', 'Tap the Shrink Ray right beside its neon arch to drop', 'to 14% scale and catch the micro disco show inside!'] },
    { t: 'HARKNESS VIP LOG 03 / 03 • FINAL 2 SECRETS', l: ['TWO PRIVATE VIP SUITES HIDDEN IN THIS SANCTUM:', '• Torchwood Vault: Slip behind the VIP Bar\'s glowing', '  bottle wall on the far West side (Secret 11/12).', '• Architect Suite: Fly 14.5m UP to the high North Balcony!'] }
  ];
  let logIdx = 0;
  const logMat = new THREE.MeshBasicMaterial({ map: makeVelvetLogTex(VELVET_LOGS[0].t, VELVET_LOGS[0].l), side: THREE.DoubleSide });
  const logScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.65), logMat);
  logScreen.position.set(0, 2.2, 8.6); logScreen.rotation.y = Math.PI;
  logScreen.userData = {
    isButton: true,
    onActivate: () => {
      logIdx = (logIdx + 1) % VELVET_LOGS.length;
      logMat.map?.dispose(); logMat.map = makeVelvetLogTex(VELVET_LOGS[logIdx].t, VELVET_LOGS[logIdx].l); logMat.needsUpdate = true;
      onSound?.(780, 0.07);
    }
  };
  g.add(logScreen); interactables.push(logScreen); pokeables.push(logScreen);

  // === 7. SHRINK RAY MICRO-WORLD: THE VELVET CABARET MUSIC BOX (14% SCALE!) ===
  const boxRoot = new THREE.Group(); boxRoot.position.set(14.5, 0, 4.5); boxRoot.rotation.y = -Math.PI / 2; g.add(boxRoot);
  const boxWall = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 3.4, 8, 1, true, 0.34, Math.PI * 1.78), crimsonPlush);
  boxWall.position.y = 1.7; boxWall.rotation.y = -0.34; boxRoot.add(boxWall);
  boxRoot.add(new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.22, 8), roseGold).translateY(3.45));
  const boxArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 18, Math.PI), pinkGlow);
  boxArch.position.set(0, 0.06, 2.55); boxRoot.add(boxArch);
  const boxSign = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.36), new THREE.MeshBasicMaterial({ map: makePanelTex('CABARET MUSIC BOX', 'SHRINK TO 14% TO ENTER', '#ec4899', '#1a0411'), side: THREE.DoubleSide }));
  boxSign.position.set(0, 0.85, 2.6); boxRoot.add(boxSign);
  createShrinkButton({ parent: boxRoot, interactables, pokeables, pos: new THREE.Vector3(-2.5, 0, 2.5), rotY: 0.45, label: 'SHRINK RAY', onAction });
  // Micro Cabaret Stage, Mini Velvet Curtains & Spinning Disco Ball!
  const cabFl = new THREE.Mesh(new THREE.CircleGeometry(2.55, 16), velvetFloorMat); cabFl.rotation.x = -Math.PI / 2; cabFl.position.y = 0.04; boxRoot.add(cabFl); floorMeshes.push(cabFl);
  boxRoot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.14, 16), darkLeather).translateY(0.11).translateZ(-0.55));
  boxRoot.add(new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.02, 8, 24), goldGlow).rotateX(Math.PI / 2).translateY(0.19).translateZ(-0.55));
  // Tiny Spotlight Beams & Spinning Disco Ball overhead
  const disco = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xec4899, emissiveIntensity: 0.65, metalness: 1, roughness: 0.1, flatShading: true }));
  disco.position.set(0, 1.35, -0.55); boxRoot.add(disco); anim.discoBall = disco;
  const microClubSign = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.32), new THREE.MeshBasicMaterial({ map: makePanelTex('CAPTAIN\'S CLUB', 'TINY VIP STAGE', '#fde047', '#1a0411'), side: THREE.DoubleSide }));
  microClubSign.position.set(0, 0.72, -1.65); boxRoot.add(microClubSign);
  const microGrow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex('GROW 100%', 'NORMAL SIZE', '#fde047', '#1a1105') }));
  microGrow.position.set(0, 0.26, -1.72); microGrow.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  boxRoot.add(microGrow); interactables.push(microGrow); pokeables.push(microGrow);

  // Floating Rose-Gold & Magenta Champagne Sparkle Motes
  const spCount = 210, spPos = new Float32Array(spCount * 3);
  for (let i = 0; i < spCount; i++) { spPos[i * 3] = (Math.random() - 0.5) * 52; spPos[i * 3 + 1] = 0.8 + Math.random() * 26; spPos[i * 3 + 2] = (Math.random() - 0.5) * 52; }
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  anim.sparkles = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0xf9a8d4, size: 0.32, transparent: true, opacity: 0.78 }));
  g.add(anim.sparkles);

  // === 8. SECRET DOOR #1 (BEHIND VIP BAR BOTTLE WALL) -> POCKET 11/12: TORCHWOOD VIP VAULT ===
  const s1World = new THREE.Vector3(ORIGIN.x - 19.2, ORIGIN.y + 0.1, ORIGIN.z - 2.5);
  const p1Pos = new THREE.Vector3(20, -420, 290);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s1World, doorRotY: Math.PI / 2,
    pocketPos: p1Pos, secretId: 'velvet_secret_torchwood',
    doorHint: 'VIP BACKROOM', roomTitle: 'Torchwood 51st-Century Vault', accent: '#38bdf8', onAction
  });
  const p1 = new THREE.Group(); p1.position.copy(p1Pos); roomGroup.add(p1);
  const p1Fl = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.3, 10.6), darkLeather); p1Fl.position.y = -0.15; p1.add(p1Fl); floorMeshes.push(p1Fl);
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 10.6), new THREE.MeshStandardMaterial({ color: 0x0a0d1c, roughness: 0.72, side: THREE.BackSide })).translateY(3.1));
  p1.add(new THREE.PointLight(0x38bdf8, 4.8, 16).translateX(-2).translateY(4.4));
  p1.add(new THREE.PointLight(0xec4899, 4.4, 16).translateX(2).translateY(4.4));
  // Pedestal 1: Captain Jack's Vortex Manipulator Wrist Strap
  p1.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.1, 10), darkLeather).translateX(-1.8).translateY(0.55).translateZ(-1.8));
  const vBand = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 20), roseGold); vBand.position.set(-1.8, 1.45, -1.8); p1.add(vBand); anim.vortexBand = vBand;
  // Pedestal 2: Iconic Glowing Torchwood Specimen Jar (The Doctor's Hand!)
  p1.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.1, 10), darkLeather).translateX(1.8).translateY(0.55).translateZ(-1.8));
  p1.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 14), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8, transparent: true, opacity: 0.55 })).translateX(1.8).translateY(1.55).translateZ(-1.8));
  p1.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.10), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })).translateX(1.8).translateY(1.5).translateZ(-1.8));
  const p1Plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ map: makeVelvetLogTex('SECRET 11/12 • TORCHWOOD VIP VAULT', ['"Cheap and nasty time travel." — Vortex Manipulator', 'Specimen Jar #10: Always bubbles when the TARDIS', 'lands nearby. Restricted to 51st-Century VIPs only.', 'You found the Behind-the-Bar Secret!'], '#38bdf8', '#070c1a'), side: THREE.DoubleSide }));
  p1Plaque.position.set(0, 4.3, -4.95); p1.add(p1Plaque);

  // === 9. SECRET DOOR #2 (HIGH 14.5m NORTH CHANDELIER BALCONY) -> POCKET 12/12: ARCHITECT'S SECRET SUITE ===
  const balc = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.7, 6.4), velvetFloorMat);
  balc.position.set(0, 14.2, -21.2); g.add(balc); floorMeshes.push(balc);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.14, 0.14), goldGlow).translateY(15.3).translateZ(-18.1));
  const s2World = new THREE.Vector3(ORIGIN.x, ORIGIN.y + 14.6, ORIGIN.z - 23.6);
  const p2Pos = new THREE.Vector3(60, -420, 290);
  createSecretDoorPair({
    roomGroup, interactables, pokeables,
    doorPos: s2World, doorRotY: 0,
    pocketPos: p2Pos, secretId: 'velvet_secret_architect',
    doorHint: 'PRIVATE SUITE', roomTitle: 'The Architect Secret Getaway', accent: '#fde047', onAction
  });
  const p2 = new THREE.Group(); p2.position.copy(p2Pos); roomGroup.add(p2);
  const p2Fl = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 11.4), velvetFloorMat); p2Fl.position.y = -0.15; p2.add(p2Fl); floorMeshes.push(p2Fl);
  p2.add(new THREE.Mesh(new THREE.BoxGeometry(11.4, 6.8, 11.4), new THREE.MeshStandardMaterial({ color: 0x100816, roughness: 0.65, side: THREE.BackSide })).translateY(3.3));
  p2.add(new THREE.PointLight(0xfde047, 5.8, 18).translateY(4.8));
  p2.add(new THREE.PointLight(0xec4899, 4.2, 16).translateY(2.2).translateZ(-2));
  // Centerpiece 12-Star Galaxy Architect Trophy Hologram
  const trophy = new THREE.Group(); trophy.position.set(0, 2.2, -1.8); p2.add(trophy); anim.trophy = trophy;
  trophy.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), goldGlow));
  trophy.add(new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 8, 32), pinkGlow).rotateX(0.6));
  trophy.add(new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.05, 8, 32), cyanGlow).rotateY(0.8));
  p2.add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 0.95, 12), goldMat).translateY(0.48).translateZ(-1.8));
  const p2Plaque = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.3), new THREE.MeshBasicMaterial({ map: makeVelvetLogTex('SECRET 12/12 • THE ARCHITECT\'S GETAWAY', ['CONGRATULATIONS! YOU FOUND THE FINAL SUITE.', 'All 6 Giant Asteroids & 12 Secret Pocket Rooms', 'across your Deep-Space Archipelago are now live!', 'This entire galaxy is yours to fly, build & relax in.'], '#fde047', '#1a0c04'), side: THREE.DoubleSide }));
  p2Plaque.position.set(0, 4.5, -5.35); p2.add(p2Plaque);

  return {
    update: (now, dt) => {
      if (anim.beaconRing) anim.beaconRing.rotation.z -= dt * 0.28;
      if (anim.chandelier) anim.chandelier.rotation.y += dt * 0.22;
      if (anim.discoBall) anim.discoBall.rotation.y += dt * 1.4;
      if (anim.vortexBand) { anim.vortexBand.rotation.y += dt * 0.8; anim.vortexBand.rotation.x += dt * 0.3; }
      if (anim.trophy) { anim.trophy.rotation.y += dt * 0.55; anim.trophy.position.y = 2.2 + Math.sin(now * 0.0025) * 0.16; }
      if (anim.moodLight) anim.moodLight.intensity = 5.4 + Math.sin(now * 0.002) * 1.1;
      anim.swings.forEach(sw => { sw.rotation.x = Math.sin(now * 0.0014 + sw.userData.phase) * 0.24; });
      if (anim.sparkles) {
        const arr = anim.sparkles.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) { arr[i] += dt * 0.35; if (arr[i] > 26) arr[i] = 0.8; }
        anim.sparkles.geometry.attributes.position.needsUpdate = true;
      }
    }
  };
}