// Standalone 6-Domain Inventory, Cash Valuation & Auto-Sort Databank
// Zero VR dependencies — reusable directly in a standalone Scanning App.

export const DOMAINS = [
  { id: 'tools',       label: 'Tools ($)',   short: 'Tools',   col: '#f59e0b', desc: 'Business tools, shop gear & replacement valuation' },
  { id: 'salvage',     label: 'Salvage',     short: 'Salvage', col: '#22d3ee', desc: 'Motors, fuses, bolts, PCBs & appliance teardowns' },
  { id: 'pantry',      label: 'Pantry',      short: 'Pantry',  col: '#34d399', desc: 'Food stock, dry goods, canned & freezer inventory' },
  { id: 'world_props', label: 'World Props', short: 'Props',   col: '#c084fc', desc: 'Downloaded 3D models, furniture & Eden/VR decor' },
  { id: 'worlds',      label: 'Worlds',      short: 'Worlds',  col: '#38bdf8', desc: 'Full 3D room scans & enterable spaces' },
  { id: 'blueprints',  label: 'Blueprints',  short: 'Plans',   col: '#f472b6', desc: 'AI-generated assembly JSONs & recipes' }
];

const DB_NAME = 'tardis_databank_v1';
const STORE_NAME = 'items';

// Reference salvage & replacement cash value estimator (USD) when user leaves $ blank
const VALUE_HINTS = [
  [/control board|mainboard|motherboard|inverter board/i, 65, 'electronics'],
  [/gpu|graphics card|video card/i, 95, 'computer'],
  [/power supply|atx psu|psu/i, 32, 'electrical'],
  [/drive motor|dryer motor|washer motor|induction motor|blower motor/i, 48, 'motor'],
  [/stepper motor|dc motor|servo/i, 16, 'motor'],
  [/heating element|heater coil/i, 28, 'appliance'],
  [/magnetron/i, 30, 'appliance'],
  [/transformer|microwave transformer|mot\b/i, 26, 'electrical'],
  [/compressor/i, 55, 'appliance'],
  [/copper wire|copper coil|romex|wiring harness/i, 18, 'wiring'],
  [/relay|contactor|solenoid/i, 11, 'electrical'],
  [/thermal fuse|blade fuse|fuse block|fuse/i, 4.5, 'electrical'],
  [/capacitor|run cap|start cap/i, 9, 'electrical'],
  [/thermistor|thermostat|timer switch|door switch/i, 14, 'appliance'],
  [/idler pulley|belt|drum roller|blower wheel/i, 13, 'mechanical'],
  [/cooling fan|120mm fan|exhaust fan|fan/i, 8, 'cooling'],
  [/heatsink|aluminum/i, 7, 'metal'],
  [/ssd|nvme|hard drive|hdd|ram\b|ddr/i, 24, 'computer'],
  [/impact driver|hammer drill|cordless drill|circular saw|miter saw|angle grinder/i, 115, 'power_tool'],
  [/table saw|generator|air compressor|welder/i, 340, 'heavy_tool'],
  [/multimeter|oscilloscope|soldering station/i, 45, 'diagnostic'],
  [/socket set|wrench set|ratchet/i, 55, 'hand_tool'],
  [/wrench|pliers|screwdriver|hammer|level|tape measure/i, 16, 'hand_tool'],
  [/bolt|screw|nut|washer|lag|fastener|anchor/i, 0.35, 'fasteners'],
  [/beans|soup|corn|tomato|tuna|chili|canned/i, 1.65, 'canned'],
  [/rice|pasta|flour|oats|sugar|oil/i, 4.25, 'dry_goods'],
  [/chicken|beef|pork|steak|frozen/i, 8.50, 'freezer']
];

const TOOL_WORDS = /\b(drill|driver|saw|grinder|wrench|ratchet|socket|pliers|hammer|multimeter|welder|compressor|generator|sander|router|clamp|level|ladder|torch|soldering|dewalt|milwaukee|makita|ryobi|craftsman|snap-on|klein|bosch)\b/i;
const PANTRY_WORDS = /\b(beans|rice|pasta|flour|sugar|salt|oil|soup|canned|tuna|chicken|beef|pork|coffee|tea|oats|cereal|spice|sauce|broth|milk|butter|frozen|pantry|oz|lb)\b/i;
const SALVAGE_WORDS = /\b(fuse|bolt|screw|nut|washer|motor|relay|capacitor|resistor|wire|cable|psu|pcb|board|switch|bearing|pulley|belt|heater|element|fan|heatsink|sensor|thermistor|copper|dryer|washer|fridge|microwave|salvage|m[2-9]|m1[0-6]|\d+a\b|\d+v\b)\b/i;
const WORLD_WORDS = /\b(room|house|shop|barn|garage|loft|cave|yard|floorplan|building|environment)\b/i;

export function estimateItemValue(text = '') {
  for (const [rx, val, sub] of VALUE_HINTS) {
    if (rx.test(text)) return { unitValue: val, subCategory: sub, estimated: true };
  }
  return { unitValue: 0, subCategory: 'general', estimated: true };
}

export function parseQuickInput(rawText, lockedDomain = 'auto') {
  let txt = String(rawText || '').trim();
  if (!txt) return null;

  // Extract @ Property Location (e.g. @ Shop > Red Cab > Drawer 2)
  let location = '';
  const locM = txt.match(/@\s*([^$]+)$/i);
  if (locM) { location = locM[1].trim(); txt = txt.slice(0, locM.index).trim(); }

  // Extract explicit cash value ($12.50 or $45)
  let unitValue = null;
  const priceM = txt.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (priceM) { unitValue = parseFloat(priceM[1]); txt = txt.replace(priceM[0], ' ').trim(); }

  // Extract Salvage Source (e.g. from Whirlpool Dryer)
  let salvageSource = '';
  const srcM = txt.match(/\bfrom\s+([a-z0-9#\-\s]{2,36})$/i);
  if (srcM) { salvageSource = srcM[1].trim(); txt = txt.slice(0, srcM.index).trim(); }

  // Extract Quantity (e.g. 4x or x4 or qty:4)
  let qty = 1;
  const qtyLead = txt.match(/^(\d+)\s*[xX]\s+/);
  if (qtyLead) { qty = Math.max(1, parseInt(qtyLead[1], 10)); txt = txt.slice(qtyLead[0].length).trim(); }
  else {
    const qtyEnd = txt.match(/\b(?:qty[:=]?\s*|[xX])(\d+)\b/i);
    if (qtyEnd) { qty = Math.max(1, parseInt(qtyEnd[1], 10)); txt = txt.replace(qtyEnd[0], ' ').trim(); }
  }

  // Auto-extract technical specs
  const specs = {};
  const ampM = txt.match(/(\d+(?:\.\d+)?)\s*(?:a|amp|amps)\b/i); if (ampM) specs.amps = ampM[1] + 'A';
  const voltM = txt.match(/(\d+(?:\.\d+)?)\s*(?:v|volt|volts)\b/i); if (voltM) specs.volts = voltM[1] + 'V';
  const wattM = txt.match(/(\d+(?:\.\d+)?)\s*(?:w|watt|watts)\b/i); if (wattM) specs.watts = wattM[1] + 'W';
  const metricM = txt.match(/\b(M\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?)\b/i); if (metricM) specs.thread = metricM[1].toUpperCase();
  const saeM = txt.match(/\b(\d+\/\d+-\d+)\b/); if (saeM) specs.thread = saeM[1];
  const wtM = txt.match(/(\d+(?:\.\d+)?)\s*(oz|lb|lbs|kg|g|ml|l)\b/i); if (wtM) specs.measure = wtM[1] + ' ' + wtM[2].toLowerCase();

  const cleanName = txt.replace(/\s+/g, ' ').trim() || 'Unnamed Item';
  const est = estimateItemValue(cleanName + ' ' + salvageSource);

  // Auto-determine domain if not locked
  let domain = lockedDomain;
  if (!domain || domain === 'auto' || domain === 'all') {
    if (salvageSource) domain = 'salvage';
    else if (TOOL_WORDS.test(cleanName)) domain = 'tools';
    else if (PANTRY_WORDS.test(cleanName)) domain = 'pantry';
    else if (SALVAGE_WORDS.test(cleanName)) domain = 'salvage';
    else if (WORLD_WORDS.test(cleanName)) domain = 'worlds';
    else domain = 'salvage';
  }

  const finalUnit = unitValue !== null ? unitValue : est.unitValue;
  return {
    id: 'db_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    name: cleanName,
    domain,
    subCategory: est.subCategory,
    qty,
    unitValue: +Number(finalUnit || 0).toFixed(2),
    valueEstimated: unitValue === null,
    condition: domain === 'salvage' ? 'Salvaged' : 'Good',
    salvageSource,
    location,
    specs,
    notes: '',
    glbDbKey: '',
    glbDriveId: '',
    glbMeta: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const st = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        st.createIndex('domain', 'domain', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function createDatabank() {
  let items = [];
  let loaded = false;

  async function loadAll() {
    try {
      const db = await openDb();
      items = await new Promise((res, rej) => {
        const r = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
        r.onsuccess = () => res(Array.isArray(r.result) ? r.result : []);
        r.onerror = () => rej(r.error);
      });
      items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      loaded = true;
    } catch { items = []; }
    return items;
  }

  async function saveItem(item) {
    const rec = { ...item, updatedAt: Date.now(), createdAt: item.createdAt || Date.now() };
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(rec);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    const idx = items.findIndex(x => x.id === rec.id);
    if (idx !== -1) items[idx] = rec; else items.unshift(rec);
    return rec;
  }

  async function deleteItem(id) {
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    items = items.filter(x => x.id !== id);
    return true;
  }

  async function importDomainMap(domainMap) {
    if (!domainMap || typeof domainMap !== 'object') return 0;
    const incoming = [];
    Object.keys(domainMap).forEach(dom => {
      if (Array.isArray(domainMap[dom])) domainMap[dom].forEach(it => incoming.push({ ...it, domain: it.domain || dom }));
    });
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const st = tx.objectStore(STORE_NAME);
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
      map[dom].push(it);
    });
    return map;
  }

  function query({ domain = 'all', search = '', source = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    const src = String(source || '').trim().toLowerCase();
    return items.filter(it => {
      if (domain !== 'all' && it.domain !== domain) return false;
      if (src && String(it.salvageSource || '').toLowerCase() !== src) return false;
      if (!q) return true;
      const hay = [it.name, it.subCategory, it.location, it.salvageSource, it.condition, it.notes, JSON.stringify(it.specs || {})].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function getValuationSummary() {
    const byDomain = {};
    DOMAINS.forEach(d => { byDomain[d.id] = { count: 0, units: 0, value: 0 }; });
    let grandTotal = 0, totalUnits = 0;
    items.forEach(it => {
      const q = Number(it.qty || 1), uv = Number(it.unitValue || 0), tv = q * uv;
      const b = byDomain[it.domain] || byDomain.salvage;
      b.count++; b.units += q; b.value += tv;
      grandTotal += tv; totalUnits += q;
    });
    return { byDomain, grandTotal, totalItems: items.length, totalUnits };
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
    const header = ['ID', 'Domain', 'Category', 'Name', 'Qty', 'UnitValueUSD', 'TotalValueUSD', 'Estimated', 'Condition', 'SalvageSource', 'Location', 'Specs', 'Has3DScan', 'Notes'];
    const lines = [header.join(',')];
    rows.forEach(it => {
      const tv = (Number(it.qty || 1) * Number(it.unitValue || 0)).toFixed(2);
      lines.push([
        it.id, it.domain, it.subCategory || '', it.name, it.qty || 1,
        Number(it.unitValue || 0).toFixed(2), tv, it.valueEstimated ? 'Yes' : 'No',
        it.condition || '', it.salvageSource || '', it.location || '',
        Object.entries(it.specs || {}).map(([k, v]) => k + ':' + v).join('; '),
        it.glbDbKey ? 'Yes' : 'No', it.notes || ''
      ].map(esc).join(','));
    });
    return lines.join('\n');
  }

  function buildAiPrompt(domain = 'all') {
    const rows = query({ domain });
    const val = getValuationSummary();
    const label = domain === 'all' ? 'COMPLETE PROPERTY DATABANK' : domain.toUpperCase() + ' INVENTORY';
    const lines = [
      '=== TARDIS-OS ' + label + ' ===',
      'Total Records: ' + rows.length + ' | Estimated Total Value: $' + rows.reduce((s, r) => s + (Number(r.qty || 1) * Number(r.unitValue || 0)), 0).toFixed(2),
      ''
    ];
    rows.forEach(it => {
      const sp = Object.entries(it.specs || {}).map(([k, v]) => k + '=' + v).join(', ');
      lines.push(
        '- [' + it.id + '] ' + (it.qty || 1) + 'x ' + it.name +
        ' | $' + Number(it.unitValue || 0).toFixed(2) + ' ea' +
        (it.domain ? ' | ' + it.domain + '/' + (it.subCategory || 'general') : '') +
        (sp ? ' | Specs: ' + sp : '') +
        (it.salvageSource ? ' | From: ' + it.salvageSource : '') +
        (it.location ? ' | Loc: ' + it.location : '') +
        (it.glbDbKey ? ' | [3D .GLB ATTACHED]' : '')
      );
    });
    lines.push('', 'Using my inventory above, tell me the highest-value items, what useful projects or meals I can build, and output a 3D Blueprint JSON if applicable.');
    return lines.join('\n');
  }

  return {
    DOMAINS, loadAll, saveItem, deleteItem, importDomainMap, exportDomainMap,
    query, getValuationSummary, getSalvageBySource, exportCsv, buildAiPrompt,
    isLoaded: () => loaded,
    getAll: () => items,
    getById: (id) => items.find(x => x.id === id) || null
  };
}