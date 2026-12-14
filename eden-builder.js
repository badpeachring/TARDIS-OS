import * as THREE from 'three';

const GRID = 2.5;
const STORY_H = 2.5;

const MATERIALS_META = [
  { id: 'wood',   label: 'CEDAR WOOD',  col: '#d97706' },
  { id: 'stone',  label: 'CASTLE STONE', col: '#94a3b8' },
  { id: 'log',    label: 'DARK TIMBER', col: '#92400e' },
  { id: 'moss',   label: 'MOSSY SLATE', col: '#34d399' }
];

const PIECES_META = [
  { id: 'foundation', label: 'FOUNDATION', sub: '2.5m BASE',   col: '#fbbf24' },
  { id: 'wall',       label: 'WALL',       sub: 'EDGE SNAP',   col: '#38bdf8' },
  { id: 'doorway',    label: 'DOORWAY',    sub: 'OPEN FRAME',  col: '#38bdf8' },
  { id: 'window',     label: 'WINDOW WALL',sub: 'GLASS PANE',  col: '#7dd3fc' },
  { id: 'floor',      label: 'CEILING',    sub: '2ND FLOOR',   col: '#fbbf24' },
  { id: 'roof',       label: 'SLOPED ROOF',sub: 'PITCHED TOP', col: '#f97316' },
  { id: 'stairs',     label: 'STAIRS',     sub: 'WALK UP!',    col: '#34d399' },
  { id: 'pillar',     label: 'PILLAR',     sub: 'CORNER POST', col: '#a78bfa' },
  { id: 'halfwall',   label: 'RAILING',    sub: 'HALF WALL',   col: '#a78bfa' },
  { id: 'block',      label: '1m BLOCK',   sub: 'MINECRAFT',   col: '#4ade80' },
  { id: 'door',       label: 'WOOD DOOR',  sub: 'OPENS/CLOSES',col: '#f472b6' },
  { id: 'torch',      label: 'FIRE TORCH', sub: 'WARM GLOW',   col: '#fde047' }
];

let cachedMats = null;
function makeWoodTex(baseHex, seamHex, plankRows, isDark) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 512, 512);
  const rowH = 512 / plankRows;
  for (let r = 0; r < plankRows; r++) {
    const y = r * rowH;
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 512, rowH);
    // Grain fibers
    for (let g = 0; g < 18; g++) {
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(25,12,4,0.18)' : 'rgba(255,215,160,0.09)';
      ctx.lineWidth = 1.5 + (g % 3);
      ctx.beginPath();
      const gy = y + ((g + 0.5) / 18) * rowH;
      ctx.moveTo(0, gy); ctx.bezierCurveTo(170, gy + Math.sin(g + r) * 5, 340, gy - Math.cos(g) * 5, 512, gy); ctx.stroke();
    }
    // Plank horizontal groove
    ctx.fillStyle = seamHex; ctx.fillRect(0, y, 512, isDark ? 6 : 4);
    // Staggered vertical joints + iron nail dots
    const jx = ((r * 193) % 380) + 64;
    ctx.fillRect(jx, y, 4, rowH);
    ctx.fillStyle = '#18181b';
    ctx.beginPath(); ctx.arc(jx - 10, y + rowH * 0.3, 3, 0, Math.PI * 2); ctx.arc(jx - 10, y + rowH * 0.7, 3, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData = { shared: true };
  return t;
}

function makeStoneTex(isMossy) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isMossy ? '#1e2b24' : '#333b48'; ctx.fillRect(0, 0, 512, 512);
  const rows = 8, rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh, off = (r % 2) * 64;
    for (let x = -64; x < 576; x += 128) {
      const shade = ((r * 17 + x * 3) % 28) - 14;
      const base = isMossy ? 76 + shade : 102 + shade;
      ctx.fillStyle = isMossy ? `rgb(${base - 14},${base + 8},${base - 6})` : `rgb(${base},${base + 4},${base + 11})`;
      ctx.fillRect(x + off + 4, y + 4, 120, rh - 8);
      // Chiseled highlight top edge
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + off + 4, y + 4, 120, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + off + 4, y + rh - 8, 120, 4);
    }
  }
  if (isMossy) {
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(34,197,94,0.28)' : 'rgba(21,128,61,0.34)';
      ctx.beginPath(); ctx.arc(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 22, 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData = { shared: true };
  return t;
}

function getBuildMaterials() {
  if (cachedMats) return cachedMats;
  const woodTex = makeWoodTex('#9a6234', '#3d2210', 8, false);
  const logTex = makeWoodTex('#5c381e', '#241308', 6, true);
  const stoneTex = makeStoneTex(false);
  const mossTex = makeStoneTex(true);
  cachedMats = {
    wood:  new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.05 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.86, metalness: 0.08 }),
    log:   new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.78, metalness: 0.05 }),
    moss:  new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.88, metalness: 0.06 }),
    iron:  new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.4, metalness: 0.82 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.25, side: THREE.DoubleSide }),
    flame: new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    ghostOk:  new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.42, depthWrite: false }),
    ghostBad: new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.45, depthWrite: false }),
    invisWalk: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
  };
  return cachedMats;
}

function createPieceMesh(type, matId, isGhost = false, onSound = null) {
  const M = getBuildMaterials();
  const mat = isGhost ? M.ghostOk : (M[matId] || M.wood);
  const trim = isGhost ? M.ghostOk : (matId === 'stone' || matId === 'moss' ? M.stone : M.log);
  const g = new THREE.Group();
  const walkables = [];
  const interactables = [];
  const add = (mesh, walkable = false) => { g.add(mesh); if (walkable && !isGhost) walkables.push(mesh); return mesh; };

  if (type === 'foundation') {
    add(new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.36, GRID), mat), true);
    if (!isGhost) {
      [[-1.15,-1.15],[1.15,-1.15],[-1.15,1.15],[1.15,1.15]].forEach(([x,z]) => add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.24), trim).translateX(x).translateZ(z)));
    }
  } else if (type === 'floor') {
    add(new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.20, GRID), mat).translateY(-0.08), true);
  } else if (type === 'wall') {
    add(new THREE.Mesh(new THREE.BoxGeometry(GRID, STORY_H, 0.22), mat).translateY(STORY_H / 2));
    if (!isGhost) {
      [-1.18, 1.18].forEach(x => add(new THREE.Mesh(new THREE.BoxGeometry(0.16, STORY_H, 0.26), trim).translateX(x).translateY(STORY_H / 2)));
      add(new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.14, 0.26), trim).translateY(STORY_H - 0.07));
    }
  } else if (type === 'doorway') {
    // Open walk-through doorway (1.15m wide x 2.1m tall center gap)
    add(new THREE.Mesh(new THREE.BoxGeometry(0.68, STORY_H, 0.22), mat).translateX(-0.91).translateY(STORY_H / 2));
    add(new THREE.Mesh(new THREE.BoxGeometry(0.68, STORY_H, 0.22), mat).translateX(0.91).translateY(STORY_H / 2));
    add(new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.24), trim).translateY(STORY_H - 0.21));
  } else if (type === 'window') {
    add(new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.92, 0.22), mat).translateY(0.46));
    add(new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.48, 0.22), mat).translateY(STORY_H - 0.24));
    add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.12, 0.22), mat).translateX(-0.94).translateY(1.48));
    add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.12, 0.22), mat).translateX(0.94).translateY(1.48));
    if (!isGhost) {
      add(new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.1), M.glass).translateY(1.48));
      add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.08), trim).translateY(1.48));
      add(new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.06, 0.08), trim).translateY(1.48));
    }
  } else if (type === 'halfwall') {
    add(new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.95, 0.20), mat).translateY(0.475), true);
    if (!isGhost) add(new THREE.Mesh(new THREE.BoxGeometry(GRID + 0.04, 0.10, 0.28), trim).translateY(0.98));
  } else if (type === 'pillar') {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.36, STORY_H, 0.36), trim).translateY(STORY_H / 2));
    if (!isGhost) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), mat).translateY(0.08));
      add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), mat).translateY(STORY_H - 0.08));
    }
  } else if (type === 'roof') {
    // Pitched 32-degree gable roof panel (2.5m span, rises ~1.55m)
    const slopeLen = Math.hypot(GRID, 1.56);
    const pitch = Math.atan2(1.56, GRID);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(GRID + 0.06, 0.20, slopeLen + 0.18), mat);
    slab.position.set(0, 0.80, 0); slab.rotation.x = -pitch;
    add(slab, true);
    if (!isGhost) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(GRID + 0.10, 0.18, 0.22), trim);
      ridge.position.set(0, 1.62, -GRID / 2); add(ridge);
    }
  } else if (type === 'stairs') {
    // 8 Solid Wooden/Stone Steps ascending 2.5m + smooth invisible walkable ramp
    const steps = 8, sh = STORY_H / steps, sd = GRID / steps;
    for (let i = 0; i < steps; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(GRID - 0.08, sh, sd + 0.04), mat);
      st.position.set(0, (i + 0.5) * sh, GRID / 2 - (i + 0.5) * sd);
      add(st);
    }
    if (!isGhost) {
      [-1.18, 1.18].forEach(sx => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 3.55), trim);
        rail.position.set(sx, STORY_H * 0.5 + 0.72, 0); rail.rotation.x = Math.PI / 4; add(rail);
      });
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(GRID - 0.1, 0.14, 3.56), M.invisWalk);
      ramp.position.set(0, STORY_H / 2, 0); ramp.rotation.x = Math.PI / 4;
      add(ramp, true);
    }
  } else if (type === 'block') {
    add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), mat), true);
  } else if (type === 'door') {
    // Hinged swinging door that fits snugly inside any Doorway!
    const pivot = new THREE.Group(); pivot.position.set(-0.56, 0, 0); g.add(pivot);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.08, 0.10), mat);
    leaf.position.set(0.56, 1.04, 0); pivot.add(leaf);
    if (!isGhost) {
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), M.iron);
      handle.position.set(0.98, 1.02, 0.09); pivot.add(handle);
      const handleB = handle.clone(); handleB.position.z = -0.09; pivot.add(handleB);
      pivot.userData.isOpen = false;
      leaf.userData = {
        isButton: true,
        isEdenDoor: true,
        onActivate: () => {
          pivot.userData.isOpen = !pivot.userData.isOpen;
          pivot.rotation.y = pivot.userData.isOpen ? -Math.PI * 0.48 : 0;
          onSound?.(pivot.userData.isOpen ? 460 : 280, 0.09, 'triangle');
        }
      };
      interactables.push(leaf);
    }
  } else if (type === 'torch') {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.85, 7), trim).translateY(0.42));
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.14, 8), isGhost ? M.ghostOk : M.iron).translateY(0.86));
    if (!isGhost) {
      const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), M.flame);
      fl.position.y = 1.02; g.add(fl); g.userData.flameMesh = fl;
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), M.ember).translateY(0.98)).material.transparent = true;
      g.children[g.children.length - 1].material.opacity = 0.35;
    }
  }
  return { group: g, walkables, interactables };
}

export function createEdenBuilder({ scene, playerRig, camera, graph, onSound, onStatus, onSyncCloud }) {
  let mode = 'build'; // 'build' | 'demolish' | 'pointer'
  let selectedPiece = 'foundation';
  let selectedMat = 'wood';
  let rotStep = 0; // 0, 1, 2, 3 -> * 90 deg
  let flyMode = false;
  let active = false;

  const builtGroup = new THREE.Group(); scene.add(builtGroup);
  let targetRoomGroup = null, targetFloorMeshes = null, targetInteractables = null;
  let builtEntries = []; // { data, group, walkables, interactables }
  let ghostWrap = new THREE.Group(); ghostWrap.visible = false; scene.add(ghostWrap);
  let ghostType = null, hasValidSnap = false;
  const snapPos = new THREE.Vector3();
  let snapRotY = 0;
  let highlightBox = null, hoveredDeleteEntry = null;
  const torchLights = Array.from({ length: 6 }, () => {
    const pl = new THREE.PointLight(0xffb454, 4.2, 16); pl.visible = false; scene.add(pl); return pl;
  });

  // === FLOATING RIGHT-ARM EDEN BUILDER PALETTE ===
  const cw = 1024, ch = 760, pw = 0.74, ph = 0.54;
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const panelTex = new THREE.CanvasTexture(canvas); panelTex.colorSpace = THREE.SRGBColorSpace; panelTex.anisotropy = 4; panelTex.userData = { shared: true };
  const panelGroup = new THREE.Group(); panelGroup.visible = false;
  panelGroup.add(new THREE.Mesh(new THREE.BoxGeometry(pw + 0.03, ph + 0.03, 0.014), new THREE.MeshStandardMaterial({ color: 0x0b120e, roughness: 0.4, metalness: 0.8 })).translateZ(-0.01));
  panelGroup.add(new THREE.Mesh(new THREE.BoxGeometry(pw + 0.044, ph + 0.044, 0.01), new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.3, metalness: 0.85 })).translateZ(-0.014));
  const panelScreen = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: panelTex, transparent: true, opacity: 0.97, side: THREE.DoubleSide }));
  panelScreen.position.z = 0.004; panelGroup.add(panelScreen); scene.add(panelGroup);
  const regions = [];
  panelScreen.userData = {
    isUiPanel: true, width: pw, height: ph,
    handleUv: (uv) => {
      const px = uv.x * cw, py = (1 - uv.y) * ch;
      for (let i = regions.length - 1; i >= 0; i--) { const r = regions[i]; if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) { r.fn(); return true; } }
      return false;
    }
  };

  function drawBtn(x, y, w, h, label, sub, accent, isOn, fn) {
    ctx.save(); ctx.fillStyle = isOn ? accent : 'rgba(14, 22, 18, 0.94)'; ctx.strokeStyle = accent; ctx.lineWidth = isOn ? 5 : 3;
    ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, 11); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = isOn ? '#09090b' : '#f8fafc'; ctx.font = '900 ' + (w < 190 ? 18 : 20) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, sub ? y + h * 0.37 : y + h * 0.52);
    if (sub) { ctx.fillStyle = isOn ? '#18181b' : accent; ctx.font = 'bold 13px monospace'; ctx.fillText(sub, x + w / 2, y + h * 0.73); }
    ctx.restore(); if (fn) regions.push({ x, y, w, h, fn });
  }

  function drawPanel() {
    regions.length = 0;
    ctx.fillStyle = 'rgba(7, 13, 10, 0.97)'; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#0f2016'; ctx.fillRect(0, 0, cw, 74);
    ctx.fillStyle = '#4ade80'; ctx.font = '900 25px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('EDEN ARCHITECT • WOOD & STONE BUILDER', 22, 46);
    drawBtn(642, 12, 174, 50, 'ROTATE 90', (rotStep * 90) + ' deg', '#fbbf24', false, () => { rotatePiece(); });
    drawBtn(828, 12, 174, 50, 'CLOSE [A]', '', '#f43f5e', false, () => hidePanel());

    // Mode Row (BUILD | DEMOLISH | POINTER | BUILD FLY)
    drawBtn(20,  86, 236, 66, 'BUILD MODE', 'TRIGGER PLACES', '#4ade80', mode === 'build', () => setMode('build'));
    drawBtn(268, 86, 236, 66, 'DEMOLISH', 'TRIGGER ZAPS', '#f43f5e', mode === 'demolish', () => setMode('demolish'));
    drawBtn(516, 86, 236, 66, 'POINTER', 'OPEN DOORS/UI', '#38bdf8', mode === 'pointer', () => setMode('pointer'));
    drawBtn(764, 86, 240, 66, flyMode ? 'FLY: ON' : 'FLY: OFF', 'CREATIVE HOVER', '#c084fc', flyMode, () => { flyMode = !flyMode; onSound?.(flyMode ? 760 : 380, 0.07); onStatus?.(flyMode ? 'Eden Creative Fly ON' : 'Eden Walk Mode'); drawPanel(); });

    // Material Row (WOOD | STONE | DARK TIMBER | MOSSY SLATE)
    MATERIALS_META.forEach((m, i) => {
      drawBtn(20 + i * 248, 166, 236, 62, m.label, '', m.col, selectedMat === m.id, () => {
        selectedMat = m.id; mode = 'build'; rebuildGhost(); onSound?.(560, 0.05); onStatus?.('Material: ' + m.label); drawPanel();
      });
    });

    // 12 Building Pieces Grid (4 cols x 3 rows)
    PIECES_META.forEach((p, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      drawBtn(20 + col * 248, 244 + row * 102, 236, 90, p.label, p.sub, p.col, selectedPiece === p.id && mode === 'build', () => {
        selectedPiece = p.id; mode = 'build'; rebuildGhost(); onSound?.(640, 0.05); onStatus?.('Piece: ' + p.label); drawPanel();
      });
    });

    // Bottom Action Row (UNDO | CLEAR ALL | SAVE CLOUD)
    drawBtn(20,  562, 316, 78, 'UNDO LAST', graph.getUndoCount() + ' STEPS', '#fbbf24', false, () => { if (graph.popUndo()) { rebuildAllPieces(); onSound?.(360, 0.08); onStatus?.('Undid build step'); drawPanel(); } });
    drawBtn(354, 562, 316, 78, 'CLEAR EDEN', builtEntries.length + ' PIECES', '#f43f5e', false, () => { graph.clearEdenPieces(); rebuildAllPieces(); onSyncCloud?.(); onSound?.(240, 0.12, 'sawtooth'); onStatus?.('Cleared Eden Meadow'); drawPanel(); });
    drawBtn(688, 562, 316, 78, 'SYNC CLOUD', 'FIREBASE SAVE', '#22d3ee', false, () => { onSyncCloud?.(); onSound?.(820, 0.08); onStatus?.('Saved Eden to Cloud!'); });

    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, ch - 64, cw, 64);
    ctx.fillStyle = '#a7f3d0'; ctx.font = 'bold 19px monospace'; ctx.textAlign = 'left';
    ctx.fillText('EDEN PIECES: ' + builtEntries.length + '  |  [B] ROTATE 90  |  TOOL: ' + mode.toUpperCase() + ' (' + selectedPiece.toUpperCase() + ')', 22, ch - 25);
    panelTex.needsUpdate = true;
  }

  function rebuildGhost() {
    while (ghostWrap.children.length) ghostWrap.remove(ghostWrap.children[0]);
    const p = createPieceMesh(selectedPiece, selectedMat, true);
    ghostWrap.add(p.group);
    ghostType = selectedPiece;
  }

  function setMode(m) {
    mode = m;
    if (m === 'build' && ghostType !== selectedPiece) rebuildGhost();
    if (m !== 'build') ghostWrap.visible = false;
    if (m !== 'demolish' && highlightBox) { scene.remove(highlightBox); highlightBox = null; hoveredDeleteEntry = null; }
    onSound?.(m === 'demolish' ? 320 : 620, 0.06);
    onStatus?.('Eden Mode: ' + m.toUpperCase());
    drawPanel();
  }
  function rotatePiece() {
    rotStep = (rotStep + 1) % 4;
    onSound?.(580, 0.05); onStatus?.('Rotate: ' + (rotStep * 90) + ' deg'); drawPanel();
  }
  function summonPanel(headPos, headDir) {
    const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize();
    panelGroup.position.set(headPos.x + f.x * 0.88, Math.max(0.85, headPos.y - 0.06), headPos.z + f.z * 0.88);
    panelGroup.lookAt(headPos.x, headPos.y - 0.02, headPos.z);
    panelGroup.visible = true; drawPanel(); onSound?.(720, 0.07);
  }
  function hidePanel() { panelGroup.visible = false; }
  function togglePanel(headPos, headDir) { if (panelGroup.visible) { hidePanel(); onSound?.(420, 0.06); } else summonPanel(headPos, headDir); }

  function clearBuiltVisuals() {
    if (highlightBox) { scene.remove(highlightBox); highlightBox = null; }
    hoveredDeleteEntry = null;
    builtEntries.forEach(e => {
      if (targetFloorMeshes) e.walkables.forEach(w => { const idx = targetFloorMeshes.indexOf(w); if (idx !== -1) targetFloorMeshes.splice(idx, 1); });
      if (targetInteractables) e.interactables.forEach(b => { const idx = targetInteractables.indexOf(b); if (idx !== -1) targetInteractables.splice(idx, 1); });
      builtGroup.remove(e.group);
    });
    builtEntries = [];
    torchLights.forEach(l => { l.visible = false; });
  }

  function mountSinglePiece(data) {
    const built = createPieceMesh(data.t, data.m, false, onSound);
    built.group.position.set(data.p[0], data.p[1], data.p[2]);
    built.group.rotation.y = data.r || 0;
    built.group.userData.edenEntry = { data, group: built.group, walkables: built.walkables, interactables: built.interactables };
    built.group.traverse(ch => { if (ch.isMesh) ch.userData.edenId = data.id; });
    builtGroup.add(built.group);
    if (targetFloorMeshes) built.walkables.forEach(w => targetFloorMeshes.push(w));
    if (targetInteractables) built.interactables.forEach(b => targetInteractables.push(b));
    builtEntries.push(built.group.userData.edenEntry);
  }

  function rebuildAllPieces() {
    clearBuiltVisuals();
    if (!active) return;
    const list = graph.getEdenPieces();
    list.forEach(mountSinglePiece);
    drawPanel();
  }

  function attachRoom(roomGroup, floorMeshes, interactables) {
    active = true;
    targetRoomGroup = roomGroup; targetFloorMeshes = floorMeshes; targetInteractables = interactables;
    builtGroup.visible = true;
    rebuildGhost(); rebuildAllPieces();
  }
  function detachRoom() {
    active = false;
    clearBuiltVisuals();
    builtGroup.visible = false; ghostWrap.visible = false; panelGroup.visible = false; flyMode = false;
    targetRoomGroup = null; targetFloorMeshes = null; targetInteractables = null;
  }

  // === ARK + MINECRAFT SMART SNAP SOLVER ===
  const nTmp = new THREE.Vector3(), pTmp = new THREE.Vector3();
  function computeSnap(raycaster, env) {
    hasValidSnap = false;
    if (!active || !env) return;
    const targets = [...(env.groundMeshes || []), builtGroup];
    const hits = raycaster.intersectObjects(targets, true).filter(h => h.object.isMesh && h.distance > 0.6 && h.distance < 34 && h.object.material !== getBuildMaterials().invisWalk);
    if (!hits.length) { ghostWrap.visible = false; return; }
    const h = hits[0];
    const pt = h.point;
    nTmp.set(0, 1, 0);
    if (h.face) { nTmp.copy(h.face.normal).transformDirection(h.object.matrixWorld).normalize(); }

    if (selectedPiece === 'block') {
      // Classic Minecraft 1m face-to-face voxel stacking
      pTmp.copy(pt).addScaledVector(nTmp, 0.45);
      snapPos.set(Math.round(pTmp.x), Math.max(0.5, Math.floor(pTmp.y) + 0.5), Math.round(pTmp.z));
      snapRotY = rotStep * (Math.PI / 2);
    } else if (selectedPiece === 'torch') {
      snapPos.copy(pt).addScaledVector(nTmp, 0.04);
      snapRotY = rotStep * (Math.PI / 2);
    } else if (selectedPiece === 'pillar') {
      // Corner-grid snap on 2.5m corners
      const gx = Math.round((pt.x - GRID / 2) / GRID) * GRID + GRID / 2;
      const gz = Math.round((pt.z - GRID / 2) / GRID) * GRID + GRID / 2;
      const lvl = Math.max(0, Math.floor((pt.y + 0.25) / STORY_H));
      snapPos.set(gx, lvl * STORY_H, gz); snapRotY = rotStep * (Math.PI / 2);
    } else if (selectedPiece === 'wall' || selectedPiece === 'doorway' || selectedPiece === 'window' || selectedPiece === 'halfwall' || selectedPiece === 'door') {
      // ARK-style automatic nearest edge snap on the 2.5m grid!
      const cx = Math.round(pt.x / GRID) * GRID, cz = Math.round(pt.z / GRID) * GRID;
      const dx = pt.x - cx, dz = pt.z - cz;
      const lvl = Math.max(0, Math.floor((pt.y + 0.25) / STORY_H));
      if (Math.abs(dz) >= Math.abs(dx)) {
        snapPos.set(cx, lvl * STORY_H, cz + (dz >= 0 ? GRID / 2 : -GRID / 2));
        snapRotY = 0;
      } else {
        snapPos.set(cx + (dx >= 0 ? GRID / 2 : -GRID / 2), lvl * STORY_H, cz);
        snapRotY = Math.PI / 2;
      }
    } else if (selectedPiece === 'floor') {
      // Ceilings & 2nd-story floors snap to level >= 1 when aiming near top of walls
      const cx = Math.round(pt.x / GRID) * GRID, cz = Math.round(pt.z / GRID) * GRID;
      const lvl = Math.max(1, Math.round(pt.y / STORY_H));
      snapPos.set(cx, lvl * STORY_H, cz); snapRotY = rotStep * (Math.PI / 2);
    } else {
      // Foundations, Roofs, Stairs snap cleanly to 2.5m tile centers
      const cx = Math.round(pt.x / GRID) * GRID, cz = Math.round(pt.z / GRID) * GRID;
      const lvl = selectedPiece === 'foundation' ? Math.max(0, Math.floor((pt.y + 0.35) / STORY_H)) : Math.max(0, Math.round(pt.y / STORY_H));
      snapPos.set(cx, lvl * STORY_H, cz); snapRotY = rotStep * (Math.PI / 2);
    }
    ghostWrap.position.copy(snapPos); ghostWrap.rotation.y = snapRotY; ghostWrap.visible = true;
    hasValidSnap = true;
  }

  function computeDemolishHover(raycaster) {
    hoveredDeleteEntry = null;
    const hits = raycaster.intersectObjects([builtGroup], true).filter(h => h.object.isMesh && h.object.userData?.edenId);
    if (hits.length) {
      const id = hits[0].object.userData.edenId;
      hoveredDeleteEntry = builtEntries.find(e => e.data.id === id) || null;
    }
    if (hoveredDeleteEntry) {
      if (!highlightBox) { highlightBox = new THREE.BoxHelper(hoveredDeleteEntry.group, 0xf43f5e); scene.add(highlightBox); }
      else { highlightBox.setFromObject(hoveredDeleteEntry.group); highlightBox.visible = true; }
    } else if (highlightBox) highlightBox.visible = false;
  }

  function tryActivate(raycaster, env) {
    if (!active || mode === 'pointer') return false;
    if (mode === 'build') {
      computeSnap(raycaster, env);
      if (!hasValidSnap) return false;
      const piece = graph.addEdenPiece({
        t: selectedPiece, m: selectedMat,
        p: [+snapPos.x.toFixed(2), +snapPos.y.toFixed(2), +snapPos.z.toFixed(2)],
        r: +snapRotY.toFixed(3)
      });
      mountSinglePiece(piece);
      onSound?.(selectedMat === 'stone' || selectedMat === 'moss' ? 210 : 340, 0.08, 'triangle');
      onStatus?.('Placed ' + selectedPiece.toUpperCase() + ' (' + builtEntries.length + ')');
      drawPanel(); onSyncCloud?.();
      return true;
    }
    if (mode === 'demolish') {
      computeDemolishHover(raycaster);
      if (!hoveredDeleteEntry) return false;
      const id = hoveredDeleteEntry.data.id;
      if (graph.removeEdenPiece(id)) {
        rebuildAllPieces(); onSyncCloud?.();
        onSound?.(190, 0.10, 'sawtooth'); onStatus?.('Demolished piece');
        return true;
      }
    }
    return false;
  }

  const fwd = new THREE.Vector3(), rightV = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0), tmpM = new THREE.Matrix4(), headPosTmp = new THREE.Vector3();
  function update({ now, dt, isXR, env, session, controllers, raycaster, seatedBoost }) {
    if (!active) return;
    // Animate torch flames & assign dynamic PointLights to the 6 nearest torches
    camera.getWorldPosition(headPosTmp);
    const torches = [];
    for (let i = 0; i < builtEntries.length; i++) {
      const e = builtEntries[i];
      if (e.group.userData.flameMesh) {
        e.group.userData.flameMesh.rotation.y += dt * 2.2;
        e.group.userData.flameMesh.scale.setScalar(0.92 + Math.sin(now * 0.012 + i) * 0.14);
        torches.push({ d: e.group.position.distanceToSquared(headPosTmp), pos: e.group.position });
      }
    }
    torches.sort((a, b) => a.d - b.d);
    for (let i = 0; i < torchLights.length; i++) {
      if (i < torches.length && torches[i].d < 32 * 32) {
        torchLights[i].position.set(torches[i].pos.x, torches[i].pos.y + 1.18, torches[i].pos.z);
        torchLights[i].intensity = 3.8 + Math.sin(now * 0.015 + i * 1.7) * 0.5;
        torchLights[i].visible = true;
      } else torchLights[i].visible = false;
    }

    if (!isXR) return;
    // Aim ghost preview or demolish box from right controller
    const rCtrl = controllers.find(c => c.userData.connected && c.userData.side === 'right') || controllers[1];
    if (rCtrl && !panelGroup.visible) {
      rCtrl.updateMatrixWorld(true);
      tmpM.identity().extractRotation(rCtrl.matrixWorld);
      raycaster.ray.origin.setFromMatrixPosition(rCtrl.matrixWorld);
      raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM).normalize();
      if (mode === 'build') computeSnap(raycaster, env);
      else if (mode === 'demolish') { ghostWrap.visible = false; computeDemolishHover(raycaster); }
      else ghostWrap.visible = false;
    } else { ghostWrap.visible = false; if (highlightBox) highlightBox.visible = false; }

    // Smooth Walking with Multi-Story Floor/Stair Climbing OR Creative Build Fly
    if (session) {
      for (const src of session.inputSources) {
        if (src.hand || !src.gamepad?.axes) continue;
        const gp = src.gamepad, ax = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0), ay = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] || 0);
        if (src.handedness === 'left' && (Math.abs(ax) > 0.18 || Math.abs(ay) > 0.18)) {
          camera.getWorldDirection(fwd);
          if (!flyMode) { fwd.y = 0; if (fwd.lengthSq() > 0.0001) fwd.normalize(); }
          rightV.crossVectors(fwd, upY).normalize();
          const spd = (flyMode ? 11.5 : 4.8) * dt;
          const nx = THREE.MathUtils.clamp(playerRig.position.x + (fwd.x * -ay + rightV.x * ax) * spd, -95, 95);
          const nz = THREE.MathUtils.clamp(playerRig.position.z + (fwd.z * -ay + rightV.z * ax) * spd, -95, 95);
          playerRig.position.x = nx; playerRig.position.z = nz;
          if (flyMode) {
            playerRig.position.y = THREE.MathUtils.clamp(playerRig.position.y + fwd.y * -ay * spd, seatedBoost, 48);
          }
        }
      }
    }
    // Automatic Stair & 2nd-Story Floor Elevation Tracking when walking
    if (!flyMode && env.floorMeshes?.length) {
      raycaster.ray.origin.set(playerRig.position.x, playerRig.position.y + 1.25, playerRig.position.z);
      raycaster.ray.direction.set(0, -1, 0);
      const dn = raycaster.intersectObjects(env.floorMeshes, false);
      if (dn.length) {
        const targetY = dn[0].point.y + seatedBoost;
        playerRig.position.y += (targetY - playerRig.position.y) * Math.min(1, dt * 14);
      }
    }
  }

  function update2D(raycaster, env) {
    if (!active || panelGroup.visible) { ghostWrap.visible = false; return; }
    if (mode === 'build') computeSnap(raycaster, env);
    else if (mode === 'demolish') { ghostWrap.visible = false; computeDemolishHover(raycaster); }
    else ghostWrap.visible = false;
  }

  return {
    panelGroup, panelScreen,
    attachRoom, detachRoom, rebuildAllPieces,
    summonPanel, hidePanel, togglePanel, isPanelOpen: () => panelGroup.visible,
    setMode, setFlyMode: (v) => { flyMode = !!v; }, rotatePiece,
    isActiveTool: () => active && mode !== 'pointer',
    tryActivate, update, update2D
  };
}