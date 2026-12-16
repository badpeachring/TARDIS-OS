import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { PREFAB_LIST } from './prefab-catalog.js?v=75';

const MOODS = {
  default:   { label: 'Default Room',     bg: null,     fog: null,     density: 0,      light: null,     intensity: 0 },
  candle:    { label: 'Warm Candlelit',   bg: 0x160d08, fog: 0x1a0f09, density: 0.018,  light: 0xffa94d, intensity: 1.4 },
  cyberpunk: { label: 'Cyberpunk Neon',   bg: 0x090418, fog: 0x130626, density: 0.015,  light: 0xec4899, intensity: 1.6 },
  moonlight: { label: 'Moonlit Mist',     bg: 0x071224, fog: 0x0b1c36, density: 0.016,  light: 0x7dd3fc, intensity: 1.4 },
  sunset:    { label: 'Golden Sunset',    bg: 0x26111c, fog: 0x3b1a22, density: 0.012,  light: 0xfb923c, intensity: 1.7 },
  void:      { label: 'Deep Space Void',  bg: 0x020308, fog: 0x020308, density: 0.008,  light: 0x818cf8, intensity: 1.1 }
};

const ORB_COLORS = {
  gold:    { hex: 0xfde047, label: 'Warm Gold' },
  cyan:    { hex: 0x22d3ee, label: 'Cyber Cyan' },
  rose:    { hex: 0xf43f5e, label: 'Scarlet Rose' },
  emerald: { hex: 0x34d399, label: 'Emerald Glow' },
  violet:  { hex: 0xa78bfa, label: 'Ultraviolet' }
};

let _loader = null;
function getLoader() {
  if (!_loader) {
    _loader = new GLTFLoader();
    const d = new DRACOLoader();
    d.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    _loader.setDRACOLoader(d);
  }
  return _loader;
}

export function createScarletStudio({ graph, cloudVault, saveAssetBuffer, getSpaceKey, getHeadPose, getGroups, onRebuild, onAutoPush, onStatus, onSound }) {
  const $ = id => document.getElementById(id);
  let rippedParts = [];

  function setStatus(m) {
    if ($('scStatusLine')) $('scStatusLine').textContent = m;
    onStatus?.(m);
  }

  function collectPartsFromRoot(root, srcName) {
    const list = [];
    if (!root) return list;
    root.updateMatrixWorld(true);
    let idx = 0;
    root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.userData?.isButton || o.userData?.noPaint) return;
      const pos = o.geometry.attributes?.position;
      if (!pos || pos.count < 3) return;
      const tris = o.geometry.index ? Math.round(o.geometry.index.count / 3) : Math.round(pos.count / 3);
      list.push({
        id: 'part_' + idx++,
        name: (o.name || (srcName + ' Part ' + idx)).slice(0, 26),
        tris,
        mesh: o,
        source: srcName
      });
    });
    return list;
  }

  async function ripPartToLibrary(part) {
    setStatus('✂️ Exporting ' + part.name + ' as standalone .GLB...');
    const clone = part.mesh.clone();
    clone.geometry = part.mesh.geometry.clone();
    clone.material = Array.isArray(part.mesh.material) ? part.mesh.material.map(m => m.clone()) : part.mesh.material.clone();
    clone.position.set(0, 0, 0); clone.rotation.set(0, 0, 0); clone.scale.set(1, 1, 1);
    const wrap = new THREE.Group(); wrap.add(clone);
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(wrap);
    const c = box.getCenter(new THREE.Vector3());
    clone.position.set(-c.x, -box.min.y, -c.z);
    const exp = new GLTFExporter();
    const buf = await new Promise((res, rej) => exp.parse(wrap, out => res(out instanceof ArrayBuffer ? out : null), rej, { binary: true }));
    if (!buf) throw new Error('Binary GLB export failed');
    const key = 'rip_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 99);
    await saveAssetBuffer(key, buf);
    let fid = '';
    if (cloudVault?.hasDriveToken?.()) {
      try { fid = await cloudVault.uploadGlbToDrive('rip_' + part.name.replace(/[^a-z0-9_-]+/gi, '_') + '.glb', buf); } catch {}
    }
    const prop = graph.addCustomProp({ name: part.name, dbKey: key, driveFileId: fid, scale: 1.2 });
    await onAutoPush?.();
    onSound?.(780, 0.09, 'triangle');
    setStatus('✅ Ripped ' + prop.name + ' -> Added to BUILDS > MY .GLBS!');
    return prop;
  }

  function saveCurrentRoomAsGroup(groupName) {
    const sk = getSpaceKey();
    const props = ((graph.getProps ? graph.getProps(sk) : (graph.getSpaceEdits?.(sk)?.props || [])) || []).filter(p => p.type === 'prefab' || p.type === 'glb_prop');
    if (!props.length) { setStatus('Drop at least 1 Build Menu object in this room before grouping.'); return null; }
    let cx = 0, cy = 0, cz = 0;
    props.forEach(p => { cx += p.pos[0]; cy += p.pos[1]; cz += p.pos[2]; });
    cx /= props.length; cy /= props.length; cz /= props.length;
    const rel = props.map(p => ({
      type: p.type, prefabId: p.prefabId || '', name: p.name || '', dbKey: p.dbKey || '', driveFileId: p.driveFileId || '', url: p.url || '', scale: p.scale || 1.2,
      dx: +(p.pos[0] - cx).toFixed(2), dy: +(p.pos[1] - cy).toFixed(2), dz: +(p.pos[2] - cz).toFixed(2), rotY: p.rotY || 0
    }));
    const grp = graph.savePrefabGroup(groupName || ('Build Stamp ' + (graph.getPrefabGroups().length + 1)), rel);
    onAutoPush?.(); onSound?.(720, 0.09, 'triangle');
    setStatus('🧱 Saved ' + grp.name + ' (' + rel.length + ' objects) as a reusable stamp!');
    render();
    return grp;
  }

  function stampPrefabGroup(groupId) {
    const grp = graph.getPrefabGroups().find(g => g.id === groupId);
    if (!grp) return;
    const sk = getSpaceKey();
    const pose = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(0, 0, -1) };
    const d = pose.dir.clone(); d.y = 0; if (d.lengthSq() < 0.001) d.set(0, 0, -1); d.normalize();
    const bx = pose.pos.x + d.x * 3.0, by = Math.max(-20, pose.pos.y - 1.45), bz = pose.pos.z + d.z * 3.0;
    grp.items.forEach(it => {
      graph.addProp(sk, {
        type: it.type, prefabId: it.prefabId, name: it.name, dbKey: it.dbKey, driveFileId: it.driveFileId, url: it.url, scale: it.scale,
        pos: [+(bx + it.dx).toFixed(2), +(by + it.dy).toFixed(2), +(bz + it.dz).toFixed(2)], rotY: it.rotY || 0
      });
    });
    onRebuild?.(); onAutoPush?.(); onSound?.(820, 0.1, 'triangle');
    setStatus('🧱 Stamped ' + grp.name + ' (' + grp.items.length + ' items)!');
  }

  function spawnSmartArray({ itemValue, shape = 'circle', count = 6, spacing = 3.2 }) {
    const sk = getSpaceKey();
    const n = Math.max(2, Math.min(16, parseInt(count, 10) || 6));
    const sp = Math.max(1.2, Math.min(14, parseFloat(spacing) || 3.2));
    const pose = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(0, 0, -1) };
    const fwd = pose.dir.clone(); fwd.y = 0; if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1); fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const flY = Math.max(-20, +(pose.pos.y - 1.45).toFixed(2));
    const isCustom = String(itemValue || '').startsWith('cp:');
    const cp = isCustom ? graph.getCustomProps().find(x => x.id === itemValue.slice(3)) : null;
    const prefabId = isCustom ? '' : (itemValue || 'lantern_post');
    if (isCustom && !cp) return setStatus('Pick a valid object for Smart Array.');
    const baseProps = isCustom
      ? { type: 'glb_prop', name: cp.name, dbKey: cp.dbKey, driveFileId: cp.driveFileId, url: cp.url, scale: cp.scale || 1.2 }
      : { type: 'prefab', prefabId };
    for (let i = 0; i < n; i++) {
      let px = pose.pos.x, pz = pose.pos.z, ry = 0;
      if (shape === 'circle') {
        const ang = (i / n) * Math.PI * 2;
        px = pose.pos.x + Math.cos(ang) * sp;
        pz = pose.pos.z + Math.sin(ang) * sp;
        ry = Math.atan2(pose.pos.x - px, pose.pos.z - pz);
      } else {
        const off = (i - (n - 1) / 2) * sp;
        px = pose.pos.x + fwd.x * 3.2 + right.x * off;
        pz = pose.pos.z + fwd.z * 3.2 + right.z * off;
        ry = Math.atan2(-fwd.x, -fwd.z);
      }
      graph.addProp(sk, { ...baseProps, pos: [+px.toFixed(2), flY, +pz.toFixed(2)], rotY: +ry.toFixed(2) });
    }
    onRebuild?.(); onAutoPush?.(); onSound?.(760, 0.1, 'triangle');
    setStatus('🧲 Spawned ' + n + ' items in a ' + shape + '!');
  }

  function setMood(moodId) {
    const sk = getSpaceKey();
    const cur = graph.getLighting(sk) || { mood: 'default', orbs: [] };
    cur.mood = MOODS[moodId] ? moodId : 'default';
    graph.setLighting(sk, cur);
    onRebuild?.(); onAutoPush?.();
    setStatus('🌤️ Lighting Mood: ' + (MOODS[cur.mood]?.label || cur.mood));
  }

  function dropGlowOrb(colorKey = 'gold') {
    const sk = getSpaceKey();
    const pose = getHeadPose?.() || { pos: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(0, 0, -1) };
    const c = ORB_COLORS[colorKey] || ORB_COLORS.gold;
    graph.addLightOrb(sk, {
      x: +(pose.pos.x + pose.dir.x * 2.2).toFixed(2),
      y: +(pose.pos.y + 0.55).toFixed(2),
      z: +(pose.pos.z + pose.dir.z * 2.2).toFixed(2),
      color: c.hex, label: c.label, intensity: 4.5
    });
    onRebuild?.(); onAutoPush?.(); onSound?.(860, 0.08, 'triangle');
    setStatus('💡 Dropped ' + c.label + ' Light Orb!');
  }

  function clearRoomLighting() {
    graph.clearLighting(getSpaceKey());
    onRebuild?.(); onAutoPush?.();
    setStatus('🌤️ Reset room lighting & removed glow orbs');
  }

  function mountLightingForSpace(spaceKey, editsGroup) {
    const cfg = graph.getLighting(spaceKey);
    if (!cfg) return;
    const scene = editsGroup?.parent;
    const m = MOODS[cfg.mood];
    if (m && m.bg !== null && scene) {
      scene.background = new THREE.Color(m.bg);
      scene.fog = new THREE.FogExp2(m.fog, m.density);
      const hemi = new THREE.HemisphereLight(m.light, 0x0b0f1a, m.intensity);
      editsGroup.add(hemi);
    }
    (cfg.orbs || []).forEach(o => {
      const g = new THREE.Group(); g.position.set(o.x, o.y, o.z);
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshBasicMaterial({ color: o.color || 0xfde047 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 8, 20), new THREE.MeshBasicMaterial({ color: o.color || 0xfde047 }));
      ring.rotation.x = Math.PI / 2;
      const pl = new THREE.PointLight(o.color || 0xfde047, o.intensity || 4.5, 16);
      g.add(sphere, ring, pl);
      editsGroup.add(g);
    });
  }

  function tryVoiceCommand(t) {
    if (/(lighting|mood|sky|atmosphere|make it)/.test(t)) {
      if (/candle|warm|cozy/.test(t)) { setMood('candle'); return 'Switched room lighting to Warm Candlelit mood.'; }
      if (/cyber|neon|pink/.test(t)) { setMood('cyberpunk'); return 'Switched room atmosphere to Cyberpunk Neon.'; }
      if (/moon|mist|night|blue/.test(t)) { setMood('moonlight'); return 'Switched room atmosphere to Moonlit Mist.'; }
      if (/sunset|golden|orange/.test(t)) { setMood('sunset'); return 'Switched room atmosphere to Golden Sunset.'; }
      if (/void|dark|space/.test(t)) { setMood('void'); return 'Switched room atmosphere to Deep Space Void.'; }
      if (/reset|default/.test(t)) { clearRoomLighting(); return 'Reset room atmosphere back to default.'; }
    }
    if (/(drop|spawn|add).*(glow orb|light orb|spotlight|floating light)/.test(t)) {
      const ck = Object.keys(ORB_COLORS).find(k => t.includes(k)) || 'gold';
      dropGlowOrb(ck);
      return 'Dropped a floating ' + ORB_COLORS[ck].label + ' light orb right in front of you!';
    }
    if (/(circle|ring|row|line up|array)/.test(t)) {
      const cntM = t.match(/\b(\d{1,2})\b/);
      const pHit = PREFAB_LIST.find(p => t.includes(p.name.toLowerCase()) || t.includes(p.id.replace('_', ' ')) || (p.id === 'lantern_post' && /lantern|lamp/.test(t)) || (p.id === 'neon_arch' && /arch|pillar/.test(t)) || (p.id === 'tree_planter' && /tree|planter/.test(t)));
      if (pHit) {
        const shape = /row|line/.test(t) ? 'line' : 'circle';
        const count = cntM ? parseInt(cntM[1], 10) : 6;
        spawnSmartArray({ itemValue: pHit.id, shape, count, spacing: 3.5 });
        return 'Arranged ' + count + ' ' + pHit.name + 's in a clean ' + shape + '!';
      }
    }
    if (/group.*(build|room|objects|items)|save.*stamp/.test(t)) {
      const g = saveCurrentRoomAsGroup('Voice Stamp');
      return g ? ('Saved your room layout as ' + g.name + '!') : 'Place at least one Build Menu object in this room first.';
    }
    return null;
  }

  function render() {
    const ripBox = $('scRipList');
    if (ripBox) {
      if (!rippedParts.length) {
        ripBox.innerHTML = `<div class='text-[10px] text-slate-400 p-2 bg-black/40 rounded-lg border border-slate-800'>Pick a .GLB file or tap <b>Scan Room .GLB</b> to list every sub-part you can rip out.</div>`;
      } else {
        ripBox.innerHTML = '';
        rippedParts.slice(0, 40).forEach(pt => {
          const row = document.createElement('div');
          row.className = 'p-1.5 rounded-lg bg-black/65 border border-slate-700 flex items-center justify-between gap-2';
          row.innerHTML = `<div class='min-w-0 flex-1'><div class='font-bold text-white text-[11px] truncate'>${pt.name}</div><div class='text-[9px] font-mono text-slate-400'>${pt.tris.toLocaleString()} tris • ${pt.source}</div></div>`;
          const b = document.createElement('button'); b.type = 'button'; b.className = 'px-2.5 py-1 rounded-lg bg-fuchsia-500 text-white font-black text-[10px] shrink-0'; b.textContent = '✂️ Rip';
          b.onclick = async () => { try { await ripPartToLibrary(pt); } catch (e) { setStatus('Rip err: ' + e.message); } };
          row.appendChild(b); ripBox.appendChild(row);
        });
      }
    }
    const grpBox = $('scGroupList');
    if (grpBox) {
      const grps = graph.getPrefabGroups();
      if (!grps.length) grpBox.innerHTML = `<div class='text-[10px] text-slate-400 p-2 bg-black/40 rounded-lg border border-slate-800'>Arrange objects in any room, name your layout above, and save it as a 1-tap Build Stamp.</div>`;
      else {
        grpBox.innerHTML = '';
        grps.forEach(g => {
          const row = document.createElement('div');
          row.className = 'p-2 rounded-xl bg-black/65 border border-emerald-500/40 flex items-center justify-between gap-2';
          row.innerHTML = `<div class='min-w-0 flex-1'><div class='font-black text-white text-xs truncate'>🧱 ${g.name}</div><div class='text-[9px] font-mono text-emerald-300'>${g.items.length} grouped objects</div></div>`;
          const st = document.createElement('button'); st.type = 'button'; st.className = 'px-2.5 py-1 rounded-lg bg-emerald-400 text-slate-950 font-black text-[10px]'; st.textContent = '+ Stamp';
          st.onclick = () => stampPrefabGroup(g.id);
          const dl = document.createElement('button'); dl.type = 'button'; dl.className = 'px-2 py-1 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 font-bold text-[10px]'; dl.textContent = 'X';
          dl.onclick = () => { graph.removePrefabGroup(g.id); onAutoPush?.(); render(); };
          row.append(st, dl); grpBox.appendChild(row);
        });
      }
    }
    const arrSel = $('scArrayItem');
    if (arrSel) {
      arrSel.innerHTML = PREFAB_LIST.map(p => `<option value='${p.id}'>${p.name}</option>`).join('') +
        graph.getCustomProps().map(c => `<option value='cp:${c.id}'>⭐ .GLB: ${c.name}</option>`).join('');
    }
  }

  function wireUi() {
    $('scRipFileIn')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      setStatus('Inspecting ' + f.name + ' sub-parts...');
      try {
        const buf = await f.arrayBuffer();
        const gltf = await new Promise((res, rej) => getLoader().parse(buf, '', res, rej));
        rippedParts = collectPartsFromRoot(gltf.scene || gltf.scenes?.[0], f.name.replace(/\.[^.]+$/, ''));
        setStatus('Found ' + rippedParts.length + ' extractable part(s) in ' + f.name);
        render();
      } catch (err) { setStatus('GLB parse error: ' + err.message); }
    });
    $('scRipSceneBtn')?.addEventListener('click', () => {
      const { worldModelGroup, editsGroup } = getGroups();
      rippedParts = [...collectPartsFromRoot(worldModelGroup, 'World .GLB'), ...collectPartsFromRoot(editsGroup, 'Room Props')];
      setStatus('Found ' + rippedParts.length + ' part(s) in live scene');
      render();
    });
    $('scSaveGroupBtn')?.addEventListener('click', () => {
      const nm = $('scGroupNameIn')?.value.trim() || '';
      saveCurrentRoomAsGroup(nm);
      if ($('scGroupNameIn')) $('scGroupNameIn').value = '';
    });
    $('scMoodApplyBtn')?.addEventListener('click', () => setMood($('scMoodSel')?.value || 'default'));
    $('scDropOrbBtn')?.addEventListener('click', () => dropGlowOrb($('scOrbColorSel')?.value || 'gold'));
    $('scClearLightBtn')?.addEventListener('click', clearRoomLighting);
    $('scSpawnArrayBtn')?.addEventListener('click', () => spawnSmartArray({
      itemValue: $('scArrayItem')?.value,
      shape: $('scArrayShape')?.value || 'circle',
      count: $('scArrayCount')?.value || 6,
      spacing: $('scArraySpacing')?.value || 3.2
    }));
  }
  wireUi();

  return { render, mountLightingForSpace, tryVoiceCommand, setMood, dropGlowOrb, spawnSmartArray };
}