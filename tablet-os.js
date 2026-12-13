import * as THREE from 'three';

function makeUiPanel(width, height, cw, ch, frameColor = 0xc89643) {
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.userData = { shared: true };
  const group = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, height + 0.03, 0.014), new THREE.MeshStandardMaterial({ color: 0x110e0c, roughness: 0.35, metalness: 0.8 })); back.position.z = -0.01; group.add(back);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.042, height + 0.042, 0.01), new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.28, metalness: 0.85 })); rim.position.z = -0.014; group.add(rim);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.97, side: THREE.DoubleSide })); screen.position.z = 0.004; group.add(screen);
  const regions = [];
  const clearRegions = () => { regions.length = 0; };
  const drawBtn = (x, y, w, h, label, sub, accent, active, fn) => {
    ctx.save(); ctx.fillStyle = active ? accent : 'rgba(18, 22, 32, 0.94)'; ctx.strokeStyle = accent; ctx.lineWidth = active ? 5 : 3;
    ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, 13); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = active ? '#09090b' : '#f8fafc'; ctx.font = '900 ' + (sub ? 23 : 24) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, sub ? y + h * 0.37 : y + h * 0.52);
    if (sub) { ctx.fillStyle = active ? '#18181b' : accent; ctx.font = 'bold 16px monospace'; ctx.fillText(sub, x + w / 2, y + h * 0.73); }
    ctx.restore();
    if (fn) regions.push({ x, y, w, h, fn });
  };
  screen.userData = {
    isUiPanel: true, width, height,
    handleUv: (uv) => {
      const px = uv.x * cw, py = (1 - uv.y) * ch;
      for (let i = regions.length - 1; i >= 0; i--) { const r = regions[i]; if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) { r.fn(); return true; } }
      return false;
    }
  };
  return { group, screen, ctx, tex, cw, ch, clearRegions, drawBtn };
}

export function createTabletSystem({ graph, onAction, onSound }) {
  const ui = {
    tab: 'edit', travelPage: 0, visible: false, wallVisible: false, wallScale: 1.0,
    passthrough: false, activeTool: 'pointer', sketchColorIdx: 0, levelActive: false,
    scanVisible: false, scanSummary: 'Tap SCAN ROOM in Passthrough', holoSummary: 'No Hologram',
    selectedLabel: 'None', explodePct: 0, fps: 0, measureText: 'Anytime Editor Ready', timerSec: 1500, timerRunning: false
  };
  const SKETCH_COLORS = ['#fbbf24', '#38bdf8', '#34d399', '#fb7185', '#f8fafc'];
  const handPanel = makeUiPanel(0.72, 0.52, 1024, 750, 0xd4a046);
  const handTabletGroup = new THREE.Group(); handTabletGroup.add(handPanel.group); handTabletGroup.visible = false;
  const wallGroup = new THREE.Group(); wallGroup.visible = false;
  const wallLeft = makeUiPanel(0.76, 0.66, 900, 780, 0x38bdf8); wallLeft.group.position.set(-0.98, 0, 0.20); wallLeft.group.rotation.y = 0.34;
  const wallCenter = makeUiPanel(1.12, 0.70, 1200, 750, 0xfbbf24);
  const wallRight = makeUiPanel(0.76, 0.66, 900, 780, 0x34d399); wallRight.group.position.set(0.98, 0, 0.20); wallRight.group.rotation.y = -0.34;
  wallGroup.add(wallLeft.group, wallCenter.group, wallRight.group);
  const panels = [handPanel.screen, wallLeft.screen, wallCenter.screen, wallRight.screen];

  function summonMainScreen(headPos, headDir) {
    const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize();
    handTabletGroup.position.set(headPos.x + f.x * 0.88, Math.max(0.95, headPos.y - 0.08), headPos.z + f.z * 0.88);
    handTabletGroup.lookAt(headPos.x, headPos.y - 0.02, headPos.z);
    handTabletGroup.visible = true; ui.visible = true; drawHandTablet();
  }
  function hideMainScreen() { handTabletGroup.visible = false; ui.visible = false; }

  function drawHandTablet() {
    const { ctx, cw, ch, clearRegions, drawBtn, tex } = handPanel; clearRegions();
    const st = graph.getState(), curSpace = graph.getSpace(st.currentSpaceId), dest = graph.getSpace(st.selectedDestId);
    const activeWh = graph.getActiveWebhook();
    ctx.fillStyle = 'rgba(10, 12, 18, 0.97)'; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#18130e'; ctx.fillRect(0, 0, cw, 78);
    ctx.fillStyle = '#4ade80'; ctx.font = '900 25px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('TARDIS OS v5.6 • MASTER SCREEN', 22, 46);
    ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace'; ctx.fillText(ui.fps + ' FPS', 488, 46);
    drawBtn(596, 12, 190, 52, ui.passthrough ? 'TARDIS VR' : 'PASSTHRU', '', '#34d399', ui.passthrough, () => onAction('toggle_passthrough'));
    drawBtn(798, 12, 206, 52, 'CLOSE [X]', '', '#f43f5e', false, () => onAction('toggle_tablet'));

    const tabs = [['edit', 'EDIT ROOM', '#4ade80'], ['travel', 'TRAVEL', '#fbbf24'], ['iron', 'IRON LAB', '#22d3ee'], ['apps', 'WEB/APPS', '#f472b6'], ['sys', 'MR / SYS', '#a78bfa']];
    tabs.forEach(([id, lbl, col], i) => drawBtn(18 + i * 199, 90, 190, 56, lbl, '', col, ui.tab === id, () => { ui.tab = id; onSound?.(480, 0.05); drawHandTablet(); }));

    if (ui.tab === 'edit') {
      // Row 1: Core Anytime Selection, Delete & Undo
      drawBtn(22, 162, 236, 108, 'POINTER', 'USE / FIRE', '#94a3b8', ui.activeTool === 'pointer', () => onAction('set_tool', 'pointer'));
      drawBtn(270, 162, 236, 108, 'SELECT OBJ', 'HIGHLIGHT', '#38bdf8', ui.activeTool === 'select', () => onAction('set_tool', ui.activeTool === 'select' ? 'pointer' : 'select'));
      drawBtn(518, 162, 236, 108, 'DELETE MODE', 'CLICK TO ZAP', '#f43f5e', ui.activeTool === 'delete', () => onAction('set_tool', ui.activeTool === 'delete' ? 'pointer' : 'delete'));
      drawBtn(766, 162, 236, 108, 'UNDO', graph.getUndoCount() + ' STEPS', '#fbbf24', false, () => onAction('undo_edit'));
      // Row 2: Spawn Working Tools & Webhooks Anywhere
      drawBtn(22, 286, 316, 108, '+ WEBHOOK', (activeWh?.name || 'HOOK').slice(0, 14), '#4ade80', false, () => onAction('spawn_webhook'));
      drawBtn(354, 286, 316, 108, '+ CHALKBOARD', 'DROP IN FRONT', '#fbbf24', false, () => onAction('spawn_board'));
      drawBtn(686, 286, 316, 108, '+ WORKBENCH', 'SPAWN DESK', '#f97316', false, () => onAction('spawn_desk'));
      // Row 3: 3D Sketch, Portal Gun, Laser Tape & Next Hook
      drawBtn(22, 410, 236, 104, '3D SKETCH', SKETCH_COLORS[ui.sketchColorIdx], SKETCH_COLORS[ui.sketchColorIdx], ui.activeTool === 'sketch', () => onAction('set_tool', ui.activeTool === 'sketch' ? 'pointer' : 'sketch'));
      drawBtn(270, 410, 236, 104, 'PORTAL GUN', '-> ' + dest.name.slice(0, 10), '#22d3ee', ui.activeTool === 'portal_gun', () => onAction('set_tool', ui.activeTool === 'portal_gun' ? 'pointer' : 'portal_gun'));
      drawBtn(518, 410, 236, 104, 'LASER TAPE', 'MEASURE 3D', '#38bdf8', ui.activeTool === 'measure', () => onAction('set_tool', ui.activeTool === 'measure' ? 'pointer' : 'measure'));
      drawBtn(766, 410, 236, 104, 'NEXT HOOK', 'CYCLE URL', '#34d399', false, () => onAction('cycle_webhook'));
      // Row 4: Actions on Currently Selected Object
      drawBtn(22, 530, 236, 104, 'DEL SELECTED', ui.selectedLabel.slice(0, 12), '#f43f5e', false, () => onAction('delete_selected'));
      drawBtn(270, 530, 236, 104, 'MOVE TO ME', 'REPOSITION', '#38bdf8', false, () => onAction('move_selected'));
      drawBtn(518, 530, 236, 104, 'ROTATE 45', 'TURN OBJ', '#a78bfa', false, () => onAction('rotate_selected'));
      drawBtn(766, 530, 236, 104, 'ROOM MOOD', st.settings.mood.toUpperCase(), '#fbbf24', false, () => onAction('cycle_mood'));
    } else if (ui.tab === 'travel') {
      const allSpaces = graph.getSpaces(), pages = Math.max(1, Math.ceil(allSpaces.length / 6));
      ui.travelPage = (ui.travelPage || 0) % pages;
      allSpaces.slice(ui.travelPage * 6, ui.travelPage * 6 + 6).forEach((sp, idx) => {
        const col = idx % 2, row = Math.floor(idx / 2), isSel = sp.id === st.selectedDestId, isHere = sp.id === st.currentSpaceId;
        drawBtn(24 + col * 494, 162 + row * 98, 476, 86, sp.name.slice(0, 20), isHere ? 'YOU ARE HERE' : (isSel ? 'PORTAL TARGET' : 'TAP TO LOCK'), sp.color || '#38bdf8', isSel, () => onAction('select_dest', sp.id));
      });
      drawBtn(24, 466, 236, 88, 'PORTAL GUN', 'SHOOT WALL', '#4ade80', ui.activeTool === 'portal_gun', () => onAction('set_tool', ui.activeTool === 'portal_gun' ? 'pointer' : 'portal_gun'));
      drawBtn(272, 466, 236, 88, 'WEB TOOLS', 'MAP & LOFT', '#f472b6', false, () => onAction('warp_direct', 'web_tools'));
      drawBtn(520, 466, 236, 88, '+ FORGE ROOM', 'NEW STUDIO', '#34d399', false, () => onAction('forge_space'));
      drawBtn(768, 466, 232, 88, 'NEXT PAGE', 'PG ' + (ui.travelPage + 1) + '/' + pages, '#38bdf8', false, () => { ui.travelPage = (ui.travelPage + 1) % pages; onSound?.(500, 0.05); drawHandTablet(); });
      drawBtn(24, 568, 480, 76, 'WARP NOW -> ' + dest.name.slice(0, 14), '', '#fbbf24', false, () => onAction('enter_dest'));
      drawBtn(520, 568, 236, 76, 'VWORP FLIGHT', '3s JUMP', '#fb7185', false, () => onAction('engage_flight'));
      drawBtn(768, 568, 232, 76, 'DELETE MODE', 'ZAP PORTALS', '#f43f5e', ui.activeTool === 'delete', () => onAction('set_tool', ui.activeTool === 'delete' ? 'pointer' : 'delete'));
    } else if (ui.tab === 'iron') {
      drawBtn(22, 162, 316, 108, 'SCAN ROOM 3D', 'QUEST DEPTH', '#22d3ee', ui.scanVisible, () => onAction('scan_room'));
      drawBtn(354, 162, 316, 108, 'SAVE AS ROOM', 'TO TARDIS', '#34d399', false, () => onAction('save_scan_room'));
      drawBtn(686, 162, 316, 108, 'EXPORT CAD', 'FLOOR .GLB', '#38bdf8', false, () => onAction('export_scan_glb'));
      drawBtn(22, 286, 316, 112, '+ WATCH DEMO', '14-PART MECH', '#fbbf24', false, () => onAction('spawn_watch'));
      drawBtn(354, 286, 316, 112, 'HOLO GRAB', 'PULL PARTS', '#4ade80', ui.activeTool === 'holo_grab', () => onAction('set_tool', ui.activeTool === 'holo_grab' ? 'pointer' : 'holo_grab'));
      drawBtn(686, 286, 316, 112, 'CLONE OBJ', 'REPLICATOR', '#f472b6', false, () => onAction('holo_clone'));
      drawBtn(22, 414, 236, 104, 'EXPLODE -', 'ASSEMBLE', '#38bdf8', false, () => onAction('holo_explode', -0.25));
      drawBtn(270, 414, 236, 104, 'EXPLODE +', ui.explodePct + '% OPEN', '#fbbf24', ui.explodePct > 0, () => onAction('holo_explode', 0.25));
      drawBtn(518, 414, 236, 104, 'X-RAY VIEW', 'WIREFRAME', '#22d3ee', false, () => onAction('holo_xray'));
      drawBtn(766, 414, 236, 104, 'RESET PARTS', 'SNAP BACK', '#94a3b8', false, () => onAction('holo_reset'));
      drawBtn(22, 534, 236, 104, 'SCALE +', 'BIGGER', '#34d399', false, () => onAction('holo_scale', 1.25));
      drawBtn(270, 534, 236, 104, 'SCALE -', 'SMALLER', '#34d399', false, () => onAction('holo_scale', 0.8));
      drawBtn(518, 534, 236, 104, 'EXPORT HOLO', 'SAVE .GLB', '#a78bfa', false, () => onAction('holo_export'));
      drawBtn(766, 534, 236, 104, 'DELETE OBJ', 'REMOVE', '#f43f5e', false, () => onAction('holo_delete'));
    } else if (ui.tab === 'apps') {
      graph.getBookmarks().slice(0, 6).forEach((b, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        drawBtn(24 + col * 332, 164 + row * 108, 314, 94, b.name.slice(0, 14), 'OPEN SITE', b.color || '#38bdf8', false, () => onAction('open_url', { name: b.name, url: b.url, embed: b.embed }));
      });
      graph.getMyApps().slice(0, 3).forEach((a, i) => drawBtn(24 + i * 332, 394, 314, 102, a.name.slice(0, 14), 'MY APP FORGE', a.color || '#34d399', false, () => onAction('open_url', { name: a.name, url: a.url, embed: true })));
      drawBtn(24, 518, 480, 114, 'EDIT WEBHOOKS (2D)', 'ADD / TEST URLS', '#4ade80', false, () => onAction('open_webhooks_2d'));
      drawBtn(520, 518, 480, 114, 'WEB TOOLS LOFT', '3D DESIGN & GUIDES', '#f472b6', false, () => onAction('warp_direct', 'web_tools'));
    } else {
      drawBtn(24, 164, 312, 112, ui.passthrough ? 'TARDIS VR' : 'PASSTHROUGH', 'MIXED REALITY', '#34d399', ui.passthrough, () => onAction('toggle_passthrough'));
      drawBtn(356, 164, 312, 112, ui.wallVisible ? 'HIDE MR WALL' : 'SUMMON WALL', '3-PANEL HUD', '#38bdf8', ui.wallVisible, () => onAction('toggle_wall'));
      drawBtn(688, 164, 312, 112, 'FLOOR TELEPORT', st.settings.floorTeleport === false ? 'OFF' : 'ON', '#fbbf24', st.settings.floorTeleport !== false, () => onAction('toggle_teleport'));
      drawBtn(24, 292, 312, 112, 'HEIGHT +', Math.round(st.settings.seatedBoost * 100) + ' cm', '#34d399', false, () => onAction('height_delta', 0.1));
      drawBtn(356, 292, 312, 112, 'HEIGHT -', 'LOWER VIEW', '#38bdf8', false, () => onAction('height_delta', -0.1));
      drawBtn(688, 292, 312, 112, 'TURN MODE', st.settings.smoothTurn ? 'SMOOTH' : 'SNAP 30', '#fbbf24', false, () => onAction('toggle_turn'));
      drawBtn(24, 420, 312, 108, 'TARDIS HUM', st.settings.ambientAudio ? 'ON' : 'OFF', '#a78bfa', st.settings.ambientAudio, () => onAction('toggle_audio'));
      drawBtn(356, 420, 312, 108, 'GO HOME', 'CONSOLE ROOM', '#fbbf24', false, () => onAction('return_tardis'));
      drawBtn(688, 420, 312, 108, 'BACKUP JSON', 'SAVE ALL', '#34d399', false, () => onAction('backup_data'));
      drawBtn(24, 544, 976, 88, 'LEFT Y = INSTANT UNDO  |  LEFT WRIST OR X = TOGGLE SCREEN', '', '#38bdf8', false, () => onAction('toggle_tablet'));
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, ch - 78, cw, 78);
    ctx.fillStyle = '#fde68a'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'left';
    const footer = 'TOOL: ' + ui.activeTool.toUpperCase() + ' | SEL: ' + ui.selectedLabel + ' | ' + ui.measureText;
    ctx.fillText(footer.slice(0, 68), 20, ch - 30);
    tex.needsUpdate = true;
  }

  function drawWallPanels() {
    const mm = String(Math.floor(ui.timerSec / 60)).padStart(2, '0'), ss = String(ui.timerSec % 60).padStart(2, '0');
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallLeft; clearRegions();
      ctx.fillStyle = 'rgba(8, 13, 22, 0.92)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#22d3ee'; ctx.font = '900 32px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('IRON MAN AR LAB', 28, 52);
      drawBtn(28, 78, cw - 56, 84, 'SCAN ROOM 3D FLOOR PLAN', ui.scanSummary.slice(0, 26), '#22d3ee', ui.scanVisible, () => onAction('scan_room'));
      drawBtn(28, 178, 405, 84, '+ WATCH DEMO', '14-PART MECH', '#fbbf24', false, () => onAction('spawn_watch'));
      drawBtn(462, 178, 410, 84, '+ WEBHOOK PANEL', 'DROP IN ROOM', '#4ade80', false, () => onAction('spawn_webhook'));
      drawBtn(28, 278, 405, 84, 'DELETE MODE', 'ZAP ITEMS', '#f43f5e', ui.activeTool === 'delete', () => onAction('set_tool', ui.activeTool === 'delete' ? 'pointer' : 'delete'));
      drawBtn(462, 278, 410, 84, 'UNDO EDIT', graph.getUndoCount() + ' STEPS', '#fbbf24', false, () => onAction('undo_edit'));
      ctx.fillStyle = '#fbbf24'; ctx.font = '900 50px monospace'; ctx.textAlign = 'center'; ctx.fillText(mm + ':' + ss, cw / 2, 480);
      drawBtn(28, 522, 265, 84, ui.timerRunning ? 'PAUSE' : 'START', 'FOCUS', '#34d399', ui.timerRunning, () => { ui.timerRunning = !ui.timerRunning; onSound?.(520, 0.06); drawWallPanels(); });
      drawBtn(316, 522, 265, 84, '25 MIN', 'WORK', '#fbbf24', false, () => { ui.timerSec = 1500; ui.timerRunning = false; onSound?.(480, 0.06); drawWallPanels(); });
      drawBtn(604, 522, 268, 84, '10 MIN', 'SPRINT', '#38bdf8', false, () => { ui.timerSec = 600; ui.timerRunning = false; onSound?.(480, 0.06); drawWallPanels(); });
      drawBtn(28, 634, cw - 56, 94, ui.passthrough ? 'RETURN INSIDE TARDIS' : 'SWITCH TO PASSTHROUGH', '', '#fb7185', false, () => onAction('toggle_passthrough'));
      tex.needsUpdate = true;
    }
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallCenter; clearRegions();
      ctx.fillStyle = 'rgba(11, 11, 16, 0.92)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#fbbf24'; ctx.font = '900 36px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('PASSTHROUGH COMMAND WALL', 32, 56);
      ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'right'; ctx.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), cw - 32, 56);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)'; ctx.fillRect(32, 84, cw - 64, 74);
      ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center'; ctx.fillText(ui.measureText, cw / 2, 130);
      graph.getTasks().forEach((t, i) => drawBtn(32, 180 + i * 86, cw - 64, 74, (t.done ? '[OK] ' : '[  ] ') + t.text, '', t.done ? '#34d399' : '#fbbf24', t.done, () => { graph.toggleTask(i); onSound?.(600, 0.05); drawWallPanels(); }));
      drawBtn(32, 634, 360, 84, '+ AR CHALKBOARD', 'PERSISTENT', '#fbbf24', false, () => onAction('spawn_board'));
      drawBtn(420, 634, 360, 84, 'RECENTER WALL', 'FACE ME', '#38bdf8', false, () => onAction('summon_wall'));
      drawBtn(808, 634, 360, 84, 'HIDE WALL', 'CLEAR VIEW', '#fb7185', false, () => onAction('toggle_wall'));
      tex.needsUpdate = true;
    }
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallRight; clearRegions();
      ctx.fillStyle = 'rgba(8, 16, 15, 0.92)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#34d399'; ctx.font = '900 32px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('SPATIAL TOOLBELT', 28, 52);
      drawBtn(28, 78, 405, 112, 'SELECT OBJ', ui.activeTool === 'select' ? 'ACTIVE' : 'MOVE / DEL', '#38bdf8', ui.activeTool === 'select', () => onAction('set_tool', ui.activeTool === 'select' ? 'pointer' : 'select'));
      drawBtn(462, 78, 410, 112, 'PORTAL GUN', ui.activeTool === 'portal_gun' ? 'ACTIVE' : 'SHOOT WALL', '#4ade80', ui.activeTool === 'portal_gun', () => onAction('set_tool', ui.activeTool === 'portal_gun' ? 'pointer' : 'portal_gun'));
      drawBtn(28, 212, 405, 112, 'LASER TAPE', ui.activeTool === 'measure' ? 'ACTIVE' : '2-PT RULER', '#38bdf8', ui.activeTool === 'measure', () => onAction('set_tool', ui.activeTool === 'measure' ? 'pointer' : 'measure'));
      drawBtn(462, 212, 410, 112, '3D SKETCH', ui.activeTool === 'sketch' ? 'DRAWING' : 'AIR PEN', SKETCH_COLORS[ui.sketchColorIdx], ui.activeTool === 'sketch', () => onAction('set_tool', ui.activeTool === 'sketch' ? 'pointer' : 'sketch'));
      drawBtn(28, 346, 405, 102, 'SPIRIT LEVEL', ui.levelActive ? 'ACTIVE' : 'BUBBLE', '#34d399', ui.levelActive, () => onAction('toggle_level'));
      drawBtn(462, 346, 410, 102, 'EXPORT CAD', 'SCAN .GLB', '#fbbf24', false, () => onAction('export_scan_glb'));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.fillRect(28, 476, cw - 56, 165); ctx.strokeRect(28, 476, cw - 56, 165);
      ctx.fillStyle = '#38bdf8'; ctx.font = '900 26px monospace'; ctx.textAlign = 'left'; ctx.fillText('ESP32-S3 HARDWARE BRIDGE', 52, 520);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '22px monospace'; ctx.fillText('Use + WEBHOOK to trigger', 52, 562); ctx.fillText('http://ESP32-IP/action live!', 52, 602);
      drawBtn(28, 666, cw - 56, 82, 'EXPORT FULL BACKUP JSON', '', '#fbbf24', false, () => onAction('backup_data'));
      tex.needsUpdate = true;
    }
  }
  function redrawAll() { drawHandTablet(); if (wallGroup.visible) drawWallPanels(); }
  function summonWall(headPos, headDir) { const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize(); wallGroup.position.set(headPos.x + f.x * 1.55, Math.max(1.15, headPos.y - 0.05), headPos.z + f.z * 1.55); wallGroup.lookAt(headPos.x, wallGroup.position.y, headPos.z); wallGroup.scale.setScalar(ui.wallScale); wallGroup.visible = true; ui.wallVisible = true; drawWallPanels(); drawHandTablet(); }
  function tickTimer() { if (ui.timerRunning && ui.timerSec > 0) { ui.timerSec--; if (ui.timerSec === 0) { ui.timerRunning = false; onSound?.(880, 0.3); } if (wallGroup.visible) drawWallPanels(); } }
  redrawAll();
  return { handTabletGroup, wallGroup, panels, ui, SKETCH_COLORS, redrawAll, summonMainScreen, hideMainScreen, summonWall, tickTimer };
}