(() => {
  const STATE_KEY = 'tardis_os_v2_state';
  const BOARDS_KEY = 'tardis_os_v2_boards';
  const MOOD_LIST = ['capaldi', 'midnight', 'golden', 'focus'];
  const PALETTE = ['#c084fc', '#fb7185', '#38bdf8', '#34d399', '#fbbf24', '#f472b6'];
  function defaultTransform(z = 0) {
    return { x: 0, y: 0, z, rotY: 0, rotX: 0, scale: 1 };
  }
  function defaultLoft() {
    return {
      scanUrl: '',
      autoCandidates: ['scans/loft.spz', 'scans/loft.glb', 'scans/loft.ply', 'scans/loft.splat'],
      mode: 'wing',
      wingTransform: defaultTransform(12.2),
      wrapTransform: defaultTransform(0)
    };
  }
  function defaultState() {
    return {
      version: 3,
      currentSpaceId: 'console_room',
      selectedDestId: 'asylum_project',
      settings: { mood: 'capaldi', seatedBoost: 0.38, smoothTurn: false, ambientAudio: true },
      loft: defaultLoft(),
      spaces: [
        { id: 'console_room', name: 'Capaldi Console + Loft', type: 'tardis', color: '#f59e0b' },
        { id: 'asylum_project', name: 'The Asylum Project', type: 'scan_room', color: '#c084fc', scanUrl: '', autoCandidates: ['scans/asylum.spz', 'scans/asylum.glb', 'scans/asylum.ply', 'scans/asylum.splat'], transform: defaultTransform(0), showGrid: true },
        { id: 'pine_park', name: 'Starlight Pine Park', type: 'park', color: '#34d399' },
        { id: 'observatory', name: 'Orbital Observatory', type: 'space', color: '#38bdf8' },
        { id: 'project_lab_1', name: 'Maker Sanctuary 01', type: 'studio', color: '#fb7185' }
      ]
    };
  }
  function loadJson(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
  }
  let state = loadJson(STATE_KEY, null);
  if (!state || !Array.isArray(state.spaces) || !state.spaces.length) state = defaultState();
  // Non-destructive V3 migration (keeps all prior rooms & chalkboards!)
  if (!state.loft) state.loft = defaultLoft();
  if (!state.loft.wingTransform) state.loft.wingTransform = defaultTransform(12.2);
  if (!state.loft.wrapTransform) state.loft.wrapTransform = defaultTransform(0);
  if (!state.spaces.some(s => s.id === 'asylum_project')) {
    state.spaces.splice(1, 0, {
      id: 'asylum_project', name: 'The Asylum Project', type: 'scan_room', color: '#c084fc',
      scanUrl: '', autoCandidates: ['scans/asylum.spz', 'scans/asylum.glb', 'scans/asylum.ply', 'scans/asylum.splat'],
      transform: defaultTransform(0), showGrid: true
    });
  }
  state.spaces.forEach(s => {
    if (s.type === 'scan_room' && !s.transform) s.transform = defaultTransform(0);
  });
  let boards = loadJson(BOARDS_KEY, {});
  function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {} }
  function saveBoards() { try { localStorage.setItem(BOARDS_KEY, JSON.stringify(boards)); } catch {} }
  saveState();

  window.TardisGraph = {
    getState: () => state,
    getSpaces: () => state.spaces,
    getSpace: (id) => state.spaces.find(s => s.id === id) || state.spaces[0],
    setCurrentSpace: (id) => { if (state.spaces.some(s => s.id === id)) { state.currentSpaceId = id; saveState(); } },
    setSelectedDest: (id) => { if (state.spaces.some(s => s.id === id)) { state.selectedDestId = id; saveState(); } },
    cycleDest: (dir = 1) => {
      const dests = state.spaces.filter(s => s.id !== 'console_room');
      if (!dests.length) return state.spaces[0];
      const idx = Math.max(0, dests.findIndex(s => s.id === state.selectedDestId));
      const next = dests[(idx + dir + dests.length) % dests.length];
      state.selectedDestId = next.id; saveState(); return next;
    },
    forgeSpace: (customName) => {
      const n = state.spaces.filter(s => s.type === 'studio').length + 1;
      const sp = { id: 'studio_' + Date.now().toString(36), name: customName || ('Project Room ' + String(n).padStart(2, '0')), type: 'studio', color: PALETTE[n % PALETTE.length] };
      state.spaces.push(sp); state.selectedDestId = sp.id; saveState(); return sp;
    },
    forgeScanRoom: (customName, scanUrl = '') => {
      const n = state.spaces.filter(s => s.type === 'scan_room').length + 1;
      const name = (customName || '').trim() || ('Scanned Room ' + String(n).padStart(2, '0'));
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || ('scan_' + n);
      const sp = {
        id: 'scan_' + Date.now().toString(36), name, type: 'scan_room',
        color: PALETTE[n % PALETTE.length], scanUrl: scanUrl.trim(),
        autoCandidates: [`scans/${slug}.spz`, `scans/${slug}.glb`, `scans/${slug}.ply`],
        transform: defaultTransform(0), showGrid: true
      };
      state.spaces.push(sp); state.selectedDestId = sp.id; saveState(); return sp;
    },
    getScanConfig: (spaceId) => {
      if (spaceId === 'console_room') {
        const tKey = state.loft.mode === 'wrap' ? 'wrapTransform' : 'wingTransform';
        return { isLoft: true, mode: state.loft.mode, scanUrl: state.loft.scanUrl, autoCandidates: state.loft.autoCandidates, transform: state.loft[tKey] };
      }
      const sp = state.spaces.find(s => s.id === spaceId);
      if (!sp || sp.type !== 'scan_room') return null;
      if (!sp.transform) sp.transform = defaultTransform(0);
      return { isLoft: false, mode: 'room', scanUrl: sp.scanUrl || '', autoCandidates: sp.autoCandidates || [], transform: sp.transform };
    },
    setScanUrl: (spaceId, url) => {
      const clean = String(url || '').trim();
      if (spaceId === 'console_room') state.loft.scanUrl = clean;
      else { const sp = state.spaces.find(s => s.id === spaceId); if (sp) sp.scanUrl = clean; }
      saveState();
    },
    toggleLoftMode: () => {
      state.loft.mode = state.loft.mode === 'wing' ? 'wrap' : 'wing';
      saveState(); return state.loft.mode;
    },
    updateScanTransform: (spaceId, patch) => {
      const cfg = window.TardisGraph.getScanConfig(spaceId);
      if (!cfg) return null;
      Object.assign(cfg.transform, patch);
      saveState(); return cfg.transform;
    },
    resetScanTransform: (spaceId) => {
      const defZ = spaceId === 'console_room' && state.loft.mode === 'wing' ? 12.2 : 0;
      return window.TardisGraph.updateScanTransform(spaceId, defaultTransform(defZ));
    },
    cycleMood: () => {
      const i = MOOD_LIST.indexOf(state.settings.mood);
      state.settings.mood = MOOD_LIST[(i + 1) % MOOD_LIST.length];
      saveState(); return state.settings.mood;
    },
    setSetting: (k, v) => { state.settings[k] = v; saveState(); },
    getBoardStrokes: (boardId) => Array.isArray(boards[boardId]) ? boards[boardId] : [],
    saveBoardStrokes: (boardId, strokes) => { boards[boardId] = strokes; saveBoards(); },
    exportSnapshot: () => {
      const payload = { exportedAt: new Date().toISOString(), state, boards };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      a.download = 'tardis-vault-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    }
  };
})();