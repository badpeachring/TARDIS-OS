import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { buildGalaxyBackdrop } from './galaxy-backdrop.js?v=64';
import { buildSectorShell } from './sector-core.js?v=71';

let cachedCitadelTex = null, cachedRockTex = null, cachedSkyTex = null;

function getEclipseSkyTex() {
  if (cachedSkyTex) return cachedSkyTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, '#02040a');
  bg.addColorStop(0.42, '#070c1c');
  bg.addColorStop(0.54, '#13162b');
  bg.addColorStop(0.66, '#090b16');
  bg.addColorStop(1.0, '#020307');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 512);
  // Subtle deep cosmic mist bands (moody slate-blue & ancient gold)
  const mists = [
    [260, 225, 290, 'rgba(30,64,120,0.28)'],
    [640, 240, 310, 'rgba(56,36,92,0.22)'],
    [460, 210, 220, 'rgba(180,120,38,0.16)']
  ];
  mists.forEach(([x, y, r, col]) => {
    const rg = ctx.createRadialGradient(x, y, 8, x, y, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, 1024, 512);
  });
  // Distant divine golden eclipse corona high over the citadel
  const ec = ctx.createRadialGradient(280, 145, 18, 280, 145, 125);
  ec.addColorStop(0.0, 'rgba(5,7,14,0.98)');
  ec.addColorStop(0.24, 'rgba(5,7,14,0.98)');
  ec.addColorStop(0.30, 'rgba(254,240,138,0.88)');
  ec.addColorStop(0.45, 'rgba(217,119,6,0.34)');
  ec.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = ec; ctx.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { shared: true };
  cachedSkyTex = t; return t;
}

function getCitadelWallTex() {
  if (cachedCitadelTex) return cachedCitadelTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#0c101a'); g.addColorStop(0.5, '#171e2e'); g.addColorStop(1, '#090d16');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  // Dark carved basalt blocks with subtle burnished gold seams
  ctx.strokeStyle = 'rgba(212,160,70,0.22)'; ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  for (let x = 0; x < 512; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  // Tall gothic lancet windows in warm divine gold & pale starlight
  for (let col = 0; col < 4; col++) {
    const cx = 64 + col * 128, isGold = col % 2 === 0;
    for (let row = 0; row < 2; row++) {
      const wy = 44 + row * 256;
      ctx.fillStyle = '#050811';
      ctx.beginPath(); ctx.moveTo(cx - 21, wy + 172); ctx.lineTo(cx - 21, wy + 46); ctx.quadraticCurveTo(cx, wy - 12, cx + 21, wy + 46); ctx.lineTo(cx + 21, wy + 172); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = isGold ? '#d4a046' : '#64748b'; ctx.lineWidth = 4; ctx.stroke();
      const wg = ctx.createLinearGradient(cx, wy, cx, wy + 172);
      wg.addColorStop(0, isGold ? 'rgba(253,224,71,0.90)' : 'rgba(186,230,253,0.82)');
      wg.addColorStop(0.55, isGold ? 'rgba(217,119,6,0.42)' : 'rgba(56,189,248,0.28)');
      wg.addColorStop(1, 'rgba(10,15,28,0.12)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.moveTo(cx - 13, wy + 164); ctx.lineTo(cx - 13, wy + 52); ctx.quadraticCurveTo(cx, wy + 6, cx + 13, wy + 52); ctx.lineTo(cx + 13, wy + 164); ctx.closePath(); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); t.anisotropy = 4; t.userData = { shared: true };
  cachedCitadelTex = t; return t;
}

function getRockTex() {
  if (cachedRockTex) return cachedRockTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141720'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 6 + Math.random() * 28;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(8,10,15,0.52)' : 'rgba(51,65,85,0.20)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.userData = { shared: true };
  cachedRockTex = t; return t;
}

function makeWaterfallTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 256, 0);
  bg.addColorStop(0.0, 'rgba(14,116,144,0.18)');
  bg.addColorStop(0.22, 'rgba(56,189,248,0.68)');
  bg.addColorStop(0.50, 'rgba(224,242,254,0.88)');
  bg.addColorStop(0.78, 'rgba(56,189,248,0.68)');
  bg.addColorStop(1.0, 'rgba(14,116,144,0.18)');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 95; i++) {
    const x = 18 + Math.random() * 220, y = Math.random() * 512, h = 45 + Math.random() * 140;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(125,211,252,0.38)';
    ctx.fillRect(x, y, 2 + Math.random() * 6, h);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2.4);
  return t;
}

function makePoolTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const rg = ctx.createRadialGradient(256, 256, 20, 256, 256, 250);
  rg.addColorStop(0.0, '#67e8f9');
  rg.addColorStop(0.38, '#0e7490');
  rg.addColorStop(0.82, '#083344');
  rg.addColorStop(1.0, '#041824');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(224,242,254,0.22)'; ctx.lineWidth = 3;
  for (let r = 34; r < 245; r += 26) { ctx.beginPath(); ctx.arc(256, 256, r, 0, Math.PI * 2); ctx.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makePadDeckTex(accentHex) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d'), cx = 256, cy = 256;
  ctx.fillStyle = '#0b101d'; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(212,160,70,0.22)'; ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke(); }
  ctx.strokeStyle = accentHex; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(cx, cy, 224, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 5; ctx.setLineDash([28, 18]);
  ctx.beginPath(); ctx.arc(cx, cy, 172, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = accentHex; ctx.font = '900 128px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('H', cx, cy + 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function buildSculptedAsteroid(radius, detail, flatTopRadius, keelDepth, rockMat) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const h = Math.sin(x * 0.14 + z * 0.11) * Math.cos(y * 0.15 + x * 0.08);
    const rHoriz = Math.hypot(x, z);
    if (y > 0) {
      if (rHoriz < flatTopRadius) { y = -0.35 + h * 0.18; }
      else { const edgeT = Math.min(1, (rHoriz - flatTopRadius) / (radius * 0.65)); y = -0.35 - edgeT * 3.8 + h * 2.4; }
    } else {
      y = y * (keelDepth / radius) + h * 3.8;
      x *= 1 + h * 0.16; z *= 1 + h * 0.16;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, rockMat);
}

export function buildAsteroidHome({ scene, roomGroup, graph, tex, buildPoliceBox, lockAlpha, sealRoomBackdrop, onAction, onSound }) {
  sealRoomBackdrop(scene, roomGroup, 0x03030a, 0.00042, 1180);
  const interactables = [], pokeables = [], floorMeshes = [], chalkboards = [];
  const anim = { halos: [], shards: null, beacons: [], fallTex: null, cliffTex: null, poolTex: null, mist: null };
  const galaxy = buildGalaxyBackdrop(roomGroup);

  // Dark God-Like Fortress Lighting (dramatic gold key + cool starlight rim + luminous pool bounce)
  roomGroup.add(new THREE.HemisphereLight(0x94b8e8, 0x101322, 1.2));
  const goldSun = new THREE.DirectionalLight(0xffdca0, 1.75); goldSun.position.set(-70, 125, 85); roomGroup.add(goldSun);
  const rimIce = new THREE.DirectionalLight(0x38bdf8, 1.05); rimIce.position.set(115, 55, -95); roomGroup.add(rimIce);
  const plazaLight = new THREE.PointLight(0xfbbf24, 3.8, 46); plazaLight.position.set(0, 8.5, 11); roomGroup.add(plazaLight);
  const coreLight = new THREE.PointLight(0xf59e0b, 4.6, 62); coreLight.position.set(0, 24, -18); roomGroup.add(coreLight);
  const poolLight = new THREE.PointLight(0x22d3ee, 4.8, 36); poolLight.position.set(-12.5, 4.2, -1.5); roomGroup.add(poolLight);
  const spireLight = new THREE.PointLight(0x7dd3fc, 4.2, 75); spireLight.position.set(84, 72, -18); roomGroup.add(spireLight);

  // Dark Obsidian, Basalt & Burnished Gold Materials
  const rockMat = new THREE.MeshStandardMaterial({ map: getRockTex(), roughness: 0.9, metalness: 0.12, flatShading: true });
  const citadelMat = new THREE.MeshStandardMaterial({ map: getCitadelWallTex(), emissive: 0x141826, emissiveIntensity: 0.25, roughness: 0.38, metalness: 0.65 });
  const darkArmor = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x1b2234, roughness: 0.36, metalness: 0.78 });
  const brassTrim = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x784408, emissiveIntensity: 0.28, roughness: 0.24, metalness: 0.9 });
  const floorMetal = new THREE.MeshStandardMaterial({ map: tex.grateFloor, color: 0x7c8aa0, roughness: 0.46, metalness: 0.58 });
  const goldGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const iceGlow = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  const waterGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const glassMat = lockAlpha(new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.35, side: THREE.DoubleSide, depthWrite: false }));

  // === 1. DEEP SPACE STARFIELD & ORBITING ASTEROID SHARDS ===
  const sCount = 1800, sPos = new Float32Array(sCount * 3), sCol = new Float32Array(sCount * 3);
  const cTmp = new THREE.Color(), starPalette = [0xffffff, 0xe2e8f0, 0xfef3c7, 0xbae6fd, 0xcbd5e1];
  for (let i = 0; i < sCount; i++) {
    const u = Math.random(), v = Math.random(), th = u * Math.PI * 2, ph = Math.acos(2 * v - 1), rad = 260 + Math.random() * 165;
    sPos[i * 3] = rad * Math.sin(ph) * Math.cos(th); sPos[i * 3 + 1] = rad * Math.cos(ph); sPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
    cTmp.setHex(starPalette[i % starPalette.length]); sCol[i * 3] = cTmp.r; sCol[i * 3 + 1] = cTmp.g; sCol[i * 3 + 2] = cTmp.b;
  }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  roomGroup.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 1.5, vertexColors: true, fog: false })));

  const shardGeo = new THREE.DodecahedronGeometry(1, 0);
  const shards = new THREE.InstancedMesh(shardGeo, rockMat, 55);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 55; i++) {
    const a = (i / 55) * Math.PI * 2 + (i % 7) * 0.22, rad = 98 + (i % 6) * 26;
    dummy.position.set(22 + Math.cos(a) * rad, -25 + (i % 11) * 14, -14 + Math.sin(a) * rad);
    dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    const sc = 2.2 + (i % 5) * 1.8; dummy.scale.set(sc, sc * 0.7, sc * 1.1); dummy.updateMatrix();
    shards.setMatrixAt(i, dummy.matrix);
  }
  roomGroup.add(shards); anim.shards = shards;

  // === 2. MAIN SCULPTED ASTEROID HOME & EAST SPIRE CRAG ===
  const mainRock = buildSculptedAsteroid(42, 3, 28, 34, rockMat); mainRock.position.set(0, 0, -4); roomGroup.add(mainRock);
  const crysMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.75, roughness: 0.2 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const cr = new THREE.Mesh(new THREE.ConeGeometry(1.4, 7.5, 5), crysMat);
    cr.position.set(Math.cos(a) * 24, -10 - (i % 3) * 4, -4 + Math.sin(a) * 24);
    cr.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); roomGroup.add(cr);
  }
  const eastCrag = buildSculptedAsteroid(24, 2, 16, 42, rockMat); eastCrag.position.set(84, 8, -18); roomGroup.add(eastCrag);

  // === 3. STARLIGHT ARRIVAL PLAZA & TARDIS POLICE BOX ===
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 0.5, 16), floorMetal); plaza.position.set(0, -0.25, 10); roomGroup.add(plaza); floorMeshes.push(plaza);
  const plazaRim = new THREE.Mesh(new THREE.TorusGeometry(20.1, 0.14, 8, 48), brassTrim); plazaRim.rotation.x = Math.PI / 2; plazaRim.position.set(0, 0.05, 10); roomGroup.add(plazaRim);

  const causeway = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.4, 22), floorMetal); causeway.position.set(0, -0.2, -5); roomGroup.add(causeway); floorMeshes.push(causeway);
  [-4.2, 4.2].forEach(x => { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 20), goldGlow); rail.position.set(x, 0.08, -5); roomGroup.add(rail); });

  const tardisDais = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.24, 12), darkArmor); tardisDais.position.set(0, 0.12, 9.5); roomGroup.add(tardisDais);
  const tardisRing = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.06, 8, 32), goldGlow); tardisRing.rotation.x = Math.PI / 2; tardisRing.position.set(0, 0.26, 9.5); roomGroup.add(tardisRing);
  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Capaldi Console', onEnter: () => onAction('return_tardis') });
  pBox.group.position.set(0, 0.24, 9.5); roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

  // === 4. PERMANENT 38m CASCADING WATERFALL & SANCTUARY INFINITY POOL ===
  const wfGroup = new THREE.Group(); roomGroup.add(wfGroup);
  const fallTex = makeWaterfallTex(); anim.fallTex = fallTex;
  const cliffTex = makeWaterfallTex(); cliffTex.repeat.set(1, 1.8); anim.cliffTex = cliffTex;
  const poolTex = makePoolTex(); anim.poolTex = poolTex;
  const fallMat = lockAlpha(new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }));
  const cliffFallMat = lockAlpha(new THREE.MeshBasicMaterial({ map: cliffTex, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));

  // Sculpted Obsidian & Gold Aqueduct Spout jutting from Citadel Mid-Terrace (Y = 38m)
  const spout = new THREE.Group(); spout.position.set(-12.2, 37.6, -7.8); spout.rotation.y = -0.35;
  spout.add(new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.2, 7.2), darkArmor));
  spout.add(new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.28, 7.4), brassTrim).translateY(0.65));
  spout.add(new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.4, 7.3), waterGlow).translateY(0.55));
  wfGroup.add(spout);

  // Main 38-Meter Cascading Waterfall Curtain dropping into the Sanctuary Pool
  const mainFall = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 38.2), fallMat);
  mainFall.position.set(-13.2, 18.9, -4.6); mainFall.rotation.y = -0.35; wfGroup.add(mainFall);
  const innerFall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 38.2), fallMat);
  innerFall.position.set(-13.0, 18.9, -4.8); innerFall.rotation.y = -0.35; wfGroup.add(innerFall);

  // Sanctuary Infinity Pool Basin nestled right beside the Arrival Plaza (walkable rim!)
  const poolGrp = new THREE.Group(); poolGrp.position.set(-13.8, 0, -1.6); wfGroup.add(poolGrp);
  const poolRimWall = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.2, 0.65, 24), darkArmor);
  poolRimWall.position.y = 0.08; poolGrp.add(poolRimWall); floorMeshes.push(poolRimWall);
  const poolGoldRim = new THREE.Mesh(new THREE.TorusGeometry(8.65, 0.14, 8, 36), brassTrim);
  poolGoldRim.rotation.x = Math.PI / 2; poolGoldRim.position.y = 0.42; poolGrp.add(poolGoldRim);
  const poolWater = new THREE.Mesh(new THREE.CircleGeometry(8.15, 28), new THREE.MeshStandardMaterial({ map: poolTex, emissive: 0x0891b2, emissiveIntensity: 0.48, roughness: 0.12, metalness: 0.35 }));
  poolWater.rotation.x = -Math.PI / 2; poolWater.position.y = 0.43; poolGrp.add(poolWater);
  // Foam Splash Ring where the 38m waterfall strikes the pool
  const splashRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 3.1, 24), lockAlpha(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })));
  splashRing.rotation.x = -Math.PI / 2; splashRing.position.set(0.5, 0.46, -2.8); poolGrp.add(splashRing);
  // 4 Golden Sanctuary Lantern Pillars around the pool rim
  [0.2, 1.35, 2.5, 4.9].forEach(pa => {
    const px = Math.cos(pa) * 8.65, pz = Math.sin(pa) * 8.65;
    poolGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.6, 8), darkArmor).translateX(px).translateY(1.3).translateZ(pz));
    poolGrp.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldGlow).translateX(px).translateY(2.85).translateZ(pz));
  });
  // Walkable Stone Pier connecting the Plaza directly to the Pool Overlook
  const poolPier = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 3.6), floorMetal);
  poolPier.position.set(6.2, 0.16, 4.4); poolPier.rotation.y = -0.45; poolGrp.add(poolPier); floorMeshes.push(poolPier);

  // Secondary Abyssal Overflow Spillway plunging off the asteroid cliff into deep space!
  const spillChannel = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.42, 4.0), darkArmor);
  spillChannel.position.set(-23.5, 0.12, -1.6); wfGroup.add(spillChannel);
  const spillWater = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 3.1), new THREE.MeshBasicMaterial({ map: poolTex }));
  spillWater.rotation.x = -Math.PI / 2; spillWater.position.set(-23.5, 0.36, -1.6); wfGroup.add(spillWater);
  const cliffFall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 34), cliffFallMat);
  cliffFall.position.set(-28.9, -16.8, -1.6); cliffFall.rotation.y = -Math.PI / 2; wfGroup.add(cliffFall);

  // Rising Luminous Mist Particles at the Waterfall Splash Basin
  const mistCount = 90, mistPos = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = -13.2 + (Math.random() - 0.5) * 6.5;
    mistPos[i * 3 + 1] = 0.6 + Math.random() * 5.8;
    mistPos[i * 3 + 2] = -4.2 + (Math.random() - 0.5) * 5.2;
  }
  const mistGeo = new THREE.BufferGeometry(); mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  anim.mist = new THREE.Points(mistGeo, lockAlpha(new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.72, transparent: true, opacity: 0.42, depthWrite: false })));
  wfGroup.add(anim.mist);

  // === 5. MAIN DARK GOD-LIKE CITADEL TOWER (96m TALL) ===
  const cit = new THREE.Group(); cit.position.set(0, 0, -18); roomGroup.add(cit);
  const atrFloor = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.5, 0.5, 8), floorMetal); atrFloor.position.y = -0.25; cit.add(atrFloor); floorMeshes.push(atrFloor);
  const keepWallGeo = new THREE.BoxGeometry(9.6, 38, 1.4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, isSouthGate = i === 0;
    const wMesh = new THREE.Mesh(isSouthGate ? new THREE.BoxGeometry(9.6, 28, 1.4) : keepWallGeo, citadelMat);
    wMesh.position.set(Math.sin(a) * 11.4, isSouthGate ? 24 : 19, Math.cos(a) * 11.4); wMesh.rotation.y = a; cit.add(wMesh);
    const ca = a + Math.PI / 8;
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 44, 8), darkArmor); turret.position.set(Math.sin(ca) * 12.6, 22, Math.cos(ca) * 12.6); cit.add(turret);
    const tCap = new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.5, 8), brassTrim); tCap.position.set(Math.sin(ca) * 12.6, 46.7, Math.cos(ca) * 12.6); cit.add(tCap);
    const but = new THREE.Mesh(new THREE.BoxGeometry(1.1, 36, 2.2), darkArmor); but.position.set(Math.sin(ca) * 16.5, 15, Math.cos(ca) * 16.5); but.rotation.order = 'YXZ'; but.rotation.y = ca; but.rotation.x = -0.28; cit.add(but);
    const butGlow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 34, 0.22), i % 2 === 0 ? goldGlow : iceGlow);
    butGlow.position.set(Math.sin(ca) * 17.3, 15.5, Math.cos(ca) * 17.3); butGlow.rotation.order = 'YXZ'; butGlow.rotation.y = ca; butGlow.rotation.x = -0.28; cit.add(butGlow);
  }
  const citCore = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.8, 128, 12, 1, true), lockAlpha(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })));
  citCore.position.y = 64; cit.add(citCore);
  const midDeck = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 14.4, 0.9, 8), floorMetal); midDeck.position.y = 37.55; cit.add(midDeck); floorMeshes.push(midDeck);
  const midTrim = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.18, 8, 32), goldGlow); midTrim.rotation.x = Math.PI / 2; midTrim.position.y = 38.05; cit.add(midTrim);
  const upperKeep = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.6, 34, 8), citadelMat); upperKeep.position.y = 55; cit.add(upperKeep);
  const crownDeck = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 8.2, 0.9, 8), floorMetal); crownDeck.position.y = 71.55; cit.add(crownDeck); floorMeshes.push(crownDeck);
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(9.7, 0.16, 8, 32), iceGlow); crownRing.rotation.x = Math.PI / 2; crownRing.position.y = 72.05; cit.add(crownRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.55, 16, 0.9), brassTrim); rib.position.set(Math.sin(a) * 6.5, 79, Math.cos(a) * 6.5); rib.rotation.order = 'YXZ'; rib.rotation.y = a; rib.rotation.x = 0.42; cit.add(rib);
  }
  const mainNeedle = new THREE.Mesh(new THREE.ConeGeometry(1.4, 16, 8), brassTrim); mainNeedle.position.y = 90; cit.add(mainNeedle);
  const mainBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), goldGlow); mainBeacon.position.y = 98.5; cit.add(mainBeacon); anim.beacons.push(mainBeacon);
  [16.5, 20.5].forEach((r, idx) => {
    const h = new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 8, 48), idx === 0 ? iceGlow : goldGlow);
    h.rotation.x = Math.PI / 2 + (idx === 0 ? 0.12 : -0.14); h.position.y = 62 + idx * 7;
    cit.add(h); anim.halos.push(h);
  });

  // === 6. FIVE ELEVATED LANDING PLATFORMS WITH COVERED WORKSPACE BUILDINGS ===
  const WORKSPACES = [
    { id: 'pad1', name: 'PAD 1: COMMAND DECK',   sub: 'OVERLOOK PAVILION', pos: [-26, 10, 14],  rotY: 0.72,  col: '#fbbf24', hex: 0xfbbf24 },
    { id: 'pad2', name: 'PAD 2: MAKER HANGAR',   sub: 'FABRICATION BAY',   pos: [-36, 24, -18], rotY: 1.57,  col: '#38bdf8', hex: 0x38bdf8 },
    { id: 'pad3', name: 'PAD 3: HOLO ARCHIVE',   sub: 'SKY OBSERVATORY',   pos: [-24, 42, -48], rotY: 2.45,  col: '#a78bfa', hex: 0xa78bfa },
    { id: 'pad4', name: 'PAD 4: LAB FOUNDRY',    sub: 'CHASM TERRACE',     pos: [28, 28, -48],  rotY: -2.42, col: '#34d399', hex: 0x34d399 },
    { id: 'pad5', name: 'PAD 5: SKYWARD LOUNGE', sub: 'HIGH SANCTUARY',    pos: [28, 52, 6],    rotY: -0.78, col: '#f59e0b', hex: 0xf59e0b }
  ];
  WORKSPACES.forEach(ws => {
    const g = new THREE.Group(); g.position.set(ws.pos[0], ws.pos[1], ws.pos[2]); g.rotation.y = ws.rotY;
    const accMat = new THREE.MeshBasicMaterial({ color: ws.hex });
    const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.8, 0.55, 8), new THREE.MeshStandardMaterial({ map: makePadDeckTex(ws.col), roughness: 0.45, metalness: 0.45 }));
    padMesh.position.set(0, -0.275, 6.2); g.add(padMesh); floorMeshes.push(padMesh);
    const padRim = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.12, 8, 24), accMat); padRim.rotation.x = Math.PI / 2; padRim.position.set(0, 0.04, 6.2); g.add(padRim);
    const thr = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.4, 2.2, 8), darkArmor); thr.position.set(0, -1.6, 2.2); g.add(thr);
    const thrGlow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 14), accMat); thrGlow.rotation.x = Math.PI / 2; thrGlow.position.set(0, -2.75, 2.2); g.add(thrGlow);
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.5, 9.4), floorMetal); bFloor.position.set(0, -0.25, -3.2); g.add(bFloor); floorMeshes.push(bFloor);
    const backW = new THREE.Mesh(new THREE.BoxGeometry(11.4, 5.2, 0.45), darkArmor); backW.position.set(0, 2.6, -7.8); g.add(backW);
    [-5.5, 5.5].forEach(sx => {
      const lowW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.4, 9.2), darkArmor); lowW.position.set(sx, 0.7, -3.2); g.add(lowW);
      const topW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.8, 9.2), darkArmor); topW.position.set(sx, 4.8, -3.2); g.add(topW);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 3.0), glassMat); win.position.set(sx, 2.9, -3.2); win.rotation.y = Math.PI / 2; g.add(win);
    });
    const roofMain = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 10.2), darkArmor); roofMain.position.set(0, 5.4, -3.2); g.add(roofMain);
    const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.2, 8.8), darkArmor); roofCrown.position.set(0, 6.2, -3.2); g.add(roofCrown);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.16, 0.16), accMat); roofTrim.position.set(0, 5.4, 1.92); g.add(roofTrim);
    [[-5.6, 1.6], [5.6, 1.6], [-5.6, -7.8], [5.6, -7.8]].forEach(([px, pz]) => {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 6), brassTrim); pil.position.set(px, 3.1, pz); g.add(pil);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.8, 6), accMat); fin.position.set(px, 7.1, pz); g.add(fin);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.35), new THREE.MeshBasicMaterial({ map: makePanelTex(ws.name, ws.sub, ws.col, '#070b14'), side: THREE.DoubleSide }));
    sign.position.set(0, 6.5, 2.02); g.add(sign);
    const homeBtn = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 0.12), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS PLAZA', 'JUMP BACK', '#fbbf24', '#120d08') }));
    homeBtn.position.set(0, 1.65, -7.45);
    homeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 20, label: 'TARDIS Plaza' }) };
    g.add(homeBtn); interactables.push(homeBtn); pokeables.push(homeBtn);
    roomGroup.add(g);
  });

  // === 7. GRAND 56-METER SKYBRIDGE (Y = 38m) ===
  const brGrp = new THREE.Group(); brGrp.position.set(42, 38, -18); roomGroup.add(brGrp);
  const brDeck = new THREE.Mesh(new THREE.BoxGeometry(58, 0.7, 5.6), floorMetal); brDeck.position.y = -0.35; brGrp.add(brDeck); floorMeshes.push(brDeck);
  [-2.75, 2.75].forEach(z => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(58, 0.14, 0.14), iceGlow); rail.position.set(0, 1.05, z); brGrp.add(rail);
    const glassR = new THREE.Mesh(new THREE.PlaneGeometry(58, 1.0), glassMat); glassR.position.set(0, 0.52, z); brGrp.add(glassR);
  });
  const midBalc = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.2, 0.75, 12), floorMetal); midBalc.position.y = -0.34; brGrp.add(midBalc); floorMeshes.push(midBalc);
  const balcRing = new THREE.Mesh(new THREE.TorusGeometry(6.65, 0.12, 8, 32), goldGlow); balcRing.rotation.x = Math.PI / 2; balcRing.position.y = 0.06; brGrp.add(balcRing);
  [-20, -8, 8, 20].forEach(bx => {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.34, 8, 24, Math.PI), darkArmor); arch.rotation.y = Math.PI / 2; arch.position.set(bx, 0, 0); brGrp.add(arch);
    const glowA = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.08, 6, 24, Math.PI), goldGlow); glowA.rotation.y = Math.PI / 2; glowA.position.set(bx, 0, 0); brGrp.add(glowA);
  });

  // === 8. 152m GRAND SPIRE TOWER (EAST CRAG AT X = 84) ===
  const spire = new THREE.Group(); spire.position.set(84, 0, -18); roomGroup.add(spire);
  const spBase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 14.5, 38, 8), citadelMat); spBase.position.y = 19; spire.add(spBase);
  const spDeck1 = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 14.0, 1.0, 8), floorMetal); spDeck1.position.y = 37.5; spire.add(spDeck1); floorMeshes.push(spDeck1);
  const spRim1 = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.18, 8, 32), iceGlow); spRim1.rotation.x = Math.PI / 2; spRim1.position.y = 38.05; spire.add(spRim1);
  const spMid = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 10.4, 48, 8), citadelMat); spMid.position.y = 62; spire.add(spMid);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    const bRib = new THREE.Mesh(new THREE.BoxGeometry(1.2, 52, 2.4), darkArmor); bRib.position.set(Math.sin(a) * 11.8, 62, Math.cos(a) * 11.8); bRib.rotation.order = 'YXZ'; bRib.rotation.y = a; bRib.rotation.x = -0.14; spire.add(bRib);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.26, 86, 0.26), goldGlow); vein.position.set(Math.sin(a) * 8.4, 82, Math.cos(a) * 8.4); spire.add(vein);
  }
  const spDeck2 = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 10.2, 1.0, 8), floorMetal); spDeck2.position.y = 85.5; spire.add(spDeck2); floorMeshes.push(spDeck2);
  const spRim2 = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.16, 8, 32), goldGlow); spRim2.rotation.x = Math.PI / 2; spRim2.position.y = 86.05; spire.add(spRim2);
  const spTop = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 7.2, 42, 8), citadelMat); spTop.position.y = 107; spire.add(spTop);
  const apexDeck = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.8, 1.0, 8), floorMetal); apexDeck.position.y = 127.5; spire.add(apexDeck); floorMeshes.push(apexDeck);
  const apexRim = new THREE.Mesh(new THREE.TorusGeometry(8.3, 0.16, 8, 32), iceGlow); apexRim.rotation.x = Math.PI / 2; apexRim.position.y = 128.05; spire.add(apexRim);
  const apexNeedle = new THREE.Mesh(new THREE.ConeGeometry(1.8, 24, 8), brassTrim); apexNeedle.position.y = 140; spire.add(apexNeedle);
  const apexOrb = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), iceGlow); apexOrb.position.y = 153; spire.add(apexOrb); anim.beacons.push(apexOrb);
  const spireBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.4, 110, 12, 1, true), lockAlpha(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })));
  spireBeam.position.y = 185; spire.add(spireBeam);
  const spireHalo = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.22, 8, 48), goldGlow); spireHalo.rotation.x = Math.PI / 2 - 0.15; spireHalo.position.y = 114; spire.add(spireHalo); anim.halos.push(spireHalo);
  const apexHomeBtn = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.72, 0.14), new THREE.MeshBasicMaterial({ map: makePanelTex('TARDIS PLAZA', 'RETURN TO BASE', '#fbbf24', '#0b0f1c') }));
  apexHomeBtn.position.set(-5.2, 129.6, 0); apexHomeBtn.rotation.y = Math.PI / 2;
  apexHomeBtn.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: 0, y: 0, z: 20, label: 'TARDIS Plaza' }) };
  spire.add(apexHomeBtn); interactables.push(apexHomeBtn); pokeables.push(apexHomeBtn);

  // === 9. CITADEL LIFT KIOSK ON ARRIVAL PLAZA ===
  const kiosk = new THREE.Group(); kiosk.position.set(6.2, 0, 15.8); kiosk.rotation.y = -0.52; roomGroup.add(kiosk);
  kiosk.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 0.2), darkArmor).translateY(1.4));
  kiosk.add(new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.44), new THREE.MeshBasicMaterial({ map: makePanelTex('ASTEROID CITADEL LIFTS', 'TAP ANY PAD OR SPIRE', '#fbbf24', '#060c18') })).translateY(2.5).translateZ(0.12));
  const JUMP_STOPS = [
    { l: 'WATERFALL POOL', s: 'SANCTUARY', c: '#22d3ee', pt: { x: -7,  y: 0,   z: 4 } },
    { l: 'PAD 1: COMMAND', s: 'Y=10m',     c: '#fbbf24', pt: { x: -25, y: 10,  z: 15 } },
    { l: 'PAD 2: HANGAR',  s: 'Y=24m',     c: '#38bdf8', pt: { x: -32, y: 24,  z: -18 } },
    { l: 'PAD 3: ARCHIVE', s: 'Y=42m',     c: '#a78bfa', pt: { x: -22, y: 42,  z: -44 } },
    { l: 'PAD 4: FOUNDRY', s: 'Y=28m',     c: '#34d399', pt: { x: 26,  y: 28,  z: -44 } },
    { l: 'PAD 5: LOUNGE',  s: 'Y=52m',     c: '#f59e0b', pt: { x: 26,  y: 52,  z: 8 } },
    { l: 'SKYBRIDGE',      s: 'Y=38m',     c: '#7dd3fc', pt: { x: 42,  y: 38,  z: -18 } },
    { l: 'SPIRE APEX',     s: 'Y=128m',    c: '#fde047', pt: { x: 84,  y: 128, z: -14 } }
  ];
  JUMP_STOPS.forEach((st, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.44, 0.08), new THREE.MeshBasicMaterial({ map: makePanelTex(st.l, st.s, st.c, '#0a101d') }));
    b.position.set(-0.74 + col * 1.48, 2.02 - row * 0.50, 0.14);
    b.userData = { isButton: true, onActivate: () => onAction('teleport_point', { ...st.pt, label: st.l }) };
    kiosk.add(b); interactables.push(b); pokeables.push(b);
  });

  const sector = buildSectorShell({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound });
  return {
    interactables, pokeables, floorMeshes, chalkboards,
    isFreeRoamSpace: true,
    spawn: new THREE.Vector3(0, 0, 21.5),
    bounds: { minR: 0, maxR: 660 },
    update: (now, dt, warpPower, headW) => {
      galaxy.update(now, dt);
      sector.update(now, dt, headW);
      anim.halos.forEach((h, i) => { h.rotation.z += dt * (i % 2 === 0 ? 0.16 : -0.12); });
      if (anim.shards) anim.shards.rotation.y += dt * 0.008;
      anim.beacons.forEach((b, i) => { b.rotation.y += dt * 0.85; b.scale.setScalar(1 + Math.sin(now * 0.003 + i) * 0.12); });
      if (anim.fallTex) anim.fallTex.offset.y += dt * 1.15;
      if (anim.cliffTex) anim.cliffTex.offset.y += dt * 1.35;
      if (anim.poolTex) { anim.poolTex.offset.x += dt * 0.03; anim.poolTex.offset.y += dt * 0.02; }
      if (anim.mist) {
        const arr = anim.mist.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) { arr[i] += dt * 1.25; if (arr[i] > 6.4) arr[i] = 0.6; }
        anim.mist.geometry.attributes.position.needsUpdate = true;
      }
    }
  };
}