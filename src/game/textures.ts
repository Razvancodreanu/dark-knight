import * as THREE from 'three';

/**
 * Generates high-contrast Gothic building facade texture with lit/unlit windows and stone ledges.
 */
export function createBuildingFacadeTexture(
  windowTint = '#ffd996',
  wallBase = '#161b26',
  seed = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = wallBase;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle vertical Gothic stone ribs
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let x = 0; x < canvas.width; x += 32) {
    ctx.fillRect(x, 0, 4, canvas.height);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 28; x < canvas.width; x += 32) {
    ctx.fillRect(x, 0, 4, canvas.height);
  }

  // Deterministic pseudo-random
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const cols = 8;
  const rows = 18;
  const cellW = canvas.width / cols;
  const cellH = canvas.height / rows;

  for (let r = 1; r < rows; r++) {
    // Horizontal stone cornice every 6 floors
    if (r % 6 === 0) {
      ctx.fillStyle = 'rgba(120, 140, 170, 0.14)';
      ctx.fillRect(0, r * cellH - 3, canvas.width, 4);
    }

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 7;
      const wy = r * cellH + 5;
      const ww = cellW - 14;
      const wh = cellH - 10;

      const litRoll = rand();
      if (litRoll > 0.68) {
        const bright = 0.45 + rand() * 0.55;
        ctx.fillStyle = windowTint;
        ctx.globalAlpha = bright;
        ctx.fillRect(wx, wy, ww, wh);
        // Inner dark mullion bar
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#0d1118';
        ctx.fillRect(wx + ww * 0.46, wy, 2, wh);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#0a0e16';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeStyle = 'rgba(80, 110, 150, 0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx, wy, ww, wh);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Wet rooftop concrete texture with puddles and tactical grid seams.
 */
export function createRooftopTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b212d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 22);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Tile expansion seams
  ctx.strokeStyle = 'rgba(6, 9, 15, 0.72)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Wet dark puddles
  for (let i = 0; i < 14; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 20 + Math.random() * 48;
    const ry = 14 + Math.random() * 34;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, rx);
    grad.addColorStop(0, 'rgba(60, 95, 145, 0.22)');
    grad.addColorStop(0.7, 'rgba(15, 24, 38, 0.25)');
    grad.addColorStop(1, 'rgba(15, 24, 38, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing Bat-Signal sky projection disc texture.
 */
export function createBatSignalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);

  // Soft cloudy yellow-white searchlight circle
  const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 245);
  grad.addColorStop(0, 'rgba(255, 246, 195, 0.96)');
  grad.addColorStop(0.62, 'rgba(235, 218, 145, 0.72)');
  grad.addColorStop(0.84, 'rgba(165, 175, 200, 0.22)');
  grad.addColorStop(1, 'rgba(100, 120, 160, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 248, 0, Math.PI * 2);
  ctx.fill();

  // Classic sharp Bat emblem silhouette in center
  ctx.save();
  ctx.translate(256, 260);
  ctx.scale(1.18, 1.18);
  ctx.fillStyle = '#090c12';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(10, -48); // right ear
  ctx.lineTo(18, -22);
  ctx.quadraticCurveTo(45, -18, 66, -42);
  ctx.quadraticCurveTo(102, -32, 134, -8); // right wingtip
  ctx.quadraticCurveTo(106, 2, 92, 24);
  ctx.quadraticCurveTo(72, 10, 52, 32);
  ctx.quadraticCurveTo(26, 16, 0, 52); // bottom tail point
  ctx.quadraticCurveTo(-26, 16, -52, 32);
  ctx.quadraticCurveTo(-72, 10, -92, 24);
  ctx.quadraticCurveTo(-106, 2, -134, -8); // left wingtip
  ctx.quadraticCurveTo(-102, -32, -66, -42);
  ctx.quadraticCurveTo(-45, -18, -18, -22);
  ctx.lineTo(-10, -48); // left ear
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing Gothic neon rooftop sign texture.
 */
export function createNeonSignTexture(text: string, color: string, bg = '#090d14'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.font = '900 44px "Segoe UI", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Gothic Clock Tower glowing face texture.
 */
export function createClockFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 240);
  grad.addColorStop(0, '#fff2c6');
  grad.addColorStop(0.75, '#e8b658');
  grad.addColorStop(1, '#573c17');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#12151c';
  ctx.lineWidth = 18;
  ctx.stroke();

  // Roman-style hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(a);
    ctx.fillStyle = '#11131a';
    ctx.fillRect(-6, -220, 12, i % 3 === 0 ? 48 : 28);
    ctx.restore();
  }

  // Clock hands (~11:55 midnight tension)
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-0.4);
  ctx.fillStyle = '#0e1118';
  ctx.fillRect(-9, -155, 18, 165);
  ctx.restore();

  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-0.08);
  ctx.fillStyle = '#0e1118';
  ctx.fillRect(-6, -205, 12, 215);
  ctx.restore();

  ctx.fillStyle = '#0e1118';
  ctx.beginPath();
  ctx.arc(256, 256, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Rain-slicked Gotham wet asphalt street texture with yellow lane markings and puddles.
 */
export function createAsphaltRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#131720';
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt aggregate noise
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 14 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet rain puddles reflecting midnight blue
  for (let i = 0; i < 16; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const r = 24 + Math.random() * 55;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, 'rgba(65, 110, 170, 0.24)');
    grad.addColorStop(1, 'rgba(15, 22, 34, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Double yellow center stripe
  ctx.fillStyle = 'rgba(234, 179, 8, 0.72)';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // White dashed outer lane lines
  ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(118, y, 5, 34);
    ctx.fillRect(389, y, 5, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

