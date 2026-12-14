import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { buildAlienOasis } from './ast-oasis.js?v=70';
import { buildCrashedStarliner } from './ast-wreck.js?v=70';
import { buildFrozenNightmare } from './ast-frozen.js?v=70';
import { buildHorrorCatacomb } from './ast-horror.js?v=70';
import { buildBlueSkyLab } from './ast-lab.js?v=70';
import { buildVelvetSanctum } from './ast-velvet.js?v=70';

export const SECTOR_ASTEROIDS = [
  { id: 'ast_oasis',  name: 'ALIEN OASIS',      sub: 'BIOLUMINESCENT JUNGLE', pos: [-240,  45, -190], col: '#34d399', hex: 0x34d399, built: true },
  { id: 'ast_wreck',  name: 'CRASHED STARLINER', sub: 'DERELICT CRUISER',     pos: [ 260,  70, -160], col: '#fbbf24', hex: 0xfbbf24, built: true },
  { id: 'ast_frozen', name: 'FROZEN NIGHTMARE', sub: 'GLACIAL ABYSS',         pos: [-280, -35,  170], col: '#7dd3fc', hex: 0x7dd3fc, built: true },
  { id: 'ast_horror', name: 'HORROR CATACOMB',  sub: 'SHADOW LABYRINTH',      pos: [ 250, -55,  210], col: '#f43f5e', hex: 0xf43f5e, built: true },
  { id: 'ast_lab',    name: 'BLUE SKY LAB',     sub: 'CRATER SUPERLAB',       pos: [  30, -90, -340], col: '#22d3ee', hex: 0x22d3ee, built: true },
  { id: 'ast_velvet', name: 'VELVET SANCTUM',   sub: '51ST-CENTURY LOUNGE',   pos: [  20, 125,  290], col: '#ec4899', hex: 0xec4899, built: true }
];

const SECRETS_KEY = 'tardis_os_secrets_v1';
export function getFoundSecrets() {
  try { const r = JSON.parse(localStorage.getItem(SECRETS_KEY) || '[]'); return Array.isArray(r) ? r : []; } catch { return []; }
}
export function recordSecretFound(secretId) {
  const list = getFoundSecrets();
  if (secretId && !list.includes(secretId)) {
    list.push(secretId);
    try { localStorage.setItem(SECRETS_KEY, JSON.stringify(list)); } catch {}
    return { isNew: true, count: list.length };
  }
  return { isNew: false, count: list.length };
}

export function buildSculptedCrag(radius, detail, rockMat, seed = 1) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.08 + seed * 3.1) * Math.cos(y * 0.09 + seed) * Math.sin(z * 0.07 - seed);
    const s = 1 + n * 0.28;
    pos.setXYZ(i, x * s, y * s * 0.82, z * s);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, rockMat);
}

// Helper for every asteroid module to place a Hidden Secret Door -> Sealed Pocket Room
export function createSecretDoorPair({ roomGroup, interactables, pokeables, doorPos, doorRotY = 0, pocketPos, secretId, doorHint = 'HIDDEN HATCH', roomTitle = 'SECRET ROOM', accent = '#fde047', onAction }) {
  const doorGrp = new THREE.Group(); doorGrp.position.copy(doorPos); doorGrp.rotation.y = doorRotY;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.55, 0.24), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.8 }));
  frame.position.y = 1.28; doorGrp.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 2.25), new THREE.MeshBasicMaterial({ map: makePanelTex(doorHint, 'ENTER SECRET', accent, '#070b14'), side: THREE.DoubleSide }));
  face.position.set(0, 1.28, 0.14);
  face.userData = { isButton: true, onActivate: () => onAction('enter_secret', { id: secretId, title: roomTitle, x: pocketPos.x, y: pocketPos.y, z: pocketPos.z + 2.2 }) };
  doorGrp.add(face); roomGroup.add(doorGrp); interactables.push(face); pokeables.push(face);

  // Return Door placed inside the sealed pocket room pointing right back to the exact cave door
  const retGrp = new THREE.Group(); retGrp.position.set(pocketPos.x, pocketPos.y, pocketPos.z + 4.4); retGrp.rotation.y = Math.PI;
  retGrp.add(new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.55, 0.24), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.8 })).translateY(1.28));
  const retFace = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 2.25), new THREE.MeshBasicMaterial({ map: makePanelTex('EXIT SECRET', 'RETURN TO CAVE', '#38bdf8', '#070b14'), side: THREE.DoubleSide }));
  retFace.position.set(0, 1.28, 0.14);
  retFace.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: doorPos.x, y: doorPos.y + 0.4, z: doorPos.z + 2.0, label: 'Returned to Cave', resetScale: true }) };
  retGrp.add(retFace); roomGroup.add(retGrp); interactables.push(retFace); pokeables.push(retFace);
  return { doorGrp, retGrp };
}

// Helper for placing a glowing Shrink Ray Button inside any asteroid room
export function createShrinkButton({ parent, interactables, pokeables, pos, rotY = 0, label = 'SHRINK RAY', onAction }) {
  const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = rotY;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.15, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 })).translateY(0.58));
  const btn = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.12), new THREE.MeshBasicMaterial({ map: makePanelTex(label, 'TOGGLE 14% SIZE', '#c084fc', '#140826') }));
  btn.position.set(0, 1.26, 0.12); btn.rotation.x = -0.35;
  btn.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  g.add(btn); parent.add(g); interactables.push(btn); pokeables.push(btn);
  return g;
}

export function buildSectorShell({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound }) {
  const anim = { rings: [], belt: null };
  const oasis = buildAlienOasis({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound });
  const wreck = buildCrashedStarliner({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound });
  const frozen = buildFrozenNightmare({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound });
  const horror = buildHorrorCatacomb({ roomGroup, floorMeshes, interactables, pokeables, rockMat, tex, onAction, onSound });

  // 110 Drifting Grapple-Friendly Asteroid Belt Boulders across the 600m sector
  const bGeo = new THREE.DodecahedronGeometry(1, 0);
  const belt = new THREE.InstancedMesh(bGeo, rockMat, 110);
  const d = new THREE.Object3D();
  for (let i = 0; i < 110; i++) {
    const a = (i / 110) * Math.PI * 2 * 3 + (i % 7) * 0.4;
    const rad = 125 + ((i * 37) % 390);
    d.position.set(Math.cos(a) * rad, -95 + ((i * 53) % 240), Math.sin(a) * rad);
    d.rotation.set(i * 0.5, i * 0.9, i * 0.3);
    const sc = 3.2 + (i % 6) * 2.4; d.scale.set(sc, sc * 0.72, sc * 1.15); d.updateMatrix();
    belt.setMatrixAt(i, d.matrix);
  }
  roomGroup.add(belt); anim.belt = belt;

  // Place Giant Sculpted Landmark Asteroids + Docking Rings for all unbuilt slots
  SECTOR_ASTEROIDS.forEach((ast, idx) => {
    if (ast.built) return;
    const g = new THREE.Group(); g.position.set(ast.pos[0], ast.pos[1], ast.pos[2]);
    const crag = buildSculptedCrag(34, 2, rockMat, idx + 2); g.add(crag);
    // Flat docking shelf on top so you can land & scout right now
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }));
    pad.position.y = 26; g.add(pad); floorMeshes.push(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.38, 8, 32), new THREE.MeshBasicMaterial({ color: ast.hex }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 27.5; g.add(ring); anim.rings.push(ring);
    // Skyward Beacon Pillar so every asteroid is clearly visible from the Citadel
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 140, 10, 1, true), new THREE.MeshBasicMaterial({ color: ast.hex, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 95; g.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6.2), new THREE.MeshBasicMaterial({ map: makePanelTex(ast.name, ast.sub + ' • COMING SOON', ast.col, '#070b14'), side: THREE.DoubleSide }));
    sign.position.set(0, 35, 0); sign.lookAt(0, 35, 0); g.add(sign);
    roomGroup.add(g);
  });

  // === SECTOR ARCHIPELAGO NAV BOARD ON ARRIVAL PLAZA (OPPOSITE LIFT KIOSK) ===
  const nav = new THREE.Group(); nav.position.set(-6.4, 0, 15.8); nav.rotation.y = 0.52; roomGroup.add(nav);
  nav.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.9, 0.2), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.8 })).translateY(1.45));
  const foundCnt = getFoundSecrets().length;
  nav.add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.46), new THREE.MeshBasicMaterial({ map: makePanelTex('GALAXY SECTOR MAP', 'SECRETS FOUND: ' + foundCnt + ' / 12', '#c084fc', '#0b0718') })).translateY(2.62).translateZ(0.12));
  SECTOR_ASTEROIDS.forEach((ast, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const dist = Math.round(Math.hypot(ast.pos[0], ast.pos[1], ast.pos[2]));
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.46, 0.08), new THREE.MeshBasicMaterial({ map: makePanelTex(ast.name.slice(0, 14), dist + 'm • ' + (ast.built ? 'OPEN' : 'BEACON'), ast.col, '#0a101d') }));
    b.position.set(-0.78 + col * 1.56, 2.04 - row * 0.54, 0.14);
    b.userData = { isButton: true, onActivate: () => onAction('teleport_point', { x: ast.pos[0], y: ast.pos[1] + 28, z: ast.pos[2] + 6, label: ast.name, resetScale: true }) };
    nav.add(b); interactables.push(b); pokeables.push(b);
  });
  // Built-in Shrink Test Button on Plaza Nav Board so you can test 14% scale immediately
  const shr = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.40, 0.08), new THREE.MeshBasicMaterial({ map: makePanelTex('TEST SHRINK RAY (14%)', 'TAP TO SHRINK / GROW', '#fde047', '#1a1105') }));
  shr.position.set(0, 0.42, 0.14); shr.userData = { isButton: true, onActivate: () => onAction('toggle_shrink') };
  nav.add(shr); interactables.push(shr); pokeables.push(shr);

  return {
    update: (now, dt) => {
      anim.rings.forEach((r, i) => { r.rotation.z += dt * (i % 2 === 0 ? 0.35 : -0.35); });
      if (anim.belt) anim.belt.rotation.y += dt * 0.002;
      oasis.update(now, dt);
      wreck.update(now, dt);
      frozen.update(now, dt);
      horror.update(now, dt);
      lab.update(now, dt);
      velvet.update(now, dt);
    }
  };
}