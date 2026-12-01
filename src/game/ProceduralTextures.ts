import * as THREE from 'three';

export interface MansionMaterials {
  woodFloor: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  oakFurniture: THREE.MeshStandardMaterial;
  mahoganyFurniture: THREE.MeshStandardMaterial;
  wallpaperGreen: THREE.MeshStandardMaterial;
  wallpaperBrown: THREE.MeshStandardMaterial;
  stoneWall: THREE.MeshStandardMaterial;
  basementFloor: THREE.MeshStandardMaterial;
  tileFloor: THREE.MeshStandardMaterial;
  carpetFloor: THREE.MeshStandardMaterial;
  gardenGravel: THREE.MeshStandardMaterial;
  ceilingPlaster: THREE.MeshStandardMaterial;
  rustedIron: THREE.MeshStandardMaterial;
  forgedSteel: THREE.MeshStandardMaterial;
  tarnishedBrass: THREE.MeshStandardMaterial;
  copperMat: THREE.MeshStandardMaterial;
  dirtyGlass: THREE.MeshPhysicalMaterial;
  mirrorGlass: THREE.MeshStandardMaterial;
  fabricBed: THREE.MeshStandardMaterial;
  curtainFabric: THREE.MeshStandardMaterial;
  porcelain: THREE.MeshStandardMaterial;
  bottleGlass: THREE.MeshPhysicalMaterial;
  batteryBody: THREE.MeshStandardMaterial;
  paperNote: THREE.MeshStandardMaterial;
  planksBarricade: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Converts a grayscale height canvas into a linear tangent-space normal map
 * using a wrapping 3x3 Sobel filter so textures tile seamlessly.
 */
export function heightCanvasToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
  repeat = true
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = makeCanvas(w, h);
  const dstImg = nCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x: number, y: number): number => {
    const sx = repeat ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const sy = repeat ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  nCtx.putImageData(dstImg, 0, 0);
  const tex = new THREE.CanvasTexture(nCanvas);
  // Data maps must stay linear (default NoColorSpace)
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function makeWoodTextureSet(
  baseHex: string,
  grainHex: string,
  plankCount = 10,
  scratches = true,
  normalStrength = 2.6
): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const tone = (Math.random() - 0.5) * 26;
    cCtx.fillStyle = tone > 0 ? `rgba(245,220,190,${tone / 255})` : `rgba(0,0,0,${-tone / 255})`;
    cCtx.fillRect(0, y0, size, plankH);

    // Subtle plank-to-plank height and sheen variation
    const hVal = Math.floor(128 + (Math.random() - 0.5) * 24);
    bCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    bCtx.fillRect(0, y0, size, plankH);

    const roughShade = Math.floor(150 + (Math.random() - 0.5) * 52);
    rCtx.fillStyle = `rgb(${roughShade},${roughShade},${roughShade})`;
    rCtx.fillRect(0, y0, size, plankH);

    // Fine flowing cathedral wood grain
    for (let g = 0; g < 24; g++) {
      const gy = y0 + Math.random() * plankH;
      const wave = (Math.random() - 0.5) * 10;
      cCtx.strokeStyle = grainHex;
      cCtx.globalAlpha = 0.14 + Math.random() * 0.22;
      cCtx.lineWidth = 0.7 + Math.random() * 1.4;
      cCtx.beginPath();
      cCtx.moveTo(0, gy);
      cCtx.bezierCurveTo(170, gy + wave, 340, gy - wave, size, gy);
      cCtx.stroke();

      bCtx.strokeStyle = g % 2 === 0 ? 'rgba(65,65,65,0.45)' : 'rgba(175,175,175,0.35)';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(0, gy);
      bCtx.bezierCurveTo(170, gy + wave, 340, gy - wave, size, gy);
      bCtx.stroke();
    }
    cCtx.globalAlpha = 1;

    // Wood knot with ring halo
    if (Math.random() < 0.7) {
      const kx = 40 + Math.random() * (size - 80);
      const ky = y0 + plankH * (0.3 + Math.random() * 0.4);
      cCtx.fillStyle = 'rgba(14,9,5,0.48)';
      cCtx.beginPath();
      cCtx.ellipse(kx, ky, 9 + Math.random() * 9, 3.5 + Math.random() * 3.5, 0, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = 'rgba(30,30,30,0.55)';
      bCtx.beginPath();
      bCtx.ellipse(kx, ky, 9, 3.5, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Beveled plank seams (dark crevice in albedo + deep groove in height + matte in roughness)
    cCtx.fillStyle = 'rgba(6,4,3,0.86)';
    cCtx.fillRect(0, y0, size, 2.5);
    bCtx.fillStyle = '#141414';
    bCtx.fillRect(0, y0, size, 3);
    rCtx.fillStyle = '#f2f2f2';
    rCtx.fillRect(0, y0, size, 3);

    const jointX = ((p * 179 + 85) % (size - 60)) + 30;
    cCtx.fillRect(jointX, y0, 2.5, plankH);
    bCtx.fillRect(jointX, y0, 3, plankH);

    // Subtle recessed nail heads
    cCtx.fillStyle = 'rgba(28,24,20,0.75)';
    cCtx.fillRect(jointX - 8, y0 + 6, 3, 3);
    cCtx.fillRect(jointX - 8, y0 + plankH - 9, 3, 3);
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(jointX - 8, y0 + 6, 3, 3);
    bCtx.fillRect(jointX - 8, y0 + plankH - 9, 3, 3);
  }

  if (scratches) {
    for (let s = 0; s < 38; s++) {
      const sx = Math.random() * size;
      const sy = Math.random() * size;
      const len = 14 + Math.random() * 48;
      const ang = (Math.random() - 0.5) * 0.6;
      cCtx.strokeStyle = 'rgba(135,112,88,0.22)';
      cCtx.lineWidth = 1;
      cCtx.beginPath();
      cCtx.moveTo(sx, sy);
      cCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      cCtx.stroke();

      bCtx.strokeStyle = 'rgba(30,30,30,0.5)';
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      bCtx.stroke();
    }
  }

  for (let i = 0; i < 48; i++) {
    const dx = Math.random() * size;
    const dy = Math.random() * size;
    const dr = 14 + Math.random() * 44;
    cCtx.fillStyle = `rgba(12,13,10,${0.06 + Math.random() * 0.1})`;
    cCtx.beginPath();
    cCtx.arc(dx, dy, dr, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = 'rgba(245,245,245,0.24)';
    rCtx.beginPath();
    rCtx.arc(dx, dy, dr, 0, Math.PI * 2);
    rCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;

  const normalMap = heightCanvasToNormalMap(bCanvas, normalStrength, true);

  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, normalMap, roughMap };
}

function makeWallpaperSet(
  baseHex: string,
  patternHex: string
): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 64) {
    cCtx.fillStyle = patternHex;
    cCtx.globalAlpha = 0.22;
    cCtx.fillRect(x, 0, 22, size);

    cCtx.globalAlpha = 0.28;
    bCtx.fillStyle = '#a8a8a8';
    rCtx.fillStyle = '#bababa';
    for (let y = 16; y < size; y += 64) {
      cCtx.beginPath();
      cCtx.ellipse(x + 42, y + 16, 10, 18, 0, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.beginPath();
      bCtx.ellipse(x + 42, y + 16, 9, 17, 0, 0, Math.PI * 2);
      bCtx.fill();
      rCtx.beginPath();
      rCtx.ellipse(x + 42, y + 16, 9, 17, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }
  cCtx.globalAlpha = 1;

  // Baseboard grime & ceiling damp gradients
  const botGrad = cCtx.createLinearGradient(0, size * 0.72, 0, size);
  botGrad.addColorStop(0, 'rgba(0,0,0,0)');
  botGrad.addColorStop(1, 'rgba(8,8,6,0.48)');
  cCtx.fillStyle = botGrad;
  cCtx.fillRect(0, size * 0.72, size, size * 0.28);

  for (let i = 0; i < 42; i++) {
    cCtx.fillStyle = `rgba(10,11,8,${0.08 + Math.random() * 0.16})`;
    cCtx.beginPath();
    cCtx.arc(Math.random() * size, Math.random() * size, 16 + Math.random() * 54, 0, Math.PI * 2);
    cCtx.fill();
  }

  for (let k = 0; k < 8; k++) {
    let cx = Math.random() * size;
    let cy = Math.random() * size;
    cCtx.strokeStyle = 'rgba(14,14,12,0.58)';
    cCtx.lineWidth = 1.2;
    bCtx.strokeStyle = '#1c1c1c';
    bCtx.lineWidth = 2;
    cCtx.beginPath();
    bCtx.beginPath();
    cCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (Math.random() - 0.5) * 44;
      cy += 18 + Math.random() * 34;
      cCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;

  const normalMap = heightCanvasToNormalMap(bCanvas, 2.1, true);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, normalMap, roughMap };
}

function makeStoneTextureSet(
  baseHex: string,
  mortarHex: string
): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  cCtx.fillStyle = mortarHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#f0f0f0';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 3;
      const y = r * rowH + 3;
      cCtx.fillStyle = baseHex;
      cCtx.fillRect(x, y, colW - 6, rowH - 6);
      const tone = Math.random() * 0.22;
      cCtx.fillStyle = `rgba(0,0,0,${tone})`;
      cCtx.fillRect(x, y, colW - 6, rowH - 6);

      const hShade = 148 + Math.floor(Math.random() * 48);
      bCtx.fillStyle = `rgb(${hShade},${hShade},${hShade})`;
      bCtx.fillRect(x, y, colW - 6, rowH - 6);

      const rShade = 195 + Math.floor(Math.random() * 40);
      rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rCtx.fillRect(x, y, colW - 6, rowH - 6);
    }
  }

  // Natural stone pitting & dampness patches
  for (let i = 0; i < 65; i++) {
    const sx = Math.random() * size;
    const sy = Math.random() * size;
    const sr = 10 + Math.random() * 34;
    cCtx.fillStyle = `rgba(18,24,18,${0.1 + Math.random() * 0.16})`;
    cCtx.beginPath();
    cCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = i % 2 === 0 ? 'rgba(90,90,90,0.35)' : 'rgba(200,200,200,0.22)';
    bCtx.beginPath();
    bCtx.arc(sx, sy, sr * 0.55, 0, Math.PI * 2);
    bCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;

  const normalMap = heightCanvasToNormalMap(bCanvas, 3.2, true);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, normalMap, roughMap };
}

function makeTileTextureSet(): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);
  const tile = 64;

  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const even = ((x / tile + y / tile) % 2) === 0;
      cCtx.fillStyle = even ? '#595b54' : '#242724';
      cCtx.fillRect(x, y, tile, tile);
      cCtx.strokeStyle = '#111310';
      cCtx.lineWidth = 3;
      cCtx.strokeRect(x, y, tile, tile);

      bCtx.fillStyle = '#a6a6a6';
      bCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      bCtx.strokeStyle = '#1a1a1a';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(x, y, tile, tile);

      rCtx.fillStyle = even ? '#787878' : '#646464';
      rCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      rCtx.strokeStyle = '#e8e8e8';
      rCtx.lineWidth = 3;
      rCtx.strokeRect(x, y, tile, tile);
    }
  }
  for (let i = 0; i < 55; i++) {
    const gx = Math.random() * size;
    const gy = Math.random() * size;
    const gr = 8 + Math.random() * 26;
    cCtx.fillStyle = `rgba(14,16,12,${0.1 + Math.random() * 0.18})`;
    cCtx.beginPath();
    cCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    cCtx.fill();
    rCtx.fillStyle = 'rgba(220,220,220,0.4)';
    rCtx.beginPath();
    rCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    rCtx.fill();
  }
  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  const normalMap = heightCanvasToNormalMap(bCanvas, 2.2, true);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  return { colorMap, normalMap, roughMap };
}

function makeCarpetTexture(): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  ctx.fillStyle = '#381715';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#5f442a';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 472, 472);
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 440, 440);

  bCtx.strokeStyle = '#b4b4b4';
  bCtx.lineWidth = 10;
  bCtx.strokeRect(20, 20, 472, 472);

  for (let i = 0; i < 3200; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(15,6,6,0.22)' : 'rgba(120,85,60,0.09)';
    ctx.fillRect(px, py, 3, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(165,165,165,0.28)' : 'rgba(95,95,95,0.28)';
    bCtx.fillRect(px, py, 2, 2);
  }
  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  const normalMap = heightCanvasToNormalMap(bCanvas, 1.8, true);
  return { colorMap, normalMap };
}

function makeGravelTexture(): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  ctx.fillStyle = '#171c17';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 2 + Math.random() * 3.2;
    const shade = 18 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade - 2})`;
    ctx.fillRect(x, y, s, s);
    const bh = 95 + Math.floor(Math.random() * 140);
    bCtx.fillStyle = `rgb(${bh},${bh},${bh})`;
    bCtx.fillRect(x, y, s, s);
  }
  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  const normalMap = heightCanvasToNormalMap(bCanvas, 2.5, true);
  return { colorMap, normalMap };
}

function makeFabricTextureSet(
  baseHex: string,
  weaveHex: string
): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    cCtx.fillStyle = weaveHex;
    cCtx.globalAlpha = y % 8 === 0 ? 0.16 : 0.08;
    cCtx.fillRect(0, y, size, 2);
    bCtx.fillStyle = y % 8 === 0 ? '#9c9c9c' : '#686868';
    bCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    cCtx.fillStyle = weaveHex;
    cCtx.globalAlpha = x % 8 === 0 ? 0.14 : 0.06;
    cCtx.fillRect(x, 0, 2, size);
    bCtx.fillStyle = x % 8 === 0 ? '#a4a4a4' : '#6e6e6e';
    bCtx.fillRect(x, 0, 2, size);
  }
  cCtx.globalAlpha = 1;

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  const normalMap = heightCanvasToNormalMap(bCanvas, 1.8, true);
  return { colorMap, normalMap };
}

function makeMetalTextureSet(
  baseHex: string,
  rusty: boolean
): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = rusty ? '#a8a8a8' : '#686868';
  rCtx.fillRect(0, 0, size, size);

  // Brushed directional metal striations
  for (let y = 0; y < size; y += 2) {
    const v = (Math.random() - 0.5) * 18;
    cCtx.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
    cCtx.fillRect(0, y, size, 1);
    const bh = 128 + Math.round(v * 1.4);
    bCtx.fillStyle = `rgb(${bh},${bh},${bh})`;
    bCtx.fillRect(0, y, size, 1);
  }

  if (rusty) {
    for (let i = 0; i < 42; i++) {
      const rx = Math.random() * size;
      const ry = Math.random() * size;
      const rad = 6 + Math.random() * 24;
      const g = cCtx.createRadialGradient(rx, ry, 1, rx, ry, rad);
      g.addColorStop(0, 'rgba(92, 40, 22, 0.55)');
      g.addColorStop(1, 'rgba(92, 40, 22, 0)');
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.arc(rx, ry, rad, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = 'rgba(235,235,235,0.5)';
      rCtx.beginPath();
      rCtx.arc(rx, ry, rad * 0.85, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = 'rgba(180,180,180,0.35)';
      bCtx.beginPath();
      bCtx.arc(rx, ry, rad * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  const normalMap = heightCanvasToNormalMap(bCanvas, rusty ? 2.4 : 1.5, true);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, normalMap, roughMap };
}

function makeDirtyGlassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#3e4a47';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(18,22,20,${0.12 + Math.random() * 0.2})`;
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 20, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let s = 0; s < 16; s++) {
    const sx = Math.random() * 256;
    ctx.strokeStyle = 'rgba(140,160,155,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + (Math.random() - 0.5) * 16, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBatteryTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#1c2b22';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#8b6e35';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#141715';
  ctx.fillRect(0, 102, 256, 26);
  ctx.fillStyle = '#d6ceb8';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('BLACKWOOD CELL', 34, 62);
  ctx.fillStyle = '#b49a6a';
  ctx.font = '13px monospace';
  ctx.fillText('HEAVY DUTY 1.5V', 54, 84);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNoteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c8baa0';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(90,72,48,${0.06 + Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(42,32,24,0.75)';
  ctx.lineWidth = 2;
  for (let y = 34; y < 224; y += 22) {
    ctx.beginPath();
    ctx.moveTo(24, y);
    for (let x = 34; x < 220; x += 18) {
      ctx.lineTo(x, y + (Math.random() - 0.5) * 6);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMansionMaterials(maxAnisotropy: number, isSoftwareGl: boolean): MansionMaterials {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const regTex = (tex: THREE.Texture, rx: number, ry: number) => {
    tex.repeat.set(rx, ry);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    textures.push(tex);
    return tex;
  };

  const regMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const woodFloorSet = makeWoodTextureSet('#38281c', '#1a1009', 10, true, 2.7);
  regTex(woodFloorSet.colorMap, 4, 4);
  regTex(woodFloorSet.normalMap, 4, 4);
  regTex(woodFloorSet.roughMap, 4, 4);

  const darkWoodSet = makeWoodTextureSet('#221710', '#0e0804', 6, true, 2.4);
  regTex(darkWoodSet.colorMap, 2, 2);
  regTex(darkWoodSet.normalMap, 2, 2);
  regTex(darkWoodSet.roughMap, 2, 2);

  const oakSet = makeWoodTextureSet('#3f2b1c', '#1c1109', 6, true, 2.2);
  regTex(oakSet.colorMap, 1.5, 1.5);
  regTex(oakSet.normalMap, 1.5, 1.5);
  regTex(oakSet.roughMap, 1.5, 1.5);

  const mahoganySet = makeWoodTextureSet('#331b15', '#170a07', 6, false, 1.8);
  regTex(mahoganySet.colorMap, 1.5, 1.5);
  regTex(mahoganySet.normalMap, 1.5, 1.5);
  regTex(mahoganySet.roughMap, 1.5, 1.5);

  const wpGreenSet = makeWallpaperSet('#2b342b', '#19201a');
  regTex(wpGreenSet.colorMap, 3, 2);
  regTex(wpGreenSet.normalMap, 3, 2);
  regTex(wpGreenSet.roughMap, 3, 2);

  const wpBrownSet = makeWallpaperSet('#382c23', '#201812');
  regTex(wpBrownSet.colorMap, 3, 2);
  regTex(wpBrownSet.normalMap, 3, 2);
  regTex(wpBrownSet.roughMap, 3, 2);

  const stoneSet = makeStoneTextureSet('#333634', '#181a19');
  regTex(stoneSet.colorMap, 3, 2);
  regTex(stoneSet.normalMap, 3, 2);
  regTex(stoneSet.roughMap, 3, 2);

  const bmFloorSet = makeStoneTextureSet('#272928', '#131514');
  regTex(bmFloorSet.colorMap, 5, 5);
  regTex(bmFloorSet.normalMap, 5, 5);
  regTex(bmFloorSet.roughMap, 5, 5);

  const tileSet = makeTileTextureSet();
  regTex(tileSet.colorMap, 4, 4);
  regTex(tileSet.normalMap, 4, 4);
  regTex(tileSet.roughMap, 4, 4);

  const carpetSet = makeCarpetTexture();
  regTex(carpetSet.colorMap, 2, 4);
  regTex(carpetSet.normalMap, 2, 4);

  const gravelSet = makeGravelTexture();
  regTex(gravelSet.colorMap, 6, 6);
  regTex(gravelSet.normalMap, 6, 6);

  const bedFabricSet = makeFabricTextureSet('#43322d', '#241815');
  regTex(bedFabricSet.colorMap, 3, 3);
  regTex(bedFabricSet.normalMap, 3, 3);

  const curtainFabricSet = makeFabricTextureSet('#331f1d', '#190d0c');
  regTex(curtainFabricSet.colorMap, 2, 4);
  regTex(curtainFabricSet.normalMap, 2, 4);

  const rustedIronSet = makeMetalTextureSet('#3b3430', true);
  regTex(rustedIronSet.colorMap, 2, 2);
  regTex(rustedIronSet.normalMap, 2, 2);
  regTex(rustedIronSet.roughMap, 2, 2);

  const forgedSteelSet = makeMetalTextureSet('#626668', false);
  regTex(forgedSteelSet.colorMap, 2, 2);
  regTex(forgedSteelSet.normalMap, 2, 2);
  regTex(forgedSteelSet.roughMap, 2, 2);

  const brassSet = makeMetalTextureSet('#9b7e43', false);
  regTex(brassSet.colorMap, 1.5, 1.5);
  regTex(brassSet.normalMap, 1.5, 1.5);
  regTex(brassSet.roughMap, 1.5, 1.5);

  const copperSet = makeMetalTextureSet('#b66b3c', false);
  regTex(copperSet.colorMap, 1.5, 1.5);
  regTex(copperSet.normalMap, 1.5, 1.5);
  regTex(copperSet.roughMap, 1.5, 1.5);

  const dirtyGlassTex = makeDirtyGlassTexture();
  textures.push(dirtyGlassTex);
  const batteryTex = makeBatteryTexture();
  textures.push(batteryTex);
  const noteTex = makeNoteTexture();
  textures.push(noteTex);

  const woodFloor = regMat(
    new THREE.MeshStandardMaterial({
      map: woodFloorSet.colorMap,
      normalMap: woodFloorSet.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: woodFloorSet.roughMap,
      roughness: 0.9,
      metalness: 0.03,
      envMapIntensity: 0.28,
    })
  );

  const darkWood = regMat(
    new THREE.MeshStandardMaterial({
      map: darkWoodSet.colorMap,
      normalMap: darkWoodSet.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: darkWoodSet.roughMap,
      roughness: 0.82,
      metalness: 0.05,
      envMapIntensity: 0.32,
    })
  );

  const oakFurniture = regMat(
    new THREE.MeshStandardMaterial({
      map: oakSet.colorMap,
      normalMap: oakSet.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: oakSet.roughMap,
      roughness: 0.68,
      metalness: 0.04,
      envMapIntensity: 0.38,
    })
  );

  const mahoganyFurniture = regMat(
    new THREE.MeshStandardMaterial({
      map: mahoganySet.colorMap,
      normalMap: mahoganySet.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: mahoganySet.roughMap,
      roughness: 0.54,
      metalness: 0.06,
      envMapIntensity: 0.45,
    })
  );

  const wallpaperGreen = regMat(
    new THREE.MeshStandardMaterial({
      map: wpGreenSet.colorMap,
      normalMap: wpGreenSet.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: wpGreenSet.roughMap,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.18,
    })
  );

  const wallpaperBrown = regMat(
    new THREE.MeshStandardMaterial({
      map: wpBrownSet.colorMap,
      normalMap: wpBrownSet.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: wpBrownSet.roughMap,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.18,
    })
  );

  const stoneWall = regMat(
    new THREE.MeshStandardMaterial({
      map: stoneSet.colorMap,
      normalMap: stoneSet.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: stoneSet.roughMap,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.22,
    })
  );

  const basementFloor = regMat(
    new THREE.MeshStandardMaterial({
      map: bmFloorSet.colorMap,
      normalMap: bmFloorSet.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: bmFloorSet.roughMap,
      roughness: 0.88,
      metalness: 0.05,
      envMapIntensity: 0.24,
    })
  );

  const tileFloor = regMat(
    new THREE.MeshStandardMaterial({
      map: tileSet.colorMap,
      normalMap: tileSet.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: tileSet.roughMap,
      roughness: 0.58,
      metalness: 0.06,
      envMapIntensity: 0.4,
    })
  );

  const carpetFloor = regMat(
    new THREE.MeshStandardMaterial({
      map: carpetSet.colorMap,
      normalMap: carpetSet.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    })
  );

  const gardenGravel = regMat(
    new THREE.MeshStandardMaterial({
      map: gravelSet.colorMap,
      normalMap: gravelSet.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.16,
    })
  );

  const ceilingPlaster = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x242420,
      normalMap: wpBrownSet.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.14,
    })
  );

  const rustedIron = regMat(
    new THREE.MeshStandardMaterial({
      map: rustedIronSet.colorMap,
      normalMap: rustedIronSet.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: rustedIronSet.roughMap,
      roughness: 0.78,
      metalness: 0.76,
      envMapIntensity: 0.82,
    })
  );

  const forgedSteel = regMat(
    new THREE.MeshStandardMaterial({
      map: forgedSteelSet.colorMap,
      normalMap: forgedSteelSet.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: forgedSteelSet.roughMap,
      roughness: 0.52,
      metalness: 0.9,
      envMapIntensity: 0.98,
    })
  );

  const tarnishedBrass = regMat(
    new THREE.MeshStandardMaterial({
      map: brassSet.colorMap,
      normalMap: brassSet.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: brassSet.roughMap,
      roughness: 0.46,
      metalness: 0.9,
      envMapIntensity: 1.0,
    })
  );

  const copperMat = regMat(
    new THREE.MeshStandardMaterial({
      map: copperSet.colorMap,
      normalMap: copperSet.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: copperSet.roughMap,
      roughness: 0.38,
      metalness: 0.92,
      envMapIntensity: 1.05,
    })
  );

  const dirtyGlass = regMat(
    new THREE.MeshPhysicalMaterial({
      map: dirtyGlassTex,
      color: 0x768580,
      roughness: 0.38,
      metalness: 0.06,
      transmission: isSoftwareGl ? 0 : 0.62,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.88,
      ior: 1.5,
      depthWrite: false,
    })
  );

  const mirrorGlass = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e7572,
      roughness: 0.14,
      metalness: 0.92,
      envMapIntensity: 1.15,
    })
  );

  const fabricBed = regMat(
    new THREE.MeshStandardMaterial({
      map: bedFabricSet.colorMap,
      normalMap: bedFabricSet.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.18,
    })
  );

  const curtainFabric = regMat(
    new THREE.MeshStandardMaterial({
      map: curtainFabricSet.colorMap,
      normalMap: curtainFabricSet.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.16,
    })
  );

  const porcelain = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xbab6aa,
      roughness: 0.24,
      metalness: 0.04,
      envMapIntensity: 0.52,
    })
  );

  const bottleGlass = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x263829,
      roughness: 0.18,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.74,
      transparent: true,
      opacity: 0.86,
      ior: 1.52,
    })
  );

  const batteryBody = regMat(
    new THREE.MeshStandardMaterial({
      map: batteryTex,
      roughness: 0.38,
      metalness: 0.38,
      envMapIntensity: 0.7,
    })
  );

  const paperNote = regMat(
    new THREE.MeshStandardMaterial({
      map: noteTex,
      roughness: 0.9,
      metalness: 0.0,
      emissive: 0x16120c,
      emissiveIntensity: 0.2,
      side: THREE.DoubleSide,
    })
  );

  const plankBarricadeSet = makeWoodTextureSet('#4c3522', '#23160c', 4, true, 2.5);
  regTex(plankBarricadeSet.colorMap, 1, 1);
  regTex(plankBarricadeSet.normalMap, 1, 1);
  regTex(plankBarricadeSet.roughMap, 1, 1);
  const planksBarricade = regMat(
    new THREE.MeshStandardMaterial({
      map: plankBarricadeSet.colorMap,
      normalMap: plankBarricadeSet.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: plankBarricadeSet.roughMap,
      roughness: 0.86,
      metalness: 0.02,
    })
  );

  return {
    woodFloor,
    darkWood,
    oakFurniture,
    mahoganyFurniture,
    wallpaperGreen,
    wallpaperBrown,
    stoneWall,
    basementFloor,
    tileFloor,
    carpetFloor,
    gardenGravel,
    ceilingPlaster,
    rustedIron,
    forgedSteel,
    tarnishedBrass,
    copperMat,
    dirtyGlass,
    mirrorGlass,
    fabricBed,
    curtainFabric,
    porcelain,
    bottleGlass,
    batteryBody,
    paperNote,
    planksBarricade,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
