import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

const G = window.TardisGraph;
const logs = ['TARDIS OS Booted', 'Hand Tracking Ready'];
function addLog(msg) {
  logs.push(String(msg).slice(0, 44));
  if (logs.length > 6) logs.shift();
  redrawWristHud();
}
window.addEventListener('error', e => addLog('ERR: ' + (e.message || 'Unknown')));
window.addEventListener('unhandledrejection', e => addLog('REJ: ' + (e.reason?.message || e.reason)));

let audioCtx = null;
function playTone(freq = 520, dur = 0.09, type = 'sine') {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch {}
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b14);
scene.fog = new THREE.FogExp2(0x070b14, 0.055);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 60);
camera.position.set(0, 1.6, 3.0);

const playerRig = new THREE.Group();
playerRig.add(camera);
scene.add(playerRig);

const controls2d = new OrbitControls(camera, renderer.domElement);
controls2d.target.set(0, 1.2, 0);
controls2d.enableDamping = true;

const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.9);
scene.add(hemi);
const coreLight = new THREE.PointLight(0x38bdf8, 3.2, 14);
coreLight.position.set(0, 2.3, 0);
scene.add(coreLight);

// Wrist Debug HUD
const wristCanvas = document.createElement('canvas');
wristCanvas.width = 512; wristCanvas.height = 256;
const wristCtx = wristCanvas.getContext('2d');
const wristTex = new THREE.CanvasTexture(wristCanvas);
const wristMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.24, 0.12),
  new THREE.MeshBasicMaterial({ map: wristTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
);
wristMesh.visible = false;
scene.add(wristMesh);
let wristHudPinned = true;
let fpsDisplay = 0;

function redrawWristHud() {
  const r = G.getRoom(G.getState().currentRoomId);
  wristCtx.fillStyle = 'rgba(6, 12, 24, 0.92)';
  wristCtx.fillRect(0, 0, 512, 256);
  wristCtx.strokeStyle = '#38bdf8';
  wristCtx.lineWidth = 5;
  wristCtx.strokeRect(4, 4, 504, 248);
  wristCtx.fillStyle = '#38bdf8';
  wristCtx.font = 'bold 22px monospace';
  wristCtx.fillText(`TARDIS WRIST • ${fpsDisplay} FPS`, 18, 34);
  wristCtx.fillStyle = '#fde68a';
  wristCtx.font = 'bold 20px sans-serif';
  wristCtx.fillText(`Room: ${r.name} (${Object.keys(G.getState().rooms).length} total)`, 18, 66);
  wristCtx.fillStyle = '#cbd5e1';
  wristCtx.font = '16px monospace';
  logs.forEach((line, i) => wristCtx.fillText('> ' + line, 18, 102 + i * 24));
  wristTex.needsUpdate = true;
}

function makeLabelTex(title, subtitle, accentHex = '#38bdf8') {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 98);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '26px sans-serif';
  ctx.fillText(subtitle, 256, 162);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const roomGroup = new THREE.Group();
scene.add(roomGroup);
let interactables = [];
let pokeables = [];
let floorMesh = null;
let rotorMesh = null;

function disposeRoom() {
  roomGroup.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    }
  });
  while (roomGroup.children.length) roomGroup.remove(roomGroup.children[0]);
  interactables = [];
  pokeables = [];
  floorMesh = null;
  rotorMesh = null;
}

function buildRoom(roomId) {
  disposeRoom();
  G.setCurrent(roomId);
  const room = G.getRoom(roomId);
  const theme = G.THEMES[room.theme] || G.THEMES.gallifrey;
  const accentCss = '#' + theme.accent.toString(16).padStart(6, '0');
  scene.background.setHex(theme.fog);
  scene.fog.color.setHex(theme.fog);
  coreLight.color.setHex(theme.rotor);
  document.getElementById('roomLabel').textContent = `${room.name} • ${theme.name}`;

  const R = 4.9, H = 4.0, SIDES = 8;
  // Floor (Teleport target)
  floorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, 0.12, SIDES),
    new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 0.75, metalness: 0.2 })
  );
  floorMesh.position.y = -0.06;
  roomGroup.add(floorMesh);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 1.65, 32),
    new THREE.MeshBasicMaterial({ color: theme.accent, side: THREE.DoubleSide })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.01;
  roomGroup.add(floorRing);

  // Ceiling
  const ceil = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, 0.12, SIDES),
    new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.85 })
  );
  ceil.position.y = H + 0.06;
  roomGroup.add(ceil);

  // Octagonal Walls + 1-Draw-Call Instanced Roundels
  const wallW = 2 * R * Math.sin(Math.PI / SIDES) + 0.05;
  const wallGeo = new THREE.BoxGeometry(wallW, H, 0.16);
  const wallMat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.7, metalness: 0.15 });
  const roundelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16);
  roundelGeo.rotateX(Math.PI / 2);
  const roundelMat = new THREE.MeshStandardMaterial({ color: theme.roundel, emissive: theme.roundel, emissiveIntensity: 0.45, roughness: 0.4 });
  const roundels = new THREE.InstancedMesh(roundelGeo, roundelMat, SIDES * 6);
  const dummy = new THREE.Object3D();
  let rIdx = 0;

  for (let i = 0; i < SIDES; i++) {
    const angle = (i / SIDES) * Math.PI * 2;
    const dist = R * Math.cos(Math.PI / SIDES);
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(Math.sin(angle) * dist, H / 2, Math.cos(angle) * dist);
    wall.rotation.y = angle;
    roomGroup.add(wall);

    // Place 6 glowing roundels along upper/side trim
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const localX = col * 1.15;
        const localY = row === 0 ? 3.25 : 2.55;
        const offset = dist - 0.1;
        dummy.position.set(
          Math.sin(angle) * offset + Math.cos(angle) * localX,
          localY,
          Math.cos(angle) * offset - Math.sin(angle) * localX
        );
        dummy.rotation.set(0, angle, 0);
        dummy.updateMatrix();
        roundels.setMatrixAt(rIdx++, dummy.matrix);
      }
    }
  }
  roomGroup.add(roundels);

  // 6 Interactive Portal Doors (walls 0..5)
  for (let slot = 0; slot < 6; slot++) {
    const angle = (slot / SIDES) * Math.PI * 2 + Math.PI;
    const dist = R * Math.cos(Math.PI / SIDES) - 0.16;
    const linkedId = room.doors[slot];
    const linkedRoom = linkedId ? G.getRoom(linkedId) : null;

    const doorGrp = new THREE.Group();
    doorGrp.position.set(Math.sin(angle) * dist, 1.12, Math.cos(angle) * dist);
    doorGrp.rotation.y = angle + Math.PI;

    const frameColor = linkedRoom ? theme.accent : 0x475569;
    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 2.2, 0.08),
      new THREE.MeshStandardMaterial({ color: linkedRoom ? 0x0b1f33 : 0x111827, emissive: frameColor, emissiveIntensity: linkedRoom ? 0.35 : 0.08 })
    );
    doorMesh.userData = {
      baseColor: frameColor,
      onActivate: () => {
        if (linkedRoom) {
          playTone(680, 0.18, 'triangle');
          addLog('Warped -> ' + linkedRoom.name);
          enterRoom(linkedRoom.id);
        } else {
          const created = G.forgeRoom(room.id, slot);
          if (created) {
            playTone(880, 0.16, 'sine');
            addLog('Forged: ' + created.name);
            buildRoom(room.id);
          }
        }
      }
    };
    doorGrp.add(doorMesh);
    interactables.push(doorMesh);
    pokeables.push(doorMesh);

    const title = linkedRoom ? (slot === 0 && !room.isCore ? 'RETURN' : 'PORTAL ' + (slot + 1)) : 'OPEN SLOT ' + (slot + 1);
    const sub = linkedRoom ? linkedRoom.name : 'Pinch to Forge Room';
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 0.52),
      new THREE.MeshBasicMaterial({ map: makeLabelTex(title, sub, linkedRoom ? accentCss : '#94a3b8') })
    );
    sign.position.set(0, 0.35, 0.06);
    doorGrp.add(sign);
    roomGroup.add(doorGrp);
  }

  // Center Console + Animated Time Rotor
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.15, 0.92, 6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.35 })
  );
  base.position.y = 0.46;
  roomGroup.add(base);

  const rotorOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 2.8, 16),
    new THREE.MeshPhysicalMaterial({ color: theme.rotor, transparent: true, opacity: 0.28, roughness: 0.1 })
  );
  rotorOuter.position.y = 2.3;
  roomGroup.add(rotorOuter);

  rotorMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2, 0),
    new THREE.MeshStandardMaterial({ color: theme.rotor, emissive: theme.rotor, emissiveIntensity: 1.4 })
  );
  rotorMesh.position.y = 1.9;
  roomGroup.add(rotorMesh);

  // 3 Physical Finger-Poke / Pinch Console Controls
  const btns = [
    { label: 'FORGE', sub: 'New Room', color: 0x10b981, angle: -0.55, fn: () => {
      const created = G.forgeRoom(room.id);
      if (created) { playTone(880, 0.15); addLog('Forged: ' + created.name); buildRoom(room.id); }
      else { playTone(220, 0.15, 'sawtooth'); addLog('All 6 doors full in this room!'); }
    }},
    { label: 'THEME', sub: 'Style', color: 0xf59e0b, angle: 0, fn: () => {
      const t = G.cycleTheme(room.id); playTone(620, 0.1); addLog('Theme -> ' + t); buildRoom(room.id);
    }},
    { label: 'HUD', sub: 'Wrist Log', color: 0x38bdf8, angle: 0.55, fn: () => {
      wristHudPinned = !wristHudPinned; playTone(500, 0.08); addLog('Wrist HUD: ' + (wristHudPinned ? 'ON' : 'OFF'));
    }}
  ];
  btns.forEach(b => {
    const grp = new THREE.Group();
    const bx = Math.sin(b.angle) * 0.72, bz = Math.cos(b.angle) * 0.72;
    grp.position.set(bx, 0.96, bz);
    grp.rotation.set(-0.35, b.angle, 0);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.07, 0.18),
      new THREE.MeshStandardMaterial({ color: b.color, emissive: b.color, emissiveIntensity: 0.55 })
    );
    pad.userData = { baseColor: b.color, isButton: true, onActivate: b.fn };
    grp.add(pad);
    interactables.push(pad);
    pokeables.push(pad);
    const cap = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.11),
      new THREE.MeshBasicMaterial({ map: makeLabelTex(b.label, b.sub, '#' + b.color.toString(16).padStart(6, '0')) })
    );
    cap.rotation.x = -Math.PI / 2;
    cap.position.y = 0.038;
    grp.add(cap);
    roomGroup.add(grp);
  });
  redrawWristHud();
}

function enterRoom(roomId) {
  playerRig.position.set(0, 0, 2.3);
  playerRig.rotation.set(0, 0, 0);
  buildRoom(roomId);
}

// Teleport Floor Reticle
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.18, 0.24, 24),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
);
reticle.rotation.x = -Math.PI / 2;
reticle.visible = false;
scene.add(reticle);

// WebXR Hands + Controllers Setup
const handFactory = new XRHandModelFactory();
const ctrlFactory = new XRControllerModelFactory();
const raycaster = new THREE.Raycaster();
const tempMat = new THREE.Matrix4();
const controllers = [];
const hands = [];

for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  ctrl.userData.handedness = i === 0 ? 'left' : 'right';
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -5)]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 }));
  ctrl.add(line);
  ctrl.userData.line = line;
  ctrl.addEventListener('connected', e => { if (e.data?.handedness) ctrl.userData.handedness = e.data.handedness; });
  ctrl.addEventListener('selectstart', () => handleRaySelect(ctrl));
  playerRig.add(ctrl);
  controllers.push(ctrl);

  const grip = renderer.xr.getControllerGrip(i);
  grip.add(ctrlFactory.createControllerModel(grip));
  playerRig.add(grip);

  const hand = renderer.xr.getHand(i);
  hand.userData.handedness = i === 0 ? 'left' : 'right';
  hand.userData.midPinch = false;
  hand.userData.ringPinch = false;
  hand.addEventListener('connected', e => { if (e.data?.handedness) hand.userData.handedness = e.data.handedness; });
  hand.add(handFactory.createHandModel(hand, 'spheres'));
  playerRig.add(hand);
  hands.push(hand);
}

function castFromController(ctrl) {
  tempMat.identity().extractRotation(ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMat);
}

function handleRaySelect(ctrl) {
  castFromController(ctrl);
  const hits = raycaster.intersectObjects(interactables, false);
  if (hits.length && hits[0].object.userData.onActivate) {
    hits[0].object.userData.onActivate();
    return;
  }
  if (floorMesh) {
    const fHits = raycaster.intersectObject(floorMesh, false);
    if (fHits.length && fHits[0].distance < 10) {
      const p = fHits[0].point;
      if (Math.hypot(p.x, p.z) > 1.25 && Math.hypot(p.x, p.z) < 4.35) {
        playerRig.position.x = p.x;
        playerRig.position.z = p.z;
        playTone(340, 0.06);
      }
    }
  }
}

// 2D Companion Click Support (Pixel 9)
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactables, false);
  if (hits.length && hits[0].object.userData.onActivate) hits[0].object.userData.onActivate();
});

// Enter VR Button
const vrBtn = document.getElementById('vrBtn');
async function setupVrButton() {
  if (!navigator.xr) { vrBtn.textContent = '2D Mode (Open on Quest)'; return; }
  const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!ok) { vrBtn.textContent = '2D Preview (Open on Quest 3)'; return; }
  vrBtn.onclick = async () => {
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
      });
      document.getElementById('hud2d').classList.add('hidden');
      document.getElementById('gestureBar').classList.add('hidden');
      session.addEventListener('end', () => {
        document.getElementById('hud2d').classList.remove('hidden');
        document.getElementById('gestureBar').classList.remove('hidden');
      });
      await renderer.xr.setSession(session);
      addLog('VR Session Active (Hands)');
    } catch (err) {
      addLog('VR Err: ' + err.message);
      alert('VR Error: ' + err.message);
    }
  };
}
setupVrButton();

document.getElementById('forgeBtn2d').onclick = () => {
  const r = G.getState().currentRoomId;
  const created = G.forgeRoom(r);
  if (created) { playTone(880, 0.14); buildRoom(r); }
  else alert('All 6 doors in this room are already linked! Click a portal to enter another room and keep expanding.');
};
document.getElementById('themeBtn2d').onclick = () => { G.cycleTheme(G.getState().currentRoomId); buildRoom(G.getState().currentRoomId); };
document.getElementById('exportBtn2d').onclick = () => G.exportSnapshot();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const tipWorld = new THREE.Vector3();
const btnWorld = new THREE.Vector3();
const wristWorld = new THREE.Vector3();
let lastPokeMs = 0, frameCount = 0, lastFpsMs = performance.now();

enterRoom(G.getState().currentRoomId);

renderer.setAnimationLoop((now) => {
  frameCount++;
  if (now - lastFpsMs > 1000) {
    fpsDisplay = Math.round((frameCount * 1000) / (now - lastFpsMs));
    frameCount = 0; lastFpsMs = now;
    if (wristMesh.visible) redrawWristHud();
  }
  if (rotorMesh) {
    rotorMesh.rotation.y = now * 0.0012;
    rotorMesh.position.y = 1.9 + Math.sin(now * 0.0025) * 0.35;
  }
  if (!renderer.xr.isPresenting) {
    controls2d.update();
    wristMesh.visible = false;
  } else {
    let foundReticle = false;
    controllers.forEach(ctrl => {
      castFromController(ctrl);
      if (floorMesh && !foundReticle) {
        const fHits = raycaster.intersectObject(floorMesh, false);
        if (fHits.length && fHits[0].distance < 10) {
          const p = fHits[0].point;
          if (Math.hypot(p.x, p.z) > 1.25 && Math.hypot(p.x, p.z) < 4.35) {
            reticle.position.set(p.x, 0.02, p.z);
            foundReticle = true;
          }
        }
      }
    });
    reticle.visible = foundReticle;

    // Hand Tracking Gestures & Direct Finger Poke
    let leftWristTracked = false;
    hands.forEach(hand => {
      const j = hand.joints;
      if (!j) return;
      const thumb = j['thumb-tip'];
      const index = j['index-finger-tip'];
      const middle = j['middle-finger-tip'];
      const ring = j['ring-finger-tip'];
      const wrist = j['wrist'];
      const side = hand.userData.handedness;

      // Direct index-finger poke on console buttons
      if (index && index.visible && index.position.lengthSq() > 0.0001 && now - lastPokeMs > 650) {
        index.getWorldPosition(tipWorld);
        for (const pObj of pokeables) {
          if (!pObj.userData.isButton) continue;
          pObj.getWorldPosition(btnWorld);
          if (tipWorld.distanceTo(btnWorld) < 0.095) {
            lastPokeMs = now;
            pObj.userData.onActivate();
            break;
          }
        }
      }
      // Middle + Thumb Pinch = Snap Turn 45 deg
      if (thumb && middle && thumb.visible && middle.visible && thumb.position.lengthSq() > 0.0001) {
        const pinched = thumb.position.distanceTo(middle.position) < 0.022;
        if (pinched && !hand.userData.midPinch) {
          playerRig.rotation.y += side === 'left' ? Math.PI / 4 : -Math.PI / 4;
          playTone(side === 'left' ? 420 : 480, 0.05);
        }
        hand.userData.midPinch = pinched;
      }
      // Left Ring + Thumb Pinch = Toggle Wrist Debug HUD
      if (side === 'left' && thumb && ring && thumb.visible && ring.visible && thumb.position.lengthSq() > 0.0001) {
        const rPinched = thumb.position.distanceTo(ring.position) < 0.022;
        if (rPinched && !hand.userData.ringPinch) {
          wristHudPinned = !wristHudPinned;
          playTone(540, 0.07);
        }
        hand.userData.ringPinch = rPinched;
      }
      // Attach Wrist Debug HUD to Left Wrist
      if (side === 'left' && wrist && wrist.visible && wrist.position.lengthSq() > 0.0001 && wristHudPinned) {
        wrist.getWorldPosition(wristWorld);
        wristMesh.position.set(wristWorld.x, wristWorld.y + 0.13, wristWorld.z);
        wristMesh.lookAt(camera.getWorldPosition(btnWorld));
        leftWristTracked = true;
      }
    });
    wristMesh.visible = leftWristTracked && wristHudPinned;
  }
  renderer.render(scene, camera);
});