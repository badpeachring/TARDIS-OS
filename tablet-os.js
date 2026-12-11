import * as THREE from 'three';

function makeUiPanel(width, height, cw, ch, frameColor = 0xc89643) {
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData = { shared: true };

  const group = new THREE.Group();
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.022, height + 0.022, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x110e0c, roughness: 0.35, metalness: 0.8 })
  );
  back.position.z = -0.007;
  group.add(back);
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.028, height + 0.028, 0.008),
    new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.28, metalness: 0.85 })
  );
  rim.position.z = -0.009;
  group.add(rim);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.96 })
  );
  screen.position.z = 0.001;
  group.add(screen);

  const regions = [];
  const clearRegions = () => { regions.length = 0; };
  const drawBtn = (x, y, w, h, label, sub, accent, active, fn) => {
    ctx.save();
    ctx.fillStyle = active ? accent : 'rgba(18, 22, 32, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = active ? 5 : 3;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, 14); else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = active ? '#09090b' : '#f8fafc';
    ctx.font = `900 ${sub ? 26 : 28}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, sub ? y + h * 0.38 : y + h * 0.52);
    if (sub) {
      ctx.fillStyle = active ? '#18181b' : accent;
      ctx.font = 'bold 19px monospace';
      ctx.fillText(sub, x + w / 2, y + h * 0.72);
    }
    ctx.restore();
    if (fn) regions.push({ x, y, w, h, fn });
  };

  screen.userData = {
    isUiPanel: true,
    width,
    height,
    handleUv: (uv) => {
      const px = uv.x * cw;
      const py = (1 - uv.y) * ch;
      for (let i = regions.length - 1; i >= 0; i--) {
        const r = regions[i];
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
          r.fn();
          return true;
        }
      }
      return false;
    }
  };
  return { group, screen, ctx, tex, cw, ch, clearRegions, drawBtn };
}

export function createTabletSystem({ graph, onAction, onSound }) {
  const ui = {
    tab: 'travel',
    pinned: false,
    visible: true,
    wallVisible: false,
    wallScale: 1.0,
    passthrough: false,
    activeTool: 'pointer',
    sketchColorIdx: 0,
    levelActive: false,
    fps: 0,
    measureText: 'Tap 2 points to measure',
    timerSec: 1500,
    timerRunning: false
  };
  const SKETCH_COLORS = ['#fbbf24', '#38bdf8', '#34d399', '#fb7185', '#f8fafc'];

  // 1. Left-Hand Master Tablet (30cm x 22cm)
  const handPanel = makeUiPanel(0.30, 0.22, 1024, 750, 0xd4a046);
  const handTabletGroup = new THREE.Group();
  handTabletGroup.add(handPanel.group);

  // 2. Curved 3-Panel Passthrough Command Wall
  const wallGroup = new THREE.Group();
  wallGroup.visible = false;
  const wallLeft = makeUiPanel(0.76, 0.66, 900, 780, 0x38bdf8);
  wallLeft.group.position.set(-0.98, 0, 0.20);
  wallLeft.group.rotation.y = 0.34;
  const wallCenter = makeUiPanel(1.12, 0.70, 1200, 750, 0xfbbf24);
  const wallRight = makeUiPanel(0.76, 0.66, 900, 780, 0x34d399);
  wallRight.group.position.set(0.98, 0, 0.20);
  wallRight.group.rotation.y = -0.34;
  wallGroup.add(wallLeft.group, wallCenter.group, wallRight.group);

  const panels = [handPanel.screen, wallLeft.screen, wallCenter.screen, wallRight.screen];

  function drawHandTablet() {
    const { ctx, cw, ch, clearRegions, drawBtn, tex } = handPanel;
    clearRegions();
    const st = graph.getState();
    const curSpace = graph.getSpace(st.currentSpaceId);
    const dest = graph.getSpace(st.selectedDestId);

    ctx.fillStyle = 'rgba(10, 12, 18, 0.96)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#18130e';
    ctx.fillRect(0, 0, cw, 82);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TARDIS MASTER TABLET', 24, 48);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`${ui.fps} FPS`, 430, 48);

    drawBtn(590, 14, 195, 54, ui.pinned ? 'DOCK HAND' : 'PIN AIR', '', '#38bdf8', ui.pinned, () => {
      ui.pinned = !ui.pinned; onSound?.(540, 0.06); redrawAll();
    });
    drawBtn(800, 14, 200, 54, ui.passthrough ? 'TARDIS VR' : 'PASSTHRU', '', '#34d399', ui.passthrough, () => {
      onAction('toggle_passthrough');
    });

    // 4 Navigation Tabs
    const tabs = [
      ['travel', 'TRAVEL', '#fbbf24'],
      ['edit', 'ROOM EDIT', '#34d399'],
      ['mr', 'MR WALL', '#38bdf8'],
      ['sys', 'SYSTEM', '#a78bfa']
    ];
    tabs.forEach(([id, lbl, col], i) => {
      drawBtn(20 + i * 248, 96, 236, 62, lbl, '', col, ui.tab === id, () => {
        ui.tab = id; onSound?.(480, 0.05); drawHandTablet();
      });
    });

    if (ui.tab === 'travel') {
      const spaces = graph.getSpaces().slice(0, 6);
      spaces.forEach((sp, idx) => {
        const col = idx % 2, row = Math.floor(idx / 2);
        const isSel = sp.id === st.selectedDestId;
        const isHere = sp.id === st.currentSpaceId;
        drawBtn(24 + col * 494, 180 + row * 108, 476, 94, sp.name.slice(0, 20), isHere ? 'CURRENT LOCATION' : (isSel ? 'TARGET LOCKED' : 'TAP TO TARGET'), sp.color || '#38bdf8', isSel, () => {
          onAction('select_dest', sp.id);
        });
      });
      drawBtn(24, 514, 312, 110, 'VWORP FLIGHT', dest.name.slice(0, 14), '#fbbf24', false, () => onAction('engage_flight'));
      drawBtn(356, 514, 312, 110, 'INSTANT WARP', 'JUMP NOW', '#fb7185', false, () => onAction('enter_dest'));
      drawBtn(688, 514, 312, 110, '+ FORGE ROOM', 'NEW PROJECT', '#34d399', false, () => onAction('forge_space'));
    } else if (ui.tab === 'edit') {
      drawBtn(24, 182, 312, 120, 'POINTER', 'CLICK & TELEPORT', '#94a3b8', ui.activeTool === 'pointer', () => onAction('set_tool', 'pointer'));
      drawBtn(356, 182, 312, 120, '3D SKETCH', SKETCH_COLORS[ui.sketchColorIdx], SKETCH_COLORS[ui.sketchColorIdx], ui.activeTool === 'sketch', () => onAction('set_tool', 'sketch'));
      drawBtn(688, 182, 312, 120, 'LASER TAPE', 'MEASURE 3D', '#38bdf8', ui.activeTool === 'measure', () => onAction('set_tool', 'measure'));
      drawBtn(24, 322, 312, 120, '+ CHALKBOARD', 'DROP IN FRONT', '#fbbf24', false, () => onAction('spawn_board'));
      drawBtn(356, 322, 312, 120, '+ WORKBENCH', 'SPAWN DESK', '#f97316', false, () => onAction('spawn_desk'));
      drawBtn(688, 322, 312, 120, 'SPIRIT LEVEL', ui.levelActive ? 'ACTIVE' : 'OFF', '#34d399', ui.levelActive, () => onAction('toggle_level'));
      drawBtn(24, 462, 312, 115, 'PEN COLOR', 'CYCLE INK', SKETCH_COLORS[ui.sketchColorIdx], false, () => onAction('cycle_sketch_color'));
      drawBtn(356, 462, 312, 115, 'ROOM MOOD', st.settings.mood.toUpperCase(), '#a78bfa', false, () => onAction('cycle_mood'));
      drawBtn(688, 462, 312, 115, 'UNDO EDIT', 'REMOVE LAST', '#fb7185', false, () => onAction('undo_edit'));
    } else if (ui.tab === 'mr') {
      drawBtn(24, 182, 476, 130, ui.passthrough ? 'EXIT PASSTHROUGH' : 'ENTER PASSTHROUGH', 'LIVE ROOM VIEW', '#34d399', ui.passthrough, () => onAction('toggle_passthrough'));
      drawBtn(524, 182, 476, 130, ui.wallVisible ? 'HIDE MR WALL' : 'SUMMON MR WALL', '3-PANEL COMMAND', '#38bdf8', ui.wallVisible, () => onAction('toggle_wall'));
      drawBtn(24, 334, 312, 118, 'RECENTER WALL', 'IN FRONT OF ME', '#fbbf24', false, () => onAction('summon_wall'));
      drawBtn(356, 334, 312, 118, 'WALL SIZE', `${Math.round(ui.wallScale * 100)}%`, '#a78bfa', false, () => onAction('cycle_wall_scale'));
      drawBtn(688, 334, 312, 118, 'AR CHALKBOARD', 'PIN IN ROOM', '#fb7185', false, () => onAction('spawn_board'));
      drawBtn(24, 474, 476, 118, 'LASER TAPE MEASURE', ui.measureText.slice(0, 22), '#38bdf8', ui.activeTool === 'measure', () => onAction('set_tool', 'measure'));
      drawBtn(524, 474, 476, 118, 'SPIRIT LEVEL', ui.levelActive ? 'LEVELING ON' : 'TAP TO ENABLE', '#34d399', ui.levelActive, () => onAction('toggle_level'));
    } else {
      drawBtn(24, 182, 312, 120, 'HEIGHT +', `${Math.round(st.settings.seatedBoost * 100)} cm`, '#34d399', false, () => onAction('height_delta', 0.1));
      drawBtn(356, 182, 312, 120, 'HEIGHT -', 'LOWER VIEW', '#38bdf8', false, () => onAction('height_delta', -0.1));
      drawBtn(688, 182, 312, 120, 'TURN MODE', st.settings.smoothTurn ? 'SMOOTH' : 'SNAP 30', '#fbbf24', false, () => onAction('toggle_turn'));
      drawBtn(24, 326, 312, 120, 'TARDIS HUM', st.settings.ambientAudio ? 'ON' : 'OFF', '#a78bfa', st.settings.ambientAudio, () => onAction('toggle_audio'));
      drawBtn(356, 326, 312, 120, 'GO HOME', 'CONSOLE ROOM', '#fbbf24', false, () => onAction('return_tardis'));
      drawBtn(688, 326, 312, 120, 'BACKUP JSON', 'SAVE ALL DATA', '#34d399', false, () => onAction('backup_data'));
      drawBtn(24, 472, 976, 108, 'HIDE TABLET (LEFT RING+THUMB OR X TO RESTORE)', '', '#fb7185', false, () => onAction('toggle_tablet'));
    }

    // Footer Bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, ch - 76, cw, 76);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`LOC: ${curSpace.name}  |  TOOL: ${ui.activeTool.toUpperCase()}  |  ${ui.measureText}`, 24, ch - 30);
    tex.needsUpdate = true;
  }

  function drawWallPanels() {
    const st = graph.getState();
    const mm = String(Math.floor(ui.timerSec / 60)).padStart(2, '0');
    const ss = String(ui.timerSec % 60).padStart(2, '0');

    // LEFT WING: Teleport Hub + Focus Timer
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallLeft; clearRegions();
      ctx.fillStyle = 'rgba(8, 13, 22, 0.90)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#38bdf8'; ctx.font = '900 32px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('SPATIAL DESTINATIONS', 28, 52);
      graph.getSpaces().slice(0, 4).forEach((sp, i) => {
        drawBtn(28, 76 + i * 94, cw - 56, 80, sp.name.slice(0, 22), sp.id === st.currentSpaceId ? 'ACTIVE' : 'WARP HERE', sp.color || '#38bdf8', sp.id === st.currentSpaceId, () => {
          onAction('warp_direct', sp.id);
        });
      });
      ctx.fillStyle = '#fbbf24'; ctx.font = '900 54px monospace'; ctx.textAlign = 'center';
      ctx.fillText(`${mm}:${ss}`, cw / 2, 525);
      drawBtn(28, 560, 265, 86, ui.timerRunning ? 'PAUSE' : 'START', 'FOCUS TIMER', '#34d399', ui.timerRunning, () => { ui.timerRunning = !ui.timerRunning; onSound?.(520, 0.06); drawWallPanels(); });
      drawBtn(316, 560, 265, 86, '25 MIN', 'POMODORO', '#fbbf24', false, () => { ui.timerSec = 1500; ui.timerRunning = false; onSound?.(480, 0.06); drawWallPanels(); });
      drawBtn(604, 560, 268, 86, '10 MIN', 'SPRINT', '#38bdf8', false, () => { ui.timerSec = 600; ui.timerRunning = false; onSound?.(480, 0.06); drawWallPanels(); });
      drawBtn(28, 666, cw - 56, 82, ui.passthrough ? 'RETURN INSIDE TARDIS' : 'SWITCH TO PASSTHROUGH', '', '#fb7185', false, () => onAction('toggle_passthrough'));
      tex.needsUpdate = true;
    }

    // CENTER WING: Persistent Checklist + Laser Readout + Wall Controls
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallCenter; clearRegions();
      ctx.fillStyle = 'rgba(11, 11, 16, 0.90)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#fbbf24'; ctx.font = '900 36px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('PASSTHROUGH COMMAND WALL', 32, 56);
      ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'right';
      ctx.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), cw - 32, 56);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)'; ctx.fillRect(32, 84, cw - 64, 78);
      ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'center';
      ctx.fillText(`MEASURE: ${ui.measureText}`, cw / 2, 132);

      graph.getTasks().forEach((t, i) => {
        drawBtn(32, 184 + i * 86, cw - 64, 74, (t.done ? '[✓] ' : '[ ] ') + t.text, '', t.done ? '#34d399' : '#fbbf24', t.done, () => {
          graph.toggleTask(i); onSound?.(600, 0.05); drawWallPanels();
        });
      });
      drawBtn(32, 636, 360, 84, '+ AR CHALKBOARD', 'PERSISTENT NOTES', '#fbbf24', false, () => onAction('spawn_board'));
      drawBtn(420, 636, 360, 84, 'RECENTER WALL', 'FACE ME', '#38bdf8', false, () => onAction('summon_wall'));
      drawBtn(808, 636, 360, 84, 'HIDE WALL', 'CLEAR VIEW', '#fb7185', false, () => onAction('toggle_wall'));
      tex.needsUpdate = true;
    }

    // RIGHT WING: Live Spatial Tools + Hardware Hub
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallRight; clearRegions();
      ctx.fillStyle = 'rgba(8, 16, 15, 0.90)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#34d399'; ctx.font = '900 32px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('SPATIAL TOOLBELT', 28, 52);
      drawBtn(28, 78, 405, 112, '3D SKETCH PEN', ui.activeTool === 'sketch' ? 'DRAWING ON' : 'TAP TO DRAW', SKETCH_COLORS[ui.sketchColorIdx], ui.activeTool === 'sketch', () => onAction('set_tool', ui.activeTool === 'sketch' ? 'pointer' : 'sketch'));
      drawBtn(462, 78, 410, 112, 'LASER TAPE', ui.activeTool === 'measure' ? 'MEASURING ON' : '2-PT RULER', '#38bdf8', ui.activeTool === 'measure', () => onAction('set_tool', ui.activeTool === 'measure' ? 'pointer' : 'measure'));
      drawBtn(28, 212, 405, 112, 'SPIRIT LEVEL', ui.levelActive ? 'ACTIVE' : 'BUBBLE BAR', '#34d399', ui.levelActive, () => onAction('toggle_level'));
      drawBtn(462, 212, 410, 112, '+ WORKBENCH', '3D TABLE', '#f97316', false, () => onAction('spawn_desk'));
      drawBtn(28, 346, 405, 102, 'INK COLOR', 'SWITCH', SKETCH_COLORS[ui.sketchColorIdx], false, () => onAction('cycle_sketch_color'));
      drawBtn(462, 346, 410, 102, 'UNDO / CLEAR', 'LAST STROKE', '#fb7185', false, () => onAction('undo_edit'));
      // ESP32-S3 Hardware Bridge Slot
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
      ctx.fillRect(28, 476, cw - 56, 165); ctx.strokeRect(28, 476, cw - 56, 165);
      ctx.fillStyle = '#38bdf8'; ctx.font = '900 26px monospace'; ctx.textAlign = 'left';
      ctx.fillText('ESP32-S3 HARDWARE BRIDGE', 52, 520);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '22px monospace';
      ctx.fillText('Status: Standby (ws://local)', 52, 562);
      ctx.fillText('Ready for LAFVIN Sensor Stream', 52, 602);
      drawBtn(28, 666, cw - 56, 82, 'EXPORT FULL BACKUP JSON', '', '#fbbf24', false, () => onAction('backup_data'));
      tex.needsUpdate = true;
    }
  }

  function redrawAll() {
    drawHandTablet();
    if (wallGroup.visible) drawWallPanels();
  }
  function summonWall(headPos, headDir) {
    const flatDir = headDir.clone(); flatDir.y = 0;
    if (flatDir.lengthSq() < 0.001) flatDir.set(0, 0, -1);
    flatDir.normalize();
    wallGroup.position.set(headPos.x + flatDir.x * 1.55, Math.max(1.15, headPos.y - 0.05), headPos.z + flatDir.z * 1.55);
    wallGroup.lookAt(headPos.x, wallGroup.position.y, headPos.z);
    wallGroup.scale.setScalar(ui.wallScale);
    wallGroup.visible = true;
    ui.wallVisible = true;
    drawWallPanels();
    drawHandTablet();
  }
  function tickTimer() {
    if (ui.timerRunning && ui.timerSec > 0) {
      ui.timerSec--;
      if (ui.timerSec === 0) { ui.timerRunning = false; onSound?.(880, 0.3); }
      if (wallGroup.visible) drawWallPanels();
    }
  }

  redrawAll();
  return { handTabletGroup, wallGroup, panels, ui, SKETCH_COLORS, redrawAll, summonWall, tickTimer };
}