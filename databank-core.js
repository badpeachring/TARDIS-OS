// Standalone 6-Domain Inventory, 3-Tier Valuation & Separate Photo Store Databank
// Shared by both TARDIS-OS (VR) and scanner.html (Mobile Shop Floor App)

export const DOMAINS = [
  { id: 'tools',       label: 'Tools ($)',   short: 'Tools',   col: '#f59e0b', desc: 'Business tools, shop gear & replacement valuation' },
  { id: 'salvage',     label: 'Salvage',     short: 'Salvage', col: '#22d3ee', desc: 'Motors, fuses, bolts, PCBs & appliance teardowns' },
  { id: 'pantry',      label: 'Pantry',      short: 'Pantry',  col: '#34d399', desc: 'Food stock, dry goods, canned & freezer inventory' },
  { id: 'world_props', label: 'World Props', short: 'Props',   col: '#c084fc', desc: 'Downloaded 3D models, furniture & Eden/VR decor' },
  { id: 'worlds',      label: 'Worlds',      short: 'Worlds',  col: '#38bdf8', desc: 'Full 3D room scans & enterable spaces' },
  { id: 'blueprints',  label: 'Blueprints',  short: 'Plans',   col: '#f472b6', desc: 'AI-generated assembly JSONs & recipes' }
];

const DB_NAME = 'tardis_databank_v1';
const DB_VER = 2;
const STORE_ITEMS = 'items';
const STORE_PHOTOS = 'photos';

// Reference rough estimator ONLY used when user wants a ballpark salvage placeholder
const VALUE_HINTS = [
  [/control board|mainboard|motherboard|inverter board/i, 55, 'electronics'],
  [/gpu|graphics card|video card/i, 95, 'computer'],
  [/power supply|atx psu|psu/i, 28, 'electrical'],
  [/drive motor|dryer motor|washer motor|induction motor|blower motor/i, 45, 'motor'],
  [/stepper motor|dc motor|servo/i, 15, 'motor'],
  [/heating element|heater coil/i, 26, 'appliance'],
  [/magnetron/i, 28, 'appliance'],
  [/transformer|microwave transformer|mot\b/i, 24, 'electrical'],
  [/compressor/i, 50, 'appliance'],
  [/copper wire|copper coil|romex|wiring harness/i, 16, 'wiring'],
  [/relay|contactor|solenoid/i, 10, 'electrical'],
  [/thermal fuse|blade fuse|fuse block|fuse/i, 4, 'electrical'],
  [/capacitor|run cap|start cap/i, 8, 'electrical'],
  [/thermistor|thermostat|timer switch|door switch/i, 12, 'appliance'],
  [/idler pulley|belt|drum roller|blower wheel/i, 12, 'mechanical'],
  [/cooling fan|120mm fan|exhaust fan|fan/i, 7, 'cooling'],
  [/heatsink|aluminum/i, 6, 'metal'],
  [/ssd|nvme|hard drive|hdd|ram\b|ddr/i, 22, 'computer'],
  [/bolt|screw|nut|washer|lag|fastener|anchor/i, 0.35, 'fasteners'],
  [/beans|soup|corn|tomato|tuna|chili|canned/i, 1.65, 'canned'],
  [/rice|pasta|flour|oats|sugar|oil/i, 4.25, 'dry_goods'],
  [/chicken|beef|pork|steak|frozen/i, 8.50, 'freezer']
];

const TOOL_WORDS = /\b(drill|driver|saw|grinder|wrench|ratchet|socket|pliers|hammer|multimeter|welder|compressor|generator|sander|router|clamp|level|ladder|torch|soldering|dewalt|milwaukee|makita|ryobi|craftsman|snap-on|klein|bosch|kobalt|ridgid|husky|harbor freight|bauer|hercules)\b/i;
const PANTRY_WORDS = /\b(beans|rice|pasta|flour|sugar|salt|oil|soup|canned|tuna|chicken|beef|pork|coffee|tea|oats|cereal|spice|sauce|broth|milk|butter|frozen|pantry|oz|lb)\b/i;
const SALVAGE_WORDS = /\b(fuse|bolt|screw|nut|washer|motor|relay|capacitor|resistor|wire|cable|psu|pcb|board|switch|bearing|pulley|belt|heater|element|fan|heatsink|sensor|thermistor|copper|dryer|washer|fridge|microwave|salvage|m[2-9]|m1[0-6]|\d+a\b|\d+v\b)\b/i;
const WORLD_WORDS = /\b(room|house|shop|barn|garage|loft|cave|yard|floorplan|building|environment)\b/i;

export function estimateItemValue(text = '') {
  for (const [rx, val, sub] of VALUE_HINTS) {
    if (rx.test(text)) return { unitValue: val, subCategory: sub, estimated: true };
  }
  return { unitValue: 0, subCategory: 'general', estimated: false };
}

export function normalizePriceStatus(it) {
  if (it.priceStatus) return it.priceStatus;
  if (Number(it.unitValue || 0) <= 0) return 'unpriced';
  return it.valueEstimated ? 'estimated' : 'verified';
}

export function parseQuickInput(rawText, lockedDomain = 'auto', defaults = {}) {
  let txt = String(rawText || '').trim();
  if (!txt) return null;

  let location = defaults.location || '';
  const locM = txt.match(/@\s*([^$]+)$/i);
  if (locM) { location = locM[1].trim(); txt = txt.slice(0, locM.index).trim(); }

  let unitValue = null;
  const priceM = txt.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (priceM) { unitValue = parseFloat(priceM[1]); txt = txt.replace(priceM[0], ' ').trim(); }

  let salvageSource = defaults.salvageSource || '';
  const srcM = txt.match(/\bfrom\s+([a-z0-9#\-\s]{2,36})$/i);
  if (srcM) { salvageSource = srcM[1].trim(); txt = txt.slice(0, srcM.index).trim(); }

  let qty = 1;
  const qtyLead = txt.match(/^(\d+)\s*[xX]\s+/);
  if (qtyLead) { qty = Math.max(1, parseInt(qtyLead[1], 10)); txt = txt.slice(qtyLead[0].length).trim(); }
  else {
    const qtyEnd = txt.match(/\b(?:qty[:=]?\s*|[xX])(\d+)\b/i);
    if (qtyEnd) { qty = Math.max(1, parseInt(qtyEnd[1], 10)); txt = txt.replace(qtyEnd[0], ' ').trim(); }
  }

  const specs = {};
  const ampM = txt.match(/(\d+(?:\.\d+)?)\s*(?:a|amp|amps)\b/i); if (ampM) specs.amps = ampM[1] + 'A';
  const voltM = txt.match(/(\d+(?:\.\d+)?)\s*(?:v|volt|volts)\b/i); if (voltM) specs.volts = voltM[1] + 'V';
  const wattM = txt.match(/(\d+(?:\.\d+)?)\s*(?:w|watt|watts)\b/i); if (wattM) specs.watts = wattM[1] + 'W';
  const metricM = txt.match(/\b(M\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?)\b/i); if (metricM) specs.thread = metricM[1].toUpperCase();
  const saeM = txt.match(/\b(\d+\/\d+-\d+)\b/); if (saeM) specs.thread = saeM[1];
  const wtM = txt.match(/(\d+(?:\.\d+)?)\s*(oz|lb|lbs|kg|g|ml|l)\b/i); if (wtM) specs.measure = wtM[1] + ' ' + wtM[2].toLowerCase();

  const cleanName = txt.replace(/\s+/g, ' ').trim() || 'Unnamed Item';
  let domain = lockedDomain;
  if (!domain || domain === 'auto' || domain === 'all') {
    if (salvageSource) domain = 'salvage';
    else if (TOOL_WORDS.test(cleanName)) domain = 'tools';
    else if (PANTRY_WORDS.test(cleanName)) domain = 'pantry';
    else if (SALVAGE_WORDS.test(cleanName)) domain = 'salvage';
    else if (WORLD_WORDS.test(cleanName)) domain = 'worlds';
    else domain = 'salvage';
  }

  // Tools intentionally default to UNPRICED ($0) unless user enters a price or runs AI appraisal
  // so bogus keyword guesses never inflate your $30k business tool valuation!
  const est = estimateItemValue(cleanName + ' ' + salvageSource);
  let finalUnit = 0, priceStatus = 'unpriced';
  if (unitValue !== null) { finalUnit = unitValue; priceStatus = 'verified'; }
  else if (domain !== 'tools' && est.unitValue > 0) { finalUnit = est.unitValue; priceStatus = 'estimated'; }

  return {
    id: 'db_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    name: cleanName,
    domain,
    subCategory: domain === 'tools' ? 'tool' : est.subCategory,
    brand: defaults.brand || '',
    modelNum: defaults.modelNum || '',
    serialNum: defaults.serialNum || '',
    barcode: defaults.barcode || '',
    qty,
    unitValue: +Number(finalUnit || 0).toFixed(2),
    replacementValue: +Number(unitValue || 0).toFixed(2),
    priceStatus,
    valueEstimated: priceStatus !== 'verified',
    condition: domain === 'salvage' ? 'Salvaged' : 'Good',
    salvageSource,
    location,
    dimsMm: defaults.dimsMm || null, // [L, W, H] in mm
    specs,
    notes: defaults.notes || '',
    photoKey: defaults.photoKey || '',
    glbDbKey: '',
    glbDriveId: '',
    glbMeta: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const st = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        st.createIndex('domain', 'domain', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePhotoThumb(photoKey, dataUrl) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).put(dataUrl, photoKey);
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
}

export async function readPhotoThumb(photoKey) {
  if (!photoKey) return null;
  try {
    const db = await openDb();
    return await new Promise(res => {
      const r = db.transaction(STORE_PHOTOS, 'readonly').objectStore(STORE_PHOTOS).get(photoKey);
      r.onsuccess = () => res(r.result || null); r.onerror = () => res(null);
    });
  } catch { return null; }
}

export async function deletePhotoThumb(photoKey) {
  if (!photoKey) return;
  try {
    const db = await openDb();
    await new Promise(res => {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).delete(photoKey);
      tx.oncomplete = res; tx.onerror = res;
    });
  } catch {}
}

export function createDatabank() {
  let items = [];
  let loaded = false;

  async function loadAll() {
    try {
      const db = await openDb();
      items = await new Promise((res, rej) => {
        const r = db.transaction(STORE_ITEMS, 'readonly').objectStore(STORE_ITEMS).getAll();
        r.onsuccess = () => res(Array.isArray(r.result) ? r.result : []);
        r.onerror = () => rej(r.error);
      });
      items.forEach(it => { it.priceStatus = normalizePriceStatus(it); });
      items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      loaded = true;
    } catch { items = []; }
    return items;
  }

  async function saveItem(item) {
    const ps = normalizePriceStatus(item);
    const rec = { ...item, priceStatus: ps, valueEstimated: ps !== 'verified', updatedAt: Date.now(), createdAt: item.createdAt || Date.now() };
    // Keep heavy base64 images out of the item record itself
    delete rec.photoDataUrl;
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).put(rec);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    const idx = items.findIndex(x => x.id === rec.id);
    if (idx !== -1) items[idx] = rec; else items.unshift(rec);
    return rec;
  }

  async function deleteItem(id) {
    const cur = items.find(x => x.id === id);
    if (cur?.photoKey) await deletePhotoThumb(cur.photoKey);
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).delete(id);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    items = items.filter(x => x.id !== id);
    return true;
  }

  async function applyPriceBatch(updates) {
    if (!Array.isArray(updates)) return 0;
    let count = 0;
    for (const u of updates) {
      const it = items.find(x => x.id === u.id) || (u.name ? items.find(x => x.name.toLowerCase() === String(u.name).toLowerCase()) : null);
      if (!it) continue;
      if (typeof u.unitValue === 'number' && !isNaN(u.unitValue)) { it.unitValue = +u.unitValue.toFixed(2); it.priceStatus = u.priceStatus || 'ai'; }
      if (typeof u.replacementValue === 'number' && !isNaN(u.replacementValue)) it.replacementValue = +u.replacementValue.toFixed(2);
      if (u.brand) it.brand = String(u.brand);
      if (u.modelNum) it.modelNum = String(u.modelNum);
      if (u.subCategory) it.subCategory = String(u.subCategory);
      if (u.notes) it.notes = it.notes ? (it.notes + ' | ' + u.notes) : String(u.notes);
      await saveItem(it);
      count++;
    }
    return count;
  }

  async function importDomainMap(domainMap) {
    if (!domainMap || typeof domainMap !== 'object') return 0;
    const incoming = [];
    Object.keys(domainMap).forEach(dom => {
      if (Array.isArray(domainMap[dom])) domainMap[dom].forEach(it => incoming.push({ ...it, domain: it.domain || dom, priceStatus: normalizePriceStatus(it) }));
    });
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      const st = tx.objectStore(STORE_ITEMS);
      incoming.forEach(it => st.put(it));
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    await loadAll();
    return incoming.length;
  }

  function exportDomainMap() {
    const map = {};
    DOMAINS.forEach(d => { map[d.id] = []; });
    items.forEach(it => {
      const dom = map[it.domain] ? it.domain : 'salvage';
      const clean = { ...it }; delete clean.photoDataUrl;
      map[dom].push(clean);
    });
    return map;
  }

  function query({ domain = 'all', search = '', source = '', priceFilter = 'all' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    const src = String(source || '').trim().toLowerCase();
    return items.filter(it => {
      if (domain !== 'all' && it.domain !== domain) return false;
      if (src && String(it.salvageSource || '').toLowerCase() !== src) return false;
      const ps = normalizePriceStatus(it);
      if (priceFilter === 'unpriced' && ps !== 'unpriced' && ps !== 'estimated') return false;
      if (priceFilter === 'verified' && ps !== 'verified' && ps !== 'ai') return false;
      if (!q) return true;
      const hay = [it.name, it.brand, it.modelNum, it.serialNum, it.barcode, it.subCategory, it.location, it.salvageSource, it.condition, it.notes, JSON.stringify(it.specs || {})].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function getValuationSummary() {
    const byDomain = {};
    DOMAINS.forEach(d => { byDomain[d.id] = { count: 0, units: 0, value: 0, verifiedValue: 0, estimatedValue: 0, unpricedCount: 0 }; });
    let grandTotal = 0, verifiedTotal = 0, estimatedTotal = 0, unpricedCount = 0, totalUnits = 0;
    items.forEach(it => {
      const q = Number(it.qty || 1), uv = Number(it.unitValue || 0), tv = q * uv;
      const ps = normalizePriceStatus(it);
      const b = byDomain[it.domain] || byDomain.salvage;
      b.count++; b.units += q; b.value += tv;
      if (ps === 'verified' || ps === 'ai') { b.verifiedValue += tv; verifiedTotal += tv; }
      else if (ps === 'estimated') { b.estimatedValue += tv; estimatedTotal += tv; }
      else { b.unpricedCount++; unpricedCount++; }
      grandTotal += tv; totalUnits += q;
    });
    return { byDomain, grandTotal, verifiedTotal, estimatedTotal, unpricedCount, totalItems: items.length, totalUnits };
  }

  function getSalvageBySource() {
    const map = new Map();
    items.filter(it => it.domain === 'salvage' && it.salvageSource).forEach(it => {
      const k = it.salvageSource.trim();
      if (!map.has(k)) map.set(k, { source: k, parts: [], totalValue: 0 });
      const e = map.get(k);
      const tv = Number(it.qty || 1) * Number(it.unitValue || 0);
      e.parts.push({ name: it.name, qty: it.qty || 1, value: tv });
      e.totalValue += tv;
    });
    return Array.from(map.values()).sort((a, b) => b.totalValue - a.totalValue);
  }

  function exportCsv(domain = 'all') {
    const rows = query({ domain });
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const header = ['ID', 'Domain', 'Category', 'Brand', 'Model', 'Serial', 'Barcode', 'Name', 'Qty', 'UnitValueUSD', 'TotalValueUSD', 'ReplacementUSD', 'PriceStatus', 'Condition', 'SalvageSource', 'Location', 'DimsMM', 'Specs', 'Has3DScan', 'Notes'];
    const lines = [header.join(',')];
    rows.forEach(it => {
      const tv = (Number(it.qty || 1) * Number(it.unitValue || 0)).toFixed(2);
      lines.push([
        it.id, it.domain, it.subCategory || '', it.brand || '', it.modelNum || '', it.serialNum || '', it.barcode || '',
        it.name, it.qty || 1, Number(it.unitValue || 0).toFixed(2), tv, Number(it.replacementValue || 0).toFixed(2),
        normalizePriceStatus(it), it.condition || '', it.salvageSource || '', it.location || '',
        Array.isArray(it.dimsMm) ? it.dimsMm.join('x') : '',
        Object.entries(it.specs || {}).map(([k, v]) => k + ':' + v).join('; '),
        it.glbDbKey ? 'Yes' : 'No', it.notes || ''
      ].map(esc).join(','));
    });
    return lines.join('\n');
  }

  function buildAiPrompt(domain = 'all', onlyUnpriced = false) {
    const rows = query({ domain, priceFilter: onlyUnpriced ? 'unpriced' : 'all' });
    const lines = [
      '=== TARDIS-OS ' + (onlyUnpriced ? 'AI VALUATION BATCH (APPRAISE THESE)' : (domain === 'all' ? 'COMPLETE DATABANK' : domain.toUpperCase())) + ' ===',
      'Items: ' + rows.length,
      ''
    ];
    rows.forEach(it => {
      const sp = Object.entries(it.specs || {}).map(([k, v]) => k + '=' + v).join(', ');
      const dm = Array.isArray(it.dimsMm) ? (' | Size: ' + it.dimsMm.join('x') + 'mm') : '';
      lines.push(
        '- id:' + it.id + ' | ' + (it.qty || 1) + 'x ' + [it.brand, it.modelNum, it.name].filter(Boolean).join(' ') +
        ' | Domain:' + it.domain + ' | Cond:' + (it.condition || 'Good') +
        ' | CurPrice:$' + Number(it.unitValue || 0).toFixed(2) + ' (' + normalizePriceStatus(it) + ')' +
        dm + (sp ? ' | Specs:' + sp : '') +
        (it.salvageSource ? ' | From:' + it.salvageSource : '') +
        (it.location ? ' | Loc:' + it.location : '')
      );
    });
    if (onlyUnpriced) {
      lines.push(
        '',
        'Return ONLY a JSON array appraising realistic US used/salvage unitValue and new replacementValue for each item ID above:',
        '[{"id":"...","unitValue":45.00,"replacementValue":99.00,"brand":"...","modelNum":"...","notes":"Used eBay/FB avg"}]'
      );
    } else {
      lines.push('', 'Using my inventory above, highlight highest-value tools/salvage, suggest projects or builds, and output a 3D Blueprint JSON if applicable.');
    }
    return lines.join('\n');
  }

  return {
    DOMAINS, loadAll, saveItem, deleteItem, applyPriceBatch, importDomainMap, exportDomainMap,
    query, getValuationSummary, getSalvageBySource, exportCsv, buildAiPrompt,
    isLoaded: () => loaded,
    getAll: () => items,
    getById: (id) => items.find(x => x.id === id) || null,
    findByBarcode: (code) => items.find(x => x.barcode && x.barcode === String(code)) || null
  };
}