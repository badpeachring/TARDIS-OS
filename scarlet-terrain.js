import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';

const SURFACE_PALETTE = {
  dirt:     { col: 0x6b4423, rough: 0.95, metal: 0.02, label: 'Rich Dirt' },
  grass:    { col: 0x2f6f31, rough: 0.90, metal: 0.02, label: 'Lush Grass' },
  stone:    { col: 0x64748b, rough: 0.88, metal: 0.08, label: 'Bedrock Stone' },
  sand:     { col: 0xd4b475, rough: 0.92, metal: 0.02, label: 'Desert Sand' },
  snow:     { col: 0xe2e8f0, rough: 0.82, metal: 0.05, label: 'Alpine Snow' },
  concrete: { col: 0x737b84, rough: 0.85, metal: 0.12, label: 'Bunker Concrete' }
};

const BUNKER_STYLES = {
  concrete:    { name: 'Reinforced Concrete Bunker', wall: 0x475569, floor: 0x334155, rib: 0x1e293b, glow: 0x38bdf8, light: 0xdbeafe },
  dirt_cavern: { name: 'Underground Dirt Cavern',    wall: 0x5c3a21, floor: 0x3f2716, rib: 0x6b4423, glow: 0xfbbf24, light: 0xfde68a },
  scifi_vault: { name: 'Sci-Fi Containment Vault',   wall: 0x0f172a, floor: 0x1e293b, rib: 0x334155, glow: 0x22d3ee, light: 0x7dd3fc },
  basement:    { name: 'Secret Timber Cellar',       wall: 0x6b4226, floor: 0x4b3621, rib: 0x3b2212, glow: 0xf59e0b, light: 0xffedd5 }
};

export const TERRAIN_SURFACES = Object.keys(SURFACE_PALETTE);
export const BUNKER_STYLE_LIST = Object.entries(BUNKER_STYLES).map(([id, v]) => ({ id, name: v.name }));

function buildTerrainMesh(tData, tex) {
  const size = Number(tData.size || 28);
  const segs = Number(tData.segs || 24);
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const heights = Array.isArray(tData.heights) ? tData.heights : [];
  for (let i = 0; i < pos.count; i++) {
    if (typeof heights[i] === 'number') pos.setY(i, heights[i]);
  }
  geo.computeVertexNormals();
  const sp = SURFACE_PALETTE[tData.surface] || SURFACE_PALETTE.dirt;
  const mat = new THREE.MeshStandardMaterial({ color: sp.col, roughness: sp.rough, metalness: sp.metal, flatShading: tData.surface === 'stone' });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(tData.x || 0, tData.y || 0.02, tData.z || 0);
  mesh.userData.isScarletTerrain = true;
  return mesh;
}

function buildBunkerGroup(bk, { onTeleport, onSound }) {
  const st = BUNKER_STYLES[bk.style] || BUNKER_STYLES.concrete;
  const W = Number(bk.width || 12), D = Number(bk.length || 14), H = Number(bk.height || 3.8);
  const floorY = Number(bk.floorY ?? -6.5);
  const cx = Number(bk.x || 0), cz = Number(bk.z || 0), surfY = Number(bk.surfaceY || 0);

  const grp = new THREE.Group();
  grp.userData.isScarletBunker = true;
  const wallMat = new THREE.MeshStandardMaterial({ color: st.wall, roughness: 0.82, metalness: 0.18 });
  const flrMat = new THREE.MeshStandardMaterial({ color: st.floor, roughness: 0.72, metalness: 0.25 });
  const ribMat = new THREE.MeshStandardMaterial({ color: st.rib, roughness: 0.45, metalness: 0.65 });
  const glowMat = new THREE.MeshBasicMaterial({ color: st.glow });
  const buttons = [];
  const floors = [];

  const hatch = new THREE.Group();
  hatch.position.set(cx, surfY + 0.03, cz);
  hatch.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 2.1), ribMat).translateY(0.08));
  hatch.add(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.75), flrMat).translateY(0.18));
  hatch.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 18), glowMat).rotateX(Math.PI / 2).translateY(0.24));
  const enterBtn = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.44), new THREE.MeshBasicMaterial({ map: makePanelTex('ENTER BUNKER', (bk.name || 'UNDERGROUND').toUpperCase().slice(0, 18), '#38bdf8', '#06121f'), side: THREE.DoubleSide }));
  enterBtn.position.set(0, 1.15, 0); enterBtn.userData = { isButton: true, noPaint: true, onActivate: () => { onSound?.(420, 0.14, 'triangle'); onTeleport?.(cx, floorY, cz + D * 0.25, 'Entered ' + (bk.name || 'Underground Bunker')); } };
  hatch.add(enterBtn); buttons.push(enterBtn);
  const shaftH = Math.max(1.5, surfY - (floorY + H));
  hatch.add(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, shaftH, 10, 1, true), new THREE.MeshStandardMaterial({ color: st.rib, side: THREE.DoubleSide, roughness: 0.7 })).translateY(-shaftH / 2));
  grp.add(hatch);

  const room = new THREE.Group();
  room.position.set(cx, floorY, cz);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, D), flrMat); floor.position.y = -0.15; room.add(floor); floors.push(floor);
  room.add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.35, D + 0.4), wallMat).translateY(H + 0.17));
  room.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.32), wallMat).translateY(H / 2).translateZ(-D / 2));
  room.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.32), wallMat).translateY(H / 2).translateZ(D / 2));
  room.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, H, D), wallMat).translateX(-W / 2).translateY(H / 2));
  room.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, H, D), wallMat).translateX(W / 2).translateY(H / 2));

  const ribCount = Math.max(3, Math.floor(D / 3.2));
  for (let i = 0; i < ribCount; i++) {
    const rz = -D / 2 + 1.5 + (i / Math.max(1, ribCount - 1)) * (D - 3);
    room.add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.28, 0.32), ribMat).translateY(H - 0.14).translateZ(rz));
    room.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, H, 0.32), ribMat).translateX(-W / 2 + 0.2).translateY(H / 2).translateZ(rz));
    room.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, H, 0.32), ribMat).translateX(W / 2 - 0.2).translateY(H / 2).translateZ(rz));
    room.add(new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 0.06, 0.1), glowMat).translateY(H - 0.30).translateZ(rz));
  }

  const l1 = new THREE.PointLight(st.light, 5.2, Math.max(W, D) * 1.6); l1.position.set(0, H - 0.6, -D * 0.2); room.add(l1);
  const l2 = new THREE.PointLight(st.light, 4.4, Math.max(W, D) * 1.5); l2.position.set(0, H - 0.6, D * 0.25); room.add(l2);

  const ladX = 0, ladZ = -D / 2 + 0.45;
  [-0.28, 0.28].forEach(rx => room.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, H, 8), ribMat).translateX(ladX + rx).translateY(H / 2).translateZ(ladZ)));
  for (let r = 0; r < 9; r++) room.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6), ribMat).rotateZ(Math.PI / 2).translateX(ladX).translateY(0.35 + r * 0.38).translateZ(ladZ));
  const exitBtn = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.52), new THREE.MeshBasicMaterial({ map: makePanelTex('EXIT TO SURFACE', 'CLIMB HATCH UP', '#4ade80', '#051a0f'), side: THREE.DoubleSide }));
  exitBtn.position.set(0, 1.55, ladZ + 0.25); exitBtn.userData = { isButton: true, noPaint: true, onActivate: () => { onSound?.(640, 0.14, 'triangle'); onTeleport?.(cx, surfY, cz + 1.8, 'Returned to Surface'); } };
  room.add(exitBtn); buttons.push(exitBtn);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.45), new THREE.MeshBasicMaterial({ map: makePanelTex((bk.name || 'SUBTERRANEAN BUNKER').toUpperCase(), `${W}m x ${D}m • DROP BUILDS INSIDE!`, '#fbbf24', '#0b0f1a'), side: THREE.DoubleSide }));
  sign.position.set(0, H - 0.72, ladZ + 0.15); sign.userData.noPaint = true; room.add(sign);

  grp.add(room);
  return { group: grp, buttons, floors };
}

export function createScarletTerrain({ graph, onRebuild, onAutoPush, onTeleport, onStatus }) {
  function ensureTerrain(spaceKey, surface = 'dirt', size = 28) {
    let t = graph.getTerrain(spaceKey);
    if (!t) {
      const segs = 24;
      t = { size, segs, surface, x: 0, y: 0.02, z: 0, heights: new Array((segs + 1) * (segs + 1)).fill(0) };
      graph.setTerrain(spaceKey, t);
    }
    return t;
  }

  function sculptTerrain(spaceKey, { op = 'raise', wx = 0, wz = 0, radius = 5.5, strength = 1.6, surface = '' }) {
    const t = ensureTerrain(spaceKey, surface || 'dirt');
    if (surface && SURFACE_PALETTE[surface]) t.surface = surface;
    const size = t.size || 28, segs = t.segs || 24, half = size / 2, step = size / segs;
    const lx = wx - (t.x || 0), lz = wz - (t.z || 0);
    if (!Array.isArray(t.heights) || t.heights.length !== (segs + 1) * (segs + 1)) {
      t.heights = new Array((segs + 1) * (segs + 1)).fill(0);
    }
    if (op === 'paint') {
      graph.setTerrain(spaceKey, t); onRebuild?.(); onAutoPush?.();
      onStatus?.('🏔️ Painted terrain ' + (SURFACE_PALETTE[t.surface]?.label || t.surface));
      return t;
    }
    if (op === 'flatten_all') {
      t.heights.fill(0);
      graph.setTerrain(spaceKey, t); onRebuild?.(); onAutoPush?.();
      onStatus?.('🏔️ Flattened entire terrain pad');
      return t;
    }
    for (let iz = 0; iz <= segs; iz++) {
      const vz = -half + iz * step;
      for (let ix = 0; ix <= segs; ix++) {
        const vx = -half + ix * step;
        const idx = iz * (segs + 1) + ix;
        const dist = Math.hypot(vx - lx, vz - lz);
        if (dist > radius) continue;
        const falloff = Math.cos((dist / radius) * (Math.PI / 2));
        const f = falloff * falloff;
        if (op === 'raise') t.heights[idx] = +(t.heights[idx] + strength * f).toFixed(2);
        else if (op === 'dig') t.heights[idx] = +Math.max(-4.5, t.heights[idx] - strength * f).toFixed(2);
        else if (op === 'flatten') t.heights[idx] = +(t.heights[idx] * (1 - f * 0.85)).toFixed(2);
      }
    }
    graph.setTerrain(spaceKey, t); onRebuild?.(); onAutoPush?.();
    onStatus?.(`🏔️ Terrain ${op} (${radius}m radius) applied!`);
    return t;
  }

  function clearTerrain(spaceKey) {
    graph.setTerrain(spaceKey, null); onRebuild?.(); onAutoPush?.();
    onStatus?.('🏔️ Removed sculpted terrain plot');
  }

  function digBunker(spaceKey, { name = 'Underground Bunker', style = 'concrete', x = 0, z = 0, surfaceY = 0, width = 12, length = 14, height = 3.8, floorY = -6.5, autoEnter = false } = {}) {
    const bk = graph.addBunker(spaceKey, {
      name, style: BUNKER_STYLES[style] ? style : 'concrete',
      x: +Number(x || 0).toFixed(2), z: +Number(z || 0).toFixed(2), surfaceY: +Number(surfaceY || 0).toFixed(2),
      width: Math.max(6, Math.min(30, Number(width || 12))),
      length: Math.max(6, Math.min(30, Number(length || 14))),
      height: Math.max(2.8, Math.min(8, Number(height || 3.8))),
      floorY: Number(floorY ?? -6.5)
    });
    onRebuild?.(); onAutoPush?.();
    onStatus?.(`🕳️ Dug ${bk.name} (${bk.width}m × ${bk.length}m) beneath floor!`);
    if (autoEnter) setTimeout(() => onTeleport?.(bk.x, bk.floorY, bk.z + bk.length * 0.25, 'Entered ' + bk.name), 150);
    return bk;
  }

  function enterBunker(spaceKey, bunkerId) {
    const bk = graph.getBunkers(spaceKey).find(b => b.id === bunkerId) || graph.getBunkers(spaceKey)[0];
    if (!bk) return onStatus?.('No bunker dug in this space yet.');
    onTeleport?.(bk.x, bk.floorY, bk.z + bk.length * 0.25, 'Entered ' + bk.name);
  }

  function exitBunker(spaceKey) {
    const bk = graph.getBunkers(spaceKey)[0];
    onTeleport?.(bk ? bk.x : 0, bk ? bk.surfaceY : 0, bk ? bk.z + 2 : 3, 'Returned to Surface');
  }

  function removeBunker(spaceKey, bunkerId) {
    graph.removeBunker(spaceKey, bunkerId); onRebuild?.(); onAutoPush?.();
    onStatus?.('Removed bunker');
  }

  function mountForSpace(spaceKey, editsGroup, { env, webhookButtons, tex, onSound }) {
    const tData = graph.getTerrain(spaceKey);
    if (tData) {
      const tm = buildTerrainMesh(tData, tex);
      editsGroup.add(tm);
      env?.floorMeshes?.push(tm);
    }
    const bunkers = graph.getBunkers(spaceKey);
    bunkers.forEach(bk => {
      const built = buildBunkerGroup(bk, { onTeleport, onSound });
      editsGroup.add(built.group);
      built.buttons.forEach(b => webhookButtons.push(b));
      built.floors.forEach(fl => env?.floorMeshes?.push(fl));
    });
  }

  return { ensureTerrain, sculptTerrain, clearTerrain, digBunker, enterBunker, exitBunker, removeBunker, mountForSpace };
}