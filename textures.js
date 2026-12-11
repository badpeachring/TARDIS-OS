import * as THREE from 'three';

let cached = null;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  t.anisotropy = 4;
  t.userData = { shared: true };
  return t;
}

export function createProceduralTextures() {
  if (cached) return cached;

  // 1. Grated Brass & Dark Steel Floor
  const [fc, fctx] = makeCanvas(512, 512);
  fctx.fillStyle = '#181412';
  fctx.fillRect(0, 0, 512, 512);
  fctx.strokeStyle = '#5c4329';
  fctx.lineWidth = 4;
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      fctx.strokeRect(x + 3, y + 3, 26, 26);
      fctx.fillStyle = 'rgba(245,158,11,0.08)';
      fctx.fillRect(x + 6, y + 6, 20, 20);
    }
  }
  fctx.strokeStyle = '#8a6236';
  fctx.lineWidth = 8;
  fctx.strokeRect(4, 4, 504, 504);
  const grateFloor = finalizeTex(fc, 7, 7);

  // 2. Brushed Dark Steel & Bronze Wall Panel
  const [mc, mctx] = makeCanvas(512, 512);
  const mg = mctx.createLinearGradient(0, 0, 0, 512);
  mg.addColorStop(0, '#1c2029');
  mg.addColorStop(0.5, '#252933');
  mg.addColorStop(1, '#171920');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 600; i++) {
    mctx.fillStyle = `rgba(255,220,170,${Math.random() * 0.035})`;
    mctx.fillRect(0, Math.random() * 512, 512, 1.5);
  }
  mctx.strokeStyle = 'rgba(217,155,75,0.28)';
  mctx.lineWidth = 4;
  mctx.strokeRect(10, 10, 492, 492);
  const darkMetal = finalizeTex(mc, 2, 2);

  // 3. Rich Warm Walnut Wood (Bookshelves & Chalkboard Frame)
  const [wc, wctx] = makeCanvas(512, 512);
  wctx.fillStyle = '#3b2314';
  wctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    wctx.strokeStyle = i % 2 ? 'rgba(24,12,6,0.35)' : 'rgba(130,78,42,0.24)';
    wctx.lineWidth = 2 + Math.random() * 6;
    wctx.beginPath();
    const y = Math.random() * 512;
    wctx.moveTo(0, y);
    wctx.bezierCurveTo(170, y + (Math.random() - 0.5) * 20, 340, y + (Math.random() - 0.5) * 20, 512, y);
    wctx.stroke();
  }
  const walnutWood = finalizeTex(wc, 2, 2);

  // 4. Overhead Spinning Gallifreyan Engraved Ring
  const [gc, gctx] = makeCanvas(1024, 1024);
  gctx.clearRect(0, 0, 1024, 1024);
  const cx = 512, cy = 512;
  gctx.strokeStyle = '#fbbf24';
  gctx.lineWidth = 10;
  gctx.beginPath(); gctx.arc(cx, cy, 465, 0, Math.PI * 2); gctx.stroke();
  gctx.lineWidth = 5;
  gctx.beginPath(); gctx.arc(cx, cy, 410, 0, Math.PI * 2); gctx.stroke();
  gctx.strokeStyle = 'rgba(253,224,71,0.75)';
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 437;
    const ry = cy + Math.sin(a) * 437;
    gctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
    gctx.beginPath();
    gctx.arc(rx, ry, i % 3 === 0 ? 22 : 11, 0, Math.PI * 2);
    gctx.stroke();
    if (i % 2 === 0) {
      gctx.fillStyle = '#fde68a';
      gctx.beginPath(); gctx.arc(rx + 6, ry - 4, 4, 0, Math.PI * 2); gctx.fill();
    }
  }
  const gallifreyRing = finalizeTex(gc, 1, 1);

  // 5. Recessed Amber Roundel Glow
  const [rc, rctx] = makeCanvas(256, 256);
  const rg = rctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  rg.addColorStop(0, '#fff7d6');
  rg.addColorStop(0.35, '#fbbf24');
  rg.addColorStop(0.75, '#b45309');
  rg.addColorStop(1, '#291507');
  rctx.fillStyle = rg;
  rctx.fillRect(0, 0, 256, 256);
  rctx.strokeStyle = '#451a03';
  rctx.lineWidth = 14;
  rctx.beginPath(); rctx.arc(128, 128, 110, 0, Math.PI * 2); rctx.stroke();
  const roundelGlow = finalizeTex(rc, 1, 1);

  cached = { grateFloor, darkMetal, walnutWood, gallifreyRing, roundelGlow };
  return cached;
}

export function makePanelTex(title, sub = '', accent = '#fbbf24', bg = '#120e0b') {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = accent;
  ctx.font = '900 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, sub ? 112 : 142);
  if (sub) {
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(sub, 256, 178);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}