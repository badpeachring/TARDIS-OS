import * as THREE from 'three';

export const PREFAB_CATS = [
  { id: 'all',     label: 'ALL',     col: '#38bdf8' },
  { id: 'cozy',    label: 'COZY',    col: '#f59e0b' },
  { id: 'scifi',   label: 'SCI-FI',  col: '#22d3ee' },
  { id: 'outdoor', label: 'OUTDOOR', col: '#34d399' },
  { id: 'fun',     label: 'FUN',     col: '#ec4899' }
];

export const PREFAB_LIST = [
  { id: 'campfire',         name: 'Campfire Ring',    cat: 'cozy',    sub: 'FIRE + LOG SEATS',   col: '#f97316' },
  { id: 'fireplace',        name: 'Stone Fireplace',  cat: 'cozy',    sub: 'CRACKLING HEARTH',   col: '#fb923c' },
  { id: 'sofa',             name: 'Lounge Sofa',      cat: 'cozy',    sub: 'PLUSH 3-SEATER',     col: '#d97706' },
  { id: 'bookshelf',        name: 'Library Wall',     cat: 'cozy',    sub: 'PACKED WALNUT CASE', col: '#b45309' },
  { id: 'lamp_floor',       name: 'Warm Floor Lamp',  cat: 'cozy',    sub: 'BRASS + WARM LIGHT', col: '#fde047' },
  { id: 'holo_desk',        name: 'Cyber Command',    cat: 'scifi',   sub: '3 SCREENS + HOLO',   col: '#38bdf8' },
  { id: 'arcade',           name: 'Neon Arcade',      cat: 'scifi',   sub: 'RETRO CABINET',      col: '#ec4899' },
  { id: 'cryo_pod',         name: 'Stasis Cryo Pod',  cat: 'scifi',   sub: 'GLOWING CHAMBER',    col: '#22d3ee' },
  { id: 'neon_arch',        name: 'Energy Archway',   cat: 'scifi',   sub: 'FUTURISTIC GATE',    col: '#a78bfa' },
  { id: 'display_pedestal', name: 'Holo Pedestal',    cat: 'scifi',   sub: 'SPINNING RING',      col: '#fbbf24' },
  { id: 'gazebo',           name: 'Timber Gazebo',    cat: 'outdoor', sub: 'COVERED PAVILION',   col: '#34d399' },
  { id: 'fountain',         name: 'Stone Fountain',   cat: 'outdoor', sub: 'GLOWING WATER',      col: '#06b6d4' },
  { id: 'lantern_post',     name: 'Garden Lamp Post', cat: 'outdoor', sub: 'WARM PATH LIGHT',    col: '#fde047' },
  { id: 'tree_planter',     name: 'Tree Planter',     cat: 'outdoor', sub: 'STONE + GLOW TREE',  col: '#4ade80' },
  { id: 'picnic_table',     name: 'Cedar Pub Table',  cat: 'outdoor', sub: 'TABLE + BENCHES',    col: '#d97706' },
  { id: 'jump_pad',         name: 'Zero-G Jump Pad',  cat: 'fun',     sub: 'BOUNCE LAUNCHER',    col: '#22d3ee' },
  { id: 'disco_rig',        name: 'Disco Dance Rig',  cat: 'fun',     sub: 'SPINNING MIRROR',    col: '#f472b6' },
  { id: 'target_range',     name: 'Target Stand',     cat: 'fun',     sub: 'TAP TO FLIP HIT',    col: '#f43f5e' },
  { id: 'jukebox',          name: 'Neon Jukebox',     cat: 'fun',     sub: 'TAP FOR SYNTH',      col: '#c084fc' },
  { id: 'bed_canopy',       name: 'Canopy Lounge Bed',cat: 'fun',     sub: 'FOUR-POSTER PLUSH',  col: '#ec4899' }
];

export function getPrefabMeta(id) {
  return PREFAB_LIST.find(p => p.id === id) || PREFAB_LIST[0];
}

export function buildPrefabMesh(prefabId, tex, { onSound, onJump } = {}) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: tex?.walnutWood, color: 0x8b5a2b, roughness: 0.65 });
  const darkWood = new THREE.MeshStandardMaterial({ map: tex?.walnutWood, color: 0x452613, roughness: 0.72 });
  const metalMat = new THREE.MeshStandardMaterial({ map: tex?.darkMetal, color: 0x1e293b, roughness: 0.38, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.88 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5c2b1c, roughness: 0.55 });
  const plushMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.75 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const pinkGlow = new THREE.MeshBasicMaterial({ color: 0xec4899 });
  const goldGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const fireGlow = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const buttons = [];
  let updateFn = null;

  if (prefabId === 'campfire') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat).translateX(Math.cos(a) * 0.62).translateY(0.12).translateZ(Math.sin(a) * 0.62));
    }
    [0, 0.9, 1.8].forEach(ry => {
      const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.75, 7), darkWood);
      lg.rotation.z = Math.PI / 2; lg.rotation.y = ry; lg.position.y = 0.12; g.add(lg);
    });
    const flame1 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 7), fireGlow); flame1.position.y = 0.38; g.add(flame1);
    const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), goldGlow); flame2.position.y = 0.32; g.add(flame2);
    const fl = new THREE.PointLight(0xff8c2b, 4.4, 14); fl.position.set(0, 0.85, 0); g.add(fl);
    [-1.45, 1.45].forEach(sx => {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.5, 8), woodMat);
      seat.rotation.x = Math.PI / 2; seat.position.set(sx, 0.24, 0); g.add(seat);
    });
    updateFn = (now) => {
      const s = 0.9 + Math.sin(now * 0.015) * 0.16;
      flame1.scale.set(1, s, 1); flame2.scale.set(0.95, 1.15 - Math.sin(now * 0.02) * 0.18, 0.95);
      fl.intensity = 3.8 + Math.sin(now * 0.017) * 0.9;
    };
  } else if (prefabId === 'fireplace') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.05), stoneMat).translateY(0.11));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.35, 0.82), stoneMat).translateX(-0.76).translateY(0.88).translateZ(-0.08));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.35, 0.82), stoneMat).translateX(0.76).translateY(0.88).translateZ(-0.08));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.35, 0.22), stoneMat).translateY(0.88).translateZ(-0.42));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, 0.98), darkWood).translateY(1.62).translateZ(-0.04));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.85, 0.68), stoneMat).translateY(2.62).translateZ(-0.14));
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 7), fireGlow); fl.position.set(0, 0.52, -0.05); g.add(fl);
    const fl2 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 6), goldGlow); fl2.position.set(0, 0.46, 0.02); g.add(fl2);
    const pl = new THREE.PointLight(0xff9238, 4.2, 14); pl.position.set(0, 0.85, 0.45); g.add(pl);
    updateFn = (now) => { fl.scale.y = 0.9 + Math.sin(now * 0.014) * 0.16; pl.intensity = 3.6 + Math.sin(now * 0.018) * 0.8; };
  } else if (prefabId === 'sofa') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.92), leatherMat).translateY(0.28));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.62, 0.24), leatherMat).translateY(0.76).translateZ(-0.35));
    [-1.02, 1.02].forEach(ax => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 0.94), leatherMat).translateX(ax).translateY(0.42)));
    [-0.62, 0, 0.62].forEach((cx, i) => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.14), i === 1 ? plushMat : brassMat).translateX(cx).translateY(0.68).translateZ(-0.18)));
  } else if (prefabId === 'bookshelf') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.5, 0.08), darkWood).translateY(1.25).translateZ(-0.18));
    [-0.96, 0.96].forEach(x => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.42), darkWood).translateX(x).translateY(1.25)));
    const bCols = [0x991b1b, 0x1e3a8a, 0x166534, 0x92400e, 0x6b21a8, 0xb45309, 0x0f766e];
    for (let s = 0; s < 5; s++) {
      const y = 0.18 + s * 0.56;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.42), woodMat).translateY(y));
      if (s < 4) {
        for (let b = 0; b < 9; b++) {
          const bh = 0.28 + ((b + s) % 3) * 0.06;
          g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, bh, 0.26), new THREE.MeshStandardMaterial({ color: bCols[(b * 3 + s) % bCols.length], roughness: 0.7 })).translateX(-0.76 + b * 0.19).translateY(y + 0.03 + bh / 2));
        }
      }
    }
  } else if (prefabId === 'lamp_floor') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 14), brassMat).translateY(0.03));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.72, 10), brassMat).translateY(0.88));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.75, side: THREE.DoubleSide })).translateY(1.76));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), goldGlow).translateY(1.70));
    g.add(new THREE.PointLight(0xffdca0, 3.8, 12).translateY(1.68));
  } else if (prefabId === 'holo_desk') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.0), metalMat).translateY(0.84));
    [-0.95, 0.95].forEach(x => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.84, 0.86), metalMat).translateX(x).translateY(0.42)));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.04, 0.04), cyanGlow).translateY(0.84).translateZ(0.51));
    [[-0.66, 0.28], [0, 0], [0.66, -0.28]].forEach(([sx, ry]) => {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.04), metalMat); sc.position.set(sx, 1.24, -0.22); sc.rotation.y = ry; g.add(sc);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.32), cyanGlow); gl.position.set(sx, 1.24, -0.195); gl.rotation.y = ry; g.add(gl);
    });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })); orb.position.set(0, 1.24, 0.16); g.add(orb);
    updateFn = (now, dt) => { orb.rotation.y += dt * 0.9; orb.position.y = 1.24 + Math.sin(now * 0.003) * 0.04; };
  } else if (prefabId === 'arcade') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.85, 0.78), metalMat).translateY(0.925));
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), cyanGlow).rotateX(-0.22).translateY(1.32).translateZ(0.36));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.12), pinkGlow).translateY(1.74).translateZ(0.37));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.36), metalMat).translateY(0.96).translateZ(0.46));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), goldGlow).translateX(-0.18).translateY(1.08).translateZ(0.52));
    [0.06, 0.18].forEach(bx => g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 8), pinkGlow).translateX(bx).translateY(1.03).translateZ(0.52)));
  } else if (prefabId === 'cryo_pod') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.84, 0.32, 16), metalMat).translateY(0.16));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.28, 16), metalMat).translateY(2.46));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.0, 18), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, transparent: true, opacity: 0.42 })).translateY(1.32));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.03, 8, 24), cyanGlow); ring.rotation.x = Math.PI / 2; ring.position.y = 1.3; g.add(ring);
    updateFn = (now) => { ring.position.y = 1.3 + Math.sin(now * 0.0025) * 0.72; };
  } else if (prefabId === 'neon_arch') {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.18, 10, 28, Math.PI), metalMat).translateY(1.2));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.05, 8, 28, Math.PI), cyanGlow).translateY(1.2));
    [-2.1, 2.1].forEach(x => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.25, 0.42), metalMat).translateX(x).translateY(0.625)));
  } else if (prefabId === 'display_pedestal') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.05, 10), metalMat).translateY(0.525));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.03, 8, 24), brassMat).rotateX(Math.PI / 2).translateY(1.06));
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 8, 24), goldGlow); r1.position.y = 1.65; g.add(r1);
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), cyanGlow); cr.position.y = 1.65; g.add(cr);
    updateFn = (now, dt) => { r1.rotation.y += dt * 1.1; r1.rotation.x += dt * 0.5; cr.rotation.y -= dt * 1.4; cr.position.y = 1.65 + Math.sin(now * 0.003) * 0.06; };
  } else if (prefabId === 'gazebo') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.24, 8), darkWood).translateY(0.12));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), woodMat).translateX(Math.cos(a) * 2.1).translateY(1.52).translateZ(Math.sin(a) * 2.1));
    }
    g.add(new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.45, 8), darkWood).translateY(3.62));
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldGlow).translateY(2.62));
    g.add(new THREE.PointLight(0xffdca0, 3.6, 14).translateY(2.55));
  } else if (prefabId === 'fountain') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.48, 16), stoneMat).translateY(0.24));
    g.add(new THREE.Mesh(new THREE.CircleGeometry(1.58, 20), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.15 })).rotateX(-Math.PI / 2).translateY(0.49));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.35, 10), stoneMat).translateY(0.82));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.42, 0.22, 14), stoneMat).translateY(1.48));
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 10), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 })); jet.position.y = 1.92; g.add(jet);
    updateFn = (now) => { jet.scale.y = 0.88 + Math.sin(now * 0.01) * 0.18; jet.rotation.y += 0.04; };
  } else if (prefabId === 'lantern_post') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.35, 8), metalMat).translateY(0.175));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.7, 8), metalMat).translateY(1.55));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), goldGlow).translateY(2.98));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 4), metalMat).rotateY(Math.PI / 4).translateY(3.3));
    g.add(new THREE.PointLight(0xfde68a, 4.2, 16).translateY(2.92));
  } else if (prefabId === 'tree_planter') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 1.4), stoneMat).translateY(0.325));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.8, 7), darkWood).translateY(1.45));
    g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x064e3b, emissiveIntensity: 0.35, roughness: 0.8 })).translateY(2.55));
  } else if (prefabId === 'picnic_table') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.92), woodMat).translateY(0.78));
    [-0.78, 0.78].forEach(z => g.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.34), woodMat).translateY(0.44).translateZ(z)));
    [-0.75, 0.75].forEach(x => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 1.75), darkWood).translateX(x).translateY(0.38)));
  } else if (prefabId === 'jump_pad') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.16, 16), metalMat).translateY(0.08));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.06, 8, 28), cyanGlow); ring.rotation.x = Math.PI / 2; ring.position.y = 0.18; g.add(ring);
    const padBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 16), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
    padBtn.position.y = 0.16;
    padBtn.userData = { isButton: true, onActivate: () => { onSound?.(880, 0.14, 'triangle'); onJump?.(); } };
    g.add(padBtn); buttons.push(padBtn);
    updateFn = (now) => { ring.scale.setScalar(0.95 + Math.sin(now * 0.008) * 0.08); };
  } else if (prefabId === 'disco_rig') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 3.2), new THREE.MeshStandardMaterial({ color: 0x312e81, emissive: 0x7e22ce, emissiveIntensity: 0.65, roughness: 0.25 })).translateY(0.04));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.05, 8, 32), pinkGlow).rotateX(Math.PI / 2).translateY(0.1));
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xec4899, emissiveIntensity: 0.55, metalness: 1, roughness: 0.08, flatShading: true }));
    ball.position.y = 2.85; g.add(ball);
    const dl = new THREE.PointLight(0xec4899, 4.2, 14); dl.position.set(0, 2.4, 0); g.add(dl);
    const cols = [0xec4899, 0x38bdf8, 0xfde047, 0x4ade80];
    updateFn = (now, dt) => { ball.rotation.y += dt * 1.4; dl.color.setHex(cols[Math.floor(now / 700) % cols.length]); };
  } else if (prefabId === 'target_range') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.1, 10), metalMat).translateY(0.05));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), metalMat).translateY(0.7));
    const tgt = new THREE.Group(); tgt.position.y = 1.45; g.add(tgt);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 18), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.45 }));
    disc.rotation.x = Math.PI / 2; tgt.add(disc);
    tgt.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 20), new THREE.MeshBasicMaterial({ color: 0xffffff })).translateZ(0.035));
    let spinVel = 0;
    disc.userData = { isButton: true, onActivate: () => { spinVel = 14; onSound?.(940, 0.09, 'triangle'); } };
    buttons.push(disc);
    updateFn = (now, dt) => { if (spinVel > 0.05) { tgt.rotation.x += spinVel * dt; spinVel *= Math.pow(0.08, dt); } else tgt.rotation.x *= 0.85; };
  } else if (prefabId === 'jukebox') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.35, 0.62), darkWood).translateY(0.675));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 20, Math.PI), pinkGlow).translateY(1.32).translateZ(0.28));
    const btn = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), cyanGlow); btn.position.set(0, 1.05, 0.32);
    const notes = [261.6, 329.6, 392.0, 523.2]; let nIdx = 0;
    btn.userData = { isButton: true, onActivate: () => { notes.forEach((f, i) => setTimeout(() => onSound?.(f * (1 + (nIdx % 3) * 0.12), 0.16, 'triangle'), i * 110)); nIdx++; } };
    g.add(btn); buttons.push(btn);
  } else if (prefabId === 'bed_canopy') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 2.3), darkWood).translateY(0.24));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.32, 2.15), plushMat).translateY(0.58));
    [-0.5, 0.5].forEach(px => g.add(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.44), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 })).translateX(px).translateY(0.82).translateZ(-0.78)));
    [[-1.0, -1.1], [1.0, -1.1], [-1.0, 1.1], [1.0, 1.1]].forEach(([x, z]) => g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 8), brassMat).translateX(x).translateY(1.18).translateZ(z)));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 2.35), brassMat).translateY(2.36));
  }
  return { group: g, buttons, update: updateFn };
}