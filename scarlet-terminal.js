import * as THREE from 'three';

const KEYS_STORE = 'tardis_scarlet_keys_v1';
const GH_TOKEN_KEY = 'tardis_scarlet_gh_token_v1';

// Built-in $0 offline God Constructs (run immediately without any API key)
const BUILTIN_CONSTRUCTS = {
  dyson: {
    name: 'Dyson_Core_v1',
    code: `const g = new THREE.Group(); g.position.set(ctx.pos.x, ctx.pos.y + 6.5, ctx.pos.z - 4);
const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 2), new THREE.MeshBasicMaterial({ color: 0xf43f5e, wireframe: true }));
const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.06, 10, 48), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.05, 10, 48), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
const r3 = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
const pl = new THREE.PointLight(0xf43f5e, 6, 28);
g.add(core, r1, r2, r3, pl); ctx.root.add(g);
return { update(now, dt) { core.rotation.y += dt * 0.9; r1.rotation.x += dt * 1.1; r1.rotation.y += dt * 0.5; r2.rotation.y -= dt * 0.8; r2.rotation.z += dt * 0.7; r3.rotation.x -= dt * 0.6; } };`
  },
  rain: {
    name: 'Neon_Rain_Storm',
    code: `const count = 420; const geo = new THREE.BufferGeometry(); const pts = new Float32Array(count * 3);
for (let i = 0; i < count; i++) { pts[i*3] = ctx.pos.x + (Math.random()-0.5)*34; pts[i*3+1] = Math.random()*18; pts[i*3+2] = ctx.pos.z + (Math.random()-0.5)*34; }
geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
const mat = new THREE.PointsMaterial({ color: 0x22d3ee, size: 0.14, transparent: true, opacity: 0.85 });
const cloud = new THREE.Points(geo, mat); ctx.root.add(cloud);
return { update(now, dt) { const a = geo.attributes.position.array; for (let i = 0; i < count; i++) { a[i*3+1] -= dt * 11; if (a[i*3+1] < -1) a[i*3+1] = 17; } geo.attributes.position.needsUpdate = true; } };`
  },
  forcefield: {
    name: 'Aegis_Shield_Dome',
    code: `const dome = new THREE.Mesh(new THREE.SphereGeometry(5.5, 24, 16, 0, Math.PI*2, 0, Math.PI/2), new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.35 }));
dome.position.set(ctx.pos.x, Math.max(-20, ctx.pos.y - 1.45), ctx.pos.z);
const ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
ring.rotation.x = Math.PI/2; ring.position.copy(dome.position); ring.position.y += 0.08;
ctx.root.add(dome, ring);
return { update(now, dt) { dome.rotation.y += dt * 0.25; dome.material.opacity = 0.22 + Math.sin(now * 0.004) * 0.14; } };`
  },
  blackhole: {
    name: 'Singularity_Rift',
    code: `const g = new THREE.Group(); g.position.set(ctx.pos.x, ctx.pos.y + 4.2, ctx.pos.z - 6);
const bh = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
const disk = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.22, 8, 48), new THREE.MeshBasicMaterial({ color: 0xf97316 })); disk.rotation.x = 1.25;
const halo = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.06, 8, 48), new THREE.MeshBasicMaterial({ color: 0xf43f5e })); halo.rotation.x = 1.25;
g.add(bh, disk, halo, new THREE.PointLight(0xf97316, 7, 26)); ctx.root.add(g);
return { update(now, dt) { disk.rotation.z += dt * 2.2; halo.rotation.z -= dt * 1.4; } };`
  },
  lasergrid: {
    name: 'Security_Laser_Grid',
    code: `const g = new THREE.Group(); g.position.set(ctx.pos.x, Math.max(-20, ctx.pos.y - 1.4), ctx.pos.z - 3);
const beams = []; const mat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 12, 6), mat); b.rotation.z = Math.PI/2; b.position.set(0, 0.4 + i * 0.45, (i%2===0?-1:1)*0.6); g.add(b); beams.push(b); }
ctx.root.add(g);
return { update(now, dt) { beams.forEach((b, i) => { b.position.z = Math.sin(now * 0.002 + i) * 1.8; }); } };`
  },
  stairs: {
    name: 'Neon_Spiral_Stairs',
    code: `const g = new THREE.Group(); g.position.set(ctx.pos.x, Math.max(-20, ctx.pos.y - 1.45), ctx.pos.z - 2);
const stepMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x22d3ee, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.3 });
for (let i = 0; i < 36; i++) { const a = i * 0.34; const st = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.65), stepMat); st.position.set(Math.cos(a)*2.4, i*0.38, Math.sin(a)*2.4); st.rotation.y = -a; g.add(st); ctx.floors.push(st); }
ctx.root.add(g); return {};`
  },
  matrix: {
    name: 'Holo_Matrix_Pillars',
    code: `const g = new THREE.Group(); const bars = []; const m = new THREE.MeshBasicMaterial({ color: 0x10b981, wireframe: true });
for (let i = 0; i < 12; i++) { const a = (i/12)*Math.PI*2; const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9, 0.4), m); p.position.set(ctx.pos.x + Math.cos(a)*7.5, Math.max(-20, ctx.pos.y-1.4)+4.5, ctx.pos.z + Math.sin(a)*7.5); g.add(p); bars.push(p); }
ctx.root.add(g);
return { update(now, dt) { bars.forEach((p, i) => { p.rotation.y += dt * 0.6; p.scale.y = 0.7 + Math.sin(now * 0.003 + i) * 0.35; }); } };`
  }
};

export function createScarletTerminal({ graph, scene, camera, renderer, playerRig, zeroG, getSpaceKey, getHeadPose, getGroups, getEnv, fireWebhook, scarletCore, scarletTerrain, scarletStudio, onAction, onTeleport, onRebuild, onAutoPush, onSound, onStatus }) {
  const $ = id => document.getElementById(id);
  const getAiKeys = () => { try { return JSON.parse(localStorage.getItem(KEYS_STORE) || '{}'); } catch { return {}; } };
  const getGhToken = () => localStorage.getItem(GH_TOKEN_KEY) || localStorage.getItem('app_forge_gh_token_v1') || '';

  let hudOpen = false;
  let holoOpen = false;
  let wakeArmed = false;
  let listening = false;
  let xrayActive = false;
  let timeScale = 1.0;
  let liveTranscript = '';
  let activeRecognition = null;
  let wakeRecognition = null;
  const xrayBackup = new WeakMap();
  let runningScripts = []; // { id, name, group, update }
  const logs = [];

  function ts() {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
  }

  function pushLog(tag, msg, col = '#e2e8f0') {
    logs.push({ time: ts(), tag, msg: String(msg || ''), col });
    if (logs.length > 60) logs.shift();
    renderHudLog();
    drawHoloTerminal();
  }

  function speakBrief(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text || '').replace(/[*_`#\[\]]/g, '').slice(0, 220));
      u.rate = 1.08; u.pitch = 1.08;
      const vs = window.speechSynthesis.getVoices();
      const pick = vs.find(v => /female|samantha|victoria|google us english|aria|zira/i.test(v.name)) || vs[0];
      if (pick) u.voice = pick;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  // === 3D HOLOGRAPHIC GOD TERMINAL (FLOATS IN FRONT OF USER IN VR & 2D) ===
  const holoGroup = new THREE.Group();
  holoGroup.visible = false;
  const holoCanvas = document.createElement('canvas');
  holoCanvas.width = 1024; holoCanvas.height = 640;
  const hCtx = holoCanvas.getContext('2d');
  const holoTex = new THREE.CanvasTexture(holoCanvas);
  holoTex.colorSpace = THREE.SRGBColorSpace;
  const holoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.09),
    new THREE.MeshBasicMaterial({ map: holoTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
  );
  const holoFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.78, 1.12, 0.02)),
    new THREE.LineBasicMaterial({ color: 0xf43f5e })
  );
  holoGroup.add(holoScreen, holoFrame);
  const holoButtons = [];
  function makeHoloBtn(x, label, colHex, fn) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 72;
    const g = c.getContext('2d');
    g.fillStyle = '#09030a'; g.fillRect(0, 0, 256, 72);
    g.strokeStyle = colHex; g.lineWidth = 4; g.strokeRect(4, 4, 248, 64);
    g.fillStyle = colHex; g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, 128, 38);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.11), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
    m.position.set(x, -0.63, 0.01);
    m.userData = { isButton: true, noPaint: true, onActivate: fn };
    holoGroup.add(m); holoButtons.push(m);
  }
  makeHoloBtn(-0.62, 'VOICE CMD', '#f43f5e', () => toggleVoiceCapture());
  makeHoloBtn(-0.20, 'X-RAY', '#22d3ee', () => toggleXray());
  makeHoloBtn(0.22, 'PURGE 3D', '#fbbf24', () => purgeAllScripts());
  makeHoloBtn(0.64, 'HIDE HUD', '#94a3b8', () => toggleHolo(false));

  function drawHoloTerminal() {
    const w = 1024, h = 640;
    hCtx.fillStyle = 'rgba(7, 3, 10, 0.94)'; hCtx.fillRect(0, 0, w, h);
    hCtx.strokeStyle = '#f43f5e'; hCtx.lineWidth = 5; hCtx.strokeRect(6, 6, w - 12, h - 12);
    hCtx.fillStyle = 'rgba(244, 63, 94, 0.14)'; hCtx.fillRect(10, 10, w - 20, 56);
    hCtx.fillStyle = '#fb7185'; hCtx.font = 'bold 26px monospace'; hCtx.textAlign = 'left';
    hCtx.fillText('SCARLET // GOD-TERMINAL v8.0', 26, 46);
    hCtx.fillStyle = listening ? '#34d399' : (wakeArmed ? '#fbbf24' : '#94a3b8');
    hCtx.textAlign = 'right';
    hCtx.fillText(listening ? '[MIC LIVE]' : (wakeArmed ? '[WAKE ARMED]' : '[STANDBY]'), w - 26, 46);

    // Live Voice Transcript Banner
    hCtx.fillStyle = 'rgba(15, 23, 42, 0.9)'; hCtx.fillRect(20, 78, w - 40, 72);
    hCtx.strokeStyle = listening ? '#34d399' : '#334155'; hCtx.lineWidth = 2; hCtx.strokeRect(20, 78, w - 40, 72);
    hCtx.fillStyle = '#38bdf8'; hCtx.font = 'bold 22px monospace'; hCtx.textAlign = 'left';
    const cap = liveTranscript ? ('> ' + liveTranscript) : '> AWAITING DIRECTIVE (SAY SCARLET OR TAP VOICE)...';
    hCtx.fillText(cap.slice(0, 72), 34, 122);

    // Kernel Log Stream
    hCtx.font = '20px monospace';
    const recent = logs.slice(-14);
    recent.forEach((l, i) => {
      hCtx.fillStyle = l.col || '#e2e8f0';
      hCtx.fillText(`[${l.time}] [${l.tag}] ${l.msg}`.slice(0, 78), 26, 184 + i * 29);
    });

    // Footer Telemetry
    hCtx.fillStyle = '#fbbf24'; hCtx.font = 'bold 18px monospace';
    hCtx.fillText(`SCRIPTS:${runningScripts.length}  XRAY:${xrayActive ? 'ON' : 'OFF'}  TIME:${timeScale}x  SPACE:${getSpaceKey()}`, 26, h - 20);
    holoTex.needsUpdate = true;
  }

  function toggleHolo(force) {
    holoOpen = typeof force === 'boolean' ? force : !holoOpen;
    holoGroup.visible = holoOpen;
    if (holoOpen) {
      const p = getHeadPose?.();
      if (p) {
        const fwd = p.dir.clone(); fwd.y = 0; if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1); fwd.normalize();
        holoGroup.position.set(p.pos.x + fwd.x * 2.1, p.pos.y - 0.05, p.pos.z + fwd.z * 2.1);
        holoGroup.lookAt(p.pos.x, p.pos.y, p.pos.z);
      }
      drawHoloTerminal();
      onSound?.(720, 0.09, 'sawtooth');
    }
  }

  function openHud(show = true) {
    hudOpen = show;
    $('godTermHud')?.classList.toggle('hidden', !show);
    if (show) {
      renderHudLog(); renderScriptChips();
      setTimeout(() => $('gtCmdIn')?.focus(), 60);
      onSound?.(660, 0.08, 'triangle');
    }
  }
  function toggleHud() {
    if (renderer.xr.isPresenting) { toggleHolo(); return; }
    openHud(!hudOpen);
  }

  // === LIVE 3D SCRIPT EXECUTION SANDBOX (ZERO RELOAD, PERSISTENT PER ROOM) ===
  function mountSingleScript(rec, editsGroup) {
    const grp = new THREE.Group();
    grp.userData.godScriptId = rec.id;
    const env = getEnv?.();
    const p = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(0, 0, -1) };
    const ctx = {
      root: grp, scene, editsGroup, floors: env?.floorMeshes || [],
      pos: new THREE.Vector3(rec.origin?.[0] ?? p.pos.x, rec.origin?.[1] ?? p.pos.y, rec.origin?.[2] ?? p.pos.z),
      dir: p.dir.clone()
    };
    try {
      const fn = new Function('THREE', 'ctx', rec.code);
      const api = fn(THREE, ctx) || {};
      editsGroup.add(grp);
      const entry = { id: rec.id, name: rec.name, group: grp, update: typeof api.update === 'function' ? api.update : null };
      runningScripts.push(entry);
      return { ok: true, entry };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  function injectAndSaveScript(name, code) {
    const sk = getSpaceKey();
    const p = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0) };
    const rec = { id: 'gs_' + Date.now().toString(36), name: String(name || 'Construct').slice(0, 28), code, origin: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)] };
    const { editsGroup } = getGroups();
    const res = mountSingleScript(rec, editsGroup);
    if (!res.ok) {
      pushLog('ERR', `3D Script failed: ${res.error}`, '#f87171');
      return false;
    }
    graph.addGodScript(sk, rec);
    onAutoPush?.(); onSound?.(880, 0.12, 'triangle');
    pushLog('3D_EXEC', `Materialized [${rec.name}] live at 60fps (saved to space)`, '#34d399');
    renderScriptChips();
    return true;
  }

  function killScript(id) {
    const sk = getSpaceKey();
    graph.removeGodScript(sk, id);
    onRebuild?.(); onAutoPush?.();
    pushLog('KILL', `Terminated live script ${id}`, '#fbbf24');
    renderScriptChips();
  }

  function purgeAllScripts() {
    graph.clearGodScripts(getSpaceKey());
    onRebuild?.(); onAutoPush?.();
    pushLog('PURGE', 'Purged all active 3D scripts in this space.', '#f43f5e');
    renderScriptChips();
  }

  function mountForSpace(spaceKey, editsGroup, webhookButtons) {
    runningScripts = [];
    holoButtons.forEach(b => webhookButtons.push(b));
    const list = graph.getGodScripts(spaceKey);
    list.forEach(rec => {
      const res = mountSingleScript(rec, editsGroup);
      if (!res.ok) pushLog('ERR', `Saved script ${rec.name} error: ${res.error}`, '#f87171');
    });
    renderScriptChips();
    drawHoloTerminal();
  }

  // === X-RAY WIREFRAME HACKER VISION ===
  function toggleXray(force) {
    xrayActive = typeof force === 'boolean' ? force : !xrayActive;
    const xrayMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.72 });
    scene.traverse(o => {
      if (!o.isMesh || o === holoScreen || holoButtons.includes(o) || o.userData?.noPaint) return;
      if (xrayActive) {
        if (!xrayBackup.has(o)) xrayBackup.set(o, o.material);
        o.material = xrayMat;
      } else if (xrayBackup.has(o)) {
        o.material = xrayBackup.get(o);
        xrayBackup.delete(o);
      }
    });
    onSound?.(xrayActive ? 920 : 440, 0.09, 'sawtooth');
    pushLog('KERNEL', `X-RAY WIREFRAME VISION: ${xrayActive ? 'ENGAGED' : 'DISENGAGED'}`, '#22d3ee');
  }

  // === LIVE SCENE TELEMETRY SCAN ===
  function runSceneScan() {
    let meshes = 0, tris = 0, lights = 0;
    scene.traverse(o => {
      if (o.isMesh) {
        meshes++;
        const g = o.geometry;
        if (g?.index) tris += Math.round(g.index.count / 3);
        else if (g?.attributes?.position) tris += Math.round(g.attributes.position.count / 3);
      }
      if (o.isLight) lights++;
    });
    const p = getHeadPose?.()?.pos || new THREE.Vector3();
    const sk = getSpaceKey();
    const bks = graph.getBunkers(sk).length;
    const props = (graph.getSpaceEdits(sk)?.props || []).length;
    pushLog('SCAN', `SPACE=${sk} | POS=(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`, '#38bdf8');
    pushLog('SCAN', `MESHES=${meshes} | TRIS=${tris.toLocaleString()} | LIGHTS=${lights} | PROPS=${props} | BUNKERS=${bks} | 3D_SCRIPTS=${runningScripts.length}`, '#34d399');
  }

  // === GITHUB FLEET & CODE INSPECTOR IN TERMINAL ===
  async function runFleetQuery() {
    const tok = getGhToken();
    if (!tok) return pushLog('GIT', 'No GitHub token found — connect App Forge or Scarlet Architect tab first.', '#fbbf24');
    pushLog('GIT', 'Querying GitHub API for fleet status...', '#38bdf8');
    try {
      const r = await fetch('https://api.github.com/user/repos?per_page=20&sort=updated&affiliation=owner', {
        headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' }, cache: 'no-store'
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const repos = await r.json();
      repos.slice(0, 12).forEach(rp => {
        pushLog('REPO', `${rp.name.padEnd(14, ' ')} | ${rp.has_pages ? 'PAGES:ON ' : 'PAGES:OFF'} | upd ${new Date(rp.pushed_at).toLocaleDateString()}`, rp.has_pages ? '#34d399' : '#fbbf24');
      });
    } catch (e) { pushLog('ERR', 'Fleet query failed: ' + e.message, '#f87171'); }
  }

  async function catRepoFile(arg) {
    const tok = getGhToken();
    if (!tok) return pushLog('GIT', 'No GitHub token stored.', '#fbbf24');
    const [repo, ...rest] = arg.split('/');
    const file = rest.join('/') || 'index.html';
    pushLog('GIT', `Fetching ${repo}/${file}...`, '#38bdf8');
    try {
      const u = await (await fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer ' + tok } })).json();
      const r = await fetch(`https://api.github.com/repos/${u.login}/${repo}/contents/${file}`, { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      const txt = atob((d.content || '').replace(/\s/g, ''));
      pushLog('CAT', `${repo}/${file} (${txt.length} bytes) — top 8 lines:`, '#fbbf24');
      txt.split('\n').slice(0, 8).forEach((ln, i) => pushLog(`L${i + 1}`, ln.slice(0, 88), '#cbd5e1'));
    } catch (e) { pushLog('ERR', 'cat failed: ' + e.message, '#f87171'); }
  }

  // === FREE AI AUTONOMOUS KERNEL (GENERATES LIVE 3D SCRIPTS + CHAINED ACTIONS) ===
  async function callGodAiKernel(userCmd) {
    const keys = getAiKeys();
    const sys = `You are SCARLET, a sharp, badass Tony Stark-level God-AI OS kernel inside TARDIS-OS (Three.js r170 WebXR). Do NOT be cute or childish. Reply with ONLY valid JSON (no prose outside JSON):
{"reply":"short tactical confirmation (1 sentence)","ops":[{"type":"live_3d_script","name":"ShortName","code":"JS using THREE and ctx.root, ctx.pos, ctx.floors; return { update(now, dt){} }"},{"type":"mood","id":"candle|cyberpunk|moonlight|sunset|void|default"},{"type":"bunker","style":"concrete|dirt_cavern|scifi_vault|basement","width":14},{"type":"terrain","op":"raise|dig|flatten|paint","surface":"dirt|grass|stone|sand|concrete"},{"type":"xray","on":true},{"type":"orb","color":"gold|cyan|rose|emerald|violet"}]}
Include ONLY the ops needed. For any custom 3D object, structure, particle storm, or visual effect, write clean working Three.js code in live_3d_script anchored near ctx.pos (remember floor is near ctx.pos.y - 1.45).`;

    const tryFetch = async (provider, fn) => { try { const t = await fn(); return t ? { t, provider } : null; } catch { return null; } };
    let out = null;
    if (keys.gemini) {
      for (const m of ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']) {
        out = await tryFetch('Gemini:' + m, async () => {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys.gemini },
            body: JSON.stringify({ system_instruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: userCmd }] }] })
          });
          if (!r.ok) return '';
          const d = await r.json();
          return d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        });
        if (out) break;
      }
    }
    if (!out && keys.groq) {
      out = await tryFetch('Groq:Llama3.3', async () => {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keys.groq },
          body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: [{ role: 'system', content: sys }, { role: 'user', content: userCmd }], max_tokens: 1200 })
        });
        if (!r.ok) return '';
        const d = await r.json();
        return d.choices?.[0]?.message?.content || '';
      });
    }
    if (!out && keys.openrouter) {
      out = await tryFetch('OpenRouter:Free', async () => {
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keys.openrouter, 'X-Title': 'Scarlet God Terminal' },
          body: JSON.stringify({ model: 'openrouter/free', messages: [{ role: 'system', content: sys }, { role: 'user', content: userCmd }], max_tokens: 1200 })
        });
        if (!r.ok) return '';
        const d = await r.json();
        return d.choices?.[0]?.message?.content || '';
      });
    }
    return out;
  }

  // === MASTER COMMAND PARSER & DISPATCHER ===
  async function executeDirective(raw) {
    const cmd = String(raw || '').trim();
    if (!cmd) return;
    liveTranscript = cmd;
    pushLog('USER', '> ' + cmd, '#fbbf24');
    const low = cmd.toLowerCase();

    // 1. Direct Kernel Slash / Power Commands (Instant $0)
    if (low === 'help' || low === '?') {
      pushLog('SYS', 'CMDS: scan | xray on/off | fleet | cat Repo/file | fire <hook> | tp x y z | time <n> | purge | /js <code>', '#38bdf8');
      pushLog('SYS', 'INSTANT 3D ($0): build dyson | rain | forcefield | black hole | laser grid | spiral stairs | matrix', '#34d399');
      pushLog('SYS', 'AI GOD-GEN: Describe ANY custom 3D structure/effect to compile & inject live at 60fps!', '#f43f5e');
      return;
    }
    if (low === 'scan' || low === 'scan scene' || low === 'status') { runSceneScan(); return; }
    if (/^xray\b|x-ray/.test(low)) { toggleXray(low.includes('off') ? false : (low.includes('on') ? true : undefined)); return; }
    if (low === 'fleet' || low === 'scan fleet') { await runFleetQuery(); return; }
    if (low.startsWith('cat ')) { await catRepoFile(cmd.slice(4).trim()); return; }
    if (low === 'purge' || low === 'nuke' || low === 'nuke scripts' || low === 'clear scripts') { purgeAllScripts(); return; }
    if (low === 'holo' || low === '3d terminal') { toggleHolo(); return; }
    if (low.startsWith('time ')) {
      const v = parseFloat(low.slice(5));
      if (!isNaN(v)) { timeScale = Math.max(0, Math.min(5, v)); pushLog('KERNEL', `Simulation time scale set to ${timeScale}x`, '#22d3ee'); }
      return;
    }
    if (low.startsWith('tp ')) {
      const nums = cmd.slice(3).trim().split(/[\s,]+/).map(Number);
      if (nums.length >= 3 && nums.every(n => !isNaN(n))) {
        onTeleport?.(nums[0], nums[1], nums[2], `Teleported to (${nums[0]}, ${nums[1]}, ${nums[2]})`);
        pushLog('TELEPORT', `Relocated rig -> [${nums[0]}, ${nums[1]}, ${nums[2]}]`, '#34d399');
      }
      return;
    }
    if (low.startsWith('fire ')) {
      const q = low.slice(5).trim();
      const wh = graph.getWebhooks().find(w => w.name.toLowerCase().includes(q));
      if (!wh) { pushLog('NET', `No saved webhook matching "${q}".`, '#f87171'); return; }
      pushLog('NET', `Firing webhook [${wh.name}] (${wh.method})...`, '#38bdf8');
      fireWebhook?.(wh, (st) => pushLog('NET', `${wh.name} -> ${st}`, '#34d399'));
      return;
    }
    if (low.startsWith('/js ')) {
      const code = cmd.slice(4);
      try {
        const { editsGroup, worldModelGroup } = getGroups();
        const res = new Function('THREE', 'scene', 'camera', 'playerRig', 'editsGroup', 'worldModelGroup', 'graph', 'zeroG', code)(THREE, scene, camera, playerRig, editsGroup, worldModelGroup, graph, zeroG);
        pushLog('REPL', 'OK: ' + (res !== undefined ? String(res).slice(0, 90) : 'executed'), '#34d399');
      } catch (e) { pushLog('REPL_ERR', e.message, '#f87171'); }
      return;
    }

    // 2. Instant Built-In $0 God Constructs
    const keyMap = [['dyson', /dyson/], ['rain', /rain|storm/], ['forcefield', /force\s*field|shield\s*dome/], ['blackhole', /black\s*hole|singularity/], ['lasergrid', /laser\s*grid|security\s*laser/], ['stairs', /spiral\s*stair|neon\s*stair/], ['matrix', /matrix\s*pillar|holo\s*matrix/]];
    for (const [k, rx] of keyMap) {
      if (rx.test(low) && /(build|spawn|make|create|inject|add|summon|drop)/.test(low)) {
        const bc = BUILTIN_CONSTRUCTS[k];
        injectAndSaveScript(bc.name, bc.code);
        speakBrief(bc.name.replace(/_/g, ' ') + ' materialized.');
        return;
      }
    }

    // 3. Fast Local Terrain / Bunker / Lighting / Prefab Routing
    const studioRes = scarletStudio?.tryVoiceCommand?.(low);
    if (studioRes) { pushLog('STUDIO', studioRes, '#34d399'); speakBrief(studioRes); return; }
    if (/(dig|build|make|add).*\b(bunker|basement|cellar|vault|cavern)\b/.test(low)) {
      const pose = getHeadPose?.() || { pos: new THREE.Vector3() };
      const style = /dirt|cavern/.test(low) ? 'dirt_cavern' : (/sci-?fi|vault/.test(low) ? 'scifi_vault' : (/cellar|basement/.test(low) ? 'basement' : 'concrete'));
      const bk = scarletTerrain.digBunker(getSpaceKey(), { name: 'God Terminal Bunker', style, x: pose.pos.x, z: pose.pos.z, width: 14, length: 16 });
      pushLog('TERRAIN', `Excavated ${bk.width}m x ${bk.length}m ${style} bunker beneath current coordinates.`, '#34d399');
      speakBrief('Bunker excavated beneath you.');
      return;
    }

    // 4. Autonomous Free AI Kernel (Multi-Step + Dynamic 3D Script Compilation)
    pushLog('AI_CORE', 'Compiling directive via Scarlet AI Kernel...', '#f43f5e');
    const aiRes = await callGodAiKernel(cmd);
    if (!aiRes) {
      pushLog('AI_CORE', 'No free AI key configured — open Scarlet > Keys (free Google AI Studio / Groq key), or type help for offline God Commands.', '#fbbf24');
      return;
    }
    pushLog('AI_CORE', `Response from ${aiRes.provider}`, '#38bdf8');
    try {
      const rawJson = aiRes.t.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const m = rawJson.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Non-JSON response');
      const parsed = JSON.parse(m[0]);
      const sk = getSpaceKey();
      const pose = getHeadPose?.() || { pos: new THREE.Vector3() };
      for (const op of (parsed.ops || [])) {
        if (op.type === 'live_3d_script' && op.code) injectAndSaveScript(op.name || 'AI_Construct', op.code);
        else if (op.type === 'mood' && op.id) { scarletStudio?.setMood?.(op.id); pushLog('MOOD', 'Atmosphere -> ' + op.id, '#34d399'); }
        else if (op.type === 'orb') { scarletStudio?.dropGlowOrb?.(op.color || 'rose'); pushLog('LIGHT', 'Spawned light orb', '#34d399'); }
        else if (op.type === 'xray') toggleXray(!!op.on);
        else if (op.type === 'bunker') { scarletTerrain?.digBunker?.(sk, { name: op.name || 'Bunker', style: op.style || 'concrete', x: pose.pos.x, z: pose.pos.z, width: op.width || 14, length: (op.width || 14) + 2 }); pushLog('TERRAIN', 'Excavated bunker', '#34d399'); }
        else if (op.type === 'terrain') { scarletTerrain?.sculptTerrain?.(sk, { op: op.op || 'raise', wx: pose.pos.x, wz: pose.pos.z - 3, surface: op.surface || 'dirt' }); pushLog('TERRAIN', 'Terrain ' + (op.op || 'sculpt'), '#34d399'); }
      }
      if (parsed.reply) { pushLog('SCARLET', parsed.reply, '#fda4af'); speakBrief(parsed.reply); }
    } catch {
      pushLog('SCARLET', aiRes.t.slice(0, 260), '#fda4af');
      speakBrief(aiRes.t.slice(0, 160));
    }
  }

  // === LIVE STREAMING VOICE CAPTURE + STANDBY WAKE-WORD LISTENER ===
  function setTranscriptUI(text, isFinal = false) {
    liveTranscript = text;
    const el = $('gtLiveCap');
    if (el) {
      el.textContent = text ? ('> ' + text) : (listening ? '> LISTENING... SPEAK DIRECTIVE' : '> IDLE // TAP MIC OR ARM WAKE');
      el.className = isFinal ? 'font-mono text-xs text-emerald-300 font-bold truncate' : 'font-mono text-xs text-cyan-300 truncate';
    }
    drawHoloTerminal();
  }

  function toggleVoiceCapture() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return pushLog('MIC', 'Web Speech API unavailable in this browser — type directive below.', '#fbbf24');
    if (listening && activeRecognition) { try { activeRecognition.stop(); } catch {} listening = false; updateMicBtn(); return; }
    if (!hudOpen && !renderer.xr.isPresenting) openHud(true);
    if (renderer.xr.isPresenting && !holoOpen) toggleHolo(true);
    const rec = new SR();
    rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = false;
    activeRecognition = rec; listening = true; updateMicBtn();
    setTranscriptUI('', false);
    onSound?.(780, 0.06, 'sine');
    rec.onresult = (e) => {
      let interim = '', finalTxt = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalTxt += t;
        else interim += t;
      }
      if (interim) setTranscriptUI(interim, false);
      if (finalTxt) {
        setTranscriptUI(finalTxt.trim(), true);
        executeDirective(finalTxt.trim());
      }
    };
    rec.onend = () => { listening = false; activeRecognition = null; updateMicBtn(); drawHoloTerminal(); };
    rec.onerror = (ev) => { listening = false; pushLog('MIC', 'Voice capture error: ' + ev.error, '#f87171'); updateMicBtn(); };
    rec.start();
  }

  function toggleWakeWord() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return pushLog('WAKE', 'Speech recognition not available in this browser.', '#fbbf24');
    wakeArmed = !wakeArmed;
    if (!wakeArmed) {
      try { wakeRecognition?.stop(); } catch {} wakeRecognition = null;
      pushLog('WAKE', 'Standby wake-word listener DISARMED.', '#94a3b8');
      updateMicBtn(); return;
    }
    const startLoop = () => {
      if (!wakeArmed) return;
      const rec = new SR(); rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = true;
      wakeRecognition = rec;
      rec.onresult = (e) => {
        const res = e.results[e.results.length - 1];
        const tr = (res?.[0]?.transcript || '').trim();
        const low = tr.toLowerCase();
        const hit = low.match(/\b(scarlet|scarlett|override|god terminal)\b(.*)$/i);
        if (hit) {
          if (!hudOpen && !renderer.xr.isPresenting) openHud(true);
          if (renderer.xr.isPresenting && !holoOpen) toggleHolo(true);
          const tail = (hit[2] || '').replace(/^[,:\s]+/, '').trim();
          setTranscriptUI(tr, res.isFinal);
          if (res.isFinal && tail.length > 2) executeDirective(tail);
        }
      };
      rec.onend = () => { if (wakeArmed) setTimeout(startLoop, 500); };
      rec.onerror = () => { if (wakeArmed) setTimeout(startLoop, 1500); };
      try { rec.start(); } catch {}
    };
    startLoop();
    pushLog('WAKE', 'ARMED — Say SCARLET + any command to summon God Terminal hands-free.', '#34d399');
    updateMicBtn();
  }

  function updateMicBtn() {
    const mb = $('gtMicBtn');
    if (mb) {
      mb.textContent = listening ? '⏹ STOP MIC' : '🎙️ VOICE';
      mb.className = listening ? 'px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-[11px] animate-pulse' : 'px-3 py-1.5 rounded-lg bg-rose-600 text-white font-black text-[11px]';
    }
    const wb = $('gtWakeBtn');
    if (wb) {
      wb.textContent = wakeArmed ? '🟢 WAKE: ON' : '⚪ WAKE: OFF';
      wb.className = wakeArmed ? 'px-2.5 py-1.5 rounded-lg bg-emerald-950 border border-emerald-400 text-emerald-300 font-black text-[10px]' : 'px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-[10px]';
    }
  }

  function renderHudLog() {
    const box = $('gtLogStream'); if (!box) return;
    box.innerHTML = logs.slice(-28).map(l => `<div class='font-mono text-[10px] leading-snug' style='color:${l.col}'><span class='opacity-45'>[${l.time}]</span> <span class='font-black'>[${l.tag}]</span> ${String(l.msg).replace(/</g, '&lt;')}</div>`).join('');
    box.scrollTop = box.scrollHeight;
  }

  function renderScriptChips() {
    const bar = $('gtScriptsBar'); if (!bar) return;
    if (!runningScripts.length) { bar.innerHTML = `<span class='text-[10px] font-mono text-slate-500'>NO LIVE 3D SCRIPTS RUNNING</span>`; return; }
    bar.innerHTML = '';
    runningScripts.forEach(s => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'px-2 py-0.5 rounded bg-rose-950/90 border border-rose-500/60 text-rose-200 font-mono text-[10px] shrink-0';
      b.textContent = `⚡ ${s.name} [X]`;
      b.onclick = () => killScript(s.id);
      bar.appendChild(b);
    });
  }

  // Waveform animation on 2D HUD canvas
  let wavePhase = 0;
  function update(now, dt) {
    const scaledDt = dt * timeScale;
    runningScripts.forEach(s => {
      if (s.update) { try { s.update(now, scaledDt); } catch {} }
    });
    if (hudOpen) {
      const wc = $('gtWaveCanvas');
      if (wc) {
        const g = wc.getContext('2d'), w = wc.width, h = wc.height;
        g.clearRect(0, 0, w, h);
        wavePhase += dt * (listening ? 14 : 3.5);
        const amp = listening ? (h * 0.38) : (wakeArmed ? h * 0.16 : h * 0.08);
        g.strokeStyle = listening ? '#34d399' : '#f43f5e';
        g.lineWidth = 2; g.beginPath();
        for (let x = 0; x < w; x += 4) {
          const y = h / 2 + Math.sin(x * 0.05 + wavePhase) * amp * Math.sin((x / w) * Math.PI);
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
  }

  // Wire HUD DOM Controls & Secret Keyboard Shortcut (` or Ctrl+K)
  $('gtOpenLaunchBtn')?.addEventListener('click', () => openHud(true));
  $('gtFloatBtn')?.addEventListener('click', toggleHud);
  $('gtCloseBtn')?.addEventListener('click', () => openHud(false));
  $('gtMicBtn')?.addEventListener('click', toggleVoiceCapture);
  $('gtPasteBtn')?.addEventListener('click', async () => {
    try {
      const clip = (await navigator.clipboard.readText() || '').trim();
      if (!clip) return pushLog('CLIP', 'Clipboard is empty — copy a Google Note first.', '#fbbf24');
      const inp = $('gtCmdIn');
      if (inp) { inp.value = (inp.value ? inp.value + ' ' : '') + clip.replace(/\r?\n+/g, ' | '); inp.focus(); }
      pushLog('CLIP', 'Pasted ' + clip.length + ' chars from clipboard — tap EXEC.', '#34d399');
    } catch { pushLog('CLIP', 'Clipboard blocked — long-press input box and tap Paste.', '#fbbf24'); }
  });
  $('gtWakeBtn')?.addEventListener('click', toggleWakeWord);
  $('gtHoloBtn')?.addEventListener('click', () => toggleHolo());
  $('gtXrayBtn')?.addEventListener('click', () => toggleXray());
  $('gtScanBtn')?.addEventListener('click', runSceneScan);
  $('gtFleetBtn')?.addEventListener('click', runFleetQuery);
  $('gtPurgeBtn')?.addEventListener('click', purgeAllScripts);
  $('gtSendBtn')?.addEventListener('click', () => { const v = $('gtCmdIn')?.value; if ($('gtCmdIn')) $('gtCmdIn').value = ''; executeDirective(v); });
  $('gtCmdIn')?.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = $('gtCmdIn').value; $('gtCmdIn').value = ''; executeDirective(v); } });
  document.querySelectorAll('[data-gt-cmd]').forEach(b => b.addEventListener('click', () => executeDirective(b.dataset.gtCmd)));
  window.addEventListener('keydown', e => {
    if ((e.key === '`' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault(); toggleHud();
    }
  });

  pushLog('BOOT', 'SCARLET // GOD-TERMINAL v8.0 ONLINE — TYPE help OR TAP VOICE.', '#f43f5e');
  if (scene) scene.add(holoGroup);

  return { holoGroup, openHud, toggleHud, toggleHolo, toggleVoiceCapture, mountForSpace, executeDirective, update };
}