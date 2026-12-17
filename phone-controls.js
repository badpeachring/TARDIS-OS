import * as THREE from 'three';

const MODAL_IDS = [
  'oneRingModal', 'scarletModal', 'godTermHud', 'funnelModal',
  'cloudModal', 'databankModal', 'webhookModal', 'atlasModal',
  'blueprintModal', 'officeDock', 'studioDrawer'
];

export function createPhoneControls({ camera, renderer, controls2d, getEnv }) {
  let active = false;
  let yaw = 0;
  let pitch = 0;
  let joyX = 0;
  let joyY = 0;
  let flyDir = 0;
  let turbo = false;
  let joyPtrId = null;
  let lookPtrId = null;
  let lookLastX = 0;
  let lookLastY = 0;
  let lookMoved = false;

  const lastCamPos = new THREE.Vector3(99999, 99999, 99999);
  const tmpDir = new THREE.Vector3();

  function isModalOpen() {
    return MODAL_IDS.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
  }

  function isPhone2DVisible() {
    if (renderer.xr.isPresenting) return false;
    const bar = document.getElementById('phoneBar');
    const launch = document.getElementById('launchScreen');
    const barOn = bar && !bar.classList.contains('hidden');
    const launchOff = !launch || launch.classList.contains('hidden');
    return !!(barOn && launchOff);
  }

  // Hard-mute OrbitControls.update() whenever Phone 2D Mode is active so it can NEVER push camera backward
  if (controls2d && !controls2d.__phOrigUpdate) {
    controls2d.__phOrigUpdate = controls2d.update.bind(controls2d);
    controls2d.update = function (...args) {
      if (active || isPhone2DVisible()) return false;
      return controls2d.__phOrigUpdate(...args);
    };
  }

  // Build sleek non-blocking mobile HUD overlay
  const existingHud = document.getElementById('phoneControlsHud');
  if (existingHud) existingHud.remove();
  const hud = document.createElement('div');
  hud.id = 'phoneControlsHud';
  hud.className = 'hidden fixed inset-0 z-10 pointer-events-none select-none';
  hud.innerHTML = `
    <div id='phJoyBase' class='pointer-events-auto fixed left-4 bottom-24 w-28 h-28 rounded-full bg-black/45 border-2 border-amber-400/55 backdrop-blur-sm shadow-[0_0_20px_rgba(0,0,0,0.45)] flex items-center justify-center touch-none'>
      <div class='w-10 h-10 rounded-full border border-amber-300/25 pointer-events-none'></div>
      <div id='phJoyKnob' class='absolute w-12 h-12 rounded-full bg-gradient-to-br from-amber-300/90 to-orange-500/90 border-2 border-white/80 shadow-lg pointer-events-none'></div>
    </div>
    <div class='pointer-events-auto fixed right-3.5 bottom-24 flex flex-col gap-2 touch-none'>
      <button id='phResetBtn' type='button' aria-label='Recenter at Spawn' class='w-11 h-9 rounded-xl bg-black/65 border border-emerald-400/65 text-emerald-200 font-black text-sm backdrop-blur-sm active:bg-emerald-400 active:text-slate-950'>⌂</button>
      <button id='phSpeedBtn' type='button' class='w-11 h-9 rounded-xl bg-black/65 border border-cyan-400/60 text-cyan-200 font-mono font-black text-[11px] backdrop-blur-sm active:scale-95'>1x</button>
      <button id='phFlyUp' type='button' aria-label='Fly Up' class='w-11 h-11 rounded-xl bg-black/65 border border-amber-400/65 text-amber-200 font-black text-base backdrop-blur-sm active:bg-amber-400 active:text-slate-950'>▲</button>
      <button id='phFlyDn' type='button' aria-label='Fly Down' class='w-11 h-11 rounded-xl bg-black/65 border border-amber-400/65 text-amber-200 font-black text-base backdrop-blur-sm active:bg-amber-400 active:text-slate-950'>▼</button>
    </div>`;
  document.body.appendChild(hud);

  const joyBase = document.getElementById('phJoyBase');
  const joyKnob = document.getElementById('phJoyKnob');
  const resetBtn = document.getElementById('phResetBtn');
  const speedBtn = document.getElementById('phSpeedBtn');
  const flyUpBtn = document.getElementById('phFlyUp');
  const flyDnBtn = document.getElementById('phFlyDn');

  function stopAllInput() {
    joyPtrId = null;
    lookPtrId = null;
    joyX = 0;
    joyY = 0;
    flyDir = 0;
    if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
  }

  function syncAnglesFromCamera(preferTarget = true) {
    let ok = false;
    if (preferTarget && controls2d?.target) {
      tmpDir.copy(controls2d.target).sub(camera.position);
      if (tmpDir.lengthSq() > 0.04) { tmpDir.normalize(); ok = true; }
    }
    if (!ok) {
      camera.getWorldDirection(tmpDir);
      if (tmpDir.lengthSq() > 0.0001) { tmpDir.normalize(); ok = true; }
    }
    if (ok) {
      yaw = Math.atan2(-tmpDir.x, -tmpDir.z);
      pitch = Math.max(-1.35, Math.min(1.35, Math.asin(Math.max(-1, Math.min(1, tmpDir.y)))));
    }
  }

  function applyCamera() {
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    if (controls2d?.target) {
      controls2d.target.set(
        camera.position.x + fwdX * 2.0,
        camera.position.y - 0.2,
        camera.position.z + fwdZ * 2.0
      );
    }
    lastCamPos.copy(camera.position);
  }

  function recenterAtSpawn() {
    stopAllInput();
    const env = getEnv?.();
    const sp = env?.spawn || { x: 0, y: 0, z: 3.5 };
    camera.position.set(sp.x || 0, (sp.y || 0) + 1.6, sp.z || 3.5);
    yaw = 0;
    pitch = 0;
    applyCamera();
  }

  function updateJoystickFromPoint(clientX, clientY) {
    const rect = joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    joyX = +(dx / maxR).toFixed(3);
    joyY = +(dy / maxR).toFixed(3);
    if (joyKnob) joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }

  // Left-thumb joystick using Pointer Capture (cannot get stuck on release)
  joyBase.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (joyPtrId !== null) return;
    joyPtrId = e.pointerId;
    try { joyBase.setPointerCapture(e.pointerId); } catch {}
    updateJoystickFromPoint(e.clientX, e.clientY);
  });
  joyBase.addEventListener('pointermove', e => {
    if (e.pointerId !== joyPtrId) return;
    e.preventDefault(); e.stopPropagation();
    updateJoystickFromPoint(e.clientX, e.clientY);
  });
  const endJoy = e => {
    if (e.pointerId !== joyPtrId) return;
    joyPtrId = null; joyX = 0; joyY = 0;
    if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
  };
  joyBase.addEventListener('pointerup', endJoy);
  joyBase.addEventListener('pointercancel', endJoy);
  joyBase.addEventListener('lostpointercapture', endJoy);

  // Fly Up / Down hold buttons using Pointer Capture (no ghost mousedown)
  function wireHoldBtn(el, dirVal) {
    let holdPtr = null;
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      holdPtr = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch {}
      flyDir = dirVal;
    });
    const stop = e => {
      if (holdPtr !== null && e.pointerId !== holdPtr) return;
      holdPtr = null;
      if (flyDir === dirVal) flyDir = 0;
    };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('lostpointercapture', stop);
  }
  wireHoldBtn(flyUpBtn, 1);
  wireHoldBtn(flyDnBtn, -1);

  resetBtn.addEventListener('click', e => {
    e.stopPropagation();
    recenterAtSpawn();
  });

  speedBtn.addEventListener('click', e => {
    e.stopPropagation();
    turbo = !turbo;
    speedBtn.textContent = turbo ? '2.5x' : '1x';
    speedBtn.classList.toggle('bg-cyan-400', turbo);
    speedBtn.classList.toggle('text-slate-950', turbo);
    speedBtn.classList.toggle('bg-black/65', !turbo);
    speedBtn.classList.toggle('text-cyan-200', !turbo);
  });

  // Right-thumb / canvas swipe-to-look (simultaneous with joystick; quick taps still click 3D objects)
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', e => {
    if (!active || isModalOpen()) return;
    if (e.pointerId === joyPtrId || lookPtrId !== null) return;
    lookPtrId = e.pointerId;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    lookMoved = false;
  });
  window.addEventListener('pointermove', e => {
    if (!active || e.pointerId !== lookPtrId || isModalOpen()) return;
    const dx = e.clientX - lookLastX;
    const dy = e.clientY - lookLastY;
    if (!lookMoved && Math.hypot(dx, dy) < 4) return;
    lookMoved = true;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    const sens = 0.0048;
    yaw -= dx * sens;
    pitch = Math.max(-1.35, Math.min(1.35, pitch - dy * sens));
    applyCamera();
  });
  const endLook = e => {
    if (e.pointerId === lookPtrId) lookPtrId = null;
  };
  window.addEventListener('pointerup', endLook);
  window.addEventListener('pointercancel', endLook);
  window.addEventListener('blur', stopAllInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAllInput(); });

  // Immediately disable OrbitControls the moment Phone 2D button is tapped
  document.getElementById('phoneTestBtn')?.addEventListener('click', () => {
    if (controls2d) { controls2d.enabled = false; controls2d.enableDamping = false; controls2d.autoRotate = false; }
  });

  function update(dt) {
    const shouldRun = isPhone2DVisible();
    const modalUp = isModalOpen();
    hud.classList.toggle('hidden', !shouldRun || modalUp);

    if (!shouldRun) {
      if (active) {
        active = false;
        stopAllInput();
      }
      return;
    }

    if (controls2d) {
      if (controls2d.enabled) controls2d.enabled = false;
      if (controls2d.enableDamping) controls2d.enableDamping = false;
      if (controls2d.autoRotate) controls2d.autoRotate = false;
    }

    if (!active) {
      active = true;
      stopAllInput();
      syncAnglesFromCamera(true);
      applyCamera();
      return;
    }

    // Detect external space load or bunker teleport and snap cleanly without drift
    if (camera.position.distanceTo(lastCamPos) > 0.65) {
      stopAllInput();
      syncAnglesFromCamera(true);
      applyCamera();
      return;
    }

    if (modalUp) {
      if (joyX || joyY || flyDir) stopAllInput();
      return;
    }

    const env = getEnv?.();
    const baseSpd = (env?.isFreeRoamSpace || (env?.bounds?.maxR || 0) > 60) ? 8.5 : 4.0;
    const spd = baseSpd * (turbo ? 2.5 : 1.0);
    const step = Math.min(dt || 0.016, 0.05);

    if (Math.abs(joyX) > 0.08 || Math.abs(joyY) > 0.08 || flyDir !== 0) {
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const moveFwd = -joyY;
      const moveRight = joyX;
      camera.position.x += (fwdX * moveFwd + rightX * moveRight) * spd * step;
      camera.position.z += (fwdZ * moveFwd + rightZ * moveRight) * spd * step;
      camera.position.y += flyDir * (spd * 0.78) * step;
      applyCamera();
    } else {
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      lastCamPos.copy(camera.position);
    }
  }

  return { update, syncAnglesFromCamera, recenterAtSpawn };
}