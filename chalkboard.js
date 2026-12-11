import * as THREE from 'three';
import { makePanelTex } from './textures.js';

const COLORS = [
  { name: 'Chalk', hex: '#f8fafc' },
  { name: 'Amber', hex: '#fbbf24' },
  { name: 'Cyan',  hex: '#38bdf8' },
  { name: 'Rose',  hex: '#fb7185' },
  { name: 'Mint',  hex: '#34d399' }
];
const SIZES = [6, 12, 22];
const SIZE_LABELS = ['FINE', 'MED', 'BOLD'];

export function createChalkboardSystem({ boardId, graph, woodTex, onSound, onLog }) {
  const W = 2.7, H = 1.38;
  const CW = 2048, CH = 1024;
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = CW; canvas.height = CH;
  const ctx = canvas.getContext('2d');
  const boardTex = new THREE.CanvasTexture(canvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;

  let strokes = graph.getBoardStrokes(boardId).map(s => ({ ...s, pts: s.pts.slice() }));
  let activeStroke = null;
  let colorIdx = 0;
  let sizeIdx = 1;
  let eraserMode = false;
  let clearArmedUntil = 0;

  function paintSlateBase() {
    const g = ctx.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, '#13221d');
    g.addColorStop(0.5, '#172a24');
    g.addColorStop(1, '#101d19');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CW, CH);
    // Subtle chalk dust texture
    ctx.fillStyle = 'rgba(255,255,255,0.018)';
    for (let i = 0; i < 45; i++) {
      ctx.beginPath();
      ctx.arc((i * 197) % CW, (i * 131) % CH, 55 + (i % 4) * 28, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!strokes.length) {
      ctx.fillStyle = 'rgba(248,250,252,0.28)';
      ctx.font = 'italic 46px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Capaldi Chalkboard — Pinch, Trigger, or Touch with Finger to Write', CW / 2, CH / 2);
      ctx.font = '32px monospace';
      ctx.fillText('All notes save permanently until erased or cleared', CW / 2, CH / 2 + 62);
    }
  }

  function renderStroke(s) {
    if (!s.pts || s.pts.length < 1) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const drawPath = () => {
      ctx.beginPath();
      const [u0, v0] = s.pts[0];
      ctx.moveTo(u0 * CW, (1 - v0) * CH);
      for (let i = 1; i < s.pts.length; i++) {
        ctx.lineTo(s.pts[i][0] * CW, (1 - s.pts[i][1]) * CH);
      }
      if (s.pts.length === 1) ctx.lineTo(u0 * CW + 0.5, (1 - v0) * CH + 0.5);
      ctx.stroke();
    };
    if (s.eraser) {
      ctx.strokeStyle = '#14241f';
      ctx.lineWidth = s.size * 3.8;
      ctx.globalAlpha = 1;
      drawPath();
    } else {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size + 5;
      ctx.globalAlpha = 0.22;
      drawPath();
      ctx.lineWidth = s.size;
      ctx.globalAlpha = 0.92;
      drawPath();
    }
    ctx.restore();
  }

  function redrawAll() {
    paintSlateBase();
    for (const s of strokes) renderStroke(s);
    boardTex.needsUpdate = true;
  }

  // Standing Capaldi Oak & Brass Rolling Easel Frame
  const frameMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89643, roughness: 0.3, metalness: 0.8 });
  const boardY = 1.56;

  // Slate Surface
  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.88, metalness: 0.02 })
  );
  boardMesh.position.set(0, boardY, 0.032);
  group.add(boardMesh);

  // Backing Plate
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, H + 0.14, 0.055), frameMat);
  back.position.set(0, boardY, 0);
  group.add(back);

  // Side Posts & Rolling Feet
  [-1, 1].forEach(side => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.09), frameMat);
    post.position.set(side * (W / 2 + 0.09), 1.15, 0);
    group.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.72), brassMat);
    foot.position.set(side * (W / 2 + 0.09), 0.035, 0);
    group.add(foot);
  });
  // Warm Top Picture Lamp Bar
  const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 12), brassMat);
  lampBar.rotation.z = Math.PI / 2;
  lampBar.position.set(0, boardY + H / 2 + 0.14, 0.24);
  group.add(lampBar);
  const lampGlow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
  lampGlow.position.set(0, boardY + H / 2 + 0.11, 0.24);
  group.add(lampGlow);

  // Chalk Tray Shelf
  const trayY = boardY - H / 2 - 0.09;
  const tray = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.06, 0.22), frameMat);
  tray.position.set(0, trayY, 0.12);
  group.add(tray);

  const buttons = [];
  const swatchMeshes = [];
  let statusMesh = null;
  let sizeBtnMesh = null;
  let eraserBtnMesh = null;
  let clearBtnMesh = null;

  function refreshTrayVisuals() {
    swatchMeshes.forEach((m, i) => {
      const active = !eraserMode && i === colorIdx;
      m.position.z = active ? 0.175 : 0.145;
      m.material.emissiveIntensity = active ? 0.9 : 0.2;
    });
    if (eraserBtnMesh) {
      eraserBtnMesh.material.emissiveIntensity = eraserMode ? 0.95 : 0.15;
    }
    if (sizeBtnMesh) {
      if (sizeBtnMesh.material.map) sizeBtnMesh.material.map.dispose();
      sizeBtnMesh.material.map = makePanelTex(SIZE_LABELS[sizeIdx], 'SIZE', '#fbbf24', '#1c1917');
      sizeBtnMesh.material.needsUpdate = true;
    }
    if (clearBtnMesh) {
      const armed = Date.now() < clearArmedUntil;
      if (clearBtnMesh.material.map) clearBtnMesh.material.map.dispose();
      clearBtnMesh.material.map = makePanelTex(armed ? 'SURE?' : 'CLEAR', armed ? 'TAP AGAIN' : 'WIPE', armed ? '#f43f5e' : '#94a3b8', '#1c1917');
      clearBtnMesh.material.needsUpdate = true;
    }
    if (statusMesh) {
      if (statusMesh.material.map) statusMesh.material.map.dispose();
      const modeTxt = eraserMode ? 'ERASER' : COLORS[colorIdx].name.toUpperCase();
      statusMesh.material.map = makePanelTex(modeTxt, `${strokes.length} STROKES SAVED`, eraserMode ? '#fb7185' : COLORS[colorIdx].hex, '#0c0a09');
      statusMesh.material.needsUpdate = true;
    }
  }

  // 5 Chalk Swatches on Left Side of Tray
  COLORS.forEach((c, idx) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 0.08),
      new THREE.MeshStandardMaterial({ color: c.hex, emissive: c.hex, emissiveIntensity: 0.3, roughness: 0.5 })
    );
    m.position.set(-1.08 + idx * 0.18, trayY + 0.055, 0.145);
    m.userData = {
      isButton: true,
      onActivate: () => {
        eraserMode = false; colorIdx = idx;
        onSound?.(540 + idx * 45, 0.06);
        refreshTrayVisuals();
      }
    };
    group.add(m);
    buttons.push(m);
    swatchMeshes.push(m);
  });

  function addToolBtn(x, w, title, sub, accent, fn) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.11, 0.05),
      new THREE.MeshStandardMaterial({ map: makePanelTex(title, sub, accent, '#1c1917'), emissive: accent, emissiveIntensity: 0.15 })
    );
    m.position.set(x, trayY + 0.06, 0.16);
    m.rotation.x = -0.35;
    m.userData = { isButton: true, onActivate: fn };
    group.add(m);
    buttons.push(m);
    return m;
  }

  sizeBtnMesh = addToolBtn(-0.08, 0.24, 'MED', 'SIZE', '#fbbf24', () => {
    sizeIdx = (sizeIdx + 1) % SIZES.length;
    onSound?.(480, 0.05);
    refreshTrayVisuals();
  });
  eraserBtnMesh = addToolBtn(0.20, 0.24, 'ERASE', 'MODE', '#fb7185', () => {
    eraserMode = !eraserMode;
    onSound?.(360, 0.06);
    refreshTrayVisuals();
  });
  addToolBtn(0.48, 0.22, 'UNDO', 'LAST', '#38bdf8', () => {
    if (strokes.length) {
      strokes.pop();
      graph.saveBoardStrokes(boardId, strokes);
      redrawAll();
      refreshTrayVisuals();
      onSound?.(310, 0.07);
      onLog?.('Chalkboard: Undo');
    }
  });
  clearBtnMesh = addToolBtn(0.76, 0.26, 'CLEAR', 'WIPE', '#94a3b8', () => {
    if (Date.now() < clearArmedUntil) {
      clearArmedUntil = 0;
      strokes = [];
      graph.saveBoardStrokes(boardId, strokes);
      redrawAll();
      refreshTrayVisuals();
      onSound?.(220, 0.12);
      onLog?.('Chalkboard Cleared');
    } else {
      clearArmedUntil = Date.now() + 4000;
      refreshTrayVisuals();
      onSound?.(600, 0.06);
      setTimeout(refreshTrayVisuals, 4100);
    }
  });

  statusMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.14),
    new THREE.MeshBasicMaterial({ map: makePanelTex('CHALK', 'SAVED', '#f8fafc', '#0c0a09') })
  );
  statusMesh.position.set(1.13, trayY + 0.065, 0.17);
  statusMesh.rotation.x = -0.35;
  group.add(statusMesh);

  const boardApi = {
    mesh: boardMesh,
    width: W,
    height: H,
    getActiveColor: () => eraserMode ? '#fb7185' : COLORS[colorIdx].hex,
    getStrokeCount: () => strokes.length,
    beginStroke: (uv) => {
      const u = Math.max(0, Math.min(1, uv.x));
      const v = Math.max(0, Math.min(1, uv.y));
      const wasEmpty = strokes.length === 0;
      activeStroke = {
        color: COLORS[colorIdx].hex,
        size: SIZES[sizeIdx],
        eraser: eraserMode,
        pts: [[+u.toFixed(4), +v.toFixed(4)]]
      };
      strokes.push(activeStroke);
      if (wasEmpty) redrawAll();
      else { renderStroke(activeStroke); boardTex.needsUpdate = true; }
    },
    moveStroke: (uv) => {
      if (!activeStroke) return;
      const u = Math.max(0, Math.min(1, uv.x));
      const v = Math.max(0, Math.min(1, uv.y));
      const prev = activeStroke.pts[activeStroke.pts.length - 1];
      if (Math.hypot(u - prev[0], v - prev[1]) < 0.0025) return;
      activeStroke.pts.push([+u.toFixed(4), +v.toFixed(4)]);
      renderStroke({ ...activeStroke, pts: [prev, [u, v]] });
      boardTex.needsUpdate = true;
    },
    endStroke: () => {
      if (!activeStroke) return;
      activeStroke = null;
      graph.saveBoardStrokes(boardId, strokes);
      refreshTrayVisuals();
    }
  };
  boardMesh.userData = { isChalkboard: true, boardApi };

  redrawAll();
  refreshTrayVisuals();
  return { group, boardMesh, boardApi, buttons };
}