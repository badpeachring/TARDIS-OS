import * as THREE from 'three';

let cachedGalaxyTex = null, cachedDiskGold = null, cachedDiskCyan = null;

function getVibrantGalaxyTex() {
  if (cachedGalaxyTex) return cachedGalaxyTex;
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0.0, '#020208');
  bg.addColorStop(0.32, '#070416');
  bg.addColorStop(0.52, '#0d0624');
  bg.addColorStop(0.75, '#050614');
  bg.addColorStop(1.0, '#010105');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 2048, 1024);

  // Sweeping diagonal vibrant galactic band
  ctx.save();
  ctx.translate(1024, 480); ctx.rotate(-0.24);
  const band = ctx.createLinearGradient(0, -240, 0, 240);
  band.addColorStop(0.0, 'rgba(0,0,0,0)');
  band.addColorStop(0.22, 'rgba(76,29,149,0.38)');
  band.addColorStop(0.42, 'rgba(219,39,119,0.44)');
  band.addColorStop(0.50, 'rgba(56,189,248,0.52)');
  band.addColorStop(0.58, 'rgba(245,158,11,0.42)');
  band.addColorStop(0.78, 'rgba(49,46,129,0.34)');
  band.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = band; ctx.fillRect(-1300, -240, 2600, 480);

  // Rich multi-hue nebula nurseries along the spiral arm
  const clouds = [
    [-760, -20, 260, 'rgba(168,85,247,0.42)'],
    [-420,  35, 290, 'rgba(244,63,142,0.44)'],
    [-110, -30, 320, 'rgba(34,211,238,0.42)'],
    [ 190,  15, 280, 'rgba(251,191,36,0.38)'],
    [ 520, -40, 310, 'rgba(139,92,246,0.42)'],
    [ 840,  25, 260, 'rgba(16,185,129,0.32)'],
    [-260,  85, 210, 'rgba(59,130,246,0.36)'],
    [ 340, -90, 220, 'rgba(236,72,153,0.36)']
  ];
  clouds.forEach(([x, y, r, col]) => {
    const rg = ctx.createRadialGradient(x, y, 10, x, y, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  });
  // Dark cosmic dust lanes for dramatic depth
  for (let i = 0; i < 18; i++) {
    const dx = -1000 + i * 115, dy = Math.sin(i * 0.9) * 35, r = 90 + (i % 4) * 35;
    const dg = ctx.createRadialGradient(dx, dy, 4, dx, dy, r);
    dg.addColorStop(0, 'rgba(2,2,9,0.62)'); dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg; ctx.fillRect(dx - r, dy - r, r * 2, r * 2);
  }
  ctx.restore();

  // Crisp painted background starfield (2,000 stars)
  const starCols = ['#ffffff', '#bae6fd', '#fde68a', '#f5d0fe', '#99f6e4', '#fecdd3'];
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * 2048, y = Math.random() * 1024;
    const r = Math.random() < 0.08 ? (1.4 + Math.random() * 1.4) : (0.5 + Math.random() * 0.9);
    ctx.fillStyle = starCols[i % starCols.length];
    ctx.globalAlpha = 0.45 + Math.random() * 0.55;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { shared: true };
  cachedGalaxyTex = t; return t;
}

function makeAccretionTex(innerCol, midCol, outerCol) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d'), cx = 256, cy = 256;
  ctx.clearRect(0, 0, 512, 512);
  const rg = ctx.createRadialGradient(cx, cy, 52, cx, cy, 250);
  rg.addColorStop(0.00, 'rgba(0,0,0,0)');
  rg.addColorStop(0.22, '#ffffff');
  rg.addColorStop(0.34, innerCol);
  rg.addColorStop(0.60, midCol);
  rg.addColorStop(0.84, outerCol);
  rg.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 250, 0, Math.PI * 2); ctx.fill();
  // Swirling plasma filaments
  for (let arm = 0; arm < 10; arm++) {
    const a0 = (arm / 10) * Math.PI * 2;
    ctx.beginPath();
    for (let s = 0; s <= 36; s++) {
      const r = 64 + s * 4.8, a = a0 + s * 0.16;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = arm % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(10,5,25,0.42)';
    ctx.lineWidth = 6 + (arm % 3) * 3; ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { shared: true };
  return t;
}

function buildSingleBlackHole(radius, diskRadius, diskTex, rimHex, jetHex) {
  const g = new THREE.Group();
  // Pure black Event Horizon
  g.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 20), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })));
  // Blazing Photon Ring
  const photon = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.08, radius * 0.08, 12, 48), new THREE.MeshBasicMaterial({ color: rimHex, fog: false }));
  g.add(photon);
  // Gravitational Lensing Upper/Lower Halo Ring
  const lens = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.48, radius * 0.12, 10, 48), new THREE.MeshBasicMaterial({ color: rimHex, transparent: true, opacity: 0.48, fog: false }));
  lens.rotation.y = Math.PI / 6; g.add(lens);
  // Swirling Accretion Disk
  const disk = new THREE.Mesh(
    new THREE.RingGeometry(radius * 1.05, diskRadius, 56),
    new THREE.MeshBasicMaterial({ map: diskTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  disk.rotation.x = Math.PI / 2 - 0.18; g.add(disk);
  // Twin Relativistic Polar Jets
  const jetMat = new THREE.MeshBasicMaterial({ color: jetHex, transparent: true, opacity: 0.28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const jetTop = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.12, radius * 0.72, diskRadius * 2.1, 14, 1, true), jetMat);
  jetTop.position.y = diskRadius * 1.05; g.add(jetTop);
  const jetBot = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.12, diskRadius * 2.1, 14, 1, true), jetMat);
  jetBot.position.y = -diskRadius * 1.05; g.add(jetBot);
  return { group: g, disk, photon };
}

export function buildGalaxyBackdrop(roomGroup) {
  // 1,080m Vibrant Galaxy Sky Dome
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(1080, 36, 24),
    new THREE.MeshBasicMaterial({ map: getVibrantGalaxyTex(), side: THREE.BackSide, fog: false })
  );
  roomGroup.add(skyDome);

  // === TWO COLLIDING SUPERMASSIVE BLACK HOLES ===
  if (!cachedDiskGold) cachedDiskGold = makeAccretionTex('#fde047', '#f97316', '#ec4899');
  if (!cachedDiskCyan) cachedDiskCyan = makeAccretionTex('#e0f2fe', '#22d3ee', '#a855f7');

  const binaryRoot = new THREE.Group();
  binaryRoot.position.set(40, 330, -640);
  binaryRoot.rotation.set(0.28, -0.18, 0.22);
  roomGroup.add(binaryRoot);

  const bhA = buildSingleBlackHole(34, 128, cachedDiskGold, 0xfde047, 0xf97316);
  bhA.group.position.set(-68, 0, 0);
  binaryRoot.add(bhA.group);

  const bhB = buildSingleBlackHole(24, 94, cachedDiskCyan, 0x38bdf8, 0xc084fc);
  bhB.group.position.set(76, 12, 18);
  bhB.group.rotation.z = -0.32;
  binaryRoot.add(bhB.group);

  // Glowing Tidal Plasma Merger Bridge spiraling between the colliding horizons
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-42, -4, 18),
    new THREE.Vector3(-12, 18, 42),
    new THREE.Vector3(24, -10, -24),
    new THREE.Vector3(54, 14, 10)
  ]);
  const bridge = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 44, 5.5, 10, false),
    new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  binaryRoot.add(bridge);

  // 360 Torn Luminous Star-Stream Debris Particles orbiting the collision
  const pCount = 360, pPos = new Float32Array(pCount * 3), pCol = new Float32Array(pCount * 3);
  const cTmp = new THREE.Color(), cols = [0xfde047, 0x38bdf8, 0xf472b6, 0xc084fc, 0xffffff];
  for (let i = 0; i < pCount; i++) {
    const t = (i / pCount) * Math.PI * 6, rad = 45 + (i / pCount) * 195;
    pPos[i * 3] = Math.cos(t) * rad + (Math.random() - 0.5) * 18;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 34;
    pPos[i * 3 + 2] = Math.sin(t) * rad + (Math.random() - 0.5) * 18;
    cTmp.setHex(cols[i % cols.length]); pCol[i * 3] = cTmp.r; pCol[i * 3 + 1] = cTmp.g; pCol[i * 3 + 2] = cTmp.b;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const streamPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 3.4, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, fog: false }));
  binaryRoot.add(streamPts);

  return {
    update: (now, dt) => {
      binaryRoot.rotation.y += dt * 0.045;
      bhA.disk.rotation.z -= dt * 0.38;
      bhB.disk.rotation.z += dt * 0.52;
      streamPts.rotation.y += dt * 0.14;
    }
  };
}