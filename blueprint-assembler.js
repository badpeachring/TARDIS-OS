import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const UNIT_TO_M = { in: 0.0254, ft: 0.3048, mm: 0.001, cm: 0.01, m: 1.0 };

// === 2 BUILT-IN SHOP STORAGE STARTER BLUEPRINTS (TRUE LUMBER DIMENSIONS IN INCHES) ===
export const STARTER_BLUEPRINTS = [
  {
    id: 'bp_starter_rack_8ft',
    name: 'Heavy-Duty 8ft 2x4 Storage Rack',
    summary: '96" W x 24" D x 84" H • 6-leg anti-sag frame sized for 27-gal totes & parts bins.',
    units: 'in',
    hardware: [
      '2 lbs 3" Exterior Deck Screws (frame & legs)',
      '1 lb 1-5/8" Wood Screws (plywood decks)',
      '2x Wall Anchor L-Brackets (top rear safety tie-in)'
    ],
    parts: [
      // Step 1: 6 Vertical 2x4 Legs (84" tall, standing on Y=0 -> center Y=42)
      { label: 'Front-Left 2x4 Leg',   step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 84, 3.5], pos: [-47.25, 42,  10.25], note: 'Cut 6 legs to 84" square.' },
      { label: 'Front-Mid 2x4 Leg',    step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 84, 3.5], pos: [  0.00, 42,  10.25] },
      { label: 'Front-Right 2x4 Leg',  step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 84, 3.5], pos: [ 47.25, 42,  10.25] },
      { label: 'Rear-Left 2x4 Leg',    step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 84, 3.5], pos: [-47.25, 42, -10.25] },
      { label: 'Rear-Mid 2x4 Leg',     step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 84, 3.5], pos: [  0.00, 42, -10.25] },
      { label: 'Rear-Right 2x4 Leg',   step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 84, 3.5], pos: [ 47.25, 42, -10.25] },

      // Step 2: Bottom (Y=6") & Top (Y=70") 2x4 Shelf Perimeter Frames
      { label: 'Lvl 1 Front Rail',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0,  6,  11.25], note: 'Screw front/rear 96" rails flush to leg faces at 6" & 70".' },
      { label: 'Lvl 1 Rear Rail',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0,  6, -11.25] },
      { label: 'Lvl 1 Left Cleat',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [-45.75, 6, 0] },
      { label: 'Lvl 1 Mid Cleat',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [  0.00, 6, 0] },
      { label: 'Lvl 1 Right Cleat',    step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [ 45.75, 6, 0] },
      { label: 'Lvl 4 Front Rail',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0, 70,  11.25] },
      { label: 'Lvl 4 Rear Rail',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0, 70, -11.25] },
      { label: 'Lvl 4 Left Cleat',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [-45.75, 70, 0] },
      { label: 'Lvl 4 Mid Cleat',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [  0.00, 70, 0] },
      { label: 'Lvl 4 Right Cleat',    step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [ 45.75, 70, 0] },

      // Step 3: Middle 2x4 Shelf Frames (Y=28" & Y=49" — 22" tote clearance)
      { label: 'Lvl 2 Front Rail',     step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0, 28,  11.25], note: 'Attach middle rails at 28" and 49" for 27-gal tote clearance.' },
      { label: 'Lvl 2 Rear Rail',      step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0, 28, -11.25] },
      { label: 'Lvl 2 Left Cleat',     step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [-45.75, 28, 0] },
      { label: 'Lvl 2 Mid Cleat',      step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [  0.00, 28, 0] },
      { label: 'Lvl 2 Right Cleat',    step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [ 45.75, 28, 0] },
      { label: 'Lvl 3 Front Rail',     step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0, 49,  11.25] },
      { label: 'Lvl 3 Rear Rail',      step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [96, 3.5, 1.5], pos: [0, 49, -11.25] },
      { label: 'Lvl 3 Left Cleat',     step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [-45.75, 49, 0] },
      { label: 'Lvl 3 Mid Cleat',      step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [  0.00, 49, 0] },
      { label: 'Lvl 3 Right Cleat',    step: 3, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 21], pos: [ 45.75, 49, 0] },

      // Step 4: Four 3/4" Plywood Shelf Decks (Rip 2 sheets of 4x8 in half!)
      { label: 'Shelf 1 Plywood Deck', step: 4, material: 'plywood', bomGroup: '3/4" Plywood', size: [96, 0.75, 24], pos: [0,  8.125, 0], note: 'Rip two 4x8 sheets cleanly down the middle (24" x 96" each).' },
      { label: 'Shelf 2 Plywood Deck', step: 4, material: 'plywood', bomGroup: '3/4" Plywood', size: [96, 0.75, 24], pos: [0, 30.125, 0] },
      { label: 'Shelf 3 Plywood Deck', step: 4, material: 'plywood', bomGroup: '3/4" Plywood', size: [96, 0.75, 24], pos: [0, 51.125, 0] },
      { label: 'Shelf 4 Plywood Deck', step: 4, material: 'plywood', bomGroup: '3/4" Plywood', size: [96, 0.75, 24], pos: [0, 72.125, 0] },

      // Step 5: Loaded Totes & Hardware Bins (Visual Capacity Preview)
      { label: '27-Gal Heavy Tote',    step: 5, material: 'bin_black',  bomGroup: 'Storage Bins', size: [21, 14.5, 22], pos: [-34, 15.8, 0], note: 'Load heavy salvage & tools on bottom shelves, light bins up top.' },
      { label: '27-Gal Tote Lid',      step: 5, material: 'bin_yellow', bomGroup: 'Storage Bins', size: [21.6, 1.5, 22.6], pos: [-34, 23.6, 0] },
      { label: '27-Gal Heavy Tote',    step: 5, material: 'bin_black',  bomGroup: 'Storage Bins', size: [21, 14.5, 22], pos: [-11, 15.8, 0] },
      { label: '27-Gal Tote Lid',      step: 5, material: 'bin_yellow', bomGroup: 'Storage Bins', size: [21.6, 1.5, 22.6], pos: [-11, 23.6, 0] },
      { label: '27-Gal Heavy Tote',    step: 5, material: 'bin_black',  bomGroup: 'Storage Bins', size: [21, 14.5, 22], pos: [ 12, 15.8, 0] },
      { label: '27-Gal Tote Lid',      step: 5, material: 'bin_yellow', bomGroup: 'Storage Bins', size: [21.6, 1.5, 22.6], pos: [ 12, 23.6, 0] },
      { label: '27-Gal Heavy Tote',    step: 5, material: 'bin_black',  bomGroup: 'Storage Bins', size: [21, 14.5, 22], pos: [ 35, 15.8, 0] },
      { label: '27-Gal Tote Lid',      step: 5, material: 'bin_yellow', bomGroup: 'Storage Bins', size: [21.6, 1.5, 22.6], pos: [ 35, 23.6, 0] },
      { label: 'Fastener Bin (Blue)',  step: 5, material: 'bin_blue',   bomGroup: 'Storage Bins', size: [14, 10, 18],   pos: [-36, 56.5, 0] },
      { label: 'Fastener Bin (Blue)',  step: 5, material: 'bin_blue',   bomGroup: 'Storage Bins', size: [14, 10, 18],   pos: [-20, 56.5, 0] },
      { label: 'Electrical Bin (Red)', step: 5, material: 'bin_red',    bomGroup: 'Storage Bins', size: [14, 10, 18],   pos: [ -4, 56.5, 0] },
      { label: 'Electrical Bin (Red)', step: 5, material: 'bin_red',    bomGroup: 'Storage Bins', size: [14, 10, 18],   pos: [ 12, 56.5, 0] }
    ]
  },
  {
    id: 'bp_starter_bench_6ft',
    name: '6ft Salvage Workbench & Bin Wall',
    summary: '72" W x 30" D x 72" H • 36" counter height, lower tool deck, pegboard & overhead parts bins.',
    units: 'in',
    hardware: [
      '1.5 lbs 3" Deck Screws',
      '1 box 1-1/4" Screws (top & pegboard)',
      '1x 4ft LED Shop Light (under overhead shelf)'
    ],
    parts: [
      // Step 1: 4 Vertical Legs (35.25" front, 72" rear backboard posts)
      { label: 'Front-Left 2x4 Leg',   step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 35.25, 3.5], pos: [-35.25, 17.625,  13.25], note: 'Cut 2 front legs at 35.25" and 2 rear uprights at 72".' },
      { label: 'Front-Right 2x4 Leg',  step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 35.25, 3.5], pos: [ 35.25, 17.625,  13.25] },
      { label: 'Rear-Left Upright',    step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 72.0,  3.5], pos: [-35.25, 36.0,   -13.25] },
      { label: 'Rear-Right Upright',   step: 1, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 72.0,  3.5], pos: [ 35.25, 36.0,   -13.25] },
      // Step 2: Benchtop & Lower Shelf Frames
      { label: 'Top Front Apron',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [72, 3.5, 1.5], pos: [0, 33.5,  14.25], note: 'Square the top frame at 33.5" and lower shelf frame at 8".' },
      { label: 'Top Rear Apron',       step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [72, 3.5, 1.5], pos: [0, 33.5, -14.25] },
      { label: 'Top Left Cross',       step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 27], pos: [-33.75, 33.5, 0] },
      { label: 'Top Center Joist',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 27], pos: [  0.00, 33.5, 0] },
      { label: 'Top Right Cross',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 27], pos: [ 33.75, 33.5, 0] },
      { label: 'Lower Front Rail',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [72, 3.5, 1.5], pos: [0,  8.0,  14.25] },
      { label: 'Lower Rear Rail',      step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [72, 3.5, 1.5], pos: [0,  8.0, -14.25] },
      { label: 'Lower Left Cross',     step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 27], pos: [-33.75, 8.0, 0] },
      { label: 'Lower Right Cross',    step: 2, material: 'lumber', bomGroup: '2x4 Lumber', size: [1.5, 3.5, 27], pos: [ 33.75, 8.0, 0] },
      // Step 3: Plywood Worktop & Lower Deck
      { label: '3/4" Plywood Worktop', step: 3, material: 'plywood', bomGroup: '3/4" Plywood', size: [72, 0.75, 30], pos: [0, 35.625, 0], note: 'Fasten 30"x72" worktop flush to front apron.' },
      { label: 'Lower Tool Deck',      step: 3, material: 'plywood', bomGroup: '3/4" Plywood', size: [72, 0.75, 26], pos: [0, 10.125, 0] },
      // Step 4: Pegboard Tool Wall & Overhead Bin Shelf
      { label: 'Pegboard Back Wall',   step: 4, material: 'pegboard', bomGroup: 'Pegboard',     size: [72, 32, 0.5],  pos: [0, 52.0, -12.0], note: 'Mount pegboard across rear uprights + top bin shelf at 68".' },
      { label: 'Overhead Shelf Rail',  step: 4, material: 'lumber',   bomGroup: '2x4 Lumber',   size: [72, 3.5, 1.5], pos: [0, 67.5, -14.25] },
      { label: 'Overhead Bin Shelf',   step: 4, material: 'plywood',  bomGroup: '3/4" Plywood', size: [72, 0.75, 12], pos: [0, 69.625, -8.5] },
      // Step 5: Overhead Parts Bins
      { label: 'Screw Bin #1',         step: 5, material: 'bin_blue',   bomGroup: 'Storage Bins', size: [12, 8, 10], pos: [-26, 74.0, -8.5], note: 'Store labeled mystery screw boxes & fuses up top!' },
      { label: 'Screw Bin #2',         step: 5, material: 'bin_blue',   bomGroup: 'Storage Bins', size: [12, 8, 10], pos: [-10, 74.0, -8.5] },
      { label: 'Fuse Bin #3',          step: 5, material: 'bin_red',    bomGroup: 'Storage Bins', size: [12, 8, 10], pos: [  6, 74.0, -8.5] },
      { label: 'Salvage Bin #4',       step: 5, material: 'bin_yellow', bomGroup: 'Storage Bins', size: [12, 8, 10], pos: [ 22, 74.0, -8.5] }
    ]
  }
];

export const AI_BLUEPRINT_PROMPT_TEMPLATE = `Design a custom 3D shop storage blueprint for my space:
- Available Space (W x D x H): [ENTER YOUR WALL SIZE, e.g. 72" W x 24" D x 84" H]
- What I need to store: [e.g. heavy tools, 27-gal totes, lumber, screw bins]
- Preferred material: 2x4 lumber & 3/4" plywood (or steel)

Return ONLY valid JSON using this exact TARDIS-OS Blueprint schema (units in "in", pos is part CENTER in inches, Y=0 is the floor):
{
  "name": "My Custom Storage Unit",
  "summary": "Brief dimensions & capacity",
  "units": "in",
  "hardware": ["1 lb 3in deck screws"],
  "parts": [
    { "label": "Front-Left 2x4 Leg", "step": 1, "material": "lumber", "bomGroup": "2x4 Lumber", "size": [1.5, 84, 3.5], "pos": [-35.25, 42, 10.25], "rot": [0,0,0], "note": "Step 1 tip" }
  ]
}
Valid materials: lumber, plywood, pegboard, steel, dark_metal, wood, bin_black, bin_blue, bin_yellow, bin_red, copper, pcb, glass.`;

let cachedMats = null;
function makeWoodCanvasTex(base, grain, isPly) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d'); ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = grain; ctx.lineWidth = isPly ? 1.5 : 2.5;
    ctx.beginPath(); const y = (i / 60) * 256; ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 6, 170, y - Math.cos(i) * 6, 256, y); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.userData = { shared: true }; return t;
}
function makePegboardTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#7c5533'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1c1209';
  for (let y = 16; y < 256; y += 32) for (let x = 16; x < 256; x += 32) { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3); t.userData = { shared: true }; return t;
}
function getMats() {
  if (cachedMats) return cachedMats;
  cachedMats = {
    lumber:     new THREE.MeshStandardMaterial({ map: makeWoodCanvasTex('#d4a36a', 'rgba(120,72,24,0.22)', false), roughness: 0.78 }),
    plywood:    new THREE.MeshStandardMaterial({ map: makeWoodCanvasTex('#e2c290', 'rgba(130,85,35,0.16)', true),  roughness: 0.72 }),
    wood:       new THREE.MeshStandardMaterial({ map: makeWoodCanvasTex('#8b5a2b', 'rgba(40,20,6,0.28)', false),    roughness: 0.68 }),
    pegboard:   new THREE.MeshStandardMaterial({ map: makePegboardTex(), roughness: 0.85 }),
    steel:      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.82 }),
    dark_metal: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 }),
    copper:     new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.30, metalness: 0.88 }),
    pcb:        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.25 }),
    glass:      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, roughness: 0.1 }),
    bin_black:  new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55, metalness: 0.12 }),
    bin_yellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.48, metalness: 0.10 }),
    bin_blue:   new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.48, metalness: 0.10 }),
    bin_red:    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.10 }),
    activeGlow: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.28 }),
    futureGhost:new THREE.MeshBasicMaterial({ color: 0x64748b, wireframe: true, transparent: true, opacity: 0.24 })
  };
  return cachedMats;
}

export function computeCutList(bp) {
  if (!bp || !Array.isArray(bp.parts)) return { groups: [], lumber8ft: 0, plySheets: 0, hardware: [], text: '' };
  const u = bp.units || 'in';
  const toIn = (UNIT_TO_M[u] || 0.0254) / 0.0254;
  const map = new Map();
  let totalLumberIn = 0, totalPlySqIn = 0;

  bp.parts.forEach(p => {
    const sz = Array.isArray(p.size) ? p.size.map(v => +(Number(v || 1) * toIn).toFixed(2)) : [1, 1, 1];
    const sorted = [...sz].sort((a, b) => a - b);
    const grp = p.bomGroup || (p.material || 'part').toUpperCase();
    const key = grp + '::' + sorted.join('x');
    if (!map.has(key)) map.set(key, { grp, dims: sorted, qty: 0, sampleLabel: p.label || grp });
    map.get(key).qty++;
    if (p.material === 'lumber' || grp.toLowerCase().includes('2x4') || grp.toLowerCase().includes('lumber')) {
      totalLumberIn += sorted[2];
    }
    if (p.material === 'plywood' || grp.toLowerCase().includes('plywood')) {
      totalPlySqIn += sorted[1] * sorted[2];
    }
  });
  const groups = [...map.values()].sort((a, b) => a.grp.localeCompare(b.grp) || b.dims[2] - a.dims[2]);
  const lumber8ft = totalLumberIn > 0 ? Math.ceil((totalLumberIn * 1.10) / 96) : 0;
  const plySheets = totalPlySqIn > 0 ? Math.ceil((totalPlySqIn * 1.05) / (48 * 96)) : 0;
  const hardware = Array.isArray(bp.hardware) ? bp.hardware : [];

  const lines = ['=== CUT & SHOPPING LIST: ' + (bp.name || 'Blueprint') + ' ===', bp.summary || '', ''];
  if (lumber8ft) lines.push('• BUY LUMBER: ~' + lumber8ft + 'x standard 8ft boards (includes 10% cut buffer)');
  if (plySheets) lines.push('• BUY PLYWOOD: ~' + plySheets + 'x 4ft x 8ft sheets');
  if (hardware.length) { lines.push('', 'HARDWARE:'); hardware.forEach(h => lines.push('  - ' + h)); }
  lines.push('', 'EXACT CUTS & PARTS:');
  groups.forEach(g => lines.push(`  - ${g.qty}x [${g.grp}] ${g.dims[0]}" × ${g.dims[1]}" × ${g.dims[2]}" (${g.sampleLabel})`));
  return { groups, lumber8ft, plySheets, hardware, text: lines.join('\n') };
}

export function createBlueprintAssembler({ scene, databank, readAssetBuffer, cloudVault, onSound, onStatus, onSyncCloud }) {
  const rootGroup = new THREE.Group(); scene.add(rootGroup);
  const gltfLoader = new GLTFLoader();
  let savedBlueprints = [];
  let activeBp = null;
  let activeMeshGroup = null;
  let partRecords = []; // { mesh, origMat, homePos, explodeVec, step, label, note }
  let wirePulses = [];
  let curScaleMode = '1to1'; // '1to1' | 'mini'
  let curStep = 0; // 0 = Show ALL solid; 1..maxStep = Step-by-Step Guide
  let maxStep = 1;
  let explodeTarget = 0, explodeCur = 0, xrayOn = false;
  let selectedIdx = 0;

  function getAllBlueprints() {
    const custom = savedBlueprints.map(r => r.blueprintData).filter(Boolean);
    return [...STARTER_BLUEPRINTS, ...custom];
  }
  async function reloadSaved() {
    if (!databank) return;
    if (!databank.isLoaded()) await databank.loadAll();
    savedBlueprints = databank.query({ domain: 'blueprints' });
  }
  async function saveBlueprintToDatabank(bpObj) {
    if (!databank) return bpObj;
    const id = bpObj.id || ('bp_' + Date.now().toString(36));
    const cleanBp = { ...bpObj, id };
    const cut = computeCutList(cleanBp);
    const rec = {
      id, name: cleanBp.name || 'Custom Blueprint', domain: 'blueprints', subCategory: 'storage_3d',
      qty: 1, unitValue: 0, priceStatus: 'unpriced', condition: 'Plan',
      notes: (cleanBp.summary || '') + (cut.lumber8ft ? (' | ' + cut.lumber8ft + 'x 8ft lumber') : ''),
      blueprintData: cleanBp, updatedAt: Date.now()
    };
    await databank.saveItem(rec);
    await reloadSaved();
    onSyncCloud?.();
    return cleanBp;
  }
  async function deleteBlueprint(bpId) {
    if (!databank || bpId.startsWith('bp_starter_')) return false;
    await databank.deleteItem(bpId);
    await reloadSaved();
    onSyncCloud?.();
    return true;
  }

  function clearActive() {
    if (activeMeshGroup) {
      rootGroup.remove(activeMeshGroup);
      activeMeshGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      activeMeshGroup = null;
    }
    partRecords = []; wirePulses = []; activeBp = null; curStep = 0; explodeTarget = 0; explodeCur = 0;
  }

  function applyStepAndXray() {
    const M = getMats();
    partRecords.forEach(pr => {
      const isFuture = curStep > 0 && pr.step > curStep;
      const isCurrent = curStep > 0 && pr.step === curStep;
      pr.mesh.traverse(o => {
        if (!o.isMesh) return;
        if (isFuture) { o.material = M.futureGhost; }
        else if (isCurrent) { o.material = M.activeGlow; o.material.wireframe = xrayOn; }
        else {
          o.material = pr.origMat;
          if (o.material) o.material.wireframe = xrayOn;
        }
      });
    });
  }

  async function spawnBlueprint(bp, { spawnPos, rotY = 0, scaleMode = '1to1' } = {}) {
    if (!bp || !Array.isArray(bp.parts) || !bp.parts.length) throw new Error('Blueprint JSON needs a non-empty "parts" array.');
    clearActive();
    activeBp = bp;
    curScaleMode = scaleMode;
    const scaleU = UNIT_TO_M[bp.units || 'in'] || 0.0254;
    const M = getMats();
    const grp = new THREE.Group();
    const centerSum = new THREE.Vector3();
    maxStep = 1;

    // Precompute assembly center for auto-explode vectors
    bp.parts.forEach(p => {
      const pos = Array.isArray(p.pos) ? p.pos : [0, 0, 0];
      centerSum.add(new THREE.Vector3(pos[0] * scaleU, pos[1] * scaleU, pos[2] * scaleU));
      if ((p.step || 1) > maxStep) maxStep = p.step || 1;
    });
    centerSum.divideScalar(Math.max(1, bp.parts.length));

    for (let i = 0; i < bp.parts.length; i++) {
      const p = bp.parts[i];
      const sz = Array.isArray(p.size) ? p.size.map(v => Math.max(0.005, Number(v || 1) * scaleU)) : [0.2, 0.2, 0.2];
      const pos = Array.isArray(p.pos) ? p.pos : [0, 0, 0];
      const rot = Array.isArray(p.rot) ? p.rot : [0, 0, 0];
      const mat = (M[p.material] || M.lumber).clone();

      let obj = null;
      // Optional real .glb scan from Databank if specified!
      if (p.shape === 'glb' && (p.glbDbKey || p.partId) && readAssetBuffer) {
        try {
          const dbRec = p.partId ? databank?.getById?.(p.partId) : null;
          const key = p.glbDbKey || dbRec?.glbDbKey;
          const buf = key ? await readAssetBuffer(key) : null;
          if (buf) {
            obj = await new Promise(res => gltfLoader.parse(buf, '', g => res(g.scene), () => res(null)));
          }
        } catch {}
      }
      if (!obj) {
        let geo;
        if (p.shape === 'cylinder') geo = new THREE.CylinderGeometry(sz[0] / 2, sz[0] / 2, sz[1], 14);
        else if (p.shape === 'sphere') geo = new THREE.SphereGeometry(sz[0] / 2, 14, 12);
        else if (p.shape === 'cone') geo = new THREE.ConeGeometry(sz[0] / 2, sz[1], 14);
        else geo = new THREE.BoxGeometry(sz[0], sz[1], sz[2]);
        obj = new THREE.Mesh(geo, mat);
      }
      const home = new THREE.Vector3(pos[0] * scaleU, pos[1] * scaleU, pos[2] * scaleU);
      obj.position.copy(home);
      obj.rotation.set(THREE.MathUtils.degToRad(rot[0] || 0), THREE.MathUtils.degToRad(rot[1] || 0), THREE.MathUtils.degToRad(rot[2] || 0));
      grp.add(obj);

      let expV;
      if (Array.isArray(p.explode)) expV = new THREE.Vector3(p.explode[0] * scaleU, p.explode[1] * scaleU, p.explode[2] * scaleU);
      else {
        expV = home.clone().sub(centerSum);
        if (expV.lengthSq() < 0.001) expV.set(0, 0.35, 0);
        else expV.normalize().multiplyScalar(0.45 + ((p.step || 1) - 1) * 0.14);
      }
      partRecords.push({ mesh: obj, origMat: mat, homePos: home, explodeVec: expV, step: p.step || 1, label: p.label || ('Part #' + (i + 1)), note: p.note || '' });
    }

    // Optional Electrical / Mechanical Wires with animated energy pulse orbs
    if (Array.isArray(bp.wires)) {
      bp.wires.forEach(w => {
        const a = new THREE.Vector3((w.from?.[0] || 0) * scaleU, (w.from?.[1] || 0) * scaleU, (w.from?.[2] || 0) * scaleU);
        const b = new THREE.Vector3((w.to?.[0] || 0) * scaleU, (w.to?.[1] || 0) * scaleU, (w.to?.[2] || 0) * scaleU);
        const curve = new THREE.LineCurve3(a, b);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, (w.radius || 0.15) * scaleU, 6, false), new THREE.MeshBasicMaterial({ color: w.color || '#facc15' }));
        grp.add(tube);
        const pulse = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.012, (w.radius || 0.25) * scaleU * 1.8), 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        grp.add(pulse);
        wirePulses.push({ mesh: pulse, a, b, t: Math.random() });
      });
    }

    // Subtle footprint bounding outline on floor Y=0.01
    grp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(grp);
    const bSize = box.getSize(new THREE.Vector3()), bCen = box.getCenter(new THREE.Vector3());
    const fp = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(bSize.x, 0.01, bSize.z)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    fp.position.set(bCen.x, 0.01, bCen.z); grp.add(fp);

    const sc = scaleMode === 'mini' ? 0.22 : 1.0;
    grp.scale.setScalar(sc);
    if (spawnPos) grp.position.copy(spawnPos);
    grp.rotation.y = rotY;
    activeMeshGroup = grp;
    rootGroup.add(grp);
    curStep = 0; explodeTarget = 0; explodeCur = 0; xrayOn = false;
    applyStepAndXray();
    onSound?.(760, 0.1);
    onStatus?.('Blueprint: ' + bp.name + (scaleMode === 'mini' ? ' (20% Mini)' : ' (1:1 Life-Size)'));
    return { center: bCen.clone().multiplyScalar(sc).add(grp.position), size: bSize.clone().multiplyScalar(sc) };
  }

  function setScaleMode(mode) {
    curScaleMode = mode;
    if (activeMeshGroup) activeMeshGroup.scale.setScalar(mode === 'mini' ? 0.22 : 1.0);
    onSound?.(mode === 'mini' ? 680 : 440, 0.07);
  }
  function stepDelta(d) {
    if (!activeBp) return;
    if (d === 0) curStep = 0;
    else curStep = ((curStep + d) % (maxStep + 1) + (maxStep + 1)) % (maxStep + 1);
    applyStepAndXray();
    onSound?.(540 + curStep * 55, 0.06);
    onStatus?.(getStepSummary());
  }
  function adjustExplode(d) {
    explodeTarget = Math.max(0, Math.min(1, +(explodeTarget + d).toFixed(2)));
    onSound?.(520 + explodeTarget * 280, 0.05);
  }
  function toggleXray() { xrayOn = !xrayOn; applyStepAndXray(); onSound?.(620, 0.06); }
  function rotateBy(rad) { if (activeMeshGroup) activeMeshGroup.rotation.y += rad; onSound?.(580, 0.05); }
  function moveTo(pos, rotY) { if (!activeMeshGroup) return; activeMeshGroup.position.copy(pos); if (typeof rotY === 'number') activeMeshGroup.rotation.y = rotY; onSound?.(660, 0.07); }
  function cycleCatalog(dir) {
    const list = getAllBlueprints();
    selectedIdx = (selectedIdx + dir + list.length) % list.length;
    onSound?.(520, 0.05);
    return list[selectedIdx];
  }
  function getSelectedCatalogBp() {
    const list = getAllBlueprints();
    return list[selectedIdx % list.length] || STARTER_BLUEPRINTS[0];
  }
  function getStepSummary() {
    if (!activeBp) return 'No active blueprint';
    if (curStep === 0) return 'ALL STEPS SOLID (' + activeBp.parts.length + ' parts)';
    const ps = partRecords.filter(p => p.step === curStep);
    const tip = ps.find(p => p.note)?.note || (ps.length + ' parts highlighted');
    return 'STEP ' + curStep + '/' + maxStep + ': ' + tip;
  }
  function exportActiveGlb() {
    if (!activeMeshGroup || !activeBp) return onStatus?.('Spawn a blueprint first');
    const exp = new GLTFExporter();
    exp.parse(activeMeshGroup, res => {
      const blob = res instanceof ArrayBuffer ? new Blob([res], { type: 'model/gltf-binary' }) : new Blob([JSON.stringify(res)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (activeBp.name || 'blueprint').replace(/[^a-z0-9-_]+/gi, '_') + '.glb'; a.click();
      onStatus?.('Exported ' + activeBp.name + '.glb');
    }, () => onStatus?.('GLB export failed'), { binary: true });
  }

  function update(now, dt) {
    if (!activeMeshGroup) return;
    if (Math.abs(explodeCur - explodeTarget) > 0.001) {
      explodeCur += (explodeTarget - explodeCur) * Math.min(1, dt * 8);
      partRecords.forEach(pr => pr.mesh.position.copy(pr.homePos).addScaledVector(pr.explodeVec, explodeCur));
    }
    wirePulses.forEach(wp => {
      wp.t = (wp.t + dt * 0.75) % 1;
      wp.mesh.position.lerpVectors(wp.a, wp.b, wp.t);
    });
  }

  reloadSaved();
  return {
    rootGroup, reloadSaved, getAllBlueprints, saveBlueprintToDatabank, deleteBlueprint,
    spawnBlueprint, clearActive, setScaleMode, stepDelta, adjustExplode, toggleXray, rotateBy, moveTo,
    cycleCatalog, getSelectedCatalogBp, getStepSummary, exportActiveGlb, update,
    getActive: () => activeBp,
    getScaleMode: () => curScaleMode,
    getCurStep: () => curStep,
    getMaxStep: () => maxStep,
    getExplodePct: () => Math.round(explodeTarget * 100)
  };
}