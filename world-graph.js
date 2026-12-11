(() => {
  const KEY = 'tardis_os_graph_v1';
  const THEMES = {
    gallifrey: { name: 'Gallifrey Brass', wall: 0x161b26, floor: 0x0d111a, accent: 0x38bdf8, rotor: 0x22d3ee, roundel: 0xf59e0b, fog: 0x070b14 },
    cyber:     { name: 'Cyber Slate',     wall: 0x111827, floor: 0x090d16, accent: 0x60a5fa, rotor: 0x818cf8, roundel: 0x38bdf8, fog: 0x050814 },
    library:   { name: 'Archive Oak',     wall: 0x241712, floor: 0x140d0a, accent: 0xfbbf24, rotor: 0xf59e0b, roundel: 0xd97706, fog: 0x120a07 },
    studio:    { name: 'Clean Lab',       wall: 0x1e293b, floor: 0x0f172a, accent: 0x34d399, rotor: 0x10b981, roundel: 0x6ee7b7, fog: 0x0a121c }
  };
  const THEME_KEYS = Object.keys(THEMES);
  function seed() {
    return {
      version: 1,
      currentRoomId: 'console_room',
      rooms: {
        console_room: {
          id: 'console_room',
          name: 'Console Room',
          isCore: true,
          theme: 'gallifrey',
          doors: [null, null, null, null, null, null],
          createdAt: Date.now()
        }
      },
      room_objects: {}
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) { const s = seed(); save(s); return s; }
      const parsed = JSON.parse(raw);
      if (!parsed.rooms || !parsed.rooms.console_room) { const s = seed(); save(s); return s; }
      return parsed;
    } catch {
      const s = seed(); save(s); return s;
    }
  }
  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }
  let state = load();
  window.TardisGraph = {
    THEMES,
    getState: () => state,
    getRoom: (id) => state.rooms[id] || state.rooms.console_room,
    setCurrent: (id) => { if (state.rooms[id]) { state.currentRoomId = id; save(state); } },
    forgeRoom: (fromId, slotIdx, customName) => {
      const from = state.rooms[fromId];
      if (!from) return null;
      let slot = typeof slotIdx === 'number' ? slotIdx : from.doors.findIndex(d => !d);
      if (slot < 0 || slot >= from.doors.length) return null;
      if (from.doors[slot]) return state.rooms[from.doors[slot]];
      const count = Object.keys(state.rooms).length;
      const id = 'room_' + Date.now().toString(36);
      const name = customName || ('Project Wing ' + count);
      const theme = THEME_KEYS[count % THEME_KEYS.length];
      const newRoom = { id, name, isCore: false, theme, doors: [fromId, null, null, null, null, null], createdAt: Date.now() };
      state.rooms[id] = newRoom;
      from.doors[slot] = id;
      save(state);
      return newRoom;
    },
    cycleTheme: (roomId) => {
      const r = state.rooms[roomId];
      if (!r) return 'gallifrey';
      const idx = THEME_KEYS.indexOf(r.theme);
      r.theme = THEME_KEYS[(idx + 1) % THEME_KEYS.length];
      save(state);
      return r.theme;
    },
    exportSnapshot: () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tardis-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    }
  };
})();