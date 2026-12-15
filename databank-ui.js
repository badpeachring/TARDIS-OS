import { DOMAINS, createDatabank, parseQuickInput } from './databank-core.js?v=74';
import { createGlbInspector } from './glb-inspector.js?v=73';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function createDatabankUI({ cloudVault, readAssetBuffer, saveAssetBuffer, onSpawnHoloBuffer, onEnterWorldBuffer, onStatus }) {
  const db = createDatabank();
  let activeTab = 'tools'; // domain id | 'all' | 'inspector'
  let searchTxt = '';
  let activeSourceFilter = '';
  let pendingGlbTargetId = null;
  let inspector = null;

  const modal = document.getElementById('databankModal');
  const statusEl = document.getElementById('dbStatusLine');
  const valStrip = document.getElementById('dbValuationStrip');
  const tabsBar = document.getElementById('dbTabsBar');
  const listPane = document.getElementById('dbListPane');
  const inspPane = document.getElementById('dbInspectorPane');
  const itemListEl = document.getElementById('dbItemsList');
  const sourceStripEl = document.getElementById('dbSalvageSources');
  const quickIn = document.getElementById('dbQuickInput');
  const searchIn = document.getElementById('dbSearchInput');

  function setDbStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
    onStatus?.(msg);
  }

  function ensureInspector() {
    if (inspector) return inspector;
    const cv = document.getElementById('glbInspectorCanvas');
    if (!cv) return null;
    inspector = createGlbInspector({
      canvasEl: cv,
      onStatus: setDbStatus,
      onReport: renderInspectorReport
    });
    return inspector;
  }

  function renderInspectorReport(rep) {
    const box = document.getElementById('inspMetricsBox');
    const partsEl = document.getElementById('inspPartsList');
    if (box) {
      const gCol = rep.grade === 'OPTIMAL' ? 'text-emerald-300' : (rep.grade === 'CAUTION' ? 'text-amber-300' : 'text-rose-400');
      box.innerHTML = `
        <div class='grid grid-cols-3 gap-1.5 text-[11px] font-mono'>
          <div class='p-2 rounded-lg bg-slate-900 border border-slate-700'><div class='text-slate-400 text-[9px]'>QUEST GRADE</div><div class='font-black ${gCol}'>${esc(rep.grade)}</div></div>
          <div class='p-2 rounded-lg bg-slate-900 border border-slate-700'><div class='text-slate-400 text-[9px]'>TRIANGLES</div><div class='font-black text-white'>${rep.triangles.toLocaleString()}</div></div>
          <div class='p-2 rounded-lg bg-slate-900 border border-slate-700'><div class='text-slate-400 text-[9px]'>EST. VRAM</div><div class='font-black text-cyan-300'>${rep.vramMb} MB</div></div>
          <div class='p-2 rounded-lg bg-slate-900 border border-slate-700'><div class='text-slate-400 text-[9px]'>FILE SIZE</div><div class='font-black text-amber-200'>${rep.fileKb} KB</div></div>
          <div class='p-2 rounded-lg bg-slate-900 border border-slate-700'><div class='text-slate-400 text-[9px]'>MAX TEX</div><div class='font-black text-white'>${rep.maxTexDim || 'None'}px (${rep.texCount})</div></div>
          <div class='p-2 rounded-lg bg-slate-900 border border-slate-700'><div class='text-slate-400 text-[9px]'>SIZE (mm)</div><div class='font-black text-emerald-300'>${rep.dimsMm[0]}x${rep.dimsMm[1]}x${rep.dimsMm[2]}</div></div>
        </div>`;
    }
    if (partsEl) {
      partsEl.innerHTML = '';
      rep.subParts.slice(0, 24).forEach(sp => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-[11px] font-mono text-left';
        row.innerHTML = `<span class='truncate text-slate-100'>${sp.mesh.visible ? '👁' : '🚫'} ${esc(sp.name)}</span><span class='text-cyan-300 shrink-0 ml-2'>${sp.tris.toLocaleString()} tris</span>`;
        row.onclick = () => { sp.mesh.visible = !sp.mesh.visible; renderInspectorReport(rep); };
        partsEl.appendChild(row);
      });
    }
  }

  function renderValuation() {
    if (!valStrip) return;
    const v = db.getValuationSummary();
    const fmt = n => '$' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    valStrip.innerHTML = `
      <div class='p-2 rounded-xl bg-amber-500/15 border border-amber-400/45'><div class='text-[9px] text-amber-300 font-black'>TOTAL VALUE</div><div class='text-sm font-black text-white'>${fmt(v.grandTotal)}</div><div class='text-[9px] text-slate-400'>${v.totalItems} items • ${v.totalUnits} qty</div></div>
      <div class='p-2 rounded-xl bg-orange-500/15 border border-orange-400/40'><div class='text-[9px] text-orange-300 font-black'>TOOLS (BIZ)</div><div class='text-sm font-black text-white'>${fmt(v.byDomain.tools.value)}</div><div class='text-[9px] text-slate-400'>${v.byDomain.tools.count} assets</div></div>
      <div class='p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/40'><div class='text-[9px] text-cyan-300 font-black'>SALVAGED</div><div class='text-sm font-black text-white'>${fmt(v.byDomain.salvage.value)}</div><div class='text-[9px] text-slate-400'>${v.byDomain.salvage.count} parts</div></div>
      <div class='p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/40'><div class='text-[9px] text-emerald-300 font-black'>PANTRY</div><div class='text-sm font-black text-white'>${fmt(v.byDomain.pantry.value)}</div><div class='text-[9px] text-slate-400'>${v.byDomain.pantry.count} items</div></div>`;
  }

  function renderTabs() {
    if (!tabsBar) return;
    tabsBar.innerHTML = '';
    const tabs = [{ id: 'all', short: 'All' }, ...DOMAINS, { id: 'inspector', short: '3D Inspector' }];
    tabs.forEach(t => {
      const b = document.createElement('button'); b.type = 'button';
      const active = activeTab === t.id;
      b.className = active
        ? 'px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px] shrink-0'
        : 'px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-bold text-[11px] shrink-0';
      b.textContent = t.short;
      b.onclick = () => switchTab(t.id);
      tabsBar.appendChild(b);
    });
  }

  function renderSalvageSources() {
    if (!sourceStripEl) return;
    if (activeTab !== 'salvage' && activeTab !== 'all') { sourceStripEl.classList.add('hidden'); return; }
    const srcs = db.getSalvageBySource();
    if (!srcs.length) { sourceStripEl.classList.add('hidden'); return; }
    sourceStripEl.classList.remove('hidden');
    sourceStripEl.innerHTML = '<div class="text-[10px] font-black text-cyan-300 uppercase mb-1">Salvage Value by Appliance / Source (Tap to Filter):</div>';
    const wrap = document.createElement('div'); wrap.className = 'flex flex-wrap gap-1.5';
    if (activeSourceFilter) {
      const clr = document.createElement('button'); clr.type = 'button';
      clr.className = 'px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black';
      clr.textContent = 'Show All Sources'; clr.onclick = () => { activeSourceFilter = ''; renderList(); };
      wrap.appendChild(clr);
    }
    srcs.forEach(s => {
      const b = document.createElement('button'); b.type = 'button';
      const isSel = activeSourceFilter.toLowerCase() === s.source.toLowerCase();
      b.className = isSel
        ? 'px-2 py-1 rounded-lg bg-cyan-400 text-slate-950 text-[10px] font-black'
        : 'px-2 py-1 rounded-lg bg-cyan-950/70 border border-cyan-500/45 text-cyan-200 text-[10px] font-bold';
      b.textContent = s.source + ' • $' + s.totalValue.toFixed(2) + ' (' + s.parts.length + ')';
      b.onclick = () => { activeSourceFilter = isSel ? '' : s.source; renderList(); };
      wrap.appendChild(b);
    });
    sourceStripEl.appendChild(wrap);
  }

  function renderList() {
    renderValuation(); renderTabs(); renderSalvageSources();
    const isInsp = activeTab === 'inspector';
    listPane?.classList.toggle('hidden', isInsp);
    inspPane?.classList.toggle('hidden', !isInsp);
    if (isInsp) { ensureInspector()?.start(); return; }
    inspector?.stop();
    if (!itemListEl) return;
    itemListEl.innerHTML = '';
    const rows = db.query({ domain: activeTab, search: searchTxt, source: activeSourceFilter });
    if (!rows.length) {
      itemListEl.innerHTML = `<div class='p-4 text-center text-slate-400 bg-black/40 rounded-xl border border-slate-800'>No items in this view yet.<br><span class='text-cyan-300 font-mono text-[10px]'>Try typing: "4x 30A blade fuse 12V from Whirlpool Dryer $3.50 @ Shop > Bin 2"</span></div>`;
      return;
    }
    rows.forEach(it => {
      const total = Number(it.qty || 1) * Number(it.unitValue || 0);
      const specsTxt = Object.entries(it.specs || {}).map(([k, v]) => k + ':' + v).join(' • ');
      const card = document.createElement('div');
      card.className = 'p-2.5 rounded-xl bg-black/65 border border-slate-700/90 space-y-1.5';
      card.innerHTML = `
        <div class='flex items-start justify-between gap-2'>
          <div class='min-w-0 flex-1'>
            <div class='font-bold text-white text-xs truncate'>${esc(it.name)}</div>
            <div class='text-[10px] font-mono text-cyan-300'>${esc(it.domain.toUpperCase())} / ${esc(it.subCategory || 'general')}${it.salvageSource ? ' • From: ' + esc(it.salvageSource) : ''}</div>
            ${it.location ? `<div class='text-[10px] text-amber-200 font-mono'>📍 ${esc(it.location)}</div>` : ''}
            ${specsTxt ? `<div class='text-[10px] text-slate-300 font-mono'>${esc(specsTxt)}</div>` : ''}
          </div>
          <div class='text-right shrink-0'>
            <div class='text-xs font-black text-emerald-300'>$${total.toFixed(2)}</div>
            <div class='text-[10px] font-mono text-slate-400'>${it.qty || 1} × $${Number(it.unitValue || 0).toFixed(2)}${it.valueEstimated ? ' (est)' : ''}</div>
          </div>
        </div>`;
      const bar = document.createElement('div'); bar.className = 'flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80';
      const mkBtn = (lbl, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'px-2 py-1 rounded-lg text-[10px] font-bold ' + cls; b.textContent = lbl; b.onclick = fn; return b; };
      bar.appendChild(mkBtn('-1', 'bg-slate-800 text-slate-200', async () => { if ((it.qty || 1) > 1) { it.qty--; await db.saveItem(it); renderList(); autoSyncCloud(); } }));
      bar.appendChild(mkBtn('+1', 'bg-slate-800 text-slate-200', async () => { it.qty = (it.qty || 1) + 1; await db.saveItem(it); renderList(); autoSyncCloud(); }));
      bar.appendChild(mkBtn('Set $', 'bg-amber-500/20 border border-amber-400/45 text-amber-200', async () => {
        const v = prompt('Unit value in USD for ' + it.name + ':', String(it.unitValue || 0));
        if (v !== null && !isNaN(parseFloat(v))) { it.unitValue = +parseFloat(v).toFixed(2); it.valueEstimated = false; await db.saveItem(it); renderList(); autoSyncCloud(); }
      }));
      bar.appendChild(mkBtn('Loc', 'bg-slate-800 border border-slate-600 text-slate-200', async () => {
        const loc = prompt('Property Location (Zone > Rack > Bin):', it.location || '');
        if (loc !== null) { it.location = loc.trim(); await db.saveItem(it); renderList(); autoSyncCloud(); }
      }));
      if (it.glbDbKey) {
        bar.appendChild(mkBtn('Inspect 3D', 'bg-cyan-500/25 border border-cyan-400/50 text-cyan-200', () => openItemInInspector(it)));
        bar.appendChild(mkBtn('Spawn 3D', 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200', () => spawnItem3D(it)));
      } else {
        bar.appendChild(mkBtn('+ Attach .GLB', 'bg-fuchsia-500/20 border border-fuchsia-400/45 text-fuchsia-200', () => {
          pendingGlbTargetId = it.id;
          document.getElementById('dbAttachGlbIn')?.click();
        }));
      }
      bar.appendChild(mkBtn('X', 'bg-rose-950 border border-rose-500/50 text-rose-300 ml-auto', async () => { await db.deleteItem(it.id); renderList(); autoSyncCloud(); }));
      card.appendChild(bar); itemListEl.appendChild(card);
    });
  }

  async function getItemBuffer(it) {
    let buf = it.glbDbKey ? await readAssetBuffer(it.glbDbKey) : null;
    if (!buf && it.glbDriveId && cloudVault) {
      buf = await cloudVault.downloadGlbFromDrive(it.glbDriveId, it.name);
      if (buf && it.glbDbKey) await saveAssetBuffer(it.glbDbKey, buf);
    }
    return buf;
  }

  async function openItemInInspector(it) {
    const buf = await getItemBuffer(it);
    if (!buf) return setDbStatus('3D file missing locally — sign in to Google Drive first.');
    pendingGlbTargetId = it.id;
    switchTab('inspector');
    await ensureInspector()?.loadBuffer(buf, it.name + '.glb');
  }

  async function spawnItem3D(it) {
    const buf = await getItemBuffer(it);
    if (!buf) return setDbStatus('3D file missing locally — sign in to Google Drive first.');
    closeModal();
    if (it.domain === 'worlds') onEnterWorldBuffer?.(buf, it.name, it.glbDbKey, it.glbDriveId);
    else onSpawnHoloBuffer?.(buf, it.name);
  }

  async function autoSyncCloud() {
    if (cloudVault?.isSignedIn?.()) {
      try { await cloudVault.pushDatabankDomains(db.exportDomainMap()); } catch {}
    }
  }

  function switchTab(tab) { activeTab = tab; activeSourceFilter = ''; renderList(); }
  async function openModal(tab = 'tools') {
    if (!db.isLoaded()) await db.loadAll();
    document.getElementById('studioDrawer')?.classList.add('hidden');
    modal?.classList.remove('hidden');
    switchTab(tab);
  }
  function closeModal() { inspector?.stop(); modal?.classList.add('hidden'); }

  // === WIRE MODAL CONTROLS ===
  document.getElementById('dbOpenBtnLaunch')?.addEventListener('click', () => openModal('tools'));
  document.getElementById('dbOpenBtnStudio')?.addEventListener('click', () => openModal('tools'));
  document.getElementById('dbCloseBtn')?.addEventListener('click', closeModal);
  searchIn?.addEventListener('input', e => { searchTxt = e.target.value; renderList(); });

  async function handleQuickAdd() {
    const raw = quickIn?.value.trim();
    if (!raw) return;
    const lockDom = (activeTab === 'all' || activeTab === 'inspector') ? 'auto' : activeTab;
    const rec = parseQuickInput(raw, lockDom);
    if (!rec) return;
    await db.saveItem(rec);
    quickIn.value = '';
    setDbStatus('Auto-sorted -> ' + rec.domain.toUpperCase() + ': ' + rec.qty + 'x ' + rec.name + ' ($' + (rec.qty * rec.unitValue).toFixed(2) + ')');
    renderList(); autoSyncCloud();
  }
  document.getElementById('dbQuickAddBtn')?.addEventListener('click', handleQuickAdd);
  quickIn?.addEventListener('keydown', e => { if (e.key === 'Enter') handleQuickAdd(); });

  // Attach .glb to existing inventory record (and auto-upload to 5TB Drive)
  document.getElementById('dbAttachGlbIn')?.addEventListener('change', async e => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const buf = await file.arrayBuffer();
    const it = pendingGlbTargetId ? db.getById(pendingGlbTargetId) : null;
    if (it) {
      const key = 'dbglb_' + Date.now().toString(36);
      await saveAssetBuffer(key, buf);
      let fid = '';
      if (cloudVault?.hasDriveToken?.()) { try { fid = await cloudVault.uploadGlbToDrive(it.domain + '_' + file.name, buf); } catch {} }
      it.glbDbKey = key; it.glbDriveId = fid;
      await db.saveItem(it); autoSyncCloud();
      setDbStatus('Attached ' + file.name + ' to ' + it.name + (fid ? ' (5TB Drive!)' : ' (Local)'));
      renderList();
    }
  });

  // Inspector Tab Controls (Load .GLB, Wireframe, Box, Spin, 1-Tap Optimize, Save to Databank)
  document.getElementById('inspLoadFileIn')?.addEventListener('change', async e => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    pendingGlbTargetId = null;
    const buf = await file.arrayBuffer();
    await ensureInspector()?.loadBuffer(buf, file.name);
  });
  document.getElementById('inspWireBtn')?.addEventListener('click', () => ensureInspector()?.toggleWireframe());
  document.getElementById('inspBoxBtn')?.addEventListener('click', () => ensureInspector()?.toggleBox());
  document.getElementById('inspSpinBtn')?.addEventListener('click', () => ensureInspector()?.toggleSpin());
  document.getElementById('inspOpt1024Btn')?.addEventListener('click', async () => {
    try { await ensureInspector()?.optimizeForQuest(1024); } catch (e) { setDbStatus(e.message); }
  });
  document.getElementById('inspOpt512Btn')?.addEventListener('click', async () => {
    try { await ensureInspector()?.optimizeForQuest(512); } catch (e) { setDbStatus(e.message); }
  });
  document.getElementById('inspSaveToDbBtn')?.addEventListener('click', async () => {
    const insp = ensureInspector();
    const buf = insp?.getBuffer(), rep = insp?.getReport();
    if (!buf || !rep) return setDbStatus('Load a .glb in the Inspector first.');
    const key = 'dbglb_' + Date.now().toString(36);
    await saveAssetBuffer(key, buf);
    let fid = '';
    if (cloudVault?.hasDriveToken?.()) { try { fid = await cloudVault.uploadGlbToDrive(insp.getName(), buf); } catch {} }
    const existing = pendingGlbTargetId ? db.getById(pendingGlbTargetId) : null;
    if (existing) {
      existing.glbDbKey = key; existing.glbDriveId = fid || existing.glbDriveId;
      existing.glbMeta = { tris: rep.triangles, vramMb: rep.vramMb, dimsMm: rep.dimsMm };
      await db.saveItem(existing); setDbStatus('Updated optimized .glb on ' + existing.name + '!');
    } else {
      const cleanName = insp.getName().replace(/\.glb$/i, '').replace(/[_-]+/g, ' ');
      const rec = parseQuickInput(cleanName, 'auto');
      rec.glbDbKey = key; rec.glbDriveId = fid;
      rec.glbMeta = { tris: rep.triangles, vramMb: rep.vramMb, dimsMm: rep.dimsMm };
      await db.saveItem(rec);
      setDbStatus('Saved optimized .glb -> ' + rec.domain.toUpperCase() + ': ' + rec.name);
    }
    autoSyncCloud();
  });

  // Exports & Sharded Cloud Sync
  document.getElementById('dbCopyAiBtn')?.addEventListener('click', async () => {
    const txt = db.buildAiPrompt(activeTab === 'inspector' ? 'all' : activeTab);
    try { await navigator.clipboard.writeText(txt); setDbStatus('Copied AI Inventory Prompt to clipboard!'); }
    catch { prompt('Copy your AI Inventory Prompt:', txt); }
  });
  document.getElementById('dbExportCsvBtn')?.addEventListener('click', () => {
    const csv = db.exportCsv(activeTab === 'inspector' ? 'all' : activeTab);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'tardis-databank-' + (activeTab === 'inspector' ? 'all' : activeTab) + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click(); setDbStatus('Exported CSV Valuation Ledger!');
  });
  document.getElementById('dbSyncCloudBtn')?.addEventListener('click', async () => {
    try {
      if (!cloudVault?.isSignedIn?.()) return setDbStatus('Sign in to Google in Cloud & Tools first.');
      setDbStatus('Syncing 6 sharded domains to Firebase...');
      await cloudVault.pushDatabankDomains(db.exportDomainMap());
      setDbStatus('All 6 Databank Domains Synced to Firebase!');
    } catch (e) { setDbStatus('Cloud Sync Error: ' + e.message); }
  });
  document.getElementById('dbPullCloudBtn')?.addEventListener('click', async () => {
    try {
      if (!cloudVault?.isSignedIn?.()) return setDbStatus('Sign in to Google in Cloud & Tools first.');
      setDbStatus('Pulling 6 domains from Firebase...');
      const map = await cloudVault.pullDatabankDomains(DOMAINS.map(d => d.id));
      const n = await db.importDomainMap(map);
      renderList(); setDbStatus('Pulled ' + n + ' items from Firebase!');
    } catch (e) { setDbStatus('Cloud Pull Error: ' + e.message); }
  });

  db.loadAll();
  return { db, openModal, closeModal };
}