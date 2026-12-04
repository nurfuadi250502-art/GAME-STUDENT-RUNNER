import * as THREE from 'three';

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Asphalt base (rich sunlit slate)
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain + soft center shine
  const centerShine = ctx.createLinearGradient(0, 0, 512, 0);
  centerShine.addColorStop(0, 'rgba(15,23,42,0.22)');
  centerShine.addColorStop(0.5, 'rgba(226,232,240,0.08)');
  centerShine.addColorStop(1, 'rgba(15,23,42,0.22)');
  ctx.fillStyle = centerShine;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 50 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 8},${v + 20})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Side shoulder lines (bright golden-yellow curbs like the reference image)
  ctx.fillStyle = '#facc15';
  ctx.fillRect(10, 0, 12, 512);
  ctx.fillRect(490, 0, 12, 512);

  // 3-lane dashed dividers at 1/3 and 2/3 width
  ctx.fillStyle = '#ffffff';
  const lane1X = Math.round(512 * 0.333) - 4;
  const lane2X = Math.round(512 * 0.666) - 4;
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(lane1X, y, 8, 34);
    ctx.fillRect(lane2X, y, 8, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBuildingFacadeTexture(
  baseColor: string,
  windowColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);

  // Clean sunlit white horizontal floor bands
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let y = 0; y < 512; y += 48) {
    ctx.fillRect(0, y, 256, 7);
  }

  // Bright reflective sky-glass windows grid
  const cols = 4;
  const rows = 9;
  const marginX = 16;
  const gapX = 12;
  const winW = (256 - marginX * 2 - gapX * (cols - 1)) / cols;
  const winH = 35;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = marginX + c * (winW + gapX);
      const wy = 18 + r * 52;
      const glassGrad = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH);
      glassGrad.addColorStop(0, '#e0f2fe');
      glassGrad.addColorStop(0.55, windowColor);
      glassGrad.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, wy, winW, winH);

      // Diagonal crisp sky reflection
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.fillRect(wx + 3, wy + 3, winW * 0.38, winH - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Rounded banner background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 192);

  // Accent border
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  // Top accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(20, 20, 472, 12);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(title, 256, 94, 460);

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 25px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(subtitle, 256, 145, 460);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGateBannerTexture(
  gateCode: string,
  title: string,
  themeColor: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 768, 192);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, themeColor);
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 192);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 748, 172);

  ctx.textAlign = 'center';
  ctx.fillStyle = accentColor;
  ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(gateCode, 384, 68, 700);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(title, 384, 136, 710);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Bright blue vertical streetlamp banner with graduation cap & star emblem.
 */
export function createBankFlagTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1d4ed8');
  grad.addColorStop(1, '#2563eb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 256);

  // Crisp light-blue border
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 148, 244);

  // Academic graduation cap icon in white + gold tassel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(80, 48);
  ctx.lineTo(24, 78);
  ctx.lineTo(80, 108);
  ctx.lineTo(136, 78);
  ctx.closePath();
  ctx.fill();

  ctx.fillRect(48, 102, 64, 24);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(126, 78, 6, 42);
  ctx.beginPath();
  ctx.arc(129, 124, 6, 0, Math.PI * 2);
  ctx.fill();

  // Open book pages below cap
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(34, 146, 42, 42);
  ctx.fillRect(84, 146, 42, 42);

  // Gold accent strip at bottom
  ctx.fillStyle = '#facc15';
  ctx.fillRect(24, 210, 112, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Sunny teal-to-blue billboard featuring "STUDENT RUNNER!" with an open book & graduation cap motif.
 */
export function createPiggyBillboardTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 640, 360);
  bg.addColorStop(0, '#0284c7');
  bg.addColorStop(0.55, '#0ea5e9');
  bg.addColorStop(1, '#10b981');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 360);

  // Subtle decorative hills
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(520, 350, 180, Math.PI, 0);
  ctx.fill();

  // Outer golden border
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 626, 346);

  // Headline & subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px "Fredoka", "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('STUDENT RUNNER!', 34, 106);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 26px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Belajar Seru Sambil Berlari', 34, 160);

  // Green pill tag
  ctx.fillStyle = '#065f46';
  ctx.fillRect(34, 206, 290, 46);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('CEPAT · CERDAS · JUARA', 52, 237);

  // Open Book + Graduation Cap illustration on the right
  ctx.save();
  ctx.translate(490, 215);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-76, -10, 72, 68);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(4, -10, 72, 68);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(-82, 54, 164, 14);

  // Graduation cap on top of book
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(0, -88);
  ctx.lineTo(-78, -54);
  ctx.lineTo(0, -22);
  ctx.lineTo(78, -54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.fillRect(66, -52, 6, 40);
  ctx.beginPath();
  ctx.arc(69, -8, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 3-lane railway ballast bed + wooden sleepers + rail shadows matching the Subway Surfers terrain.
 */
export function createRailwayTrackTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Earthy gravel/ballast bed
  ctx.fillStyle = '#735b43';
  ctx.fillRect(0, 0, 768, 512);

  // Subtle gravel speckles
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 768;
    const y = Math.random() * 512;
    const shade = 85 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${shade + 16},${shade + 2},${shade - 14})`;
    ctx.fillRect(x, y, 3, 2);
  }

  // Darker ballast groove shadows under each of the 3 tracks
  const trackCenters = [128, 384, 640];
  for (const cx of trackCenters) {
    const grad = ctx.createLinearGradient(cx - 110, 0, cx + 110, 0);
    grad.addColorStop(0, 'rgba(30,20,10,0.28)');
    grad.addColorStop(0.5, 'rgba(130,105,78,0.12)');
    grad.addColorStop(1, 'rgba(30,20,10,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 110, 0, 220, 512);

    // Wooden sleepers (ties) every 48px
    for (let y = 10; y < 512; y += 48) {
      ctx.fillStyle = '#5c361a';
      ctx.fillRect(cx - 86, y, 172, 22);
      ctx.fillStyle = '#7c4a25';
      ctx.fillRect(cx - 84, y + 2, 168, 12);
      // Steel tie plates
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 60, y + 3, 18, 16);
      ctx.fillRect(cx + 42, y + 3, 18, 16);
    }

    // Twin steel rails (2D base + highlight; 3D rails sit on top)
    for (const rx of [cx - 52, cx + 52]) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(rx - 6, 0, 12, 512);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(rx - 2, 0, 4, 512);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStoneWallTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b8ac99';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#8b7e6b';
  ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ctx.strokeRect(0, y, 256, 64);
    const offset = row % 2 === 0 ? 0 : 64;
    for (let x = offset; x < 256; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRiverWaterTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#93c5fd');
  grad.addColorStop(0.25, '#38bdf8');
  grad.addColorStop(0.5, '#0ea5e9');
  grad.addColorStop(0.75, '#38bdf8');
  grad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Sparkling white water foam ripples
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 5;
  for (let y = 24; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.quadraticCurveTo(128, y + 14, 228, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTownhouseFacadeTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm sunlit sandstone/tan brick facade
  ctx.fillStyle = '#d4a373';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle horizontal stone bands
  ctx.fillStyle = '#e6ccb2';
  for (let y = 0; y < 512; y += 120) {
    ctx.fillRect(0, y, 256, 12);
  }

  // Classic blue-framed multi-pane windows
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const wx = 24 + c * 74;
      const wy = 34 + r * 120;
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(wx - 4, wy - 4, 58, 78);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(wx, wy, 50, 70);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(wx + 4, wy + 4, 18, 28);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(wx + 23, wy, 4, 70);
      ctx.fillRect(wx, wy + 33, 50, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCapGraffitiTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(0, 0, 256, 160);

  // Green graffiti splatter backdrop
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(128, 92, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(78, 86, 26, 0, Math.PI * 2);
  ctx.arc(178, 86, 26, 0, Math.PI * 2);
  ctx.fill();

  // Yellow graffiti "SUB SURF" crest with crisp black outline
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px "Fredoka", Arial, sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText('SUB', 128, 72);
  ctx.fillStyle = '#fde047';
  ctx.fillText('SUB', 128, 72);

  ctx.font = 'bold 50px "Fredoka", Arial, sans-serif';
  ctx.strokeText('SURF', 128, 126);
  ctx.fillStyle = '#facc15';
  ctx.fillText('SURF', 128, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHoverboardTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Crimson red deck with diagonal darker red stripes & golden yellow edge
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = '#b91c1c';
  for (let y = -40; y < 560; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y - 28);
    ctx.lineTo(256, y - 6);
    ctx.lineTo(0, y + 22);
    ctx.closePath();
    ctx.fill();
  }

  // Golden-yellow bevel rim
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 22;
  ctx.strokeRect(8, 8, 240, 496);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
