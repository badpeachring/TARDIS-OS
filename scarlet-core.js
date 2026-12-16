import * as THREE from 'three';
import { getApps } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { PREFAB_LIST } from './prefab-catalog.js?v=75';
import { EXTRA_WORLD_PRESETS } from './extra-worlds.js?v=75';
import { TERRAIN_SURFACES, BUNKER_STYLE_LIST } from './scarlet-terrain.js?v=76';

const KEYS_STORE = 'tardis_scarlet_keys_v1';
const CHAT_STORE = 'tardis_scarlet_chat_v1';

const PERSONAS = {
  scarlet: 'You are Scarlet, a sharp, warm, slightly witty AI companion living inside the VR TARDIS workshop. Keep replies natural, grounded, and concise (2-4 sentences unless asked for depth).',
  brainstorm: 'You are Scarlet in Brainstorm Mode. Help bounce creative ideas for VR worlds, custom builds, gadgets, or business projects with concrete suggestions.',
  shop: 'You are Scarlet in Shop and Fabrication Mode. Give practical, concrete workshop advice on woodworking, coatings, materials, tools, and organization.',
  lore: 'You are Scarlet in Worldbuilder Mode. Help invent atmospheric sci-fi and fantasy locations, secret rooms, and storylines for this VR universe.'
};

export function createScarletCore({ graph, materials, terrain, studio = null, architect = null, cloudVault = null, getSpaceKey, getHeadPose, getGroups, getCanvas, onAction, onTeleport, onEnterPhone2D, onStatus, onSound }) {
  const $ = id => document.getElementById(id);
  let mode = 'chat';
  let tab = 'chat';
  let persona = 'scarlet';
  let voiceReply = true;
  let visionEnabled = false;
  let extractedList = [];
  let activeCrop = 'full';
  let activeSwatchId = '';
  let history = [];
  try { history = JSON.parse(localStorage.getItem(CHAT_STORE) || '[]').slice(-18); } catch { history = []; }

  const getKeys = () => { try { return JSON.parse(localStorage.getItem(KEYS_STORE) || '{}'); } catch { return {}; } };
  const saveKeys = (k) => { try { localStorage.setItem(KEYS_STORE, JSON.stringify(k)); } catch {} };
  const saveChat = () => { try { localStorage.setItem(CHAT_STORE, JSON.stringify(history.slice(-24))); } catch {} };

  const orb = new THREE.Group();
  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
  const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 8, 28), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.008, 6, 24), new THREE.MeshBasicMaterial({ color: 0xfb7185, wireframe: true }));
  orb.add(coreMesh, haloMesh, ring2);
  orb.visible = false;
  let orbActive = false;

  function setStatus(m) {
    if ($('scStatusLine')) $('scStatusLine').textContent = m;
    onStatus?.(m);
  }

  function speak(text) {
    if (!voiceReply || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text || '').replace(/[*_`#]/g, '').slice(0, 320));
      u.rate = 1.04; u.pitch = 1.12;
      const vs = window.speechSynthesis.getVoices();
      const pick = vs.find(v => /female|samantha|victoria|google us english|aria|zira/i.test(v.name)) || vs[0];
      if (pick) u.voice = pick;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  function pushMsg(role, text) {
    history.push({ role, text: String(text || ''), ts: Date.now(), mode });
    if (history.length > 30) history = history.slice(-30);
    saveChat();
    renderMessages();
    if (role === 'scarlet') speak(text);
  }

  function renderMessages() {
    const box = $('scChatLog'); if (!box) return;
    if (!history.length) {
      box.innerHTML = `<div class='p-3 rounded-xl bg-rose-950/35 border border-rose-500/35 text-rose-100 text-xs leading-relaxed'><b>✨ Hi, I am Scarlet.</b><br>Switch between <b>💬 Just Chat</b> (talk about anything without changing your world) and <b>🛠️ Build &amp; Command</b> (dig bunkers, sculpt terrain, copy .GLB textures, or drop objects).</div>`;
      return;
    }
    box.innerHTML = history.map(m => {
      const isUser = m.role === 'user';
      return `<div class='flex ${isUser ? 'justify-end' : 'justify-start'}'><div class='max-w-[88%] px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${isUser ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-slate-900/95 border border-rose-500/40 text-rose-50'}'>${String(m.text).replace(/</g, '&lt;')}</div></div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  function tryLocalBuildCommand(raw) {
    const t = raw.trim().toLowerCase();
    const sk = getSpaceKey();
    const pose = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(0, 0, -1) };
    const fx = +(pose.pos.x + pose.dir.x * 2.5).toFixed(2);
    const fz = +(pose.pos.z + pose.dir.z * 2.5).toFixed(2);
    const fy = Math.max(-20, +(pose.pos.y - 1.5).toFixed(2));

    if (/(dig|build|make|add|create).*\b(bunker|basement|cellar|vault|cave|cavern|underground)\b/.test(t)) {
      let style = 'concrete';
      if (/dirt|cave|cavern|mine/.test(t)) style = 'dirt_cavern';
      else if (/sci-?fi|vault|lab|batcave|cyber/.test(t)) style = 'scifi_vault';
      else if (/cellar|basement|wood|timber/.test(t)) style = 'basement';
      const sm = t.match(/(\d{1,2})\s*(?:m|meter|ft|x)/);
      const dim = sm ? Math.max(8, Math.min(26, parseInt(sm[1], 10))) : 12;
      const underMe = /under|here|below|beneath/.test(t);
      const bk = terrain.digBunker(sk, {
        name: style === 'dirt_cavern' ? 'Underground Cavern' : (style === 'scifi_vault' ? 'Secret Vault' : 'Underground Bunker'),
        style, x: underMe ? +pose.pos.x.toFixed(2) : fx, z: underMe ? +pose.pos.z.toFixed(2) : fz,
        surfaceY: fy > -1 ? 0 : fy, width: dim, length: dim + 2, autoEnter: /enter|go in/.test(t)
      });
      return `Done! I dug a ${bk.width}m × ${bk.length}m ${bk.name} right beneath the floor with an armored hatch. Tap the glowing ENTER BUNKER hatch (or tap Enter in my Terrain tab) to drop straight inside and decorate it!`;
    }
    if (/\b(enter|go into|drop into)\b.*\bbunker\b/.test(t)) { terrain.enterBunker(sk); return 'Dropping you into the underground bunker now.'; }
    if (/\b(exit|leave|surface|go up)\b.*\b(bunker|surface)\b/.test(t)) { terrain.exitBunker(sk); return 'Bringing you back up to the surface.'; }

    if (/\b(terrain|dirt|hill|mound|mountain|pit|hole|crater|trench|flatten)\b/.test(t)) {
      if (/clear|remove|delete/.test(t)) { terrain.clearTerrain(sk); return 'Cleared the sculpted terrain plot from this space.'; }
      if (/flatten/.test(t)) { terrain.sculptTerrain(sk, { op: /all|whole/.test(t) ? 'flatten_all' : 'flatten', wx: fx, wz: fz, radius: 6 }); return 'Flattened a clean building pad right in front of you.'; }
      const surfHit = TERRAIN_SURFACES.find(s => t.includes(s));
      if (/paint|change.*surface|turn.*into/.test(t) && surfHit) { terrain.sculptTerrain(sk, { op: 'paint', surface: surfHit }); return `Painted the terrain surface to ${surfHit}.`; }
      if (/dig|pit|hole|crater|trench/.test(t)) { terrain.sculptTerrain(sk, { op: 'dig', wx: fx, wz: fz, radius: 5.5, strength: 1.7, surface: surfHit || 'dirt' }); return 'Dug a crater pit right in front of you.'; }
      if (/hill|mound|raise|mountain/.test(t)) { terrain.sculptTerrain(sk, { op: 'raise', wx: fx, wz: fz, radius: 6, strength: 1.9, surface: surfHit || 'dirt' }); return 'Raised a terrain hill right ahead of you.'; }
      terrain.ensureTerrain(sk, surfHit || 'dirt'); terrain.sculptTerrain(sk, { op: 'paint', surface: surfHit || 'dirt' });
      return `Spawned a sculptable ${surfHit || 'dirt'} terrain plot! Tell me to raise a hill, dig a pit, or dig a bunker beneath it.`;
    }

    const wMatch = EXTRA_WORLD_PRESETS.find(w => t.includes(w.name.toLowerCase()) || t.includes(w.id.replace('_', ' ')) || (w.id === 'cyber_rooftop' && /cyber|rooftop/.test(t)) || (w.id === 'mountain_cabin' && /cabin|alpine|loft/.test(t)) || (w.id === 'sky_islands' && /sky|island/.test(t)) || (w.id === 'synthwave_grid' && /synthwave|outrun/.test(t)));
    if (wMatch && /(go|warp|open|load|take me|visit|travel)/.test(t)) {
      onEnterPhone2D?.(); onAction('add_preset_world', wMatch);
      return `Warping you to ${wMatch.name}!`;
    }

    const pMatch = PREFAB_LIST.find(p => t.includes(p.name.toLowerCase()) || t.includes(p.id.replace('_', ' ')));
    if (pMatch && /(add|drop|spawn|place|put|give|create|make)/.test(t)) {
      onEnterPhone2D?.(); onAction('spawn_prefab', pMatch.id);
      return `Dropped a ${pMatch.name} right in front of you!`;
    }
    const cpMatch = graph.getCustomProps().find(c => t.includes(c.name.toLowerCase()));
    if (cpMatch && /(add|drop|spawn|place|put)/.test(t)) {
      onEnterPhone2D?.(); onAction('spawn_custom_prop', cpMatch.id);
      return `Dropped your custom .GLB (${cpMatch.name}) in front of you!`;
    }

    if (/(apply|paint|overlay|put).*\b(texture|swatch|skin)\b/.test(t)) {
      const sw = materials.getSwatches()[0];
      if (!sw) return 'No texture swatches saved yet — open my 🎨 Textures tab and rip one from any .GLB first!';
      const { editsGroup, worldModelGroup } = getGroups();
      const targetType = /terrain|dirt|ground/.test(t) ? 'terrain' : (/bunker|wall/.test(t) ? 'bunkers' : 'all_props');
      const blend = /multiply/.test(t) ? 'multiply' : (/overlay/.test(t) ? 'overlay' : (/screen|glow/.test(t) ? 'screen' : 'replace'));
      materials.applyAndSaveOverride(sk, editsGroup, worldModelGroup, { swatchId: sw.id, targetType, mode: blend, opacity: 0.78, tileScale: 2, targetLabel: targetType });
      return `Applied your ${sw.name} texture (${blend}) onto ${targetType}!`;
    }
    if (/\bundo\b/.test(t)) { onAction('undo_edit'); return 'Undid your last edit.'; }
    const studioRes = studio?.tryVoiceCommand?.(t);
    if (studioRes) return studioRes;
    return null;
  }

  async function callFreeAI(userMsg) {
    const keys = getKeys();
    const sys = mode === 'chat'
      ? PERSONAS[persona]
      : 'You are Scarlet, an energetic Tony Stark-style VR workshop AI inside TARDIS-OS. When the user wants to build, dig bunkers, sculpt terrain, drop prefabs, or change worlds, reply briefly (1-2 sentences) AND optionally include ONE JSON block at the end: ```action\n{"cmd":"dig_bunker|sculpt_terrain|spawn_prefab|warp_world","args":{}}\n```. Available prefabs: ' + PREFAB_LIST.map(p => p.id).join(', ') + '. Bunker styles: concrete, dirt_cavern, scifi_vault, basement. Terrain ops: raise, dig, flatten, paint.';

    let imgB64 = '';
    if (visionEnabled) {
      try {
        const cv = getCanvas?.();
        if (cv) imgB64 = cv.toDataURL('image/jpeg', 0.55).split(',')[1] || '';
      } catch {}
    }

    const recent = history.slice(-10).map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.text }));
    const errors = [];

    if (keys.gemini) {
      const gModels = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
      for (const m of gModels) {
        try {
          const contents = recent.map(r => ({ role: r.role === 'user' ? 'user' : 'model', parts: [{ text: r.content }] }));
          const lastParts = [{ text: userMsg }];
          if (imgB64) lastParts.push({ inline_data: { mime_type: 'image/jpeg', data: imgB64 } });
          contents.push({ role: 'user', parts: lastParts });
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys.gemini },
            body: JSON.stringify({ system_instruction: { parts: [{ text: sys }] }, contents })
          });
          if (r.status === 429) { errors.push(m + ':429'); continue; }
          if (!r.ok) { errors.push(m + ':' + r.status); continue; }
          const d = await r.json();
          const txt = d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          if (txt) return { text: txt, provider: 'Gemini (' + m + ')' };
        } catch { errors.push(m + ':net'); }
      }
    }

    if (keys.groq) {
      for (const m of ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']) {
        try {
          const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keys.groq },
            body: JSON.stringify({ model: m, messages: [{ role: 'system', content: sys }, ...recent, { role: 'user', content: userMsg }], max_tokens: 450 })
          });
          if (r.status === 429) { errors.push('groq:429'); continue; }
          if (!r.ok) { errors.push('groq:' + r.status); continue; }
          const d = await r.json();
          const txt = d.choices?.[0]?.message?.content || '';
          if (txt) return { text: txt, provider: 'Groq (' + m + ')' };
        } catch { errors.push('groq:net'); }
      }
    }

    if (keys.openrouter) {
      try {
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keys.openrouter, 'X-Title': 'TARDIS-OS Scarlet' },
          body: JSON.stringify({ model: 'openrouter/free', messages: [{ role: 'system', content: sys }, ...recent, { role: 'user', content: userMsg }], max_tokens: 450 })
        });
        if (r.ok) {
          const d = await r.json();
          const txt = d.choices?.[0]?.message?.content || '';
          if (txt) return { text: txt, provider: 'OpenRouter Free' };
        } else errors.push('or:' + r.status);
      } catch { errors.push('or:net'); }
    }

    if (!keys.gemini && !keys.groq && !keys.openrouter) {
      return { text: 'Add a free (no credit card) API key from Google AI Studio, Groq, or OpenRouter in my 🔑 Free Keys tab to unlock full conversation! Meanwhile, in 🛠️ Build Mode you can already tell me things like dig a bunker under me, raise a dirt hill, or drop a campfire for $0.', provider: 'Offline Local' };
    }
    return { text: 'All configured free AI providers are temporarily rate-limited (' + errors.join(', ') + '). Wait ~30s or add a backup free key in 🔑 Free Keys.', provider: 'Rate-Limited' };
  }

  function runAiActionBlock(rawText) {
    const m = rawText.match(/```action\s*([\s\S]*?)```/i);
    if (!m) return rawText;
    const clean = rawText.replace(m[0], '').trim();
    try {
      const act = JSON.parse(m[1]);
      const sk = getSpaceKey(), a = act.args || {};
      const pose = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(0, 0, -1) };
      if (act.cmd === 'dig_bunker') terrain.digBunker(sk, { name: a.name || 'Underground Bunker', style: a.style || 'concrete', x: a.x ?? pose.pos.x, z: a.z ?? pose.pos.z, width: a.width || 12, length: a.length || 14 });
      else if (act.cmd === 'sculpt_terrain') terrain.sculptTerrain(sk, { op: a.op || 'raise', wx: a.x ?? (pose.pos.x + pose.dir.x * 3), wz: a.z ?? (pose.pos.z + pose.dir.z * 3), radius: a.radius || 6, strength: a.strength || 1.6, surface: a.surface || 'dirt' });
      else if (act.cmd === 'spawn_prefab' && a.id) { onEnterPhone2D?.(); onAction('spawn_prefab', a.id); }
      else if (act.cmd === 'warp_world' && a.id) { const w = EXTRA_WORLD_PRESETS.find(x => x.id === a.id); if (w) { onEnterPhone2D?.(); onAction('add_preset_world', w); } }
    } catch {}
    return clean || 'Done!';
  }

  async function sendPrompt(raw) {
    const msg = String(raw || '').trim(); if (!msg) return;
    pushMsg('user', msg);
    if (mode === 'build') {
      const local = tryLocalBuildCommand(msg);
      if (local) { setStatus('⚡ Executed locally ($0)'); pushMsg('scarlet', local); return; }
    }
    setStatus('✨ Scarlet is thinking...');
    const res = await callFreeAI(msg);
    setStatus('✨ ' + res.provider);
    const finalTxt = mode === 'build' ? runAiActionBlock(res.text) : res.text;
    pushMsg('scarlet', finalTxt);
  }

  function startVoiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return setStatus('Voice dictation not supported in this browser — type below instead.');
    const rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false;
    setStatus('🎙️ Listening... speak now');
    rec.onresult = e => { const tr = e.results?.[0]?.[0]?.transcript || ''; if (tr) { if ($('scChatIn')) $('scChatIn').value = tr; sendPrompt(tr); } };
    rec.onerror = () => setStatus('Mic stopped — try tapping again.');
    rec.start();
  }

  function renderTabs() {
    const bar = $('scTabsBar'); if (!bar) return;
    const list = [['chat', '💬 Chat'], ['textures', '🎨 Textures'], ['terrain', '🏔️ Terrain'], ['studio', '✂️ Studio'], ['architect', '🛠️ Architect'], ['keys', '🔑 Keys']];
    bar.innerHTML = '';
    list.forEach(([id, lbl]) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = tab === id ? 'px-2.5 py-1.5 rounded-lg bg-rose-500 text-white font-black text-[11px] shrink-0' : 'px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-bold text-[11px] shrink-0';
      b.textContent = lbl; b.onclick = () => switchTab(id); bar.appendChild(b);
    });
  }

  function renderModeBar() {
    const cBtn = $('scModeChatBtn'), bBtn = $('scModeBuildBtn');
    if (cBtn) cBtn.className = mode === 'chat' ? 'flex-1 py-1.5 rounded-lg bg-rose-500 text-white font-black text-[11px]' : 'flex-1 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-[11px]';
    if (bBtn) bBtn.className = mode === 'build' ? 'flex-1 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px]' : 'flex-1 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-[11px]';
    $('scPersonaRow')?.classList.toggle('hidden', mode !== 'chat');
    $('scQuickCmds')?.classList.toggle('hidden', mode !== 'build');
  }

  function renderTexturesPane() {
    const extBox = $('scExtractedList');
    if (extBox) {
      if (!extractedList.length) {
        extBox.innerHTML = `<div class='text-[11px] text-slate-400 p-2 bg-black/40 rounded-lg border border-slate-800'>Pick a .GLB file above or tap <b>Scan Live Scene</b> to rip textures out of any 3D model.</div>`;
      } else {
        extBox.innerHTML = '';
        extractedList.forEach(ex => {
          const row = document.createElement('div');
          row.className = 'p-2 rounded-xl bg-black/65 border border-slate-700 flex items-center gap-2';
          row.innerHTML = `<img src='${ex.dataUrl}' class='w-12 h-12 rounded-lg object-cover border border-slate-600 shrink-0'><div class='min-w-0 flex-1'><div class='font-bold text-white text-[11px] truncate'>${ex.name}</div><div class='text-[9px] text-slate-400'>Crop: ${activeCrop.toUpperCase()}</div></div>`;
          const saveBtn = document.createElement('button'); saveBtn.type = 'button'; saveBtn.className = 'px-2.5 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-[10px] shrink-0'; saveBtn.textContent = '+ Save Swatch';
          saveBtn.onclick = async () => { const sw = await materials.saveExtractedCrop(ex, activeCrop); activeSwatchId = sw.id; setStatus('🎨 Saved swatch: ' + sw.name); renderTexturesPane(); };
          row.appendChild(saveBtn); extBox.appendChild(row);
        });
      }
    }
    const swGrid = $('scSwatchGrid');
    const list = materials.getSwatches();
    if (swGrid) {
      if (!list.length) swGrid.innerHTML = `<div class='col-span-3 text-[10px] text-slate-400 p-2 text-center'>No saved swatches yet.</div>`;
      else {
        if (!activeSwatchId && list[0]) activeSwatchId = list[0].id;
        swGrid.innerHTML = '';
        list.forEach(sw => {
          const card = document.createElement('div');
          card.className = `p-1.5 rounded-xl bg-black/70 border ${activeSwatchId === sw.id ? 'border-amber-400 ring-1 ring-amber-400' : 'border-slate-700'} space-y-1 cursor-pointer`;
          card.innerHTML = `<img src='${sw.dataUrl}' class='w-full h-14 rounded-lg object-cover'><div class='text-[9px] font-bold text-white truncate'>${sw.name}</div>`;
          card.onclick = () => { activeSwatchId = sw.id; renderTexturesPane(); };
          const del = document.createElement('button'); del.type = 'button'; del.className = 'w-full py-0.5 rounded bg-rose-950 text-rose-300 text-[9px] font-bold'; del.textContent = 'Delete';
          del.onclick = async e => { e.stopPropagation(); await materials.deleteSwatch(sw.id); if (activeSwatchId === sw.id) activeSwatchId = ''; renderTexturesPane(); };
          card.appendChild(del); swGrid.appendChild(card);
        });
      }
    }
    const tSel = $('scPaintTarget');
    if (tSel) {
      const sk = getSpaceKey();
      const props = (graph.getProps ? graph.getProps(sk) : (graph.getSpaceEdits?.(sk)?.props || [])) || [];
      tSel.innerHTML = `<option value='all_props'>🪑 All Placed Objects in Room</option><option value='terrain'>🏔️ Sculpted Terrain Surface</option><option value='bunkers'>🕳️ Underground Bunker Walls</option><option value='world_glb'>🌍 Imported .GLB World</option>` +
        props.map(p => `<option value='prop:${p.id}'>📦 Prop: ${(p.name || p.prefabId || p.type || 'Item').slice(0, 22)}</option>`).join('');
    }
  }

  function renderTerrainPane() {
    const sk = getSpaceKey();
    const bList = $('scBunkerList');
    if (bList) {
      const bks = graph.getBunkers(sk);
      if (!bks.length) bList.innerHTML = `<div class='text-[11px] text-slate-400 p-2 bg-black/40 rounded-lg border border-slate-800'>No bunkers dug in this space yet. Tap <b>🕳️ Dig Bunker Under Me</b> above!</div>`;
      else {
        bList.innerHTML = '';
        bks.forEach(bk => {
          const row = document.createElement('div');
          row.className = 'p-2 rounded-xl bg-black/65 border border-cyan-500/40 flex items-center justify-between gap-2';
          row.innerHTML = `<div class='min-w-0 flex-1'><div class='font-black text-white text-xs truncate'>${bk.name}</div><div class='text-[10px] font-mono text-cyan-300'>${bk.width}m × ${bk.length}m • ${bk.style}</div></div>`;
          const go = document.createElement('button'); go.type = 'button'; go.className = 'px-2.5 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-[10px]'; go.textContent = 'Enter';
          go.onclick = () => { closeModal(); onEnterPhone2D?.(); terrain.enterBunker(sk, bk.id); };
          const del = document.createElement('button'); del.type = 'button'; del.className = 'px-2.5 py-1.5 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 font-bold text-[10px]'; del.textContent = 'Del';
          del.onclick = () => { terrain.removeBunker(sk, bk.id); renderTerrainPane(); };
          row.append(go, del); bList.appendChild(row);
        });
      }
    }
  }

  function renderKeysPane() {
    const k = getKeys();
    if ($('scKeyGemini')) $('scKeyGemini').value = k.gemini || '';
    if ($('scKeyGroq')) $('scKeyGroq').value = k.groq || '';
    if ($('scKeyOr')) $('scKeyOr').value = k.openrouter || '';
  }

  function switchTab(t) {
    tab = t; renderTabs();
    ['chat', 'textures', 'terrain', 'studio', 'architect', 'keys'].forEach(k => $('scPane_' + k)?.classList.toggle('hidden', k !== t));
    if (t === 'chat') { renderModeBar(); renderMessages(); }
    if (t === 'textures') renderTexturesPane();
    if (t === 'terrain') renderTerrainPane();
    if (t === 'studio') studio?.render?.();
    if (t === 'architect') architect?.render?.();
    if (t === 'keys') renderKeysPane();
  }

  function openModal(initialTab = 'chat', initialMode = null) {
    if (initialMode) mode = initialMode;
    $('studioDrawer')?.classList.add('hidden');
    $('scarletModal')?.classList.remove('hidden');
    switchTab(initialTab);
  }
  function closeModal() { $('scarletModal')?.classList.add('hidden'); }

  $('scOpenLaunchBtn')?.addEventListener('click', () => openModal('chat'));
  $('scOpenStudioBtn')?.addEventListener('click', () => openModal('chat'));
  $('scFloatBtn')?.addEventListener('click', () => openModal('chat'));
  $('scCloseBtn')?.addEventListener('click', closeModal);
  $('scModeChatBtn')?.addEventListener('click', () => { mode = 'chat'; renderModeBar(); setStatus('💬 Just Chat Mode — world edits locked off'); });
  $('scModeBuildBtn')?.addEventListener('click', () => { mode = 'build'; renderModeBar(); setStatus('🛠️ Build & Command Mode — voice/text edits live'); });
  $('scPersonaSel')?.addEventListener('change', e => { persona = e.target.value; });
  $('scVoiceToggle')?.addEventListener('change', e => { voiceReply = e.target.checked; });
  $('scVisionToggle')?.addEventListener('change', e => { visionEnabled = e.target.checked; });
  $('scOrbToggle')?.addEventListener('click', () => { orbActive = !orbActive; orb.visible = orbActive; setStatus(orbActive ? '✨ Scarlet 3D Orb Summoned' : 'Scarlet 3D Orb Hidden'); });
  $('scSendBtn')?.addEventListener('click', () => { const v = $('scChatIn')?.value; if ($('scChatIn')) $('scChatIn').value = ''; sendPrompt(v); });
  $('scChatIn')?.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = $('scChatIn').value; $('scChatIn').value = ''; sendPrompt(v); } });
  $('scMicBtn')?.addEventListener('click', startVoiceInput);
  $('scPasteBtn')?.addEventListener('click', async () => {
    try {
      const clip = (await navigator.clipboard.readText() || '').trim();
      if (!clip) return setStatus('Clipboard is empty — copy a Google Note first.');
      const inp = $('scChatIn');
      if (inp) { inp.value = (inp.value ? inp.value + ' ' : '') + clip.replace(/\r?\n+/g, ' | '); inp.focus(); }
      setStatus('📋 Pasted ' + clip.length + ' chars from clipboard — tap Send!');
    } catch { setStatus('Clipboard blocked — long-press the text box and tap Paste.'); }
  });
  $('scClearChatBtn')?.addEventListener('click', () => { history = []; saveChat(); renderMessages(); });

  document.querySelectorAll('[data-sc-quick]').forEach(b => b.addEventListener('click', () => { mode = 'build'; renderModeBar(); sendPrompt(b.dataset.scQuick); }));
  document.querySelectorAll('[data-sc-crop]').forEach(b => b.addEventListener('click', () => {
    activeCrop = b.dataset.scCrop;
    document.querySelectorAll('[data-sc-crop]').forEach(x => x.classList.toggle('bg-amber-400', x === b));
    document.querySelectorAll('[data-sc-crop]').forEach(x => x.classList.toggle('text-slate-950', x === b));
    renderTexturesPane();
  }));

  $('scGlbTexIn')?.addEventListener('change', async e => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setStatus('Extracting textures from ' + f.name + '...');
    try {
      extractedList = await materials.extractFromGlbBuffer(await f.arrayBuffer(), f.name);
      setStatus(`Found ${extractedList.length} texture(s) in ${f.name}`);
      renderTexturesPane();
    } catch (err) { setStatus('GLB extract error: ' + err.message); }
  });

  $('scScanSceneTexBtn')?.addEventListener('click', async () => {
    const { editsGroup, worldModelGroup } = getGroups();
    const a = await materials.extractFromObject3D(worldModelGroup, 'Loaded World');
    const b = await materials.extractFromObject3D(editsGroup, 'Room Props');
    extractedList = [...a, ...b];
    setStatus(`Scanned scene: found ${extractedList.length} texture(s)`);
    renderTexturesPane();
  });

  $('scApplyTexBtn')?.addEventListener('click', async () => {
    if (!activeSwatchId) return setStatus('Pick or save a texture swatch first.');
    const rawT = $('scPaintTarget')?.value || 'all_props';
    const isProp = rawT.startsWith('prop:');
    const cfg = {
      swatchId: activeSwatchId,
      targetType: isProp ? 'prop' : rawT,
      targetId: isProp ? rawT.slice(5) : '',
      targetLabel: $('scPaintTarget')?.selectedOptions?.[0]?.textContent || rawT,
      mode: $('scBlendMode')?.value || 'replace',
      opacity: parseFloat($('scBlendOpacity')?.value || '0.8'),
      tileScale: parseFloat($('scTileScale')?.value || '2')
    };
    const { editsGroup, worldModelGroup } = getGroups();
    await materials.applyAndSaveOverride(getSpaceKey(), editsGroup, worldModelGroup, cfg);
  });

  $('scDigBunkerBtn')?.addEventListener('click', () => {
    const pose = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0) };
    const style = $('scBunkerStyle')?.value || 'concrete';
    const sz = parseInt($('scBunkerSize')?.value || '12', 10);
    const nm = $('scBunkerName')?.value.trim() || 'Underground Bunker';
    terrain.digBunker(getSpaceKey(), { name: nm, style, x: pose.pos.x, z: pose.pos.z, width: sz, length: sz + 2, autoEnter: false });
    renderTerrainPane();
  });
  $('scExitBunkerBtn')?.addEventListener('click', () => { closeModal(); onEnterPhone2D?.(); terrain.exitBunker(getSpaceKey()); });
  $('scTerrRaiseBtn')?.addEventListener('click', () => { const p = getHeadPose?.() || { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1) }; terrain.sculptTerrain(getSpaceKey(), { op: 'raise', wx: p.pos.x + p.dir.x * 3, wz: p.pos.z + p.dir.z * 3, radius: 6, strength: 1.8, surface: $('scTerrSurf')?.value || 'dirt' }); });
  $('scTerrDigBtn')?.addEventListener('click', () => { const p = getHeadPose?.() || { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1) }; terrain.sculptTerrain(getSpaceKey(), { op: 'dig', wx: p.pos.x + p.dir.x * 3, wz: p.pos.z + p.dir.z * 3, radius: 5.5, strength: 1.6, surface: $('scTerrSurf')?.value || 'dirt' }); });
  $('scTerrFlatBtn')?.addEventListener('click', () => { const p = getHeadPose?.() || { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1) }; terrain.sculptTerrain(getSpaceKey(), { op: 'flatten', wx: p.pos.x + p.dir.x * 3, wz: p.pos.z + p.dir.z * 3, radius: 7 }); });
  $('scTerrPaintBtn')?.addEventListener('click', () => { terrain.sculptTerrain(getSpaceKey(), { op: 'paint', surface: $('scTerrSurf')?.value || 'dirt' }); });
  $('scTerrClearBtn')?.addEventListener('click', () => { terrain.clearTerrain(getSpaceKey()); });

  function cleanKeyVal(v) {
    return String(v || '').trim().replace(/^-+(?=AQ\.|AIza|gsk_|sk-or-)/, '');
  }
  function readKeysFromInputs() {
    const prev = getKeys();
    return {
      gemini: cleanKeyVal($('scKeyGemini')?.value ?? prev.gemini),
      groq: cleanKeyVal($('scKeyGroq')?.value ?? prev.groq),
      openrouter: cleanKeyVal($('scKeyOr')?.value ?? prev.openrouter)
    };
  }
  async function pushKeysToCloud(promptSignIn = false) {
    const app = getApps()[0];
    if (!app) { setStatus('Cloud Vault not ready yet.'); return false; }
    const auth = getAuth(app);
    if (!auth.currentUser && promptSignIn && cloudVault?.signInGoogle) await cloudVault.signInGoogle();
    const u = auth.currentUser;
    if (!u) { if (promptSignIn) setStatus('Sign into Google first to sync keys to VR.'); return false; }
    const k = readKeysFromInputs();
    saveKeys(k);
    const db = getFirestore(app);
    await setDoc(doc(db, 'users', u.uid, 'tardis', 'scarlet_keys'), { updatedAt: Date.now(), keysJson: JSON.stringify(k) });
    setStatus('☁️ Keys synced to private Cloud Vault — ready on Quest 3!');
    onSound?.(820, 0.09);
    return true;
  }
  async function pullKeysFromCloud(promptSignIn = false, silent = false) {
    const app = getApps()[0];
    if (!app) return false;
    const auth = getAuth(app);
    if (!auth.currentUser && promptSignIn && cloudVault?.signInGoogle) await cloudVault.signInGoogle();
    const u = auth.currentUser;
    if (!u) { if (promptSignIn) setStatus('Sign into Google first to pull keys on VR.'); return false; }
    const db = getFirestore(app);
    const snap = await getDoc(doc(db, 'users', u.uid, 'tardis', 'scarlet_keys'));
    if (!snap.exists() || !snap.data()?.keysJson) {
      if (!silent) setStatus('No keys in Cloud Vault yet — tap Push Keys on your phone first.');
      return false;
    }
    const remote = JSON.parse(snap.data().keysJson);
    const local = getKeys();
    const merged = {
      gemini: cleanKeyVal(remote.gemini || local.gemini),
      groq: cleanKeyVal(remote.groq || local.groq),
      openrouter: cleanKeyVal(remote.openrouter || local.openrouter)
    };
    saveKeys(merged);
    renderKeysPane();
    setStatus('☁️ Pulled Scarlet API keys from Cloud Vault!');
    if (!silent) onSound?.(820, 0.09);
    return true;
  }
  $('scSaveKeysBtn')?.addEventListener('click', async () => {
    const k = readKeysFromInputs();
    saveKeys(k);
    setStatus('✅ Saved free API keys locally on this device!');
    onSound?.(740, 0.08);
    try { await pushKeysToCloud(false); } catch {}
  });
  $('scPushKeysBtn')?.addEventListener('click', async () => {
    try { setStatus('☁️ Pushing keys to private Cloud Vault...'); await pushKeysToCloud(true); }
    catch (e) { setStatus('Cloud Push err: ' + (e?.message || e)); }
  });
  $('scPullKeysBtn')?.addEventListener('click', async () => {
    try { setStatus('⬇️ Pulling keys from Cloud Vault...'); await pullKeysFromCloud(true, false); }
    catch (e) { setStatus('Cloud Pull err: ' + (e?.message || e)); }
  });
  try {
    const fbApp = getApps()[0];
    if (fbApp) {
      onAuthStateChanged(getAuth(fbApp), async (u) => {
        if (!u) return;
        const cur = getKeys();
        if (!cur.gemini || !cur.groq || !cur.openrouter) {
          try { await pullKeysFromCloud(false, true); } catch {}
        }
      });
    }
  } catch {}

  function update(now, dt) {
    if (!orbActive) return;
    const pose = getHeadPose?.();
    if (pose) {
      const right = new THREE.Vector3().crossVectors(pose.dir, new THREE.Vector3(0, 1, 0)).normalize();
      const target = pose.pos.clone().addScaledVector(pose.dir, 1.45).addScaledVector(right, 0.55);
      target.y += 0.12 + Math.sin(now * 0.003) * 0.07;
      orb.position.lerp(target, Math.min(1, dt * 4));
    }
    coreMesh.rotation.y += dt * 1.4;
    haloMesh.rotation.x += dt * 1.1; haloMesh.rotation.y += dt * 0.8;
    ring2.rotation.z -= dt * 1.5;
  }

  return { orb, openModal, closeModal, update, sendPrompt };
}