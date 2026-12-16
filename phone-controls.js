import * as THREE from 'three';

const MODAL_IDS = [
  'oneRingModal', 'scarletModal', 'godTermHud', 'funnelModal',
  'cloudModal', 'databankModal', 'webhookModal', 'atlasModal',
  'blueprintModal', 'officeDock', 'studioDrawer'
];

export function createPhoneControls({ camera, renderer, controls2d, getEnv }) {
  let active = false;
  let yaw = Math.PI;
  let pitch = 0;
  let joyX = 0;
  let joyY = 0;
  let flyDir = 0;
  let turbo = false;
  let joyTouchId = null;
  let lookTouchId = null;
  let lookLastX = 0;
  let lookLastY = 0;
  let lookMoved = false;
  let mouseLookDown = false;

  const lastCamPos = new THREE.Vector3(9999, 9999, 9999);
  const lookDir = new THREE.Vector3(0, 0, -1);
  const tmpDir = new THREE.Vector3();

  // Build sleek non-blocking mobile HUD overlay
  const hud = document.createElement('div');
  hud.id = 'phoneControlsHud';
  hud.className = 'hidden fixed inset-0 z-10 pointer-events-none select-none';
  hud.innerHTML = `
    <div id='phJoyBase' class='pointer-events-auto fixed left-4 bottom-24 w-28 h-28 rounded-full bg-black/45 border-2 border-amber-400/55 backdrop-blur-sm shadow-[0_0_20px_rgba(0,0,0,0.45)] flex items-center justify-center touch-none'>
      <div class='w-10 h-10 rounded-full border border-amber-300/25 pointer-events-none'></div>
      <div id='phJoyKnob' class='absolute w-12 h-12 rounded-full bg-gradient-to-br from-amber-300/90 to-orange-500/90 border-2 border-white/80 shadow-lg pointer-events-none'></div>
    </div>
    <div class='pointer-events-auto fixed right-3.5 bottom-24 flex flex-col gap-2 touch-none'>
      <button id='phSpeedBtn' type='button' class='w-11 h-9 rounded-xl bg-black/65 border border-cyan-400/60 text-cyan-200 font-mono font-black text-[11px] backdrop-blur-sm active:scale-95'>1x</button>
      <button id='phFlyUp' type='button' aria-label='Fly Up' class='w-11 h-11 rounded-xl bg-black/65 border border-amber-400/65 text-amber-200 font-black text-base backdrop-blur-sm active:bg-amber-400 active:text-slate-950'>▲</button>
      <button id='phFlyDn' type='button' aria-label='Fly Down' class='w-11 h-11 rounded-xl bg-black/65 border border-amber-400/65 text-amber-200 font-black text-base backdrop-blur-sm active:bg-amber-400 active:text-slate-950'>▼</button>
    </div>`;
  document.body.appendChild(hud);

  const joyBase = document.getElementById('phJoyBase');
  const joyKnob = document.getElementById('phJoyKnob');
  const speedBtn = document.getElementById('phSpeedBtn');
  const flyUpBtn = document.getElementById('phFlyUp');
  const flyDnBtn = document.getElementById('phFlyDn');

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

  function syncAnglesFromCamera() {
    if (controls2d?.target) {
      tmpDir.copy(controls2d.target).sub(camera.position);
      if (tmpDir.lengthSq() < 0.0001) camera.getWorldDirection(tmpDir);
    } else {
      camera.getWorldDirection(tmpDir);
    }
    tmpDir.normalize();
    yaw = Math.atan2(tmpDir.x, tmpDir.z);
    pitch = Math.max(-1.35, Math.min(1.35, Math.asin(Math.max(-1, Math.min(1, tmpDir.y)))));
  }

  function applyLookToCamera() {
    const cp = Math.cos(pitch);
    lookDir.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp).normalize();
    if (controls2d?.target) {
      controls2d.target.copy(camera.position).addScaledVector(lookDir, 0.25);
    }
    camera.lookAt(camera.position.x + lookDir.x, camera.position.y + lookDir.y, camera.position.z + lookDir.z);
    lastCamPos.copy(camera.position);
  }

  function resetJoystick() {
    joyTouchId = null;
    joyX = 0;
    joyY = 0;
    if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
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

  // Left-thumb joystick multi-touch handlers
  joyBase.addEventListener('touchstart', e => {
    e.preventDefault(); e.stopPropagation();
    if (joyTouchId !== null) return;
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystickFromPoint(t.clientX, t.clientY);
  }, { passive: false });

  joyBase.addEventListener('touchmove', e => {
    e.preventDefault(); e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) { updateJoystickFromPoint(t.clientX, t.clientY); break; }
    }
  }, { passive: false });

  const endJoy = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) { resetJoystick(); break; }
    }
  };
  joyBase.addEventListener('touchend', endJoy, { passive: true });
  joyBase.addEventListener('touchcancel', endJoy, { passive: true });

  // Fly Up / Fly Down hold buttons
  function wireHoldBtn(el, dirVal) {
    const start = e => { e.preventDefault(); e.stopPropagation(); flyDir = dirVal; };
    const stop = e => { e.stopPropagation(); if (flyDir === dirVal) flyDir = 0; };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchend', stop, { passive: true });
    el.addEventListener('touchcancel', stop, { passive: true });
    el.addEventListener('mousedown', start);
    el.addEventListener('mouseup', stop);
    el.addEventListener('mouseleave', stop);
  }
  wireHoldBtn(flyUpBtn, 1);
  wireHoldBtn(flyDnBtn, -1);

  speedBtn.addEventListener('click', e => {
    e.stopPropagation();
    turbo = !turbo;
    speedBtn.textContent = turbo ? '2.5x' : '1x';
    speedBtn.classList.toggle('bg-cyan-400', turbo);
    speedBtn.classList.toggle('text-slate-950', turbo);
    speedBtn.classList.toggle('bg-black/65', !turbo);
    speedBtn.classList.toggle('text-cyan-200', !turbo);
  });

  // Canvas swipe-to-look (simultaneous with left-thumb joystick; quick taps still click 3D doors/buttons)
  const dom = renderer.domElement;
  dom.addEventListener('touchstart', e => {
    if (!active || isModalOpen()) return;
    if (lookTouchId !== null) return;
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) continue;
      lookTouchId = t.identifier;
      lookLastX = t.clientX;
      lookLastY = t.clientY;
      lookMoved = false;
      break;
    }
  }, { passive: true });

  dom.addEventListener('touchmove', e => {
    if (!active || lookTouchId === null || isModalOpen()) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== lookTouchId) continue;
      const dx = t.clientX - lookLastX;
      const dy = t.clientY - lookLastY;
      if (!lookMoved && Math.hypot(dx, dy) < 4) return;
      lookMoved = true;
      lookLastX = t.clientX;
      lookLastY = t.clientY;
      const sens = 0.0052;
      yaw -= dx * sens;
      pitch = Math.max(-1.35, Math.min(1.35, pitch - dy * sens));
      applyLookToCamera();
      break;
    }
  }, { passive: true });

  const endLook = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) { lookTouchId = null; break; }
    }
  };
  dom.addEventListener('touchend', endLook, { passive: true });
  dom.addEventListener('touchcancel', endLook, { passive: true });

  // Mouse drag fallback if ever opened on desktop
  dom.addEventListener('mousedown', e => {
    if (!active || isModalOpen() || e.button !== 0) return;
    mouseLookDown = true; lookLastX = e.clientX; lookLastY = e.clientY;
  });
  window.addEventListener('mousemove', e => {
    if (!active || !mouseLookDown || isModalOpen()) return;
    const dx = e.clientX - lookLastX, dy = e.clientY - lookLastY;
    lookLastX = e.clientX; lookLastY = e.clientY;
    yaw -= dx * 0.0045;
    pitch = Math.max(-1.35, Math.min(1.35, pitch - dy * 0.0045));
    applyLookToCamera();
  });
  window.addEventListener('mouseup', () => { mouseLookDown = false; });

  function update(dt) {
    const shouldRun = isPhone2DVisible();
    const modalUp = isModalOpen();
    hud.classList.toggle('hidden', !shouldRun || modalUp);

    if (!shouldRun) {
      if (active) {
        active = false;
        resetJoystick();
        flyDir = 0;
        lookTouchId = null;
      }
      return;
    }

    if (!active) {
      active = true;
      if (controls2d) {
        controls2d.enabled = false;
        controls2d.enableDamping = false;
        controls2d.minDistance = 0.05;
        controls2d.maxDistance = 500;
      }
      syncAnglesFromCamera();
      applyLookToCamera();
      return;
    }

    if (controls2d && controls2d.enabled) controls2d.enabled = false;

    // Detect external warp/teleport (e.g. entering a bunker or changing worlds)
    if (camera.position.distanceTo(lastCamPos) > 0.65) {
      syncAnglesFromCamera();
      applyLookToCamera();
      return;
    }

    if (modalUp) {
      if (joyX || joyY) resetJoystick();
      flyDir = 0;
      return;
    }

    const env = getEnv?.();
    const baseSpd = (env?.isFreeRoamSpace || (env?.bounds?.maxR || 0) > 60) ? 9.5 : 4.2;
    const spd = baseSpd * (turbo ? 2.5 : 1.0);
    const step = Math.min(dt || 0.016, 0.06);

    if (Math.abs(joyX) > 0.06 || Math.abs(joyY) > 0.06 || flyDir !== 0) {
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const moveFwd = -joyY;
      const moveRight = joyX;
      camera.position.x += (fwdX * moveFwd + (-fwdZ) * moveRight) * spd * step;
      camera.position.z += (fwdZ * moveFwd + fwdX * moveRight) * spd * step;
      camera.position.y += flyDir * (spd * 0.78) * step;
    }

    applyLookToCamera();
  }

  return { update, syncAnglesFromCamera };
}