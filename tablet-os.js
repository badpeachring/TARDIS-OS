import * as THREE from 'three';
import { PREFAB_LIST } from './prefab-catalog.js?v=75';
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
    ctx.fillStyle = active ? '#09090b' : '#f8fafc'; ctx.font = '900 ' + (w < 170 ? 19 : (sub ? 21 : 23)) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, sub ? y + h * 0.37 : y + h * 0.52);
    if (sub) { ctx.fillStyle = active ? '#18181b' : accent; ctx.font = 'bold 15px monospace'; ctx.fillText(sub, x + w / 2, y + h * 0.73); }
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
    tab: 'travel', travelPage: 0, buildPage: 0, buildCat: 'cozy', scanPage: 0, scanFilter: 'all', visible: false, wallVisible: false, wallScale: 1.0,
    passthrough: false, activeTool: 'pointer', sketchColorIdx: 0, levelActive: false,
    scanVisible: false, scanSummary: 'Tap SCAN ROOM in Passthrough', holoSummary: 'No Hologram',
    bpName: '8ft Storage Rack', bpStepText: 'Spawn 1:1 in Shop or Mini', bpScale: '1to1', bpExplodePct: 0,
    selectedLabel: 'None', explodePct: 0, fps: 0, measureText: '3D Blueprint Builder Ready', timerSec: 1500, timerRunning: false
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
  function summonMainScreen(headPos, headDir, sc = 1) {
    const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize();
    handTabletGroup.scale.setScalar(sc);
    const py = sc < 0.5 ? (headPos.y - 0.04 * sc) : Math.max(0.95, headPos.y - 0.08);
    handTabletGroup.position.set(headPos.x + f.x * 0.88 * sc, py, headPos.z + f.z * 0.88 * sc);
    handTabletGroup.lookAt(headPos.x, headPos.y - 0.02 * sc, headPos.z);
    handTabletGroup.visible = true; ui.visible = true; drawHandTablet();
  }
  function hideMainScreen() { handTabletGroup.visible = false; ui.visible = false; }
  function drawHandTablet() {
    const { ctx, cw, ch, clearRegions, drawBtn, tex } = handPanel; clearRegions();
    const st = graph.getState(), curSpace = graph.getSpace(st.currentSpaceId), dest = graph.getSpace(st.selectedDestId);
    const activeWh = graph.getActiveWebhook();
    ctx.fillStyle = 'rgba(10, 12, 18, 0.97)'; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#18130e'; ctx.fillRect(0, 0, cw, 78);
    ctx.fillStyle = '#38bdf8'; ctx.font = '900 25px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('TARDIS OS v8.0 • GOD TERMINAL', 22, 46);
    ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 18px monospace'; ctx.fillText(ui.fps + ' FPS', 488, 46);
    drawBtn(596, 12, 190, 52, ui.passthrough ? 'TARDIS VR' : 'PASSTHRU', '', '#34d399', ui.passthrough, () => onAction('toggle_passthrough'));
    drawBtn(798, 12, 206, 52, 'CLOSE [X]', '', '#f43f5e', false, () => onAction('toggle_tablet'));
    const tabs = [
      ['travel', 'TRAVEL', '#fbbf24'],
      ['builds', 'BUILDS', '#34d399'],
      ['bp',     'PLANS',  '#22d3ee'],
      ['scans',  'SCANS',  '#38bdf8'],
      ['edit',   'EDIT',   '#4ade80'],
      ['iron',   'HOLO',   '#f472b6'],
      ['sys',    'SYS',    '#a78bfa']
    ];
    tabs.forEach(([id, lbl, col], i) => drawBtn(16 + i * 142, 90, 136, 56, lbl, '', col, ui.tab === id, () => { ui.tab = id; onSound?.(480, 0.05); drawHandTablet(); }));

    if (ui.tab === 'builds') {
      const cats = [['cozy', 'COZY', '#f59e0b'], ['scifi', 'SCI-FI', '#22d3ee'], ['outdoor', 'OUTDOOR', '#34d399'], ['fun', 'FUN', '#ec4899'], ['custom', 'MY .GLBS', '#f472b6']];
      cats.forEach(([cid, cl, cc], i) => drawBtn(18 + i * 199, 158, 190, 52, cl, '', cc, ui.buildCat === cid, () => { ui.buildCat = cid; ui.buildPage = 0; onSound?.(520, 0.05); drawHandTablet(); }));
      const list = ui.buildCat === 'custom' ? graph.getCustomProps() : PREFAB_LIST.filter(p => p.cat === ui.buildCat);
      const pages = Math.max(1, Math.ceil(list.length / 6));
      ui.buildPage = (ui.buildPage || 0) % pages;
      const slice = list.slice(ui.buildPage * 6, ui.buildPage * 6 + 6);
      if (!slice.length) {
        ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 25px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('No custom .GLBs yet — funnel them from your phone!', cw / 2, 360);
      } else {
        slice.forEach((it, idx) => {
          const col = idx % 2, row = Math.floor(idx / 2);
          if (ui.buildCat === 'custom') {
            drawBtn(22 + col * 496, 224 + row * 104, 480, 92, it.name.slice(0, 20), 'DROP CUSTOM .GLB', '#f472b6', false, () => onAction('spawn_custom_prop', it.id));
          } else {
            drawBtn(22 + col * 496, 224 + row * 104, 480, 92, it.name, it.sub, it.col, false, () => onAction('spawn_prefab', it.id));
          }
        });
      }
      drawBtn(22,  548, 236, 92, 'PHONE FUNNEL', 'WORLDS / .GLB', '#34d399', false, () => onAction('open_funnel_2d'));
      drawBtn(266, 548, 236, 92, 'GOD TERMINAL', 'HOLO / LIVE EXEC', '#f43f5e', false, () => onAction('toggle_god_terminal'));
      drawBtn(518, 548, 236, 92, 'UNDO LAST', graph.getUndoCount() + ' STEPS', '#fbbf24', false, () => onAction('undo_edit'));
      drawBtn(766, 548, 236, 92, 'NEXT PAGE', 'PG ' + (ui.buildPage + 1) + '/' + pages, '#38bdf8', false, () => { ui.buildPage = (ui.buildPage + 1) % pages; onSound?.(500, 0.05); drawHandTablet(); });
    } else if (ui.tab === 'bp') {
      ctx.fillStyle = '#071a14'; ctx.fillRect(22, 160, 980, 88);
      ctx.strokeStyle = '#34d399'; ctx.lineWidth = 3; ctx.strokeRect(22, 160, 980, 88);
      ctx.fillStyle = '#fde047'; ctx.font = '900 26px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(String(ui.bpName || 'Storage Blueprint').slice(0, 42), 38, 196);
      ctx.fillStyle = '#a7f3d0'; ctx.font = 'bold 18px monospace';
      ctx.fillText(String(ui.bpStepText || '').slice(0, 66), 38, 232);

      drawBtn(22,  264, 236, 90, '< PREV PLAN', 'CYCLE LIST', '#38bdf8', false, () => onAction('bp_prev'));
      drawBtn(270, 264, 236, 90, 'NEXT PLAN >', 'CYCLE LIST', '#38bdf8', false, () => onAction('bp_next'));
      drawBtn(518, 264, 236, 90, 'SPAWN 1:1',   'REAL SHOP SIZE', '#34d399', ui.bpScale === '1to1', () => onAction('bp_spawn_1to1'));
      drawBtn(766, 264, 236, 90, 'SPAWN MINI',  '20% TABLETOP', '#fbbf24', ui.bpScale === 'mini', () => onAction('bp_spawn_mini'));

      drawBtn(22,  368, 236, 90, '< PREV STEP', 'BUILD ORDER', '#22d3ee', false, () => onAction('bp_step_prev'));
      drawBtn(270, 368, 236, 90, 'NEXT STEP >', 'HIGHLIGHT', '#22d3ee', false, () => onAction('bp_step_next'));
      drawBtn(518, 368, 236, 90, 'ALL SOLID',   'FULL VIEW', '#4ade80', false, () => onAction('bp_step_all'));
      drawBtn(766, 368, 236, 90, 'ROTATE 45',   'ALIGN WALL', '#a78bfa', false, () => onAction('bp_rotate'));

      drawBtn(22,  472, 236, 90, 'EXPLODE -',   'ASSEMBLE', '#fbbf24', false, () => onAction('bp_explode', -0.25));
      drawBtn(270, 472, 236, 90, 'EXPLODE +',   ui.bpExplodePct + '% OPEN', '#fbbf24', ui.bpExplodePct > 0, () => onAction('bp_explode', 0.25));
      drawBtn(518, 472, 236, 90, 'MOVE TO ME',  'PLACE HERE', '#38bdf8', false, () => onAction('bp_move_here'));
      drawBtn(766, 472, 236, 90, 'X-RAY',       'WIREFRAME', '#f472b6', false, () => onAction('bp_xray'));

      drawBtn(22,  576, 484, 78, 'OPEN 2D BLUEPRINT STUDIO & CUT LIST', '', '#34d399', false, () => onAction('open_blueprints_2d'));
      drawBtn(518, 576, 236, 78, 'EXPORT .GLB', '3D FILE', '#a78bfa', false, () => onAction('bp_export_glb'));
      drawBtn(766, 576, 236, 78, 'CLEAR PLAN',  'REMOVE', '#f43f5e', false, () => onAction('bp_clear'));
    } else if (ui.tab === 'travel') {
      const allSpaces = graph.getSpaces(), pages = Math.max(1, Math.ceil(allSpaces.length / 6));
      ui.travelPage = (ui.travelPage || 0) % pages;
      allSpaces.slice(ui.travelPage * 6, ui.travelPage * 6 + 6).forEach((sp, idx) => {
        const col = idx % 2, row = Math.floor(idx / 2), isSel = sp.id === st.selectedDestId, isHere = sp.id === st.currentSpaceId;
        const tag = isHere ? 'YOU ARE HERE' : (sp.type === 'glb_world' ? 'ROOM SCAN' : (isSel ? 'LOCKED TARGET' : 'TAP TO LOCK'));
        drawBtn(24 + col * 494, 162 + row * 98, 476, 86, sp.name.slice(0, 20), tag, sp.color || '#38bdf8', isSel, () => onAction('select_dest', sp.id));
      });
      drawBtn(24, 466, 236, 88, 'WARP NOW', dest.name.slice(0, 12), '#fbbf24', false, () => onAction('enter_dest'));
      drawBtn(272, 466, 236, 88, 'PORTAL GUN', 'SHOOT WALL', '#4ade80', ui.activeTool === 'portal_gun', () => onAction('set_tool', ui.activeTool === 'portal_gun' ? 'pointer' : 'portal_gun'));
      drawBtn(520, 466, 236, 88, 'DEL TARGET', dest.id === 'console_room' ? 'CORE LOCKED' : 'REMOVE ROOM', '#f43f5e', false, () => onAction('delete_space', dest.id));
      drawBtn(768, 466, 232, 88, 'NEXT PAGE', 'PG ' + (ui.travelPage + 1) + '/' + pages, '#38bdf8', false, () => { ui.travelPage = (ui.travelPage + 1) % pages; onSound?.(500, 0.05); drawHandTablet(); });
      drawBtn(24, 568, 480, 76, 'OPEN 2D ATLAS & UPLOAD SCANS', '', '#22d3ee', false, () => onAction('open_atlas_2d'));
      drawBtn(520, 568, 236, 76, 'VWORP JUMP', '3s FLIGHT', '#fb7185', false, () => onAction('engage_flight'));
      drawBtn(768, 568, 232, 76, 'GO HOME', 'CONSOLE', '#a78bfa', false, () => onAction('return_tardis'));
    } else if (ui.tab === 'scans') {
      const filters = [['all', 'ALL'], ['room', 'ROOMS'], ['object', 'OBJECTS'], ['other', 'OTHER']];
      filters.forEach(([f, lbl], i) => drawBtn(22 + i * 248, 160, 236, 54, lbl, '', '#22d3ee', ui.scanFilter === f, () => { ui.scanFilter = f; ui.scanPage = 0; onSound?.(500, 0.05); drawHandTablet(); }));
      const list = graph.getScans(ui.scanFilter);
      const pages = Math.max(1, Math.ceil(list.length / 4));
      ui.scanPage = (ui.scanPage || 0) % pages;
      const slice = list.slice(ui.scanPage * 4, ui.scanPage * 4 + 4);
      if (!slice.length) {
        ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('No scans in this category yet — tap UPLOAD SCANS below', cw / 2, 340);
      } else {
        slice.forEach((sc, i) => {
          const y = 228 + i * 82;
          const col = sc.category === 'room' ? '#34d399' : (sc.category === 'object' ? '#38bdf8' : '#f472b6');
          drawBtn(22, y, 470, 72, sc.name.slice(0, 19), sc.category.toUpperCase() + (sc.driveFileId ? ' • 5TB DRIVE' : ' • LOCAL'), col, false, () => onAction(sc.category === 'room' ? 'enter_scan_room' : 'spawn_scan_holo', sc.id));
          drawBtn(504, y, 165, 72, 'HOLO', 'SPAWN 3D', '#fbbf24', false, () => onAction('spawn_scan_holo', sc.id));
          drawBtn(680, y, 165, 72, 'ENTER', '1:1 ROOM', '#4ade80', false, () => onAction('enter_scan_room', sc.id));
          drawBtn(856, y, 146, 72, 'DEL', '', '#f43f5e', false, () => onAction('delete_scan', sc.id));
        });
      }
      drawBtn(22, 566, 316, 78, '+ UPLOAD SCANS', '2D SCAN VAULT', '#22d3ee', false, () => onAction('open_atlas_2d'));
      drawBtn(354, 566, 316, 78, 'SCAN ROOM 3D', 'QUEST DEPTH', '#34d399', ui.scanVisible, () => onAction('scan_room'));
      drawBtn(686, 566, 316, 78, 'NEXT PAGE', 'PG ' + (ui.scanPage + 1) + '/' + pages, '#38bdf8', false, () => { ui.scanPage = (ui.scanPage + 1) % pages; onSound?.(500, 0.05); drawHandTablet(); });
    } else if (ui.tab === 'edit') {
      drawBtn(22, 162, 236, 108, 'POINTER', 'USE / FIRE', '#94a3b8', ui.activeTool === 'pointer', () => onAction('set_tool', 'pointer'));
      drawBtn(270, 162, 236, 108, 'SELECT OBJ', 'HIGHLIGHT', '#38bdf8', ui.activeTool === 'select', () => onAction('set_tool', ui.activeTool === 'select' ? 'pointer' : 'select'));
      drawBtn(518, 162, 236, 108, 'DELETE MODE', 'CLICK TO ZAP', '#f43f5e', ui.activeTool === 'delete', () => onAction('set_tool', ui.activeTool === 'delete' ? 'pointer' : 'delete'));
      drawBtn(766, 162, 236, 108, 'UNDO', graph.getUndoCount() + ' STEPS', '#fbbf24', false, () => onAction('undo_edit'));
      drawBtn(22, 286, 316, 108, '+ WEBHOOK', (activeWh?.name || 'HOOK').slice(0, 14), '#4ade80', false, () => onAction('spawn_webhook'));
      drawBtn(354, 286, 316, 108, '+ CHALKBOARD', 'DROP IN FRONT', '#fbbf24', false, () => onAction('spawn_board'));
      drawBtn(686, 286, 316, 108, '+ WORKBENCH', 'SPAWN DESK', '#f97316', false, () => onAction('spawn_desk'));
      drawBtn(22, 410, 236, 104, '3D SKETCH', SKETCH_COLORS[ui.sketchColorIdx], SKETCH_COLORS[ui.sketchColorIdx], ui.activeTool === 'sketch', () => onAction('set_tool', ui.activeTool === 'sketch' ? 'pointer' : 'sketch'));
      drawBtn(270, 410, 236, 104, 'PORTAL GUN', '-> ' + dest.name.slice(0, 10), '#22d3ee', ui.activeTool === 'portal_gun', () => onAction('set_tool', ui.activeTool === 'portal_gun' ? 'pointer' : 'portal_gun'));
      drawBtn(518, 410, 236, 104, 'LASER TAPE', 'MEASURE 3D', '#38bdf8', ui.activeTool === 'measure', () => onAction('set_tool', ui.activeTool === 'measure' ? 'pointer' : 'measure'));
      drawBtn(766, 410, 236, 104, 'NEXT HOOK', 'CYCLE URL', '#34d399', false, () => onAction('cycle_webhook'));
      drawBtn(22, 530, 236, 104, 'DEL SELECTED', ui.selectedLabel.slice(0, 12), '#f43f5e', false, () => onAction('delete_selected'));
      drawBtn(270, 530, 236, 104, 'MOVE TO ME', 'REPOSITION', '#38bdf8', false, () => onAction('move_selected'));
      drawBtn(518, 530, 236, 104, 'ROTATE 45', 'TURN OBJ', '#a78bfa', false, () => onAction('rotate_selected'));
      drawBtn(766, 530, 236, 104, 'ROOM MOOD', st.settings.mood.toUpperCase(), '#fbbf24', false, () => onAction('cycle_mood'));
    } else if (ui.tab === 'iron') {
      drawBtn(22, 162, 316, 108, 'SCAN ROOM 3D', 'QUEST DEPTH', '#22d3ee', ui.scanVisible, () => onAction('scan_room'));
      drawBtn(354, 162, 316, 108, 'SAVE TO VAULT', 'ROOM SCAN', '#34d399', false, () => onAction('save_scan_room'));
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
    } else {
      drawBtn(24, 164, 312, 110, ui.passthrough ? 'TARDIS VR' : 'PASSTHROUGH', 'MIXED REALITY', '#34d399', ui.passthrough, () => onAction('toggle_passthrough'));
      drawBtn(356, 164, 312, 110, ui.wallVisible ? 'HIDE MR WALL' : 'SUMMON WALL', '3-PANEL HUD', '#38bdf8', ui.wallVisible, () => onAction('toggle_wall'));
      drawBtn(688, 164, 312, 110, 'FLOOR TELEPORT', st.settings.floorTeleport === false ? 'OFF' : 'ON', '#fbbf24', st.settings.floorTeleport !== false, () => onAction('toggle_teleport'));
      drawBtn(24, 290, 312, 110, 'HEIGHT +', Math.round(st.settings.seatedBoost * 100) + ' cm', '#34d399', false, () => onAction('height_delta', 0.1));
      drawBtn(356, 290, 312, 110, 'HEIGHT -', 'LOWER VIEW', '#38bdf8', false, () => onAction('height_delta', -0.1));
      drawBtn(688, 290, 312, 110, 'TURN MODE', st.settings.smoothTurn ? 'SMOOTH' : 'SNAP 30', '#fbbf24', false, () => onAction('toggle_turn'));
      drawBtn(24, 416, 312, 108, 'EDIT WEBHOOKS', '2D MANAGER', '#4ade80', false, () => onAction('open_webhooks_2d'));
      drawBtn(356, 416, 312, 108, 'MY APPS HUB', 'APP FORGE', '#f472b6', false, () => onAction('open_url', { name: 'App Forge', url: 'https://badpeachring.github.io/App-Forge/', embed: true }));
      drawBtn(688, 416, 312, 108, 'TARDIS HUM', st.settings.ambientAudio ? 'ON' : 'OFF', '#a78bfa', st.settings.ambientAudio, () => onAction('toggle_audio'));
      drawBtn(24, 540, 480, 92, 'PUSH TO FIREBASE CLOUD', '', '#22d3ee', false, () => onAction('cloud_push'));
      drawBtn(520, 540, 480, 92, 'BACKUP JSON SNAPSHOT', '', '#fbbf24', false, () => onAction('backup_data'));
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, ch - 78, cw, 78);
    ctx.fillStyle = '#fde68a'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'left';
    const footer = 'LOC: ' + curSpace.name + ' | ' + ui.measureText;
    ctx.fillText(footer.slice(0, 68), 20, ch - 30);
    tex.needsUpdate = true;
  }
  function drawWallPanels() {
    const mm = String(Math.floor(ui.timerSec / 60)).padStart(2, '0'), ss = String(ui.timerSec % 60).padStart(2, '0');
    { const { ctx, cw, ch, clearRegions, drawBtn, tex } = wallLeft; clearRegions();
      ctx.fillStyle = 'rgba(8, 13, 22, 0.92)'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#22d3ee'; ctx.font = '900 32px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('IRON MAN AR LAB', 28, 52);
      drawBtn(28, 78, cw - 56, 84, 'SPAWN 1:1 STORAGE BLUEPRINT', ui.bpName.slice(0, 26), '#34d399', false, () => onAction('bp_spawn_1to1'));
      drawBtn(28, 178, 405, 84, 'NEXT BUILD STEP', 'GHOST GUIDE', '#22d3ee', false, () => onAction('bp_step_next'));
      drawBtn(462, 178, 410, 84, 'SCAN ROOM 3D', 'QUEST DEPTH', '#fbbf24', ui.scanVisible, () => onAction('scan_room'));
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
      drawBtn(462, 346, 410, 102, 'SAVE TO VAULT', 'ROOM SCAN', '#fbbf24', false, () => onAction('save_scan_room'));
      drawBtn(28, 666, cw - 56, 82, 'PUSH ALL TO CLOUD', '', '#22d3ee', false, () => onAction('cloud_push'));
      tex.needsUpdate = true;
    }
  }
  function redrawAll() { drawHandTablet(); if (wallGroup.visible) drawWallPanels(); }
  function summonWall(headPos, headDir) { const f = headDir.clone(); f.y = 0; if (f.lengthSq() < 0.001) f.set(0, 0, -1); f.normalize(); wallGroup.position.set(headPos.x + f.x * 1.55, Math.max(1.15, headPos.y - 0.05), headPos.z + f.z * 1.55); wallGroup.lookAt(headPos.x, wallGroup.position.y, headPos.z); wallGroup.scale.setScalar(ui.wallScale); wallGroup.visible = true; ui.wallVisible = true; drawWallPanels(); drawHandTablet(); }
  function tickTimer() { if (ui.timerRunning && ui.timerSec > 0) { ui.timerSec--; if (ui.timerSec === 0) { ui.timerRunning = false; onSound?.(880, 0.3); } if (wallGroup.visible) drawWallPanels(); } }
  redrawAll();
  return { handTabletGroup, wallGroup, panels, ui, SKETCH_COLORS, redrawAll, summonMainScreen, hideMainScreen, summonWall, tickTimer };
}