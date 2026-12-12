import * as THREE from 'three';
import { makePanelTex } from './textures.js?v=31';

let sharedVortexTex = null;
function getVortexTex() {
  if (sharedVortexTex) return sharedVortexTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d'), cx = 256, cy = 256;
  ctx.clearRect(0, 0, 512, 512);
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 245);
  bg.addColorStop(0.0, '#fef08a'); bg.addColorStop(0.24, '#84cc16'); bg.addColorStop(0.58, '#22c55e');
  bg.addColorStop(0.84, '#15803d'); bg.addColorStop(0.95, 'rgba(34,197,94,0.45)'); bg.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, 246, 0, Math.PI * 2); ctx.fill();
  for (let arm = 0; arm < 7; arm++) {
    const baseA = (arm / 7) * Math.PI * 2;
    ctx.beginPath();
    for (let t = 0; t <= 42; t++) {
      const r = 20 + t * 5.2, a = baseA + t * 0.145;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = arm % 2 === 0 ? 'rgba(217,249,157,0.85)' : 'rgba(5,46,22,0.55)';
    ctx.lineWidth = arm % 2 === 0 ? 18 : 14; ctx.lineCap = 'round'; ctx.stroke();
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, r = 185 + (i % 3) * 18;
    ctx.fillStyle = i % 2 ? '#d9f99d' : '#4ade80';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 9 + (i % 4) * 4, 0, Math.PI * 2); ctx.fill();
  }
  sharedVortexTex = new THREE.CanvasTexture(c); sharedVortexTex.colorSpace = THREE.SRGBColorSpace;
  sharedVortexTex.userData = { shared: true };
  return sharedVortexTex;
}

export function playPortalSound(audioCtx, isClose = false) {
  try {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator(), osc2 = audioCtx.createOscillator();
    const flt = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
    osc.type = 'sawtooth'; osc2.type = 'sine'; flt.type = 'bandpass'; flt.Q.value = 3.5;
    if (!isClose) {
      osc.frequency.setValueAtTime(190, now); osc.frequency.exponentialRampToValueAtTime(980, now + 0.14); osc.frequency.exponentialRampToValueAtTime(260, now + 0.42);
      osc2.frequency.setValueAtTime(520, now); osc2.frequency.exponentialRampToValueAtTime(120, now + 0.4);
      flt.frequency.setValueAtTime(1400, now); flt.frequency.exponentialRampToValueAtTime(320, now + 0.42);
    } else {
      osc.frequency.setValueAtTime(480, now); osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);
      osc2.frequency.setValueAtTime(240, now); osc2.frequency.exponentialRampToValueAtTime(60, now + 0.28);
      flt.frequency.setValueAtTime(900, now); flt.frequency.exponentialRampToValueAtTime(150, now + 0.28);
    }
    g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(flt); osc2.connect(flt); flt.connect(g); g.connect(audioCtx.destination);
    osc.start(now); osc2.start(now); osc.stop(now + 0.45); osc2.stop(now + 0.45);
  } catch {}
}

export function createPortalGunModel() {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.052, 0.22), whiteMat); body.position.set(0, 0.01, -0.05); group.add(body);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.095, 0.045), darkMat); grip.position.set(0, -0.048, 0.015); grip.rotation.x = 0.28; group.add(grip);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.068, 12), bulbMat); bulb.position.set(0, 0.064, -0.045); group.add(bulb);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 12), darkMat); cap.position.set(0, 0.098, -0.045); group.add(cap);
  [[-0.018, 0.016], [0.018, 0.016], [0, -0.008]].forEach(([x, y]) => { const t = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), bulbMat); t.position.set(x, y, -0.165); group.add(t); });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.025), new THREE.MeshBasicMaterial({ map: makePanelTex('C-137', 'READY', '#4ade80', '#051a0a') }));
  screen.position.set(0, 0.022, 0.062); group.add(screen);
  group.visible = false;
  return {
    group,
    setMode: (mode, destName) => {
      const isErase = mode === 'portal_erase';
      bulbMat.color.setHex(isErase ? 0xf43f5e : 0x4ade80);
      screen.material.map?.dispose();
      screen.material.map = makePanelTex(isErase ? 'ERASE' : 'PORTAL', String(destName || 'READY').slice(0, 10), isErase ? '#f43f5e' : '#4ade80', '#051a0a');
      screen.material.needsUpdate = true;
    }
  };
}

export function createPortalMesh({ portalData, destSpace, onEnter, onRemove }) {
  const group = new THREE.Group();
  group.position.set(portalData.pos[0], portalData.pos[1], portalData.pos[2]);
  group.quaternion.set(portalData.quat[0], portalData.quat[1], portalData.quat[2], portalData.quat[3]);
  const vortexWrap = new THREE.Group(); vortexWrap.scale.set(0.68, 1.08, 1);
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ map: getVortexTex(), transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false }));
  vortexWrap.add(vortex); group.add(vortexWrap);
  const hitMesh = new THREE.Mesh(new THREE.CircleGeometry(0.95, 18), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
  hitMesh.scale.set(0.68, 1.08, 1); hitMesh.position.z = 0.02;
  hitMesh.userData = { isPortal: true, portalId: portalData.id, destId: portalData.destId, isButton: true, onActivate: () => onEnter(portalData.destId), onErase: () => onRemove(portalData.id) };
  group.add(hitMesh);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.30), new THREE.MeshBasicMaterial({ map: makePanelTex(destSpace.name.toUpperCase().slice(0, 18), 'WALK IN OR TAP', '#4ade80', '#041409'), side: THREE.DoubleSide }));
  label.position.set(0, 1.24, 0.03); group.add(label);
  const closeBtn = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.16), new THREE.MeshBasicMaterial({ map: makePanelTex('X CLOSE', '', '#f43f5e', '#1a0509'), side: THREE.DoubleSide }));
  closeBtn.position.set(0, -1.16, 0.04); closeBtn.userData = { isButton: true, onActivate: () => onRemove(portalData.id) }; group.add(closeBtn);
  return { group, vortex, hitMesh, closeBtn, portalData };
}