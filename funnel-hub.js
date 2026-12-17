import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { PREFAB_CATS, PREFAB_LIST } from './prefab-catalog.js?v=75';
import { EXTRA_WORLD_PRESETS } from './extra-worlds.js?v=75';

const FREE_SOURCES = [
  { name: 'Sketchfab Free .GLB Worlds', sub: 'Downloadable rooms, castles, sci-fi & cities', url: 'https://sketchfab.com/3d-models?features=downloadable&sort_by=-likeCount', tag: 'WORLDS' },
  { name: 'Sketchfab Free TARDIS Interiors', sub: 'Show-accurate 10th, 11th, 12th & 13th Doctor rooms', url: 'https://sketchfab.com/search?features=downloadable&q=tardis+interior&type=models', tag: 'DOCTOR WHO' },
  { name: 'Poly Haven (100% Free CC0)', sub: 'Photorealistic furniture, lamps, tools & decor (.glb)', url: 'https://polyhaven.com/models', tag: 'OBJECTS' },
  { name: 'Quaternius Free 3D Packs', sub: 'Quest-friendly low-poly cyberpunk, medieval & nature', url: 'https://quaternius.com/index.html', tag: 'PACKS' },
  { name: 'Kenney 3D Asset Kits (CC0)', sub: 'Modular rooms, vehicles, furniture & props (.glb)', url: 'https://kenney.nl/assets/category:3D', tag: 'PACKS' },
  { name: 'OpenSource 3D Assets', sub: '990+ lightweight WebXR-ready .glb models', url: 'https://www.opensource3dassets.com/', tag: 'VR READY' },
  { name: 'Tripo3D (Text/Photo -> .GLB)', sub: 'Generate any custom object on your phone in 30s', url: 'https://studio.tripo3d.ai/', tag: 'AI 3D' },
  { name: 'Hunyuan 3D (Free Daily .GLB)', sub: 'Turn any concept or photo into a 3D model', url: 'https://3d.hunyuan.tencent.com/', tag: 'AI 3D' }
];

let optLoader = null;
function getOptLoader() {
  if (!optLoader) {
    optLoader = new GLTFLoader();
    const d = new DRACOLoader();
    d.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    optLoader.setDRACOLoader(d);
  }
  return optLoader;
}

function downscaleTex(tex, maxDim) {
  if (!tex?.image) return tex;
  const w = tex.image.width || 0, h = tex.image.height || 0;
  if (w <= maxDim && h <= maxDim) return tex;
  const sc = maxDim / Math.max(w, h), nw = Math.max(16, Math.round(w * sc)), nh = Math.max(16, Math.round(h * sc));
  const cv = document.createElement('canvas'); cv.width = nw; cv.height = nh;
  cv.getContext('2d').drawImage(tex.image, 0, 0, nw, nh);
  const nt = new THREE.CanvasTexture(cv);
  nt.colorSpace = tex.colorSpace; nt.wrapS = tex.wrapS; nt.wrapT = tex.wrapT; nt.flipY = tex.flipY; nt.needsUpdate = true;
  return nt;
}

async function maybeOptimizeGlb(buf, maxDim = 1024) {
  try {
    const gltf = await new Promise((res, rej) => getOptLoader().parse(buf, '', res, rej));
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) return buf;
    let resized = false;
    const cache = new Map();
    root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(k => {
          const t = m[k];
          if (t?.image && ((t.image.width || 0) > maxDim || (t.image.height || 0) > maxDim)) {
            resized = true;
            if (!cache.has(t)) cache.set(t, downscaleTex(t, maxDim));
            m[k] = cache.get(t);
          }
        });
      });
    });
    if (!resized) return buf;
    const exp = new GLTFExporter();
    return await new Promise((res, rej) => exp.parse(root, out => res(out instanceof ArrayBuffer ? out : buf), rej, { binary: true }));
  } catch {
    return buf;
  }
}

export function createFunnelHub({ graph, cloudVault, saveAssetBuffer, heavyWorld = null, onAction, onAutoPush, onEnterPhone2D, onStatus }) {
  const modal = document.getElementById('funnelModal');
  const stEl = document.getElementById('fnStatusLine');
  let activeTab = 'intake';
  let buildCat = 'all';

  const setFnStatus = (m) => { if (stEl) stEl.textContent = m; onStatus?.(m); };

  function renderTabs() {
    const tabs = [['intake', '📥 Funnel .GLB'], ['worlds', '🌍 Worlds'], ['builds', '🪑 Build Menu'], ['sources', '🌐 Free Sources']];
    const bar = document.getElementById('fnTabsBar'); if (!bar) return;
    bar.innerHTML = '';
    tabs.forEach(([id, lbl]) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = activeTab === id
        ? 'px-2.5 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-[11px] shrink-0'
        : 'px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-bold text-[11px] shrink-0';
      b.textContent = lbl; b.onclick = () => switchTab(id); bar.appendChild(b);
    });
  }

  function renderWorldsPane() {
    const el = document.getElementById('fnPresetWorldsList'); if (!el) return;
    el.innerHTML = '';
    const curSpaces = graph.getSpaces();
    const syncBtn = document.createElement('button'); syncBtn.type = 'button';
    syncBtn.className = 'w-full py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/55 text-cyan-200 font-black text-[11px]';
    syncBtn.textContent = '☁️ Sync Worlds & Drive Session From Cloud';
    syncBtn.onclick = async () => {
      setFnStatus('Syncing worlds & Drive token from Cloud Vault...');
      const n = await heavyWorld?.syncRemoteHeavyWorlds?.(false);
      renderWorldsPane();
      setFnStatus(n ? (`✅ Synced ${n} world update(s) from Cloud!`) : '✅ Worlds list is up to date with Cloud Vault.');
    };
    el.appendChild(syncBtn);
    const imported = curSpaces.filter(s => s.type === 'glb_world' || s.isHeavy);
    if (imported.length) {
      const hdr = document.createElement('div'); hdr.className = 'text-[10px] font-black uppercase tracking-wider text-fuchsia-300 pt-1'; hdr.textContent = 'My Funneled & Heavy Sketchfab Worlds (' + imported.length + ')';
      el.appendChild(hdr);
      imported.forEach(sp => {
        const card = document.createElement('div');
        card.className = 'p-2.5 rounded-xl bg-fuchsia-950/35 border border-fuchsia-400/50 space-y-2';
        const statusBadge = sp.driveFileId ? '☁️ In 5TB Drive' : '⚠️ Phone-Only (Not in Drive)';
        card.innerHTML = `<div class='min-w-0'><div class='font-black text-white text-xs truncate'>🌍 ${sp.name}</div><div class='text-[10px] font-mono text-fuchsia-200'>${sp.isHeavy ? ('HEAVY • ' + (sp.sizeMb || '?') + ' MB') : 'Imported .GLB'} • <span class='${sp.driveFileId ? 'text-emerald-300' : 'text-amber-300'}'>${statusBadge}</span></div></div>`;
        const row = document.createElement('div'); row.className = 'flex gap-1.5';
        if (!sp.driveFileId && heavyWorld?.pushLocalWorldToDrive) {
          const pushB = document.createElement('button'); pushB.type = 'button'; pushB.className = 'flex-1 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-black text-[10px]'; pushB.textContent = '☁️ Push to Drive';
          pushB.onclick = async () => {
            try { await heavyWorld.pushLocalWorldToDrive(sp, m => setFnStatus(m)); setFnStatus(`✅ ${sp.name} uploaded to 5TB Drive & synced to Quest 3!`); renderWorldsPane(); }
            catch (e) { setFnStatus('❌ ' + e.message); }
          };
          row.appendChild(pushB);
        } else if (sp.driveFileId && heavyWorld?.precacheWorldOnDevice) {
          const cacheB = document.createElement('button'); cacheB.type = 'button'; cacheB.className = 'flex-1 py-1.5 rounded-lg bg-cyan-500/25 border border-cyan-400/60 text-cyan-100 font-black text-[10px]'; cacheB.textContent = '⬇️ Cache for VR';
          heavyWorld.hasLocalCache?.(sp).then(has => { if (has) { cacheB.textContent = '✅ Cached Locally'; cacheB.className = 'flex-1 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-black text-[10px]'; } });
          cacheB.onclick = async () => {
            try { await heavyWorld.precacheWorldOnDevice(sp, m => setFnStatus(m)); renderWorldsPane(); }
            catch (e) { setFnStatus('❌ ' + e.message); }
          };
          row.appendChild(cacheB);
        }
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'px-3 py-1.5 rounded-lg bg-fuchsia-400 text-slate-950 font-black text-[11px] shrink-0'; btn.textContent = 'Warp Now';
        btn.onclick = () => { closeModal(); onEnterPhone2D?.(); onAction('warp_direct', sp.id); };
        row.appendChild(btn); card.appendChild(row); el.appendChild(card);
      });
    }
    EXTRA_WORLD_PRESETS.forEach(w => {
      const exists = curSpaces.some(s => s.id === w.id);
      const card = document.createElement('div');
      card.className = 'p-2.5 rounded-xl bg-black/65 border border-slate-700 flex items-center justify-between gap-2';
      card.innerHTML = `<div class='min-w-0 flex-1'><div class='font-black text-white text-xs'>${w.name}</div><div class='text-[10px] text-slate-300'>${w.desc}</div></div>`;
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = exists ? 'px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px] shrink-0' : 'px-2.5 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-[11px] shrink-0';
      btn.textContent = exists ? 'Warp Now' : '+ Add & Warp';
      btn.onclick = () => {
        closeModal(); onEnterPhone2D?.();
        onAction('add_preset_world', w);
      };
      card.appendChild(btn); el.appendChild(card);
    });
  }

  function renderBuildsPane() {
    const catsEl = document.getElementById('fnBuildCats');
    const gridEl = document.getElementById('fnBuildGrid');
    if (!catsEl || !gridEl) return;
    catsEl.innerHTML = '';
    [...PREFAB_CATS, { id: 'custom', label: 'MY .GLBS (' + graph.getCustomProps().length + ')', col: '#f472b6' }].forEach(c => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = buildCat === c.id
        ? 'px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-[10px] shrink-0'
        : 'px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-[10px] shrink-0';
      b.textContent = c.label; b.onclick = () => { buildCat = c.id; renderBuildsPane(); };
      catsEl.appendChild(b);
    });
    gridEl.innerHTML = '';
    if (buildCat === 'custom') {
      const props = graph.getCustomProps();
      if (!props.length) {
        gridEl.innerHTML = `<div class='col-span-2 p-4 text-center text-slate-400 bg-black/40 rounded-xl border border-slate-800 text-xs'>No funneled .GLB objects yet.<br>Switch to <b>📥 Funnel .GLB</b> to drop models from your phone!</div>`;
        return;
      }
      props.forEach(cp => {
        const card = document.createElement('div'); card.className = 'p-2.5 rounded-xl bg-black/65 border border-fuchsia-500/40 space-y-1.5';
        card.innerHTML = `<div class='font-black text-white text-xs truncate'>${cp.name}</div><div class='text-[10px] font-mono text-fuchsia-300'>${cp.url ? 'URL .GLB' : (cp.driveFileId ? '☁️ 5TB Drive' : '📱 Local')}</div>`;
        const row = document.createElement('div'); row.className = 'flex gap-1.5';
        const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'flex-1 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-[10px]'; sp.textContent = '+ Drop in Room';
        sp.onclick = () => { closeModal(); onEnterPhone2D?.(); onAction('spawn_custom_prop', cp.id); };
        const dl = document.createElement('button'); dl.type = 'button'; dl.className = 'px-2 py-1.5 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 font-bold text-[10px]'; dl.textContent = 'X';
        dl.onclick = () => { graph.removeCustomProp(cp.id); onAutoPush?.(); renderBuildsPane(); };
        row.append(sp, dl); card.appendChild(row); gridEl.appendChild(card);
      });
      return;
    }
    const list = buildCat === 'all' ? PREFAB_LIST : PREFAB_LIST.filter(p => p.cat === buildCat);
    list.forEach(p => {
      const card = document.createElement('div'); card.className = 'p-2.5 rounded-xl bg-black/65 border border-slate-700 flex flex-col justify-between gap-2';
      card.innerHTML = `<div><div class='font-black text-white text-xs'>${p.name}</div><div class='text-[9px] font-mono text-cyan-300'>${p.sub}</div></div>`;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'w-full py-1.5 rounded-lg bg-emerald-500/25 border border-emerald-400/55 text-emerald-200 font-black text-[10px]'; b.textContent = '+ Drop Here';
      b.onclick = () => { closeModal(); onEnterPhone2D?.(); onAction('spawn_prefab', p.id); };
      card.appendChild(b); gridEl.appendChild(card);
    });
  }

  function renderSourcesPane() {
    const el = document.getElementById('fnSourcesList'); if (!el) return;
    el.innerHTML = '';
    FREE_SOURCES.forEach(s => {
      const a = document.createElement('a'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
      a.className = 'block p-2.5 rounded-xl bg-black/65 border border-slate-700 hover:border-cyan-400 flex items-center justify-between gap-2 no-underline';
      a.innerHTML = `<div class='min-w-0 flex-1'><div class='font-black text-white text-xs'>${s.name}</div><div class='text-[10px] text-slate-300'>${s.sub}</div></div><span class='px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-black text-[9px] shrink-0'>${s.tag} ↗</span>`;
      el.appendChild(a);
    });
  }

  function switchTab(t) {
    activeTab = t; renderTabs();
    ['intake', 'worlds', 'builds', 'sources'].forEach(k => {
      document.getElementById('fnPane_' + k)?.classList.toggle('hidden', k !== t);
    });
    if (t === 'worlds') renderWorldsPane();
    if (t === 'builds') renderBuildsPane();
    if (t === 'sources') renderSourcesPane();
  }

  function mountHeavyDrivePicker() {
    const pane = document.getElementById('fnPane_intake');
    if (!pane || document.getElementById('fnHeavyDriveBox')) return;
    const box = document.createElement('div');
    box.id = 'fnHeavyDriveBox';
    box.className = 'p-2.5 rounded-xl bg-fuchsia-950/30 border border-fuchsia-400/45 space-y-2 mt-2';
    box.innerHTML = `<div class='font-black text-fuchsia-300 uppercase text-[11px]'>🌍 100MB–500MB+ Sketchfab Worlds (5TB Drive Stream)</div><div class='text-[10px] text-slate-300'>Upload any 100MB+ .GLB straight from your phone (8MB chunks, zero RAM crash) or scan all .GLB files anywhere in your 5TB Google Drive:</div><label class='block w-full py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-purple-500 text-white text-center font-black text-[11px] cursor-pointer'>📤 Upload 100MB+ World (.GLB) From Phone<input id='fnHeavyWorldIn' type='file' accept='.glb,.gltf' class='hidden'></label><div class='grid grid-cols-2 gap-1.5'><button id='fnScanDriveWorldsBtn' type='button' class='py-2 rounded-xl bg-fuchsia-500/30 border border-fuchsia-400/60 text-fuchsia-100 font-black text-[11px]'>☁️ Scan 5TB Drive</button><button id='fnReconDriveBtn' type='button' class='py-2 rounded-xl bg-amber-500/20 border border-amber-400/55 text-amber-200 font-black text-[11px]'>🔄 Reconnect Drive</button></div><div id='fnDriveWorldsList' class='space-y-1.5 max-h-44 overflow-y-auto'></div>`;
    pane.appendChild(box);
    document.getElementById('fnHeavyWorldIn')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f || !heavyWorld) return;
      try {
        const sp = await heavyWorld.funnelHeavyWorldFile(f, m => setFnStatus(m));
        setFnStatus(`✅ Added Heavy World: ${sp.name} (${sp.sizeMb} MB) — tap 🌍 Worlds to warp!`);
        renderWorldsPane();
      } catch (err) { setFnStatus('❌ ' + err.message); }
    });
    document.getElementById('fnReconDriveBtn')?.addEventListener('click', async () => {
      if (!heavyWorld) return;
      setFnStatus('Opening Google Drive permission prompt...');
      try {
        await heavyWorld.reconnectDriveWithScopes();
        setFnStatus('✅ 5TB Drive Connected & Relayed to Quest 3! Tap Scan or Upload.');
      } catch (err) { setFnStatus('❌ ' + err.message); }
    });
    document.getElementById('fnScanDriveWorldsBtn')?.addEventListener('click', async () => {
      const listEl = document.getElementById('fnDriveWorldsList');
      if (!heavyWorld) return setFnStatus('Heavy World loader unavailable.');
      setFnStatus('Scanning all .GLB files in your 5TB Google Drive...');
      try {
        const files = await heavyWorld.listDriveVaultGlbs();
        if (!files.length) { listEl.innerHTML = `<div class='text-[10px] text-slate-400 p-1'>No .glb files found in TARDIS-OS-Vault yet.</div>`; return; }
        listEl.innerHTML = '';
        files.forEach(f => {
          const row = document.createElement('div');
          row.className = 'p-2 rounded-lg bg-black/65 border border-slate-700 flex items-center justify-between gap-2';
          row.innerHTML = `<div class='min-w-0 flex-1'><div class='font-bold text-white text-[11px] truncate'>${f.name}</div><div class='text-[9px] font-mono text-fuchsia-300'>${f.sizeMb} MB • 5TB Drive</div></div>`;
          const b = document.createElement('button'); b.type = 'button'; b.className = 'px-2.5 py-1 rounded-lg bg-emerald-400 text-slate-950 font-black text-[10px] shrink-0'; b.textContent = '+ Add World';
          b.onclick = async () => {
            const sp = await heavyWorld.linkDriveWorld(f);
            setFnStatus(`✅ Linked ${sp.name} (${f.sizeMb} MB)! Tap 🌍 Worlds to warp.`);
            renderWorldsPane();
          };
          row.appendChild(b); listEl.appendChild(row);
        });
        setFnStatus(`Found ${files.length} .GLB file(s) in 5TB Drive Vault.`);
      } catch (e) { setFnStatus('❌ ' + e.message); }
    });
  }
  mountHeavyDrivePicker();

  async function handleBulkFiles(files) {
    const arr = [...(files || [])]; if (!arr.length) return;
    const mode = document.getElementById('fnDestType')?.value || 'prop';
    const doOpt = !!document.getElementById('fnOptCheck')?.checked;
    let done = 0;
    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      const mb = +(f.size / 1048576).toFixed(1);
      // Any Playable World >= 15 MB (including 100MB-500MB+ Sketchfab worlds) uses Heavy Streaming
      if (mode === 'world' && heavyWorld && f.size >= 15 * 1024 * 1024) {
        try {
          setFnStatus(`[${i + 1}/${arr.length}] Heavy World Mode (${mb} MB): ${f.name}...`);
          await heavyWorld.funnelHeavyWorldFile(f, m => setFnStatus(`[${i + 1}/${arr.length}] ${m}`));
          done++; continue;
        } catch (e) {
          setFnStatus(`❌ ${f.name}: ${e.message}`); continue;
        }
      }
      setFnStatus(`[${i + 1}/${arr.length}] Reading ${f.name} (${mb} MB)...`);
      let buf = await f.arrayBuffer();
      if (doOpt && f.size < 35 * 1024 * 1024) {
        setFnStatus(`[${i + 1}/${arr.length}] Optimizing ${f.name} for Quest 3 (<=1024px)...`);
        buf = await maybeOptimizeGlb(buf, 1024);
      }
      const key = 'fn_' + Date.now().toString(36) + '_' + i;
      await saveAssetBuffer(key, buf);
      let fid = '';
      if (cloudVault?.hasDriveToken?.()) {
        setFnStatus(`[${i + 1}/${arr.length}] Uploading ${f.name} to 5TB Drive...`);
        try { fid = await cloudVault.uploadGlbToDrive(mode + '_' + f.name, buf); } catch {}
      }
      if (mode === 'world') {
        graph.addImportedWorld(f.name, key, fid);
      } else {
        graph.addCustomProp({ name: f.name, dbKey: key, driveFileId: fid, scale: 1.2 });
      }
      done++;
    }
    await onAutoPush?.();
    setFnStatus(`✅ Funneled ${done} ${mode === 'world' ? 'World(s)' : 'Build Object(s)'} -> Ready in TARDIS & One Ring Travel!`);
    renderBuildsPane(); renderWorldsPane();
  }

  document.getElementById('fnBulkIn')?.addEventListener('change', e => { handleBulkFiles(e.target.files); e.target.value = ''; });
  document.getElementById('fnAddUrlBtn')?.addEventListener('click', async () => {
    const name = document.getElementById('fnUrlName')?.value.trim();
    const url = document.getElementById('fnUrlLink')?.value.trim();
    const mode = document.getElementById('fnDestType')?.value || 'prop';
    if (!url || !url.startsWith('http')) return setFnStatus('Paste a direct https://...glb URL first.');
    const clean = name || url.split('/').pop()?.replace(/\.glb.*$/i, '') || 'Remote 3D Asset';
    if (mode === 'world') graph.addUrlWorld(clean, url);
    else graph.addCustomProp({ name: clean, url, scale: 1.2 });
    document.getElementById('fnUrlName').value = ''; document.getElementById('fnUrlLink').value = '';
    await onAutoPush?.();
    setFnStatus(`✅ Added Remote ${mode === 'world' ? 'World' : 'Object'}: ${clean}!`);
    renderBuildsPane();
  });

  function openModal(tab = 'intake') {
    document.getElementById('studioDrawer')?.classList.add('hidden');
    modal?.classList.remove('hidden');
    switchTab(tab);
  }
  function closeModal() { modal?.classList.add('hidden'); }

  document.getElementById('fnOpenBtnLaunch')?.addEventListener('click', () => openModal('intake'));
  document.getElementById('fnOpenBtnStudio')?.addEventListener('click', () => openModal('intake'));
  document.getElementById('phoneFunnelBtn')?.addEventListener('click', () => openModal('builds'));
  document.getElementById('fnCloseBtn')?.addEventListener('click', closeModal);

  return { openModal, closeModal };
}