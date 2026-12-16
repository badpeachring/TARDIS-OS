(() => {
  const STATE_KEY = 'tardis_os_v2_state';
  const BOARDS_KEY = 'tardis_os_v2_boards';
  const EXTRAS_KEY = 'tardis_os_v3_extras';
  const MOOD_LIST = ['capaldi', 'midnight', 'golden', 'focus'];
  const PALETTE = ['#4ade80', '#38bdf8', '#fb7185', '#a78bfa', '#fbbf24', '#34d399', '#f472b6'];
  const DEFAULT_BOOKMARKS = [
    { id: 'bm_gemini', name: 'Gemini AI', url: 'https://gemini.google.com/app', color: '#38bdf8', embed: false },
    { id: 'bm_forge', name: 'App Forge', url: 'https://badpeachring.github.io/App-Forge/', color: '#f472b6', embed: true },
    { id: 'bm_sketchfab', name: 'Sketchfab GLB', url: 'https://sketchfab.com/3d-models?features=downloadable&sort_by=-likeCount', color: '#4ade80', embed: false },
    { id: 'bm_os3d', name: 'OpenSource 3D', url: 'https://www.opensource3dassets.com/', color: '#fbbf24', embed: false },
    { id: 'bm_poly', name: 'Poly Haven', url: 'https://polyhaven.com/models', color: '#fb923c', embed: false },
    { id: 'bm_scan', name: 'Scaniverse', url: 'https://scaniverse.nianticspatial.com/', color: '#a78bfa', embed: false }
  ];
  const DEFAULT_WEBHOOKS = [
    { id: 'wh_test', name: 'Test Ping Hook', url: 'https://httpbin.org/post', method: 'POST', body: JSON.stringify({ source: 'TARDIS-OS', event: 'ping' }), color: '#4ade80' },
    { id: 'wh_esp', name: 'ESP32 Relay', url: 'http://192.168.1.50/toggle', method: 'GET', body: '', color: '#38bdf8' }
  ];
  function defaultState() {
    return {
      version: 7,
      currentSpaceId: 'asteroid_home',
      selectedDestId: 'console_room',
      settings: { mood: 'capaldi', seatedBoost: 0.38, smoothTurn: false, ambientAudio: true, floorTeleport: true },
      spaces: [
        { id: 'asteroid_home', name: 'Asteroid Citadel', type: 'asteroid_home', color: '#38bdf8' },
        { id: 'console_room', name: 'Capaldi Console Room', type: 'tardis', color: '#f59e0b' },
        { id: 'eden', name: 'Eden Meadow', type: 'eden', color: '#4ade80' },
        { id: 'web_tools', name: 'Web Tools Loft', type: 'web_tools', color: '#f472b6' },
        { id: 'pine_park', name: 'Starlight Pine Park', type: 'park', color: '#34d399' },
        { id: 'observatory', name: 'Orbital Observatory', type: 'space', color: '#38bdf8' }
      ]
    };
  }
  function defaultExtras() {
    return {
      sketches: {}, props: {}, portals: {}, hiddenBuiltins: {}, builtinTransforms: {},
      scans: [],
      bookmarks: DEFAULT_BOOKMARKS.slice(),
      webhooks: DEFAULT_WEBHOOKS.slice(),
      activeWebhookId: 'wh_test',
      tasks: [
        { text: 'Organize Room & Object Scans in Scan Vault', done: false },
        { text: 'Sync TARDIS to Firebase & 5TB Drive', done: false },
        { text: 'Fire a live 3D Webhook Panel', done: false }
      ]
    };
  }
  function loadJson(key, fb) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fb; } catch { return fb; } }
  let state = loadJson(STATE_KEY, null);
  if (!state || !Array.isArray(state.spaces) || !state.spaces.length) state = defaultState();
  let boards = loadJson(BOARDS_KEY, {});
  let extras = loadJson(EXTRAS_KEY, null);
  if (!extras || !extras.sketches) extras = defaultExtras();

  function cleanAndMigrate() {
    // Remove junk auto-generated studio/project rooms
    state.spaces = state.spaces.filter(s => s.type !== 'studio' && s.id !== 'project_lab_1');
    if (!state.spaces.some(s => s.id === 'console_room')) state.spaces.unshift({ id: 'console_room', name: 'Capaldi Console Room', type: 'tardis', color: '#f59e0b' });
    if (!state.spaces.some(s => s.id === 'asteroid_home')) state.spaces.unshift({ id: 'asteroid_home', name: 'Asteroid Citadel', type: 'asteroid_home', color: '#38bdf8' });
    if (!state.spaces.some(s => s.id === 'eden')) state.spaces.splice(2, 0, { id: 'eden', name: 'Eden Meadow', type: 'eden', color: '#4ade80' });
    if ((state.version || 0) < 7) { state.version = 7; state.currentSpaceId = 'asteroid_home'; state.selectedDestId = 'console_room'; }
    if (!state.spaces.some(s => s.id === 'web_tools')) state.spaces.splice(1, 0, { id: 'web_tools', name: 'Web Tools Loft', type: 'web_tools', color: '#f472b6' });
    if (!state.spaces.some(s => s.id === state.currentSpaceId)) state.currentSpaceId = 'console_room';
    if (!state.spaces.some(s => s.id === state.selectedDestId)) state.selectedDestId = (state.spaces[1] || state.spaces[0]).id;
    if (!extras.portals) extras.portals = {};
    if (!extras.hiddenBuiltins) extras.hiddenBuiltins = {};
    if (!extras.builtinTransforms) extras.builtinTransforms = {};
    if (!Array.isArray(extras.edenPieces)) extras.edenPieces = [];
    if (!Array.isArray(extras.customProps)) extras.customProps = [];
    if (!extras.terrains || typeof extras.terrains !== 'object') extras.terrains = {};
    if (!extras.bunkers || typeof extras.bunkers !== 'object') extras.bunkers = {};
    if (!extras.materialOverrides || typeof extras.materialOverrides !== 'object') extras.materialOverrides = {};
    if (!Array.isArray(extras.prefabGroups)) extras.prefabGroups = [];
    if (!extras.lighting || typeof extras.lighting !== 'object') extras.lighting = {};
    if (!extras.godScripts || typeof extras.godScripts !== 'object') extras.godScripts = {};
    if (!Array.isArray(extras.scans)) extras.scans = [];
    if (!Array.isArray(extras.bookmarks) || !extras.bookmarks.length) extras.bookmarks = DEFAULT_BOOKMARKS.slice();
    if (!Array.isArray(extras.webhooks) || !extras.webhooks.length) extras.webhooks = DEFAULT_WEBHOOKS.slice();
    if (!extras.activeWebhookId) extras.activeWebhookId = extras.webhooks[0].id;
    // Auto-migrate existing glb_world spaces into the unified Scan Vault
    state.spaces.filter(s => s.type === 'glb_world' && s.dbKey).forEach(sp => {
      if (!extras.scans.some(sc => sc.dbKey === sp.dbKey)) {
        extras.scans.push({ id: 'sc_' + sp.id, name: sp.name, category: 'room', dbKey: sp.dbKey, driveFileId: sp.driveFileId || '', spaceId: sp.id, createdAt: Date.now() });
      }
    });
    Object.keys(extras.props || {}).forEach(k => (extras.props[k] || []).forEach((p, i) => { if (!p.id) p.id = 'pr_' + k + '_' + i; }));
    Object.keys(extras.sketches || {}).forEach(k => (extras.sketches[k] || []).forEach((s, i) => { if (!s.id) s.id = 'sk_' + k + '_' + i; }));
  }
  let myApps = [
    { name: 'App-Forge', url: 'https://badpeachring.github.io/App-Forge/', color: '#f472b6' },
    { name: 'Skill-Tree', url: 'https://badpeachring.github.io/Skill-Tree/', color: '#34d399' }
  ];
  const undoStack = [];
  const saveState = () => { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {} };
  const saveBoards = () => { try { localStorage.setItem(BOARDS_KEY, JSON.stringify(boards)); } catch {} };
  const saveExtras = () => { try { localStorage.setItem(EXTRAS_KEY, JSON.stringify(extras)); } catch {} };
  cleanAndMigrate(); saveState(); saveExtras();

  function pushUndo() {
    try {
      undoStack.push(JSON.stringify({ props: extras.props, sketches: extras.sketches, portals: extras.portals, hiddenBuiltins: extras.hiddenBuiltins, builtinTransforms: extras.builtinTransforms, edenPieces: extras.edenPieces }));
      if (undoStack.length > 25) undoStack.shift();
    } catch {}
  }
  window.TardisGraph = {
    getState: () => state,
    getSpaces: () => state.spaces,
    getSpace: (id) => state.spaces.find(s => s.id === id) || state.spaces[0],
    setCurrentSpace: (id) => { if (state.spaces.some(s => s.id === id)) { state.currentSpaceId = id; saveState(); } },
    setSelectedDest: (id) => { if (state.spaces.some(s => s.id === id)) { state.selectedDestId = id; saveState(); } },
    removeSpace: (id) => {
      if (id === 'console_room' || id === 'asteroid_home' || id === 'eden') return false;
      const before = state.spaces.length;
      state.spaces = state.spaces.filter(s => s.id !== id);
      if (state.spaces.length === before) return false;
      if (state.currentSpaceId === id) state.currentSpaceId = 'console_room';
      if (state.selectedDestId === id) state.selectedDestId = (state.spaces[1] || state.spaces[0]).id;
      extras.scans = extras.scans.filter(sc => sc.spaceId !== id);
      saveState(); saveExtras(); return true;
    },
    cycleDest: (dir = 1) => {
      const list = state.spaces; if (!list.length) return state.spaces[0];
      const idx = Math.max(0, list.findIndex(s => s.id === state.selectedDestId));
      let next = list[(idx + dir + list.length) % list.length];
      if (list.length > 1 && next.id === state.currentSpaceId) next = list[(idx + dir * 2 + list.length * 2) % list.length];
      state.selectedDestId = next.id; saveState(); return next;
    },
    addImportedWorld: (name, dbKey, driveFileId = '') => {
      const raw = String(name || 'Room Scan');
      const noExt = raw.includes('.') ? raw.slice(0, raw.lastIndexOf('.')) : raw;
      const clean = noExt.split('_').join(' ').split('-').join(' ').trim().slice(0, 24) || 'Room Scan';
      const id = 'world_' + Date.now().toString(36);
      const sp = { id, name: clean, type: 'glb_world', dbKey, driveFileId, color: PALETTE[state.spaces.length % PALETTE.length] };
      state.spaces.push(sp); state.selectedDestId = id; saveState();
      if (!extras.scans.some(sc => sc.dbKey === dbKey)) {
        extras.scans.unshift({ id: 'sc_' + Date.now().toString(36), name: clean, category: 'room', dbKey, driveFileId, spaceId: id, createdAt: Date.now() });
        saveExtras();
      }
      return sp;
    },
    getScans: (cat = 'all') => cat === 'all' ? extras.scans : extras.scans.filter(s => s.category === cat),
    getScan: (id) => extras.scans.find(s => s.id === id) || null,
    addScan: ({ name, category = 'object', dbKey, driveFileId = '', sizeKb = 0, spaceId = '' }) => {
      const raw = String(name || '3D Scan');
      const noExt = raw.includes('.') ? raw.slice(0, raw.lastIndexOf('.')) : raw;
      const clean = noExt.split('_').join(' ').split('-').join(' ').trim().slice(0, 24) || '3D Scan';
      let linkedSpaceId = spaceId;
      if (category === 'room' && !linkedSpaceId) {
        const sid = 'world_' + Date.now().toString(36);
        state.spaces.push({ id: sid, name: clean, type: 'glb_world', dbKey, driveFileId, color: PALETTE[state.spaces.length % PALETTE.length] });
        state.selectedDestId = sid; saveState(); linkedSpaceId = sid;
      }
      const item = { id: 'sc_' + Date.now().toString(36), name: clean, category, dbKey, driveFileId, sizeKb, spaceId: linkedSpaceId, createdAt: Date.now() };
      extras.scans.unshift(item); saveExtras(); return item;
    },
    removeScan: (scanId) => {
      const target = extras.scans.find(s => s.id === scanId);
      if (!target) return false;
      extras.scans = extras.scans.filter(s => s.id !== scanId);
      if (target.spaceId && target.spaceId !== 'console_room') {
        state.spaces = state.spaces.filter(s => s.id !== target.spaceId);
        if (state.currentSpaceId === target.spaceId) state.currentSpaceId = 'console_room';
        if (state.selectedDestId === target.spaceId) state.selectedDestId = (state.spaces[1] || state.spaces[0]).id;
        saveState();
      }
      saveExtras(); return true;
    },
    setSpaceDriveId: (spaceId, fileId) => { const s = state.spaces.find(x => x.id === spaceId); if (s) { s.driveFileId = fileId; saveState(); } },
    getLoftDriveId: () => extras.loftDriveId || '',
    setLoftDriveId: (fileId) => { extras.loftDriveId = fileId; saveExtras(); },
    getSnapshotObject: () => ({ state, boards, extras }),
    importSnapshotObject: (snap) => {
      if (!snap) return false;
      if (snap.state && Array.isArray(snap.state.spaces)) state = snap.state;
      if (snap.boards) boards = snap.boards;
      if (snap.extras) extras = snap.extras;
      cleanAndMigrate(); saveState(); saveBoards(); saveExtras(); return true;
    },
    cycleMood: () => { const i = MOOD_LIST.indexOf(state.settings.mood); state.settings.mood = MOOD_LIST[(i + 1) % MOOD_LIST.length]; saveState(); return state.settings.mood; },
    setSetting: (k, v) => { state.settings[k] = v; saveState(); },
    getBoardStrokes: (id) => Array.isArray(boards[id]) ? boards[id] : [],
    saveBoardStrokes: (id, strokes) => { boards[id] = strokes; saveBoards(); },
    getSketches: (id) => Array.isArray(extras.sketches[id]) ? extras.sketches[id] : [],
    addSketch: (id, stroke) => { pushUndo(); if (!Array.isArray(extras.sketches[id])) extras.sketches[id] = []; if (!stroke.id) stroke.id = 'sk_' + Date.now().toString(36); extras.sketches[id].push(stroke); saveExtras(); return stroke; },
    removeSketch: (id, skId) => { if (!Array.isArray(extras.sketches[id])) return false; const b = extras.sketches[id].length; pushUndo(); extras.sketches[id] = extras.sketches[id].filter(s => s.id !== skId); if (extras.sketches[id].length !== b) { saveExtras(); return true; } undoStack.pop(); return false; },
    getProps: (id) => Array.isArray(extras.props[id]) ? extras.props[id] : [],
    addProp: (id, prop) => { pushUndo(); if (!Array.isArray(extras.props[id])) extras.props[id] = []; if (!prop.id) prop.id = 'pr_' + Date.now().toString(36); extras.props[id].push(prop); saveExtras(); return prop; },
    updateProp: (id, propId, patch) => { const arr = extras.props[id] || []; const item = arr.find(p => p.id === propId); if (!item) return false; pushUndo(); Object.assign(item, patch); saveExtras(); return true; },
    removeProp: (id, propId) => { if (!Array.isArray(extras.props[id])) return false; const b = extras.props[id].length; pushUndo(); extras.props[id] = extras.props[id].filter(p => p.id !== propId); if (extras.props[id].length !== b) { saveExtras(); return true; } undoStack.pop(); return false; },
    isBuiltinHidden: (roomId, bid) => Array.isArray(extras.hiddenBuiltins[roomId]) && extras.hiddenBuiltins[roomId].includes(bid),
    hideBuiltin: (roomId, bid) => { pushUndo(); if (!Array.isArray(extras.hiddenBuiltins[roomId])) extras.hiddenBuiltins[roomId] = []; if (!extras.hiddenBuiltins[roomId].includes(bid)) extras.hiddenBuiltins[roomId].push(bid); saveExtras(); },
    getBuiltinTransform: (roomId, bid) => (extras.builtinTransforms[roomId] && extras.builtinTransforms[roomId][bid]) || null,
    setBuiltinTransform: (roomId, bid, tr) => { pushUndo(); if (!extras.builtinTransforms[roomId]) extras.builtinTransforms[roomId] = {}; extras.builtinTransforms[roomId][bid] = { ...(extras.builtinTransforms[roomId][bid] || {}), ...tr }; saveExtras(); },
    getPortals: (id) => Array.isArray(extras.portals[id]) ? extras.portals[id] : [],
    addPortal: (id, p) => { pushUndo(); if (!Array.isArray(extras.portals[id])) extras.portals[id] = []; extras.portals[id].push(p); saveExtras(); },
    removePortal: (id, pid) => { if (!Array.isArray(extras.portals[id])) return false; const b = extras.portals[id].length; pushUndo(); extras.portals[id] = extras.portals[id].filter(p => p.id !== pid); if (extras.portals[id].length !== b) { saveExtras(); return true; } undoStack.pop(); return false; },
    popUndo: () => { if (!undoStack.length) return false; const snap = JSON.parse(undoStack.pop()); extras.props = snap.props; extras.sketches = snap.sketches; extras.portals = snap.portals; extras.hiddenBuiltins = snap.hiddenBuiltins || {}; extras.builtinTransforms = snap.builtinTransforms || {}; if (Array.isArray(snap.edenPieces)) extras.edenPieces = snap.edenPieces; saveExtras(); return true; },
    getEdenPieces: () => Array.isArray(extras.edenPieces) ? extras.edenPieces : [],
    addEdenPiece: (piece) => { pushUndo(); if (!Array.isArray(extras.edenPieces)) extras.edenPieces = []; const item = { id: 'ed_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 99), ...piece }; extras.edenPieces.push(item); saveExtras(); return item; },
    removeEdenPiece: (id) => { if (!Array.isArray(extras.edenPieces)) return false; const b = extras.edenPieces.length; pushUndo(); extras.edenPieces = extras.edenPieces.filter(x => x.id !== id); if (extras.edenPieces.length !== b) { saveExtras(); return true; } undoStack.pop(); return false; },
    clearEdenPieces: () => { pushUndo(); extras.edenPieces = []; saveExtras(); },
    addPresetWorld: ({ id, name, type, color }) => {
      let ex = state.spaces.find(s => s.id === id);
      if (!ex) { ex = { id, name, type, color: color || '#38bdf8' }; state.spaces.push(ex); }
      state.selectedDestId = ex.id; saveState(); return ex;
    },
    addUrlWorld: (name, url) => {
      const id = 'urlw_' + Date.now().toString(36);
      const sp = { id, name: String(name || 'Remote World').slice(0, 24), type: 'glb_world', url, color: PALETTE[state.spaces.length % PALETTE.length] };
      state.spaces.push(sp); state.selectedDestId = id; saveState(); return sp;
    },
    getCustomProps: () => Array.isArray(extras.customProps) ? extras.customProps : [],
    addCustomProp: ({ name, dbKey = '', driveFileId = '', url = '', scale = 1.2 }) => {
      if (!Array.isArray(extras.customProps)) extras.customProps = [];
      const raw = String(name || 'Custom Prop'), noExt = raw.includes('.') ? raw.slice(0, raw.lastIndexOf('.')) : raw;
      const clean = noExt.replace(/[_-]+/g, ' ').trim().slice(0, 22) || 'Custom Prop';
      const item = { id: 'cp_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 99), name: clean, dbKey, driveFileId, url, scale };
      extras.customProps.unshift(item); saveExtras(); return item;
    },
    removeCustomProp: (id) => { extras.customProps = (extras.customProps || []).filter(p => p.id !== id); saveExtras(); },
    getTerrain: (sk) => (extras.terrains && extras.terrains[sk]) || null,
    setTerrain: (sk, data) => { if (!extras.terrains) extras.terrains = {}; if (data) extras.terrains[sk] = data; else delete extras.terrains[sk]; saveExtras(); },
    getBunkers: (sk) => (extras.bunkers && Array.isArray(extras.bunkers[sk])) ? extras.bunkers[sk] : [],
    addBunker: (sk, bk) => { if (!extras.bunkers) extras.bunkers = {}; if (!Array.isArray(extras.bunkers[sk])) extras.bunkers[sk] = []; const item = { id: 'bk_' + Date.now().toString(36), ...bk }; extras.bunkers[sk].push(item); saveExtras(); return item; },
    removeBunker: (sk, id) => { if (extras.bunkers && Array.isArray(extras.bunkers[sk])) { extras.bunkers[sk] = extras.bunkers[sk].filter(b => b.id !== id); saveExtras(); } },
    getMaterialOverrides: (sk) => (extras.materialOverrides && Array.isArray(extras.materialOverrides[sk])) ? extras.materialOverrides[sk] : [],
    setMaterialOverride: (sk, cfg) => { if (!extras.materialOverrides) extras.materialOverrides = {}; if (!Array.isArray(extras.materialOverrides[sk])) extras.materialOverrides[sk] = []; const list = extras.materialOverrides[sk].filter(x => !(x.targetType === cfg.targetType && (x.targetId || '') === (cfg.targetId || ''))); list.push({ ...cfg, ts: Date.now() }); extras.materialOverrides[sk] = list; saveExtras(); },
    getPrefabGroups: () => Array.isArray(extras.prefabGroups) ? extras.prefabGroups : [],
    savePrefabGroup: (name, items) => { if (!Array.isArray(extras.prefabGroups)) extras.prefabGroups = []; const g = { id: 'grp_' + Date.now().toString(36), name: String(name || 'Build Stamp').slice(0, 26), items }; extras.prefabGroups.unshift(g); saveExtras(); return g; },
    removePrefabGroup: (id) => { extras.prefabGroups = (extras.prefabGroups || []).filter(g => g.id !== id); saveExtras(); },
    getLighting: (sk) => (extras.lighting && extras.lighting[sk]) || null,
    setLighting: (sk, cfg) => { if (!extras.lighting) extras.lighting = {}; if (cfg) extras.lighting[sk] = cfg; else delete extras.lighting[sk]; saveExtras(); },
    addLightOrb: (sk, orb) => { if (!extras.lighting) extras.lighting = {}; const cur = extras.lighting[sk] || { mood: 'default', orbs: [] }; if (!Array.isArray(cur.orbs)) cur.orbs = []; cur.orbs.push({ id: 'orb_' + Date.now().toString(36), ...orb }); extras.lighting[sk] = cur; saveExtras(); },
    clearLighting: (sk) => { if (extras.lighting) { delete extras.lighting[sk]; saveExtras(); } },
    getGodScripts: (sk) => (extras.godScripts && Array.isArray(extras.godScripts[sk])) ? extras.godScripts[sk] : [],
    addGodScript: (sk, rec) => { if (!extras.godScripts) extras.godScripts = {}; if (!Array.isArray(extras.godScripts[sk])) extras.godScripts[sk] = []; extras.godScripts[sk].push(rec); saveExtras(); },
    removeGodScript: (sk, id) => { if (extras.godScripts && Array.isArray(extras.godScripts[sk])) { extras.godScripts[sk] = extras.godScripts[sk].filter(s => s.id !== id); saveExtras(); } },
    clearGodScripts: (sk) => { if (extras.godScripts) { delete extras.godScripts[sk]; saveExtras(); } },
    getUndoCount: () => undoStack.length,
    getWebhooks: () => extras.webhooks,
    getActiveWebhook: () => extras.webhooks.find(w => w.id === extras.activeWebhookId) || extras.webhooks[0],
    setActiveWebhook: (id) => { if (extras.webhooks.some(w => w.id === id)) { extras.activeWebhookId = id; saveExtras(); } },
    cycleWebhook: () => { const list = extras.webhooks; if (!list.length) return null; const i = Math.max(0, list.findIndex(w => w.id === extras.activeWebhookId)); const nxt = list[(i + 1) % list.length]; extras.activeWebhookId = nxt.id; saveExtras(); return nxt; },
    addWebhook: ({ name, url, method, body }) => { const wh = { id: 'wh_' + Date.now().toString(36), name: String(name || 'Webhook').trim().slice(0, 18), url: String(url || '').trim(), method: method === 'GET' ? 'GET' : 'POST', body: String(body || '').trim(), color: PALETTE[extras.webhooks.length % PALETTE.length] }; extras.webhooks.push(wh); extras.activeWebhookId = wh.id; saveExtras(); return wh; },
    removeWebhook: (id) => { if (extras.webhooks.length <= 1) return; extras.webhooks = extras.webhooks.filter(w => w.id !== id); if (extras.activeWebhookId === id) extras.activeWebhookId = extras.webhooks[0].id; saveExtras(); },
    getBookmarks: () => extras.bookmarks,
    addBookmark: (name, url) => { const cleanUrl = url.startsWith('http') ? url.trim() : ('https://' + url.trim()); const item = { id: 'bm_' + Date.now().toString(36), name: String(name || 'Saved Site').trim().slice(0, 18), url: cleanUrl, color: PALETTE[extras.bookmarks.length % PALETTE.length], embed: cleanUrl.includes('badpeachring.github.io') }; extras.bookmarks.push(item); saveExtras(); return item; },
    removeBookmark: (id) => { extras.bookmarks = extras.bookmarks.filter(b => b.id !== id); saveExtras(); },
    getMyApps: () => myApps,
    fetchMyApps: async () => {
      try {
        const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'badpeachring';
        const res = await fetch('https://api.github.com/users/' + owner + '/repos?per_page=100&sort=updated');
        if (!res.ok) return myApps;
        const repos = await res.json();
        const live = (Array.isArray(repos) ? repos : []).filter(r => r.has_pages && r.name.toLowerCase() !== 'tardis-os');
        if (live.length) myApps = live.map((r, i) => ({ name: r.name, url: 'https://' + owner + '.github.io/' + r.name + '/', color: PALETTE[i % PALETTE.length] }));
      } catch {} return myApps;
    },
    getTasks: () => extras.tasks,
    toggleTask: (idx) => { if (extras.tasks[idx]) { extras.tasks[idx].done = !extras.tasks[idx].done; saveExtras(); } },
    exportSnapshot: () => { const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state, boards, extras }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tardis-os-v59-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); }
  };
})();