(() => {
  const STATE_KEY = 'tardis_os_v2_state';
  const BOARDS_KEY = 'tardis_os_v2_boards';
  const MOOD_LIST = ['capaldi', 'midnight', 'golden', 'focus'];
  function defaultState() {
    return {
      version: 2,
      currentSpaceId: 'console_room',
      selectedDestId: 'pine_park',
      settings: { mood: 'capaldi', seatedBoost: 0.38, smoothTurn: false, ambientAudio: true },
      spaces: [
        { id: 'console_room', name: 'Capaldi Console Room', type: 'tardis', color: '#f59e0b' },
        { id: 'pine_park', name: 'Starlight Pine Park', type: 'park', color: '#34d399' },
        { id: 'observatory', name: 'Orbital Observatory', type: 'space', color: '#38bdf8' },
        { id: 'project_lab_1', name: 'Maker Sanctuary 01', type: 'studio', color: '#fb7185' }
      ]
    };
  }
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }
  let state = loadJson(STATE_KEY, null);
  if (!state || !Array.isArray(state.spaces) || !state.spaces.length) state = defaultState();
  let boards = loadJson(BOARDS_KEY, {});
  function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {} }
  function saveBoards() { try { localStorage.setItem(BOARDS_KEY, JSON.stringify(boards)); } catch {} }
  const PALETTE = ['#fb7185', '#a78bfa', '#38bdf8', '#34d399', '#fbbf24', '#f472b6'];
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
      state.selectedDestId = next.id;
      saveState();
      return next;
    },
    forgeSpace: (customName) => {
      const n = state.spaces.filter(s => s.type === 'studio').length + 1;
      const sp = {
        id: 'studio_' + Date.now().toString(36),
        name: customName || ('Project Room ' + String(n).padStart(2, '0')),
        type: 'studio',
        color: PALETTE[n % PALETTE.length]
      };
      state.spaces.push(sp);
      state.selectedDestId = sp.id;
      saveState();
      return sp;
    },
    cycleMood: () => {
      const i = MOOD_LIST.indexOf(state.settings.mood);
      state.settings.mood = MOOD_LIST[(i + 1) % MOOD_LIST.length];
      saveState();
      return state.settings.mood;
    },
    setSetting: (k, v) => { state.settings[k] = v; saveState(); },
    getBoardStrokes: (boardId) => Array.isArray(boards[boardId]) ? boards[boardId] : [],
    saveBoardStrokes: (boardId, strokes) => { boards[boardId] = strokes; saveBoards(); },
    exportSnapshot: () => {
      const payload = { exportedAt: new Date().toISOString(), state, boards };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tardis-sanctuary-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    }
  };
})();