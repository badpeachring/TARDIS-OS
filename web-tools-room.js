import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';
import { createChalkboardSystem } from './chalkboard.js?v=31';

const TOOLS = [
  { n: 'TRIPO STUDIO', s: 'IMG TO 3D + PARTS', u: 'https://studio.tripo3d.ai/', c: '#38bdf8', e: false },
  { n: 'HUNYUAN 3D', s: 'FREE 20/DAY .GLB', u: 'https://3d.hunyuan.tencent.com/', c: '#4ade80', e: false },
  { n: 'MESHY AI', s: 'TEXT/IMG TO 3D', u: 'https://www.meshy.ai/', c: '#f472b6', e: false },
  { n: 'SKETCHFAB', s: 'FREE .GLB WORLDS', u: 'https://sketchfab.com/3d-models?features=downloadable&sort_by=-likeCount', c: '#22d3ee', e: false },
  { n: 'POLY HAVEN', s: 'FREE CC0 MODELS', u: 'https://polyhaven.com/models', c: '#fbbf24', e: false },
  { n: 'OPENSOURCE 3D', s: '990+ VR .GLBS', u: 'https://www.opensource3dassets.com/', c: '#a78bfa', e: false },
  { n: 'GRABCAD', s: 'WATCH & MECH CAD', u: 'https://grabcad.com/library', c: '#fb923c', e: false },
  { n: 'SCANIVERSE', s: 'PHONE ROOM SCANS', u: 'https://scaniverse.nianticspatial.com/', c: '#34d399', e: false },
  { n: 'APP FORGE', s: 'RUN LIVE IN DOCK', u: 'https://badpeachring.github.io/App-Forge/', c: '#fb7185', e: true }
];

const GUIDES = [
  { t: '1. SKELETON HANDS & LEFT-ARM BUTTON', l: ['Controllers and bare hands both render as Cyber-Skeleton hands.', 'Look at your LEFT FOREARM for the glowing MENU / CLOSE button.', 'Tap it with your RIGHT fingertip OR aim right laser + Trigger.', 'The Master Screen opens steady in front of you for easy clicking.', 'Seated Controls: Left Stick walks, Right Stick turns & adjusts height.'] },
  { t: '2. HOLOGRAM MAP TABLE (BOARD GAME ISLAND)', l: ['Walk to the central cabinet island right in this room!', 'Any scanned room, Loft .glb, or imported world floats on the table.', 'Tap PREV MAP / NEXT MAP on the island rim to switch dioramas.', 'Tap JUMP INSIDE (or tap the hologram) to step inside at 1:1 scale!', 'Tap SPIN TABLE to toggle turntable rotation while inspecting rooms.'] },
  { t: '3. QUEST 3 AUTO 3D FLOOR PLAN SCANNER', l: ['Switch to PASSTHRU on the Master Screen -> IRON LAB tab.', 'Tap SCAN ROOM 3D to trigger Quest depth mapping of walls & furniture.', 'Tap SAVE AS ROOM to put your scanned room onto this Map Island!', 'Tap EXPORT CAD to download quest-room-floorplan.glb.', 'Use Scaniverse .glb for photo textures; Quest depth gives 1:1 layout.'] },
  { t: '4. CREATING 3D DESIGNS & IRON MAN WATCH', l: ['Use Tripo Studio, Hunyuan 3D, or GrabCAD on the East Wall monitors.', 'Load any multi-part .glb via + Hologram .glb on the top bar.', 'In IRON LAB, tap + WATCH DEMO for a 14-part ticking mechanical watch.', 'Grab with BOTH hands and pull apart to explode, or tap CLONE OBJ.', 'Use X-RAY VIEW for wireframe and EXPORT HOLO to save as .glb.'] },
  { t: '5. RICK & MORTY PORTAL GUN & APPS DOCK', l: ['Pick any destination on TRAVEL tab -> equip PORTAL GUN.', 'Shoot ANY wall to bolt a permanent swirling green portal in that room.', 'Walk straight through any portal to warp, or tap X CLOSE to delete.', 'Tapping App Forge or any of your apps opens them in the live Office Dock!', 'Tap NEXT POSE on the hacking desk to cycle your App Forge videos.'] }
];

function paintGuide(ctx, idx) {
  const g = GUIDES[idx];
  ctx.fillStyle = '#090612'; ctx.fillRect(0, 0, 1280, 680);
  ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 1260, 660);
  ctx.fillStyle = '#1b0d2b'; ctx.fillRect(14, 14, 1252, 92);
  ctx.fillStyle = '#4ade80'; ctx.font = '900 32px monospace'; ctx.textAlign = 'left'; ctx.fillText(g.t, 34, 70);
  ctx.fillStyle = '#f472b6'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'right'; ctx.fillText((idx + 1) + ' / ' + GUIDES.length, 1242, 70);
  ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 27px sans-serif'; ctx.textAlign = 'left';
  g.l.forEach((ln, i) => ctx.fillText('• ' + ln, 38, 178 + i * 88));
  ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 21px monospace'; ctx.textAlign = 'center';
  ctx.fillText('Tap < PREV GUIDE or NEXT GUIDE > below to flip tutorials', 640, 636);
}

export function buildWebToolsRoom({ scene, roomGroup, graph, tex, buildPoliceBox, onAction, onSound, onMountTableMap }) {
  if (!scene.background) scene.background = new THREE.Color(0x0d0718); else scene.background.setHex(0x0d0718);
  scene.fog = new THREE.FogExp2(0x0d0718, 0.02);
  const interactables = [], pokeables = [], floorMeshes = [], chalkboards = [];
  const W = 11.2, D = 10.4, H = 4.2;

  roomGroup.add(new THREE.HemisphereLight(0xf0abfc, 0x1e1033, 1.0));
  const gL = new THREE.PointLight(0x4ade80, 2.6, 8); gL.position.set(-2.8, 1.9, -3.2); roomGroup.add(gL);
  const pL = new THREE.PointLight(0xf43f5e, 3.0, 12); pL.position.set(-2.6, 3.6, -2.5); roomGroup.add(pL);
  const bL = new THREE.PointLight(0x38bdf8, 3.2, 13); bL.position.set(2.4, 3.6, 0.2); roomGroup.add(bL);
  const tL = new THREE.PointLight(0x22d3ee, 2.6, 7); tL.position.set(0.4, 2.5, 0.4); roomGroup.add(tL);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, D), new THREE.MeshStandardMaterial({ map: tex.walnutWood, color: 0x6b4b5c, roughness: 0.65 }));
  floor.position.y = -0.06; roomGroup.add(floor); floorMeshes.push(floor);
  const wMat = new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x3b264d, roughness: 0.72, metalness: 0.25 });
  roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.18), wMat).translateY(H / 2).translateZ(-D / 2));
  roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.18), wMat).translateY(H / 2).translateZ(D / 2));
  roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, H, D), wMat).translateX(-W / 2).translateY(H / 2));
  roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, H, D), wMat).translateX(W / 2).translateY(H / 2));
  roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, D), new THREE.MeshStandardMaterial({ color: 0x120920, roughness: 0.9 })).translateY(H));

  // Neon Ceiling Tubes
  [[-2.4, -3.8, 0xff3b5c], [2.4, -3.8, 0x38bdf8], [0, 2.4, 0xc084fc]].forEach(([x, z, c]) => {
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 8), new THREE.MeshBasicMaterial({ color: c }));
    tb.rotation.z = Math.PI / 2; tb.position.set(x, 3.85, z); roomGroup.add(tb);
  });

  // Cozy Hacking Desk + Triple DEPLOYMENT SUCCESS Monitors + Companion Art from App Forge
  const rig = new THREE.Group(); rig.position.set(-2.4, 0, -3.9);
  const dMat = new THREE.MeshStandardMaterial({ color: 0x1e1b29, roughness: 0.5, metalness: 0.4 });
  rig.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 1.05), dMat).translateY(0.82));
  [[-1.2,-0.45],[1.2,-0.45],[-1.2,0.45],[1.2,0.45]].forEach(([x,z]) => rig.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.82, 0.07), dMat).translateX(x).translateY(0.41).translateZ(z)));
  rig.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 0.52), dMat).translateX(-0.92).translateY(0.31));
  rig.add(new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.46), new THREE.MeshBasicMaterial({ color: 0xf43f5e })).translateX(-0.92).translateY(0.31).translateZ(0.265));
  rig.add(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.2), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x22c55e, emissiveIntensity: 0.35 })).translateY(0.87).translateZ(0.22));
  [
    { x: -0.68, y: 1.24, z: -0.22, ry: 0.22, t: 'DEPLOYMENT', s: 'SUCCESS • APP FORGE', fn: () => onAction('open_url', { name: 'App Forge', url: 'https://badpeachring.github.io/App-Forge/', embed: true }) },
    { x:  0.04, y: 1.24, z: -0.28, ry: 0.0,  t: 'DEPLOYMENT', s: 'SUCCESS • GEMINI AI', fn: () => onAction('open_url', { name: 'Gemini AI', url: 'https://gemini.google.com/app', embed: false }) },
    { x: -0.34, y: 1.74, z: -0.28, ry: 0.08, t: 'DEPLOYMENT', s: 'SUCCESS • WATCH LAB', fn: () => onAction('spawn_watch') }
  ].forEach(m => {
    const bz = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.50, 0.045), dMat); bz.position.set(m.x, m.y, m.z); bz.rotation.y = m.ry; rig.add(bz);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.44), new THREE.MeshBasicMaterial({ map: makePanelTex(m.t, m.s, '#4ade80', '#062614') }));
    sc.position.set(m.x, m.y, m.z + 0.028); sc.rotation.y = m.ry; sc.userData = { isButton: true, onActivate: m.fn };
    rig.add(sc); interactables.push(sc); pokeables.push(sc);
  });

  // Green Gaming Chair
  const ch = new THREE.Group(); ch.position.set(0.9, 0, 0.9); ch.rotation.y = -0.75;
  const gLth = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.55 });
  ch.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8), dMat).translateY(0.22));
  ch.add(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.54), gLth).translateY(0.46));
  const cbk = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.92, 0.12), gLth); cbk.position.set(0, 0.96, -0.22); cbk.rotation.x = -0.14; ch.add(cbk); rig.add(ch);

  // Live App Forge Video/Image Companion Display (pulls straight from badpeachring.github.io/App-Forge/)
  const MEDIA = [
    { url: 'https://badpeachring.github.io/App-Forge/celebrate.mp4', vid: true },
    { url: 'https://badpeachring.github.io/App-Forge/hack.mp4', vid: true },
    { url: 'https://badpeachring.github.io/App-Forge/idle.mp4', vid: true },
    { url: 'https://badpeachring.github.io/App-Forge/wave.mp4', vid: true }
  ];
  let mIdx = 0;
  const artGrp = new THREE.Group(); artGrp.position.set(1.75, 1.52, -0.35); artGrp.rotation.y = -0.2;
  artGrp.add(new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.18, 0.05), new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.45 })));
  const artMat = new THREE.MeshBasicMaterial({ map: makePanelTex('CYBER LOFT COMPANION', 'STREAMING FROM APP FORGE', '#f472b6', '#140820') });
  const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.08), artMat); artPlane.position.z = 0.03; artGrp.add(artPlane);
  const vidEl = document.createElement('video'); vidEl.crossOrigin = 'anonymous'; vidEl.loop = true; vidEl.muted = true; vidEl.playsInline = true;
  const vidTex = new THREE.VideoTexture(vidEl); vidTex.colorSpace = THREE.SRGBColorSpace;
  const imgLoader = new THREE.TextureLoader(); imgLoader.setCrossOrigin('anonymous');
  function setCompanionMedia(idx) {
    mIdx = idx % MEDIA.length;
    const item = MEDIA[mIdx];
    vidEl.src = item.url;
    vidEl.play().then(() => { artMat.map = vidTex; artMat.needsUpdate = true; }).catch(() => {
      imgLoader.load(item.url.replace('.mp4', '.jpg'), t => { t.colorSpace = THREE.SRGBColorSpace; artMat.map = t; artMat.needsUpdate = true; });
    });
  }
  setCompanionMedia(0);
  rig.add(artGrp);

  const poseBtn = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.18), new THREE.MeshBasicMaterial({ map: makePanelTex('NEXT POSE', 'APP FORGE VID', '#f472b6', '#1a0824') }));
  poseBtn.position.set(0.75, 0.87, 0.28); poseBtn.userData = { isButton: true, onActivate: () => { onSound?.(640, 0.06); setCompanionMedia(mIdx + 1); } };
  rig.add(poseBtn); interactables.push(poseBtn); pokeables.push(poseBtn);
  roomGroup.add(rig);

  // === CENTRAL HOLOGRAM CABINET ISLAND (BOARD-GAME FLOOR PLAN TABLE + JUMP INSIDE!) ===
  const island = new THREE.Group(); island.position.set(0.45, 0, 0.45);
  const cabMat = new THREE.MeshStandardMaterial({ map: tex.walnutWood, color: 0x3b2314, roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a046, roughness: 0.3, metalness: 0.8 });
  island.add(new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.88, 1.55), cabMat).translateY(0.44));
  island.add(new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.06, 1.66), brassMat).translateY(0.90));
  const holoPad = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.44), new THREE.MeshBasicMaterial({ color: 0x061b29 }));
  holoPad.rotation.x = -Math.PI / 2; holoPad.position.y = 0.935; island.add(holoPad);
  const padGrid = new THREE.GridHelper(1.5, 12, 0x22d3ee, 0x0e4466); padGrid.position.y = 0.94; island.add(padGrid);

  const tableDiorama = new THREE.Group(); tableDiorama.position.set(0, 0.96, 0); island.add(tableDiorama);
  const mapLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.24), new THREE.MeshBasicMaterial({ map: makePanelTex('WAR TABLE MAP ISLAND', 'SELECT A SCAN TO JUMP IN', '#22d3ee', '#04101a'), side: THREE.DoubleSide }));
  mapLabel.position.set(0, 1.98, 0); island.add(mapLabel);

  let tableSpin = true;
  let mapChoices = [], mapIdx = 0;
  function buildChoices() {
    const list = [{ id: 'loft_annex', name: 'SCANNED LOFT ANNEX', dbKey: 'loft_glb', jumpAction: 'jump_loft' }];
    graph.getSpaces().forEach(s => { if (s.type === 'glb_world') list.push({ id: s.id, name: s.name, dbKey: s.dbKey, jumpAction: 'warp_direct' }); });
    list.push({ id: 'console_room', name: 'TARDIS CONSOLE ROOM', dbKey: null, jumpAction: 'return_tardis' });
    mapChoices = list;
  }
  function refreshTableMap() {
    buildChoices();
    mapIdx = (mapIdx + mapChoices.length) % mapChoices.length;
    const cur = mapChoices[mapIdx];
    mapLabel.material.map?.dispose();
    mapLabel.material.map = makePanelTex(cur.name.slice(0, 20).toUpperCase(), 'BOARD GAME VIEW • TAP JUMP IN', '#22d3ee', '#04101a');
    mapLabel.material.needsUpdate = true;
    onMountTableMap?.(tableDiorama, cur);
  }
  const addIslandBtn = (x, title, sub, col, fn) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.16), new THREE.MeshBasicMaterial({ map: makePanelTex(title, sub, col, '#07131e') }));
    b.position.set(x, 0.94, 0.82); b.rotation.x = 0.4; b.userData = { isButton: true, onActivate: fn };
    island.add(b); interactables.push(b); pokeables.push(b);
  };
  addIslandBtn(-0.68, '< PREV', 'MAP', '#38bdf8', () => { mapIdx--; onSound?.(520, 0.05); refreshTableMap(); });
  addIslandBtn(-0.22, 'NEXT >', 'MAP', '#38bdf8', () => { mapIdx++; onSound?.(520, 0.05); refreshTableMap(); });
  addIslandBtn(0.24, 'JUMP IN', 'ENTER 1:1', '#4ade80', () => {
    const cur = mapChoices[mapIdx]; if (!cur) return;
    onSound?.(760, 0.1);
    if (cur.jumpAction === 'jump_loft') onAction('jump_loft');
    else if (cur.jumpAction === 'return_tardis') onAction('return_tardis');
    else onAction('warp_direct', cur.id);
  });
  addIslandBtn(0.68, 'SPIN', 'TURNTABLE', '#fbbf24', () => { tableSpin = !tableSpin; onSound?.(480, 0.05); });
  roomGroup.add(island);
  refreshTableMap();

  // === EAST WALL (+X): 9-MONITOR 3D DESIGN LAUNCH WALL ===
  const dH = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.44), new THREE.MeshBasicMaterial({ map: makePanelTex('3D DESIGN & ASSET CREATION HUB', 'TAP ANY MONITOR TO LAUNCH TOOL', '#38bdf8', '#090714') }));
  dH.position.set(W / 2 - 0.14, 3.6, 0); dH.rotation.y = -Math.PI / 2; roomGroup.add(dH);
  TOOLS.forEach((dt, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.72), new THREE.MeshBasicMaterial({ map: makePanelTex(dt.n, dt.s, dt.c, '#0d0919') }));
    sc.position.set(W / 2 - 0.15, 2.8 - row * 0.86, -2.4 + col * 2.4); sc.rotation.y = -Math.PI / 2;
    sc.userData = { isButton: true, onActivate: () => onAction('open_url', { name: dt.n, url: dt.u, embed: dt.e }) };
    roomGroup.add(sc); interactables.push(sc); pokeables.push(sc);
  });

  // === WEST WALL (-X): INTERACTIVE 5-PAGE TUTORIAL BOARD ===
  let gPage = 0;
  const gCv = document.createElement('canvas'); gCv.width = 1280; gCv.height = 680;
  const gCtx = gCv.getContext('2d'), gTex = new THREE.CanvasTexture(gCv); gTex.colorSpace = THREE.SRGBColorSpace;
  paintGuide(gCtx, 0); gTex.needsUpdate = true;
  const gBoard = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.34), new THREE.MeshBasicMaterial({ map: gTex }));
  gBoard.position.set(-W / 2 + 0.16, 2.28, 1.1); gBoard.rotation.y = Math.PI / 2; roomGroup.add(gBoard);
  [[-0.85, '< PREV GUIDE', '#38bdf8', -1], [0.85, 'NEXT GUIDE >', '#4ade80', 1]].forEach(([zO, lbl, col, dlt]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.06), new THREE.MeshBasicMaterial({ map: makePanelTex(lbl, '', col, '#130921') }));
    b.position.set(-W / 2 + 0.22, 0.84, 1.1 + zO); b.rotation.y = Math.PI / 2;
    b.userData = { isButton: true, onActivate: () => { gPage = (gPage + dlt + GUIDES.length) % GUIDES.length; paintGuide(gCtx, gPage); gTex.needsUpdate = true; onSound?.(540, 0.06); } };
    roomGroup.add(b); interactables.push(b); pokeables.push(b);
  });

  // Chalkboard + Police Box Return Door (South Wall)
  const cb = createChalkboardSystem({ boardId: 'web_tools_board', graph, woodTex: tex.walnutWood, onSound });
  cb.group.position.set(2.6, 0, 4.45); cb.group.rotation.y = Math.PI; roomGroup.add(cb.group);
  chalkboards.push(cb.boardApi); cb.buttons.forEach(b => { interactables.push(b); pokeables.push(b); });
  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
  pBox.group.position.set(-2.5, 0, 4.4); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group);
  interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);

  return {
    interactables, pokeables, floorMeshes, chalkboards,
    spawn: new THREE.Vector3(0.45, 0, 2.65),
    bounds: { minR: 0, maxR: 5.0, rect: { minX: -4.9, maxX: 4.9, minZ: -4.4, maxZ: 4.4 } },
    update: (now, dt) => {
      artGrp.position.y = 1.52 + Math.sin(now * 0.0022) * 0.025;
      if (tableSpin) tableDiorama.rotation.y += dt * 0.32;
    }
  };
}