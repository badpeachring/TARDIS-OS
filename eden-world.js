import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';

let cachedSkyTex = null, cachedGrassTex = null;

function getEdenSkyTex() {
  if (cachedSkyTex) return cachedSkyTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#1d4ed8');
  g.addColorStop(0.32, '#38bdf8');
  g.addColorStop(0.50, '#bae6fd');
  g.addColorStop(0.55, '#fef3c7');
  g.addColorStop(0.65, '#3f6212');
  g.addColorStop(1.0, '#14532d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
  // Warm golden afternoon sun
  const sun = ctx.createRadialGradient(240, 160, 8, 240, 160, 115);
  sun.addColorStop(0.0, '#ffffff');
  sun.addColorStop(0.24, 'rgba(254,240,138,0.92)');
  sun.addColorStop(0.60, 'rgba(253,186,116,0.28)');
  sun.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, 1024, 512);
  // Soft painted clouds drifting across the sky
  for (let i = 0; i < 24; i++) {
    const cx = (i * 97 + 40) % 1024, cy = 85 + (i % 5) * 34, rx = 45 + (i % 4) * 28, ry = 14 + (i % 3) * 8;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255,255,255,0.72)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { shared: true };
  cachedSkyTex = t; return t;
}

function getMeadowGrassTex() {
  if (cachedGrassTex) return cachedGrassTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3d702c'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    ctx.fillStyle = i % 3 === 0 ? '#4d8a36' : (i % 3 === 1 ? '#2f5922' : '#65a30d');
    ctx.fillRect(x, y, 3, 8 + Math.random() * 7);
  }
  // Subtle sunlit clover & wildflower flecks
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#fef08a' : (i % 3 === 1 ? '#ffffff' : '#f9a8d4');
    ctx.beginPath(); ctx.arc(Math.random() * 512, Math.random() * 512, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36, 36); t.anisotropy = 4; t.userData = { shared: true };
  cachedGrassTex = t; return t;
}

export function buildEdenWorld({ scene, roomGroup, graph, tex, buildPoliceBox, lockAlpha, onAction }) {
  if (!scene.background) scene.background = new THREE.Color(0x93c5fd); else scene.background.setHex(0x93c5fd);
  scene.fog = new THREE.FogExp2(0xbae6fd, 0.0032);

  const interactables = [], pokeables = [], floorMeshes = [], groundMeshes = [], chalkboards = [];
  const anim = { waterTex: null, butterflies: [] };

  // Sunlit Sky Dome + Warm Golden-Hour Lighting
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 32, 20),
    new THREE.MeshBasicMaterial({ map: getEdenSkyTex(), side: THREE.BackSide, fog: false })
  );
  roomGroup.add(skyDome);

  roomGroup.add(new THREE.HemisphereLight(0xe0f2fe, 0x365314, 1.35));
  const sunLight = new THREE.DirectionalLight(0xfff5d6, 1.85); sunLight.position.set(-85, 115, 70); roomGroup.add(sunLight);
  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.55); fillLight.position.set(90, 45, -80); roomGroup.add(fillLight);

  // === 1. GIANT BLANK-SLATE MEADOW (240m x 240m, FLAT CLEAR CENTER FOR BUILDING!) ===
  const meadow = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ map: getMeadowGrassTex(), roughness: 0.94, metalness: 0.02 })
  );
  meadow.rotation.x = -Math.PI / 2; meadow.position.y = 0;
  roomGroup.add(meadow); floorMeshes.push(meadow); groundMeshes.push(meadow);

  // Subtle Faint Build-Plot Corner Markers around a 40m x 40m Prime Homestead Clearing (visual guide only)
  const stakeMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
  [[-20, -20], [20, -20], [-20, 20], [20, 20]].forEach(([sx, sz]) => {
    roomGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.9, 6), stakeMat).translateX(sx).translateY(0.45).translateZ(sz));
  });

  // === 2. SPARKLING FOREST BROOK & POND ALONG FAR WEST EDGE (OUT OF BUILD ZONE) ===
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(14, 28),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.12, metalness: 0.35 })
  );
  pond.rotation.x = -Math.PI / 2; pond.position.set(-48, 0.04, -12); roomGroup.add(pond);
  const pondRim = new THREE.Mesh(new THREE.RingGeometry(13.5, 16.2, 28), new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.95 }));
  pondRim.rotation.x = -Math.PI / 2; pondRim.position.set(-48, 0.02, -12); roomGroup.add(pondRim);

  // === 3. DENSE INSTANCED PINE & OAK FOREST RINGING THE MEADOW (SUPER FAST FPS!) ===
  // Keeps the central 48m radius 100% blank slate, with dense forest on North, East & West!
  const pineSpots = [], oakSpots = [], rockSpots = [];
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * Math.PI * 2 + Math.sin(i * 1.9) * 0.14;
    // Leave a scenic open valley gap to the South-South-West so the meadow feels expansive
    if (a > 1.25 && a < 1.95 && i % 3 !== 0) continue;
    const rad = 52 + ((i * 37) % 62);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (Math.hypot(x + 48, z + 12) < 17) continue;
    const sc = 0.85 + ((i * 19) % 10) * 0.12;
    if (i % 3 === 0) oakSpots.push({ x, z, sc });
    else pineSpots.push({ x, z, sc });
    if (i % 5 === 0) rockSpots.push({ x: x + 2.4, z: z - 1.8, sc: 0.7 + (i % 4) * 0.45 });
  }

  const dummy = new THREE.Object3D();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1b, roughness: 0.92 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 });
  const pineTopMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
  const oakLeafMat = new THREE.MeshStandardMaterial({ color: 0x3f8c27, roughness: 0.84 });
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, flatShading: true });

  // Instanced Pine Trees (3 meshes total for ~160 tall pines)
  const pTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.44, 3.6, 6), trunkMat, pineSpots.length);
  const pLow = new THREE.InstancedMesh(new THREE.ConeGeometry(2.8, 6.5, 7), pineMat, pineSpots.length);
  const pHigh = new THREE.InstancedMesh(new THREE.ConeGeometry(2.0, 5.4, 7), pineTopMat, pineSpots.length);
  pineSpots.forEach((t, i) => {
    dummy.rotation.set(0, i * 1.1, 0); dummy.scale.setScalar(t.sc);
    dummy.position.set(t.x, 1.8 * t.sc, t.z); dummy.updateMatrix(); pTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, 5.4 * t.sc, t.z); dummy.updateMatrix(); pLow.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, 9.2 * t.sc, t.z); dummy.updateMatrix(); pHigh.setMatrixAt(i, dummy.matrix);
  });
  roomGroup.add(pTrunks, pLow, pHigh);

  // Instanced Broadleaf Oaks
  const oTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.52, 4.0, 6), trunkMat, oakSpots.length);
  const oCanopy = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(3.2, 1), oakLeafMat, oakSpots.length);
  oakSpots.forEach((t, i) => {
    dummy.rotation.set(0, i * 0.7, 0); dummy.scale.set(t.sc, t.sc, t.sc);
    dummy.position.set(t.x, 2.0 * t.sc, t.z); dummy.updateMatrix(); oTrunks.setMatrixAt(i, dummy.matrix);
    dummy.scale.set(t.sc * 1.15, t.sc * 0.82, t.sc * 1.15);
    dummy.position.set(t.x, 5.8 * t.sc, t.z); dummy.updateMatrix(); oCanopy.setMatrixAt(i, dummy.matrix);
  });
  roomGroup.add(oTrunks, oCanopy);

  // Instanced Forest Mossy Boulders
  const bMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.4, 0), boulderMat, rockSpots.length);
  rockSpots.forEach((r, i) => {
    dummy.position.set(r.x, 0.55 * r.sc, r.z); dummy.rotation.set(i, i * 0.6, 0); dummy.scale.set(r.sc * 1.2, r.sc * 0.7, r.sc);
    dummy.updateMatrix(); bMesh.setMatrixAt(i, dummy.matrix);
  });
  roomGroup.add(bMesh);

  // Distant Misty Mountain Ring along the far horizon (r = 165m)
  const mtnMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, h = 28 + (i % 5) * 14, r = 26 + (i % 3) * 10;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mtnMat);
    m.position.set(Math.cos(a) * 168, h * 0.42, Math.sin(a) * 168); m.rotation.y = i; roomGroup.add(m);
  }

  // Drifting Golden Meadow Butterflies
  for (let i = 0; i < 12; i++) {
    const bf = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfde047 : 0x7dd3fc, side: THREE.DoubleSide }));
    const a = (i / 12) * Math.PI * 2, rad = 14 + (i % 4) * 7;
    bf.position.set(Math.cos(a) * rad, 1.6 + (i % 3) * 0.8, Math.sin(a) * rad);
    bf.userData = { a, rad, baseY: bf.position.y, spd: 0.22 + (i % 3) * 0.08 };
    roomGroup.add(bf); anim.butterflies.push(bf);
  }

  // === 4. TARDIS POLICE BOX & BUILDER'S SIGNPOST AT SOUTH EDGE OF CLEARING ===
  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Capaldi Console', onEnter: () => onAction('return_tardis') });
  pBox.group.position.set(-5.5, 0, 26); pBox.group.rotation.y = 0.25;
  roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

  // Wooden Builder's Guide Signpost right beside spawn
  const signGrp = new THREE.Group(); signGrp.position.set(4.8, 0, 25.2); signGrp.rotation.y = -0.35; roomGroup.add(signGrp);
  signGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 8), trunkMat).translateY(1.1));
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 0.12), new THREE.MeshBasicMaterial({ map: makePanelTex('EDEN BUILDER MEADOW', 'OPEN RIGHT-ARM POWERS TO BUILD', '#4ade80', '#0a1c12') }));
  board.position.set(0, 1.85, 0.06); board.userData = { isButton: true, onActivate: () => onAction('toggle_powers') };
  signGrp.add(board); interactables.push(board); pokeables.push(board);

  return {
    interactables, pokeables, floorMeshes, groundMeshes, chalkboards,
    isEdenBuildSpace: true,
    spawn: new THREE.Vector3(0, 0, 21.5),
    bounds: { minR: 0, maxR: 105 },
    update: (now, dt) => {
      anim.butterflies.forEach(b => {
        b.userData.a += dt * b.userData.spd;
        b.position.x = Math.cos(b.userData.a) * b.userData.rad;
        b.position.z = Math.sin(b.userData.a) * b.userData.rad;
        b.position.y = b.userData.baseY + Math.sin(now * 0.005 + b.userData.a) * 0.35;
        b.rotation.y = -b.userData.a;
      });
    }
  };
}