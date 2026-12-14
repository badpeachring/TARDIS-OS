import { DOMAINS, createDatabank, parseQuickInput, normalizePriceStatus, savePhotoThumb, readPhotoThumb } from './databank-core.js?v=74';
import { createCloudVault } from './cloud-vault.js?v=74';

const GEMINI_KEY_STORAGE = 'tardis_gemini_vision_key_v1';
const STICKY_LOC_KEY = 'tardis_scanner_loc_v1';
const STICKY_SRC_KEY = 'tardis_scanner_src_v1';

const db = createDatabank();
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const statusBar = document.getElementById('statusBar');
const setStatus = msg => { if (statusBar) statusBar.textContent = msg; };

const cloudVault = createCloudVault({
  onStatus: setStatus,
  onAuthUpdate: info => {
    const el = document.getElementById('cloudAuthStatus');
    if (el) el.textContent = info.signedIn ? ('Connected: ' + info.email + (info.hasDrive ? ' • 5TB Drive Ready' : '')) : 'Not signed in';
  }
});

async function autoPushCloud() {
  if (cloudVault.isSignedIn()) {
    try { await cloudVault.pushDatabankDomains(db.exportDomainMap()); } catch {}
  }
}

// === STICKY LOCATION & SALVAGE SOURCE ===
const stickyLocIn = document.getElementById('stickyLocIn');
const stickySrcIn = document.getElementById('stickySrcIn');
stickyLocIn.value = localStorage.getItem(STICKY_LOC_KEY) || '';
stickySrcIn.value = localStorage.getItem(STICKY_SRC_KEY) || '';
stickyLocIn.addEventListener('input', () => localStorage.setItem(STICKY_LOC_KEY, stickyLocIn.value));
stickySrcIn.addEventListener('input', () => localStorage.setItem(STICKY_SRC_KEY, stickySrcIn.value));

// === VALUATION HEADER (VERIFIED vs ESTIMATED vs UNPRICED) ===
function renderValuationHeader() {
  const v = db.getValuationSummary();
  const fmt = n => '$' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const el = document.getElementById('valStrip');
  if (!el) return;
  el.innerHTML = `
    <div class='p-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/45'><div class='text-[9px] font-black text-emerald-300'>✅ VERIFIED ($)</div><div class='text-sm font-black text-white'>${fmt(v.verifiedTotal)}</div><div class='text-[9px] text-slate-400'>Tools: ${fmt(v.byDomain.tools.verifiedValue)}</div></div>
    <div class='p-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40'><div class='text-[9px] font-black text-amber-300'>⚠️ ROUGH EST</div><div class='text-sm font-black text-white'>${fmt(v.estimatedTotal)}</div><div class='text-[9px] text-slate-400'>Salvage: ${fmt(v.byDomain.salvage.value)}</div></div>
    <div class='p-1.5 rounded-xl bg-rose-500/15 border border-rose-400/40'><div class='text-[9px] font-black text-rose-300'>NEEDS PRICE</div><div class='text-sm font-black text-white'>${v.unpricedCount} items</div><div class='text-[9px] text-slate-400'>Total: ${v.totalItems} recs</div></div>`;
}

// === NAVIGATION TABS ===
const panes = { booth: document.getElementById('paneBooth'), rapid: document.getElementById('paneRapid'), list: document.getElementById('paneList'), settings: document.getElementById('paneSettings') };
function showNav(tab) {
  if (tab !== 'rapid') stopBarcodeCamera();
  Object.entries(panes).forEach(([k, el]) => el?.classList.toggle('hidden', k !== tab));
  document.querySelectorAll('.nav-btn').forEach(b => {
    const on = b.dataset.nav === tab;
    b.className = on ? 'nav-btn py-2.5 rounded-xl bg-emerald-400 text-slate-950 font-black text-xs' : 'nav-btn py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 font-bold text-xs';
  });
  if (tab === 'list') renderInventory();
}
document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => showNav(b.dataset.nav)));
document.getElementById('hdrCloudBtn').onclick = () => showNav('settings');

// === 1. PRINTABLE 8.5x11 CALIBRATION MAT GENERATOR ===
document.getElementById('downloadMatBtn').onclick = () => {
  // 150 DPI US Letter (8.5in x 11in = 1275 x 1650 px)
  const W = 1275, H = 1650, DPI = 150;
  const PX_PER_MM = DPI / 25.4;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  // 10mm light metric grid
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
  for (let mm = 0; mm * PX_PER_MM < W; mm += 10) { const x = mm * PX_PER_MM; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let mm = 0; mm * PX_PER_MM < H; mm += 10) { const y = mm * PX_PER_MM; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // 1-inch bold dark grid
  ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.5;
  for (let inch = 0; inch * DPI < W; inch++) { const x = inch * DPI; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let inch = 0; inch * DPI < H; inch++) { const y = inch * DPI; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // 4 High-Contrast Corner Targets
  [[75, 75], [W - 75, 75], [75, H - 75], [W - 75, H - 75]].forEach(([x, y]) => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(x - 30, y - 30, 60, 60);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 16, y - 16, 32, 32);
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
  });
  // Exact 100mm Reference Bar along Top & Left Edge
  const barLen = 100 * PX_PER_MM;
  ctx.fillStyle = '#0f172a'; ctx.fillRect(150, 90, barLen, 22);
  ctx.fillStyle = '#0284c7'; ctx.fillRect(150, 90, 6, 34); ctx.fillRect(150 + barLen - 6, 90, 6, 34);
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText('100 mm REFERENCE BAR (3.94 in) — Print at 100% / Actual Size', 150, 74);
  ctx.font = 'bold 22px sans-serif'; ctx.fillStyle = '#334155';
  ctx.fillText('TARDIS SHOP PHOTO BOOTH MAT • Thin lines = 10mm • Bold lines = 1 inch • Tape 1 to Floor + 1 to Back Wall', 150, H - 48);
  const a = document.createElement('a');
  a.href = c.toDataURL('image/png'); a.download = 'TARDIS-Photo-Booth-Grid-Mat-8.5x11.png'; a.click();
  setStatus('Downloaded 8.5x11" Calibration Grid Mat! Print at 100% scale.');
};

// === 2. CALIBRATED PHOTO MEASUREMENT BOOTH ===
const mCanvas = document.getElementById('measureCanvas');
const mCtx = mCanvas.getContext('2d');
let boothImg = null, boothThumbUrl = '', boothAiBase64 = '';
let mMode = 'cal'; // 'cal' | 'len' | 'hei'
let calPts = [], lenPts = [], widPts = [], heiPts = [];
let pxPerMm = 0, measL = 0, measW = 0, measH = 0;

function setMeasureMode(m) {
  mMode = m;
  const map = { cal: 'mCalBtn', len: 'mLenBtn', hei: 'mHeiBtn' };
  Object.entries(map).forEach(([k, id]) => {
    const el = document.getElementById(id);
    el.className = k === m ? 'py-2 rounded-xl bg-cyan-400 text-slate-950 font-black text-[11px]' : 'py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[11px]';
  });
}
document.getElementById('mCalBtn').onclick = () => setMeasureMode('cal');
document.getElementById('mLenBtn').onclick = () => setMeasureMode('len');
document.getElementById('mHeiBtn').onclick = () => setMeasureMode('hei');
document.getElementById('mClearBtn').onclick = () => { calPts = []; lenPts = []; widPts = []; heiPts = []; pxPerMm = 0; measL = 0; measW = 0; measH = 0; drawMeasureCanvas(); updateDimsReadout(); };
document.getElementById('refMmIn').addEventListener('input', () => { recomputeDims(); drawMeasureCanvas(); });

function recomputeDims() {
  const refMm = Math.max(1, parseFloat(document.getElementById('refMmIn').value) || 100);
  if (calPts.length === 2) {
    const px = Math.hypot(calPts[1].x - calPts[0].x, calPts[1].y - calPts[0].y);
    pxPerMm = px / refMm;
  }
  if (pxPerMm > 0) {
    if (lenPts.length === 2) measL = Math.round(Math.hypot(lenPts[1].x - lenPts[0].x, lenPts[1].y - lenPts[0].y) / pxPerMm);
    if (widPts.length === 2) measW = Math.round(Math.hypot(widPts[1].x - widPts[0].x, widPts[1].y - widPts[0].y) / pxPerMm);
    if (heiPts.length === 2) measH = Math.round(Math.hypot(heiPts[1].x - heiPts[0].x, heiPts[1].y - heiPts[0].y) / pxPerMm);
  }
  updateDimsReadout();
}

function updateDimsReadout() {
  const el = document.getElementById('dimsReadout');
  if (!el) return;
  if (!pxPerMm) { el.textContent = 'Step 1: Tap 2 ends of your Ref Bar'; return; }
  const parts = [];
  if (measL) parts.push('L:' + measL + 'mm (' + (measL / 25.4).toFixed(2) + '")');
  if (measW) parts.push('W:' + measW + 'mm (' + (measW / 25.4).toFixed(2) + '")');
  if (measH) parts.push('H:' + measH + 'mm (' + (measH / 25.4).toFixed(2) + '")');
  el.textContent = parts.length ? parts.join(' × ') : ('Calibrated (' + pxPerMm.toFixed(2) + ' px/mm) — Tap part edges');
}

function drawLineOverlay(pts, color, label) {
  if (!pts.length) return;
  mCtx.save();
  mCtx.strokeStyle = color; mCtx.fillStyle = color; mCtx.lineWidth = 4;
  pts.forEach(p => { mCtx.beginPath(); mCtx.arc(p.x, p.y, 8, 0, Math.PI * 2); mCtx.fill(); });
  if (pts.length === 2) {
    mCtx.beginPath(); mCtx.moveTo(pts[0].x, pts[0].y); mCtx.lineTo(pts[1].x, pts[1].y); mCtx.stroke();
    if (label) {
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2 - 12;
      mCtx.font = 'bold 20px monospace'; mCtx.textAlign = 'center';
      mCtx.fillStyle = 'rgba(0,0,0,0.75)'; mCtx.fillRect(mx - 62, my - 18, 124, 24);
      mCtx.fillStyle = color; mCtx.fillText(label, mx, my);
    }
  }
  mCtx.restore();
}

function drawMeasureCanvas() {
  if (!boothImg) { mCanvas.width = 640; mCanvas.height = 420; mCtx.fillStyle = '#020617'; mCtx.fillRect(0, 0, 640, 420); return; }
  mCanvas.width = boothImg.width; mCanvas.height = boothImg.height;
  mCtx.drawImage(boothImg, 0, 0);
  drawLineOverlay(calPts, '#22d3ee', (parseFloat(document.getElementById('refMmIn').value) || 100) + 'mm REF');
  drawLineOverlay(lenPts, '#fde047', measL ? (measL + 'mm') : '');
  drawLineOverlay(widPts, '#4ade80', measW ? (measW + 'mm') : '');
  drawLineOverlay(heiPts, '#f472b6', measH ? (measH + 'mm') : '');
}

function loadBoothFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      // Resize working image cleanly to max 1024px for crisp measuring + fast mobile canvas
      const maxW = 1024, sc = Math.min(1, maxW / Math.max(img.width, img.height));
      const wc = document.createElement('canvas'); wc.width = Math.round(img.width * sc); wc.height = Math.round(img.height * sc);
      wc.getContext('2d').drawImage(img, 0, 0, wc.width, wc.height);
      const scaledImg = new Image();
      scaledImg.onload = () => {
        boothImg = scaledImg;
        document.getElementById('canvasHint').classList.add('hidden');
        // Generate lightweight 420px JPEG thumbnail for local IndexedDB
        const tsc = Math.min(1, 420 / Math.max(wc.width, wc.height));
        const tc = document.createElement('canvas'); tc.width = Math.round(wc.width * tsc); tc.height = Math.round(wc.height * tsc);
        tc.getContext('2d').drawImage(wc, 0, 0, tc.width, tc.height);
        boothThumbUrl = tc.toDataURL('image/jpeg', 0.72);
        boothAiBase64 = wc.toDataURL('image/jpeg', 0.80).split(',')[1];
        calPts = []; lenPts = []; widPts = []; heiPts = [];
        if (mMode !== 'hei') { pxPerMm = 0; measL = 0; measW = 0; setMeasureMode('cal'); }
        else { pxPerMm = 0; }
        drawMeasureCanvas(); updateDimsReadout();
        setStatus('Photo loaded — tap 2 points on your Reference Bar to calibrate.');
      };
      scaledImg.src = wc.toDataURL('image/jpeg', 0.9);
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
document.getElementById('boothCamIn').addEventListener('change', e => { loadBoothFile(e.target.files?.[0]); e.target.value = ''; });
document.getElementById('boothFileIn').addEventListener('change', e => { loadBoothFile(e.target.files?.[0]); e.target.value = ''; });

mCanvas.addEventListener('pointerdown', e => {
  if (!boothImg) return;
  const rect = mCanvas.getBoundingClientRect();
  const pt = { x: ((e.clientX - rect.left) / rect.width) * mCanvas.width, y: ((e.clientY - rect.top) / rect.height) * mCanvas.height };
  if (mMode === 'cal') {
    if (calPts.length >= 2) calPts = [];
    calPts.push(pt);
    if (calPts.length === 2) { recomputeDims(); setMeasureMode('len'); setStatus('Calibrated! Now tap 2 points for Length, then 2 points for Width.'); }
  } else if (mMode === 'len') {
    if (!pxPerMm) return setStatus('Calibrate Ref Bar first (Step 1)!');
    if (lenPts.length < 2) lenPts.push(pt);
    else if (widPts.length < 2) widPts.push(pt);
    else { lenPts = [pt]; widPts = []; }
    recomputeDims();
  } else if (mMode === 'hei') {
    if (!pxPerMm) return setStatus('Calibrate Ref Bar on this side photo first!');
    if (heiPts.length >= 2) heiPts = [];
    heiPts.push(pt); recomputeDims();
  }
  drawMeasureCanvas();
});

// === OPTIONAL IN-APP GEMINI VISION IDENTIFICATION & PRICING ===
const geminiKeyIn = document.getElementById('geminiKeyIn');
geminiKeyIn.value = localStorage.getItem(GEMINI_KEY_STORAGE) || '';
document.getElementById('saveGeminiKeyBtn').onclick = () => {
  localStorage.setItem(GEMINI_KEY_STORAGE, geminiKeyIn.value.trim());
  setStatus(geminiKeyIn.value.trim() ? 'Gemini Vision API key saved locally!' : 'Cleared Gemini API key.');
};

document.getElementById('aiPhotoBtn').onclick = async () => {
  const apiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
  if (!apiKey) { showNav('settings'); return setStatus('Paste an optional Gemini API key in Sync/Settings, OR use free Copy Unpriced Batch in Vault.'); }
  if (!boothAiBase64) return setStatus('Take or pick a booth photo first!');
  setStatus('Sending photo to Gemini Vision for ID & market pricing...');
  const dimsStr = (measL || measW || measH) ? `Measured dimensions: ${measL}x${measW}x${measH} mm.` : 'If a ruler/grid is visible, estimate dimensions in mm.';
  const promptTxt = `Identify this tool, salvaged part, or pantry item from the photo. ${dimsStr} Return ONLY valid JSON (no markdown) with keys: name, domain (one of tools, salvage, pantry, world_props), subCategory, brand, modelNum, usedValueUSD (number), replacementValueUSD (number), specs (object), notes (short string explaining pricing basis).`;
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptTxt }, { inline_data: { mime_type: 'image/jpeg', data: boothAiBase64 } }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });
    if (!res.ok) throw new Error('Gemini API HTTP ' + res.status);
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
    if (parsed.domain) document.getElementById('fDomain').value = parsed.domain;
    if (parsed.name) document.getElementById('fName').value = parsed.name;
    if (parsed.brand) document.getElementById('fBrand').value = parsed.brand;
    if (parsed.modelNum) document.getElementById('fModel').value = parsed.modelNum;
    if (typeof parsed.usedValueUSD === 'number') document.getElementById('fPrice').value = parsed.usedValueUSD.toFixed(2);
    if (typeof parsed.replacementValueUSD === 'number') document.getElementById('fRepl').value = parsed.replacementValueUSD.toFixed(2);
    if (parsed.notes) document.getElementById('fNotes').value = parsed.notes;
    setStatus('AI Identified: ' + (parsed.name || 'Item') + ' • Est $' + (parsed.usedValueUSD ?? '?') + ' used / $' + (parsed.replacementValueUSD ?? '?') + ' new');
  } catch (err) { setStatus('AI Vision Error: ' + err.message); }
};

// === SAVE CLEAN ITEM RECORD ===
document.getElementById('saveItemBtn').onclick = async () => {
  const name = document.getElementById('fName').value.trim();
  if (!name) return setStatus('Enter an Item Name first.');
  const domain = document.getElementById('fDomain').value;
  const priceStr = document.getElementById('fPrice').value.trim();
  const replStr = document.getElementById('fRepl').value.trim();
  const qty = Math.max(1, parseInt(document.getElementById('fQty').value, 10) || 1);
  let photoKey = '';
  if (boothThumbUrl) {
    photoKey = 'ph_' + Date.now().toString(36);
    await savePhotoThumb(photoKey, boothThumbUrl);
  }
  const dimsMm = (measL || measW || measH) ? [measL || 0, measW || 0, measH || 0] : null;
  const rec = parseQuickInput(name, domain, {
    location: stickyLocIn.value.trim(),
    salvageSource: stickySrcIn.value.trim(),
    brand: document.getElementById('fBrand').value.trim(),
    modelNum: document.getElementById('fModel').value.trim(),
    serialNum: document.getElementById('fSerial').value.trim(),
    barcode: document.getElementById('fBarcode').value.trim(),
    notes: document.getElementById('fNotes').value.trim(),
    dimsMm,
    photoKey
  });
  rec.qty = qty;
  rec.condition = document.getElementById('fCond').value;
  if (priceStr !== '' && !isNaN(parseFloat(priceStr))) {
    rec.unitValue = +parseFloat(priceStr).toFixed(2);
    rec.priceStatus = 'verified';
    rec.valueEstimated = false;
  }
  if (replStr !== '' && !isNaN(parseFloat(replStr))) rec.replacementValue = +parseFloat(replStr).toFixed(2);
  await db.saveItem(rec);
  // Reset item fields (keep Sticky Location & Salvage Source locked!)
  ['fName', 'fBrand', 'fModel', 'fPrice', 'fRepl', 'fSerial', 'fBarcode', 'fNotes'].forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('fQty').value = '1';
  boothThumbUrl = '';
  renderValuationHeader();
  setStatus('Saved ' + rec.qty + 'x ' + rec.name + ' (' + rec.priceStatus.toUpperCase() + ' • $' + (rec.qty * rec.unitValue).toFixed(2) + ')');
  autoPushCloud();
};

// === 3. LIVE BARCODE / QR SCANNER + MULTI-LINE BATCH DUMP ===
let barcodeStream = null, barcodeTimer = 0, lastScanCode = '', lastScanAt = 0;
function stopBarcodeCamera() {
  if (barcodeTimer) { clearInterval(barcodeTimer); barcodeTimer = 0; }
  if (barcodeStream) { barcodeStream.getTracks().forEach(t => t.stop()); barcodeStream = null; }
  document.getElementById('barcodeWrap').classList.add('hidden');
  document.getElementById('toggleBarcodeBtn').textContent = 'Start Camera';
}

document.getElementById('toggleBarcodeBtn').onclick = async () => {
  if (barcodeStream) { stopBarcodeCamera(); return; }
  if (!('BarcodeDetector' in window)) {
    document.getElementById('barcodeResult').textContent = 'Native BarcodeDetector not available in this browser — type UPC in Booth tab or use Chrome on Android.';
    return;
  }
  try {
    const detector = new window.BarcodeDetector({ formats: ['upc_a', 'upc_e', 'ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code'] });
    barcodeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const vid = document.getElementById('barcodeVideo');
    vid.srcObject = barcodeStream; await vid.play();
    document.getElementById('barcodeWrap').classList.remove('hidden');
    document.getElementById('toggleBarcodeBtn').textContent = 'Stop Camera';
    barcodeTimer = setInterval(async () => {
      try {
        const codes = await detector.detect(vid);
        if (!codes.length) return;
        const raw = codes[0].rawValue;
        if (!raw || (raw === lastScanCode && Date.now() - lastScanAt < 2600)) return;
        lastScanCode = raw; lastScanAt = Date.now();
        if (navigator.vibrate) navigator.vibrate(60);
        const existing = db.findByBarcode(raw);
        if (existing) {
          existing.qty = (existing.qty || 1) + 1;
          await db.saveItem(existing); renderValuationHeader(); autoPushCloud();
          document.getElementById('barcodeResult').textContent = '✅ +1 Qty -> ' + existing.name + ' (Now ' + existing.qty + 'x)';
          setStatus('Barcode matched! ' + existing.name + ' now ' + existing.qty + 'x');
        } else {
          document.getElementById('fBarcode').value = raw;
          document.getElementById('barcodeResult').textContent = 'Found new barcode: ' + raw + ' — checking food/product database...';
          // Try free OpenFoodFacts lookup for pantry items
          try {
            const r = await fetch('https://world.openfoodfacts.org/api/v0/product/' + encodeURIComponent(raw) + '.json');
            const j = await r.json();
            if (j?.status === 1 && j.product?.product_name) {
              document.getElementById('fDomain').value = 'pantry';
              document.getElementById('fName').value = j.product.product_name;
              document.getElementById('fBrand').value = j.product.brands || '';
              document.getElementById('fNotes').value = j.product.quantity || '';
              showNav('booth');
              setStatus('Pantry Barcode Identified: ' + j.product.product_name);
              return;
            }
          } catch {}
          showNav('booth');
          setStatus('New Barcode ' + raw + ' ready — snap a photo or enter name!');
        }
      } catch {}
    }, 350);
  } catch (err) { setStatus('Camera error: ' + err.message); }
};

document.getElementById('batchAddBtn').onclick = async () => {
  const lines = document.getElementById('batchTextIn').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return setStatus('Enter at least one line to add.');
  const lockDom = document.getElementById('batchDomainSel').value;
  let added = 0;
  for (const ln of lines) {
    const rec = parseQuickInput(ln, lockDom, { location: stickyLocIn.value.trim(), salvageSource: stickySrcIn.value.trim() });
    if (rec) { await db.saveItem(rec); added++; }
  }
  document.getElementById('batchTextIn').value = '';
  renderValuationHeader(); autoPushCloud();
  setStatus('⚡ Rapid-added ' + added + ' items into your Databank!');
};

// === 4. INVENTORY VAULT + AI PRICE BATCH LOOP ===
let listDomain = 'all', listSource = '';
function renderInventory() {
  renderValuationHeader();
  const tabsEl = document.getElementById('listDomainTabs');
  tabsEl.innerHTML = '';
  [{ id: 'all', short: 'All' }, ...DOMAINS].forEach(d => {
    const b = document.createElement('button'); b.type = 'button';
    b.className = listDomain === d.id ? 'px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px] shrink-0' : 'px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-[11px] shrink-0';
    b.textContent = d.short; b.onclick = () => { listDomain = d.id; listSource = ''; renderInventory(); };
    tabsEl.appendChild(b);
  });

  // Salvage value per appliance strip
  const chipsEl = document.getElementById('salvageSourceChips');
  const srcs = db.getSalvageBySource();
  if ((listDomain === 'salvage' || listDomain === 'all') && srcs.length) {
    chipsEl.classList.remove('hidden');
    chipsEl.innerHTML = '<div class="text-[10px] font-black text-cyan-300 uppercase mb-1">Salvage Value by Appliance (Highest First):</div>';
    const w = document.createElement('div'); w.className = 'flex flex-wrap gap-1.5';
    srcs.forEach(s => {
      const b = document.createElement('button'); b.type = 'button';
      const sel = listSource === s.source;
      b.className = sel ? 'px-2 py-1 rounded-lg bg-cyan-400 text-slate-950 text-[10px] font-black' : 'px-2 py-1 rounded-lg bg-cyan-950 border border-cyan-500/45 text-cyan-200 text-[10px] font-bold';
      b.textContent = s.source + ' • $' + s.totalValue.toFixed(2) + ' (' + s.parts.length + ')';
      b.onclick = () => { listSource = sel ? '' : s.source; renderInventory(); };
      w.appendChild(b);
    });
    chipsEl.appendChild(w);
  } else chipsEl.classList.add('hidden');

  const cardsEl = document.getElementById('inventoryCards');
  cardsEl.innerHTML = '';
  const rows = db.query({
    domain: listDomain,
    search: document.getElementById('listSearchIn').value,
    source: listSource,
    priceFilter: document.getElementById('listPriceFilter').value
  });
  if (!rows.length) {
    cardsEl.innerHTML = '<div class="p-4 text-center text-slate-400 bg-slate-900/60 rounded-xl border border-slate-800 text-xs">No matching items yet.</div>';
    return;
  }
  rows.slice(0, 120).forEach(it => {
    const ps = normalizePriceStatus(it);
    const badge = ps === 'verified' ? '✅' : (ps === 'ai' ? '🤖' : (ps === 'estimated' ? '⚠️ est' : '❓ unpriced'));
    const badgeCol = (ps === 'verified' || ps === 'ai') ? 'text-emerald-300' : (ps === 'estimated' ? 'text-amber-300' : 'text-rose-300');
    const total = Number(it.qty || 1) * Number(it.unitValue || 0);
    const dimsTxt = Array.isArray(it.dimsMm) ? ('📐 ' + it.dimsMm.join('×') + 'mm') : '';
    const card = document.createElement('div');
    card.className = 'p-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2';
    const top = document.createElement('div'); top.className = 'flex gap-2.5 items-start';
    if (it.photoKey) {
      const thumb = document.createElement('img'); thumb.className = 'w-14 h-14 rounded-xl object-cover bg-black border border-slate-700 shrink-0';
      readPhotoThumb(it.photoKey).then(u => { if (u) thumb.src = u; });
      top.appendChild(thumb);
    }
    const meta = document.createElement('div'); meta.className = 'min-w-0 flex-1';
    meta.innerHTML = `
      <div class='font-bold text-white text-xs truncate'>${esc([it.brand, it.name].filter(Boolean).join(' '))}</div>
      <div class='text-[10px] font-mono text-cyan-300'>${esc(it.domain.toUpperCase())}${it.modelNum ? ' • #' + esc(it.modelNum) : ''}${it.salvageSource ? ' • From ' + esc(it.salvageSource) : ''}</div>
      ${it.location ? `<div class='text-[10px] text-amber-200 font-mono truncate'>📍 ${esc(it.location)}</div>` : ''}
      ${dimsTxt ? `<div class='text-[10px] text-emerald-300 font-mono'>${dimsTxt}</div>` : ''}`;
    const priceCol = document.createElement('div'); priceCol.className = 'text-right shrink-0';
    priceCol.innerHTML = `<div class='text-xs font-black ${badgeCol}'>$${total.toFixed(2)}</div><div class='text-[10px] font-mono text-slate-400'>${it.qty || 1} × $${Number(it.unitValue || 0).toFixed(2)}</div><div class='text-[9px] font-bold ${badgeCol}'>${badge}</div>`;
    top.append(meta, priceCol); card.appendChild(top);

    const bar = document.createElement('div'); bar.className = 'flex flex-wrap gap-1.5 pt-1.5 border-t border-slate-800';
    const mk = (t, c, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'px-2 py-1 rounded-lg text-[10px] font-bold ' + c; b.textContent = t; b.onclick = fn; return b; };
    bar.appendChild(mk('-1', 'bg-slate-800 text-slate-200', async () => { if ((it.qty || 1) > 1) { it.qty--; await db.saveItem(it); renderInventory(); autoPushCloud(); } }));
    bar.appendChild(mk('+1', 'bg-slate-800 text-slate-200', async () => { it.qty = (it.qty || 1) + 1; await db.saveItem(it); renderInventory(); autoPushCloud(); }));
    bar.appendChild(mk('Verify $', 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200', async () => {
      const v = prompt('Verified Unit Value ($) for ' + it.name + ':', String(it.unitValue || ''));
      if (v !== null && !isNaN(parseFloat(v))) { it.unitValue = +parseFloat(v).toFixed(2); it.priceStatus = 'verified'; await db.saveItem(it); renderInventory(); autoPushCloud(); }
    }));
    bar.appendChild(mk('Loc', 'bg-slate-800 border border-slate-600 text-slate-200', async () => {
      const l = prompt('Location (Zone > Rack > Bin):', it.location || '');
      if (l !== null) { it.location = l.trim(); await db.saveItem(it); renderInventory(); autoPushCloud(); }
    }));
    bar.appendChild(mk('X', 'bg-rose-950 border border-rose-500/50 text-rose-300 ml-auto', async () => { await db.deleteItem(it.id); renderInventory(); autoPushCloud(); }));
    card.appendChild(bar); cardsEl.appendChild(card);
  });
}

document.getElementById('listSearchIn').addEventListener('input', renderInventory);
document.getElementById('listPriceFilter').addEventListener('change', renderInventory);

document.getElementById('copyUnpricedBtn').onclick = async () => {
  const txt = db.buildAiPrompt(listDomain, true);
  try { await navigator.clipboard.writeText(txt); setStatus('Copied Unpriced Batch! Paste to Gemini to get real market prices.'); }
  catch { prompt('Copy Unpriced Batch for AI:', txt); }
};

document.getElementById('importPricesBtn').onclick = async () => {
  const raw = prompt('Paste the JSON price array returned by Gemini:');
  if (!raw) return;
  try {
    const arr = JSON.parse(raw.replace(/```json|```/g, '').trim());
    const n = await db.applyPriceBatch(arr);
    renderInventory(); autoPushCloud();
    setStatus('🤖 Applied AI Market Appraisal to ' + n + ' items!');
  } catch (err) { setStatus('Invalid JSON: ' + err.message); }
};

document.getElementById('exportCsvBtn').onclick = () => {
  const csv = db.exportCsv(listDomain);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'shop-valuation-' + listDomain + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click(); setStatus('Exported Business Valuation CSV!');
};

// === CLOUD SYNC BUTTONS ===
document.getElementById('sSignInBtn').onclick = async () => { try { await cloudVault.signInGoogle(); const m = await cloudVault.pullDatabankDomains(DOMAINS.map(d => d.id)); const n = await db.importDomainMap(m); renderValuationHeader(); setStatus('Signed in & synced ' + n + ' items!'); } catch (e) { setStatus(e.message); } };
document.getElementById('sSignOutBtn').onclick = () => cloudVault.signOutGoogle();
document.getElementById('sPushBtn').onclick = async () => { try { await cloudVault.pushDatabankDomains(db.exportDomainMap()); setStatus('Pushed all 6 domains to Firebase!'); } catch (e) { setStatus(e.message); } };
document.getElementById('sPullBtn').onclick = async () => { try { const m = await cloudVault.pullDatabankDomains(DOMAINS.map(d => d.id)); const n = await db.importDomainMap(m); renderValuationHeader(); renderInventory(); setStatus('Pulled ' + n + ' items from Firebase!'); } catch (e) { setStatus(e.message); } };

// Boot
db.loadAll().then(() => { renderValuationHeader(); drawMeasureCanvas(); });