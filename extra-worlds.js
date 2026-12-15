import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';

export const EXTRA_WORLD_PRESETS = [
  { id: 'cyber_rooftop',  name: 'Neon Cyber Rooftop',  type: 'cyber_rooftop',  color: '#f472b6', desc: 'Night skyscraper deck, helipad, neon billboards & flying sky-traffic.' },
  { id: 'mountain_cabin', name: 'Alpine Timber Loft',  type: 'mountain_cabin', color: '#fbbf24', desc: 'Warm cedar mountain great-room with glass peaks & stone hearth.' },
  { id: 'sky_islands',    name: 'Floating Sky Islands',type: 'sky_islands',    color: '#38bdf8', desc: '5 sunlit floating emerald islands with Zero-G Plasma Thruster flight!' },
  { id: 'synthwave_grid', name: 'Synthwave Sandbox',   type: 'synthwave_grid', color: '#c084fc', desc: 'Retro neon sunset horizon & massive flat grid canvas for big builds.' }
];

export function buildExtraWorld({ scene, roomGroup, space, tex, buildPoliceBox, lockAlpha, sealRoomBackdrop, onAction }) {
  const interactables = [], pokeables = [], floorMeshes = [], chalkboards = [];

  if (space.type === 'cyber_rooftop') {
    sealRoomBackdrop(scene, roomGroup, 0x070514, 0.0045, 260);
    roomGroup.add(new THREE.HemisphereLight(0xc084fc, 0x0f172a, 1.05));
    roomGroup.add(new THREE.PointLight(0xec4899, 5.5, 48).translateX(-8).translateY(7).translateZ(-6));
    roomGroup.add(new THREE.PointLight(0x22d3ee, 5.2, 48).translateX(9).translateY(7).translateZ(5));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 28), new THREE.MeshStandardMaterial({ map: tex.darkMetal, color: 0x181c2b, roughness: 0.25, metalness: 0.72 }));
    deck.position.y = -0.6; roomGroup.add(deck); floorMeshes.push(deck);
    const heli = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.12, 8, 36), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    heli.rotation.x = Math.PI / 2; heli.position.set(0, 0.05, -2); roomGroup.add(heli);
    const glass = lockAlpha(new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    [[0, -13.9, 28, 0], [0, 13.9, 28, 0], [-13.9, 0, 28, Math.PI / 2], [13.9, 0, 28, Math.PI / 2]].forEach(([x, z, w, ry]) => {
      const gw = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.15), glass); gw.position.set(x, 0.58, z); gw.rotation.y = ry; roomGroup.add(gw);
      const rl = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0xec4899 })); rl.position.set(x, 1.18, z); rl.rotation.y = ry; roomGroup.add(rl);
    });
    const bCols = [0xec4899, 0x22d3ee, 0xa855f7, 0xfbbf24];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, rad = 36 + (i % 5) * 14, h = 28 + (i % 7) * 14, w = 6 + (i % 4) * 3;
      const bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
      roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x0b0f1e, roughness: 0.5, metalness: 0.6 })).translateX(bx).translateY(h / 2 - 22).translateZ(bz));
      roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.45, w + 0.3), new THREE.MeshBasicMaterial({ color: bCols[i % bCols.length] })).translateX(bx).translateY(h - 23).translateZ(bz));
    }
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.2), new THREE.MeshBasicMaterial({ map: makePanelTex('NIGHT CITY PENTHOUSE', 'TAP MASTER -> BUILDS TO FURNISH', '#ec4899', '#140518'), side: THREE.DoubleSide }));
    bill.position.set(0, 7.2, -16.5); roomGroup.add(bill);
    const cars = [];
    for (let i = 0; i < 16; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 2.2), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x22d3ee : 0xf43f5e }));
      const lane = (i % 2 === 0 ? -1 : 1) * (19 + (i % 4) * 5);
      c.position.set(lane, 2 + (i % 5) * 4, (Math.random() - 0.5) * 140);
      c.userData = { spd: (i % 2 === 0 ? 1 : -1) * (18 + (i % 4) * 7) };
      roomGroup.add(c); cars.push(c);
    }
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(-9.5, 0, 9.5); pBox.group.rotation.y = 0.78; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return {
      interactables, pokeables, floorMeshes, chalkboards,
      spawn: new THREE.Vector3(0, 0, 8.5), bounds: { minR: 0, maxR: 13.4, rect: { minX: -13.2, maxX: 13.2, minZ: -13.2, maxZ: 13.2 } },
      update: (now, dt) => { cars.forEach(c => { c.position.z += c.userData.spd * dt; if (c.position.z > 80) c.position.z = -80; if (c.position.z < -80) c.position.z = 80; }); }
    };
  }

  if (space.type === 'mountain_cabin') {
    sealRoomBackdrop(scene, roomGroup, 0x0b1628, 0.004, 240);
    roomGroup.add(new THREE.HemisphereLight(0xffe8c2, 0x1e293b, 1.15));
    const fireL = new THREE.PointLight(0xff9238, 5.2, 24); fireL.position.set(-7.5, 2.2, 0); roomGroup.add(fireL);
    roomGroup.add(new THREE.PointLight(0xfef3c7, 3.2, 22).translateX(4).translateY(5.2).translateZ(0));
    const timber = new THREE.MeshStandardMaterial({ map: tex.walnutWood, color: 0x7c4a26, roughness: 0.72 });
    const darkTim = new THREE.MeshStandardMaterial({ map: tex.walnutWood, color: 0x3b2212, roughness: 0.8 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 14), new THREE.MeshStandardMaterial({ map: tex.walnutWood, color: 0x9a6234, roughness: 0.55 }));
    floor.position.y = -0.2; roomGroup.add(floor); floorMeshes.push(floor);
    roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(18, 6.2, 0.35), timber).translateY(3.1).translateZ(7));
    roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 14), timber).translateX(-9).translateY(3.1));
    roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 14), timber).translateX(9).translateY(3.1));
    roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.35, 14.6), darkTim).translateY(6.3));
    [-6, -2, 2, 6].forEach(rx => roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 14), darkTim).translateX(rx).translateY(5.95)));
    roomGroup.add(new THREE.Mesh(new THREE.PlaneGeometry(17.6, 5.8), lockAlpha(new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }))).translateY(3.1).translateZ(-6.95));
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, flatShading: true });
    for (let i = 0; i < 12; i++) {
      const mx = -85 + i * 16, mz = -55 - (i % 3) * 18, mh = 26 + (i % 4) * 12;
      roomGroup.add(new THREE.Mesh(new THREE.ConeGeometry(18 + (i % 3) * 5, mh, 6), snowMat).translateX(mx).translateY(mh * 0.45 - 6).translateZ(mz));
    }
    const stone = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });
    roomGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 3.2), stone).translateX(-8.3).translateY(3.1));
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 7), new THREE.MeshBasicMaterial({ color: 0xf97316 })); fl.position.set(-7.6, 0.65, 0); roomGroup.add(fl);
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(6.4, 0, 4.6); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return {
      interactables, pokeables, floorMeshes, chalkboards,
      spawn: new THREE.Vector3(0, 0, 3.5), bounds: { minR: 0, maxR: 8.5, rect: { minX: -8.0, maxX: 8.2, minZ: -6.2, maxZ: 6.2 } },
      update: (now) => { fl.scale.y = 0.9 + Math.sin(now * 0.014) * 0.18; fireL.intensity = 4.6 + Math.sin(now * 0.017) * 0.9; }
    };
  }

  if (space.type === 'sky_islands') {
    sealRoomBackdrop(scene, roomGroup, 0x38bdf8, 0.0018, 420);
    roomGroup.add(new THREE.HemisphereLight(0xfef9c3, 0x0284c7, 1.35));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.8); sun.position.set(60, 110, 40); roomGroup.add(sun);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92, flatShading: true });
    const ISLANDS = [
      { x: 0,   y: 0,  z: 0,   r: 16, col: 0x38bdf8 },
      { x: -42, y: 12, z: -28, r: 12, col: 0x34d399 },
      { x: 45,  y: 18, z: -26, r: 13, col: 0xfbbf24 },
      { x: 0,   y: 28, z: -64, r: 15, col: 0xf472b6 },
      { x: 32,  y: 8,  z: 38,  r: 11, col: 0xa78bfa }
    ];
    const crystals = [];
    ISLANDS.forEach((is, idx) => {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(is.r, is.r * 0.9, 1.4, 14), grassMat);
      top.position.set(is.x, is.y - 0.7, is.z); roomGroup.add(top); floorMeshes.push(top);
      const keel = new THREE.Mesh(new THREE.ConeGeometry(is.r * 0.92, is.r * 1.45, 9), rockMat);
      keel.rotation.x = Math.PI; keel.position.set(is.x, is.y - 1.4 - is.r * 0.72, is.z); roomGroup.add(keel);
      if (idx > 0) {
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), new THREE.MeshStandardMaterial({ color: is.col, emissive: is.col, emissiveIntensity: 0.75 }));
        cr.position.set(is.x, is.y + 4.5, is.z); roomGroup.add(cr); crystals.push(cr);
      }
    });
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const clouds = [];
    for (let i = 0; i < 24; i++) {
      const cl = new THREE.Mesh(new THREE.DodecahedronGeometry(6 + (i % 4) * 3, 1), cloudMat);
      cl.scale.set(1.8, 0.45, 1.2);
      cl.position.set((Math.random() - 0.5) * 240, -18 - (i % 5) * 6, (Math.random() - 0.5) * 240);
      roomGroup.add(cl); clouds.push(cl);
    }
    const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
    pBox.group.position.set(0, 0, -8); roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
    return {
      interactables, pokeables, floorMeshes, chalkboards, isFreeRoamSpace: true,
      spawn: new THREE.Vector3(0, 0, 8), bounds: { minR: 0, maxR: 260 },
      update: (now, dt) => {
        crystals.forEach((c, i) => { c.rotation.y += dt * 0.7; c.position.y += Math.sin(now * 0.002 + i) * dt * 0.4; });
        clouds.forEach(cl => { cl.position.x += dt * 0.8; if (cl.position.x > 130) cl.position.x = -130; });
      }
    };
  }

  sealRoomBackdrop(scene, roomGroup, 0x090418, 0.0042, 320);
  roomGroup.add(new THREE.HemisphereLight(0xf472b6, 0x1e1b4b, 1.15));
  roomGroup.add(new THREE.DirectionalLight(0xfbbf24, 1.2).translateY(24).translateZ(-60));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshStandardMaterial({ color: 0x0b061d, roughness: 0.4, metalness: 0.5 }));
  floor.rotation.x = -Math.PI / 2; roomGroup.add(floor); floorMeshes.push(floor);
  roomGroup.add(new THREE.GridHelper(220, 88, 0xec4899, 0x22d3ee).translateY(0.03));
  const sunC = document.createElement('canvas'); sunC.width = 512; sunC.height = 512;
  const sctx = sunC.getContext('2d');
  const sg = sctx.createLinearGradient(0, 0, 0, 512); sg.addColorStop(0, '#fde047'); sg.addColorStop(0.55, '#f97316'); sg.addColorStop(1, '#db2777');
  sctx.fillStyle = sg; sctx.beginPath(); sctx.arc(256, 256, 248, 0, Math.PI * 2); sctx.fill();
  sctx.fillStyle = '#090418';
  for (let y = 260; y < 500; y += 26) sctx.fillRect(0, y, 512, 6 + (y - 260) * 0.04);
  const sunTex = new THREE.CanvasTexture(sunC); sunTex.colorSpace = THREE.SRGBColorSpace;
  roomGroup.add(new THREE.Mesh(new THREE.PlaneGeometry(78, 78), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, fog: false })).translateY(34).translateZ(-135));
  const wireM = new THREE.MeshBasicMaterial({ color: 0xc084fc, wireframe: true });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, h = 16 + (i % 4) * 10;
    roomGroup.add(new THREE.Mesh(new THREE.ConeGeometry(16, h, 5), wireM).translateX(Math.cos(a) * 110).translateY(h / 2).translateZ(Math.sin(a) * 110));
  }
  const pBox = buildPoliceBox({ labelTop: 'ENTER TARDIS', labelSub: 'Console Room', onEnter: () => onAction('return_tardis') });
  pBox.group.position.set(0, 0, 12); pBox.group.rotation.y = Math.PI; roomGroup.add(pBox.group); interactables.push(pBox.doorHit); pokeables.push(pBox.doorHit);
  return {
    interactables, pokeables, floorMeshes, chalkboards,
    spawn: new THREE.Vector3(0, 0, 4), bounds: { minR: 0, maxR: 98 },
    update: () => {}
  };
}