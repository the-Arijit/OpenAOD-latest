import * as THREE from 'three';
import { heightCanvasToNormalMap } from './ProceduralTextures';
import { CaretakerState } from './types';

export type CaretakerAttackPhase = 'idle' | 'windup' | 'swing' | 'recovery';

export interface CaretakerRig {
  root: THREE.Group;
  bodyGroup: THREE.Object3D;
  headGroup: THREE.Object3D;
  leftArm: THREE.Object3D;
  leftForearm: THREE.Object3D;
  rightArm: THREE.Object3D;
  rightForearm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  leftShin: THREE.Object3D;
  rightLeg: THREE.Object3D;
  rightShin: THREE.Object3D;
  batMountPivot: THREE.Group;
  batGroup: THREE.Group;
  lanternPivot: THREE.Group;
  lanternLight: THREE.PointLight;
  skeleton: THREE.Skeleton;
  triggerDoorReach: () => void;
  getBatWorldSegment: (outBase: THREE.Vector3, outTip: THREE.Vector3) => void;
  updateAnimation: (
    dt: number,
    speed: number,
    turnRate: number,
    state: CaretakerState,
    elapsed: number,
    isKnockedOut?: boolean,
    attackPhase?: CaretakerAttackPhase,
    attackProgress?: number
  ) => void;
}

// ============================================================================
// PROCEDURAL PBR TEXTURES (ALBEDO + TANGENT NORMAL + ROUGHNESS) FOR GRANNY
// ============================================================================

function createGrannyOutfitMaterials(): {
  blouseMat: THREE.MeshStandardMaterial;
  laceMat: THREE.MeshStandardMaterial;
  apronMat: THREE.MeshStandardMaterial;
} {
  const S = 512;

  // 1. Floral long-sleeve blouse (warm soiled cream cotton with aged dark burgundy floral print)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bCtx = bCanvas.getContext('2d')!;

  const bhCanvas = document.createElement('canvas');
  bhCanvas.width = S;
  bhCanvas.height = S;
  const bhCtx = bhCanvas.getContext('2d')!;

  bCtx.fillStyle = '#ddd6c8';
  bCtx.fillRect(0, 0, S, S);
  bhCtx.fillStyle = '#808080';
  bhCtx.fillRect(0, 0, S, S);

  // Subtle cotton weave & soft draped fold shading
  for (let y = 0; y < S; y += 3) {
    bCtx.fillStyle = y % 6 === 0 ? 'rgba(90,82,70,0.08)' : 'rgba(255,250,240,0.06)';
    bCtx.fillRect(0, y, S, 1.5);
    bhCtx.fillStyle = y % 6 === 0 ? '#909090' : '#747474';
    bhCtx.fillRect(0, y, S, 1.5);
  }
  for (let x = 0; x < S; x += 3) {
    bhCtx.fillStyle = x % 6 === 0 ? 'rgba(155,155,155,0.35)' : 'rgba(105,105,105,0.35)';
    bhCtx.fillRect(x, 0, 1.5, S);
  }

  // Aged floral sprigs (matching reference image floral blouse)
  for (let y = 14; y < S; y += 26) {
    for (let x = 14; x < S; x += 26) {
      const ox = x + ((Math.round(y / 26) % 2) * 13) + (Math.random() - 0.5) * 4;
      const oy = y + (Math.random() - 0.5) * 4;

      // Tiny muted olive-brown leaf
      bCtx.fillStyle = 'rgba(72, 68, 48, 0.72)';
      bCtx.beginPath();
      bCtx.ellipse(ox - 4, oy + 3, 3.2, 1.6, -0.5, 0, Math.PI * 2);
      bCtx.fill();

      // Crimson-rust petals
      bCtx.fillStyle = '#7e221b';
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2 + 0.4;
        bCtx.beginPath();
        bCtx.arc(ox + Math.cos(a) * 2.4, oy + Math.sin(a) * 2.4, 2.0, 0, Math.PI * 2);
        bCtx.fill();
      }
      bCtx.fillStyle = '#4a110d';
      bCtx.beginPath();
      bCtx.arc(ox, oy, 1.4, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Age grime & damp smudges on blouse
  for (let i = 0; i < 40; i++) {
    const gx = Math.random() * S;
    const gy = Math.random() * S;
    const gr = 16 + Math.random() * 44;
    const g = bCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    g.addColorStop(0, 'rgba(64, 56, 46, 0.28)');
    g.addColorStop(1, 'rgba(64, 56, 46, 0)');
    bCtx.fillStyle = g;
    bCtx.beginPath();
    bCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    bCtx.fill();
  }

  const blouseTex = new THREE.CanvasTexture(bCanvas);
  blouseTex.colorSpace = THREE.SRGBColorSpace;
  blouseTex.wrapS = blouseTex.wrapT = THREE.RepeatWrapping;
  blouseTex.repeat.set(2, 2);

  const blouseNorm = heightCanvasToNormalMap(bhCanvas, 1.5, true);
  blouseNorm.repeat.set(2, 2);

  const blouseMat = new THREE.MeshStandardMaterial({
    map: blouseTex,
    normalMap: blouseNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.22,
  });

  // 2. White ruffled lace collar & cuffs
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 256;
  lCanvas.height = 256;
  const lCtx = lCanvas.getContext('2d')!;
  const lhCanvas = document.createElement('canvas');
  lhCanvas.width = 256;
  lhCanvas.height = 256;
  const lhCtx = lhCanvas.getContext('2d')!;

  lCtx.fillStyle = '#dcd7cc';
  lCtx.fillRect(0, 0, 256, 256);
  lhCtx.fillStyle = '#808080';
  lhCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    lCtx.fillStyle = x % 24 === 0 ? 'rgba(175,168,155,0.35)' : 'rgba(245,242,235,0.35)';
    lCtx.fillRect(x, 0, 6, 256);
    lhCtx.fillStyle = x % 24 === 0 ? '#626262' : '#9e9e9e';
    lhCtx.fillRect(x, 0, 6, 256);
  }
  const laceTex = new THREE.CanvasTexture(lCanvas);
  laceTex.colorSpace = THREE.SRGBColorSpace;
  laceTex.wrapS = laceTex.wrapT = THREE.RepeatWrapping;
  const laceNorm = heightCanvasToNormalMap(lhCanvas, 1.8, true);
  const laceMat = new THREE.MeshStandardMaterial({
    map: laceTex,
    normalMap: laceNorm,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.9,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });

  // 3. Long draped blood-spattered grey-white linen apron / skirt
  const aCanvas = document.createElement('canvas');
  aCanvas.width = S;
  aCanvas.height = S;
  const aCtx = aCanvas.getContext('2d')!;

  const ahCanvas = document.createElement('canvas');
  ahCanvas.width = S;
  ahCanvas.height = S;
  const ahCtx = ahCanvas.getContext('2d')!;

  const arCanvas = document.createElement('canvas');
  arCanvas.width = S;
  arCanvas.height = S;
  const arCtx = arCanvas.getContext('2d')!;

  aCtx.fillStyle = '#ccc7bc';
  aCtx.fillRect(0, 0, S, S);
  ahCtx.fillStyle = '#808080';
  ahCtx.fillRect(0, 0, S, S);
  arCtx.fillStyle = '#ebebeb';
  arCtx.fillRect(0, 0, S, S);

  // Vertical pleated cloth folds + coarse linen texture
  for (let x = 0; x < S; x += 8) {
    const fold = Math.sin((x / S) * Math.PI * 20);
    const shade = Math.round(182 + fold * 22);
    aCtx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
    aCtx.fillRect(x, 0, 8, S);

    const hVal = Math.round(128 + fold * 38);
    ahCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    ahCtx.fillRect(x, 0, 8, S);
  }

  // Fine linen crosshatch
  for (let y = 0; y < S; y += 3) {
    aCtx.fillStyle = 'rgba(70,65,55,0.06)';
    aCtx.fillRect(0, y, S, 1);
  }

  // Muddy soiled lower skirt hem gradient
  const hemGrad = aCtx.createLinearGradient(0, S * 0.62, 0, S);
  hemGrad.addColorStop(0, 'rgba(42, 38, 32, 0)');
  hemGrad.addColorStop(0.65, 'rgba(38, 34, 28, 0.45)');
  hemGrad.addColorStop(1, 'rgba(22, 20, 17, 0.85)');
  aCtx.fillStyle = hemGrad;
  aCtx.fillRect(0, S * 0.62, S, S * 0.38);

  // Heavy dark dried reddish-brown blood splatters concentrated on front/side of skirt (u=0.25..0.75)
  for (let i = 0; i < 54; i++) {
    const bx = S * 0.18 + Math.random() * (S * 0.64);
    const by = S * 0.08 + Math.random() * (S * 0.84);
    const brad = 8 + Math.random() * 34;
    const grad = aCtx.createRadialGradient(bx, by, 1, bx, by, brad);
    const col = i % 3 === 0 ? '74, 12, 10' : i % 3 === 1 ? '48, 8, 7' : '92, 18, 14';
    grad.addColorStop(0, `rgba(${col}, 0.92)`);
    grad.addColorStop(0.55, `rgba(${col}, 0.5)`);
    grad.addColorStop(1, 'rgba(48, 10, 8, 0)');
    aCtx.fillStyle = grad;
    aCtx.beginPath();
    aCtx.arc(bx, by, brad, 0, Math.PI * 2);
    aCtx.fill();

    if (i % 2 === 0) {
      aCtx.fillStyle = 'rgba(56, 10, 8, 0.72)';
      aCtx.fillRect(bx - 1.5, by, 2.5 + Math.random() * 3, 24 + Math.random() * 96);
    }

    arCtx.fillStyle = 'rgba(155,155,155,0.48)';
    arCtx.beginPath();
    arCtx.arc(bx, by, brad * 0.72, 0, Math.PI * 2);
    arCtx.fill();
  }

  const apronTex = new THREE.CanvasTexture(aCanvas);
  apronTex.colorSpace = THREE.SRGBColorSpace;
  apronTex.wrapS = THREE.RepeatWrapping;
  apronTex.wrapT = THREE.ClampToEdgeWrapping;

  const apronNorm = heightCanvasToNormalMap(ahCanvas, 2.0, true);
  apronNorm.wrapT = THREE.ClampToEdgeWrapping;
  const apronRough = new THREE.CanvasTexture(arCanvas);
  apronRough.wrapS = THREE.RepeatWrapping;
  apronRough.wrapT = THREE.ClampToEdgeWrapping;

  const apronMat = new THREE.MeshStandardMaterial({
    map: apronTex,
    normalMap: apronNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: apronRough,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
    envMapIntensity: 0.2,
  });

  return { blouseMat, laceMat, apronMat };
}

function createAgedSkinMaterial(): THREE.MeshStandardMaterial {
  const S = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const c = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = S;
  hCanvas.height = S;
  const h = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const r = rCanvas.getContext('2d')!;

  // Weathered pale-sallow aged skin matching reference hands/neck (not green Minecraft skin)
  c.fillStyle = '#9e8f7e';
  c.fillRect(0, 0, S, S);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, S, S);
  r.fillStyle = '#cfcfcf';
  r.fillRect(0, 0, S, S);

  // Mottled age spots, pale blotches & liver spots
  for (let i = 0; i < 120; i++) {
    const px = Math.random() * S;
    const py = Math.random() * S;
    const rad = 8 + Math.random() * 34;
    const grad = c.createRadialGradient(px, py, 2, px, py, rad);
    const tone = i % 3 === 0 ? '118, 102, 86' : i % 3 === 1 ? '176, 164, 148' : '82, 70, 58';
    grad.addColorStop(0, `rgba(${tone}, 0.42)`);
    grad.addColorStop(1, 'rgba(130, 118, 104, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(px, py, rad, 0, Math.PI * 2);
    c.fill();

    h.fillStyle = i % 2 === 0 ? 'rgba(160,160,160,0.22)' : 'rgba(95,95,95,0.22)';
    h.beginPath();
    h.arc(px, py, rad * 0.65, 0, Math.PI * 2);
    h.fill();
  }

  // Fine skin wrinkles & weathered veins
  for (let i = 0; i < 65; i++) {
    let vx = Math.random() * S;
    let vy = Math.random() * S;
    c.strokeStyle = i % 3 === 0 ? 'rgba(64, 72, 68, 0.35)' : 'rgba(78, 62, 50, 0.4)';
    c.lineWidth = 1.0 + Math.random() * 1.4;
    h.strokeStyle = 'rgba(42, 42, 42, 0.45)';
    h.lineWidth = 1.4;
    c.beginPath();
    h.beginPath();
    c.moveTo(vx, vy);
    h.moveTo(vx, vy);
    for (let s = 0; s < 4; s++) {
      vx += (Math.random() - 0.5) * 26;
      vy += 12 + Math.random() * 20;
      c.lineTo(vx, vy);
      h.lineTo(vx, vy);
    }
    c.stroke();
    h.stroke();
  }

  // Dried blood residue on knuckles/hands
  for (let i = 0; i < 14; i++) {
    const bx = Math.random() * S;
    const by = Math.random() * S;
    const brad = 6 + Math.random() * 18;
    const bg = c.createRadialGradient(bx, by, 1, bx, by, brad);
    bg.addColorStop(0, 'rgba(68, 16, 14, 0.55)');
    bg.addColorStop(1, 'rgba(68, 16, 14, 0)');
    c.fillStyle = bg;
    c.beginPath();
    c.arc(bx, by, brad, 0, Math.PI * 2);
    c.fill();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;

  const normalMap = heightCanvasToNormalMap(hCanvas, 2.0, true);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;

  return new THREE.MeshStandardMaterial({
    map: colorMap,
    normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: roughMap,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });
}

function createSculptedFaceMaterial(): THREE.MeshStandardMaterial {
  const W = 1024;
  const H = 512;

  const cCanvas = document.createElement('canvas');
  cCanvas.width = W;
  cCanvas.height = H;
  const c = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = W;
  hCanvas.height = H;
  const h = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = W;
  rCanvas.height = H;
  const r = rCanvas.getContext('2d')!;

  // Base aged sallow-pale skin across entire UV space (u=0.5 is dead-center front face +Z!)
  c.fillStyle = '#9c8f7e';
  c.fillRect(0, 0, W, H);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, W, H);
  r.fillStyle = '#c8c8c8';
  r.fillRect(0, 0, W, H);

  // Subtle organic skin mottling & pores
  for (let i = 0; i < 240; i++) {
    const px = Math.random() * W;
    const py = Math.random() * H;
    const rad = 4 + Math.random() * 24;
    const tone = i % 3 === 0 ? '122, 108, 94' : i % 3 === 1 ? '178, 166, 150' : '84, 74, 64';
    const g = c.createRadialGradient(px, py, 1, px, py, rad);
    g.addColorStop(0, `rgba(${tone}, 0.34)`);
    g.addColorStop(1, 'rgba(130, 118, 104, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(px, py, rad, 0, Math.PI * 2);
    c.fill();
  }

  const cx = W * 0.5; // +Z center
  const cy = H * 0.5;

  // Forehead horizontal worry furrows (matching image_cb415d95.png deep wrinkles)
  for (let row = 0; row < 5; row++) {
    const fy = cy - 95 + row * 14;
    c.strokeStyle = 'rgba(48, 38, 32, 0.52)';
    c.lineWidth = 2.4;
    h.strokeStyle = '#323232';
    h.lineWidth = 3.2;
    c.beginPath();
    h.beginPath();
    for (let dx = -72; dx <= 72; dx += 8) {
      const wave = Math.sin(dx * 0.08 + row) * 2.5 - Math.abs(dx) * 0.04;
      if (dx === -72) {
        c.moveTo(cx + dx, fy + wave);
        h.moveTo(cx + dx, fy + wave);
      } else {
        c.lineTo(cx + dx, fy + wave);
        h.lineTo(cx + dx, fy + wave);
      }
    }
    c.stroke();
    h.stroke();
  }

  // Deep sunken dark orbital eye shadows & crow's feet (aligned to 3D sockets at +-0.036m)
  for (const side of [-1, 1]) {
    const ex = cx + side * 44;
    const ey = cy - 22;
    const eGrad = c.createRadialGradient(ex, ey, 6, ex, ey, 34);
    eGrad.addColorStop(0, 'rgba(22, 16, 14, 0.92)');
    eGrad.addColorStop(0.55, 'rgba(46, 36, 30, 0.72)');
    eGrad.addColorStop(1, 'rgba(90, 76, 66, 0)');
    c.fillStyle = eGrad;
    c.beginPath();
    c.ellipse(ex, ey, 34, 24, side * -0.1, 0, Math.PI * 2);
    c.fill();

    // Furrowed grey-white thin eyebrows
    c.strokeStyle = 'rgba(72, 66, 60, 0.75)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(ex - side * 24, ey - 22);
    c.quadraticCurveTo(ex, ey - 29, ex + side * 24, ey - 18);
    c.stroke();

    // Crow's feet radiating at outer eye corners
    for (let cf = -1; cf <= 1; cf++) {
      c.strokeStyle = 'rgba(46, 36, 30, 0.52)';
      c.lineWidth = 1.6;
      h.strokeStyle = '#383838';
      h.lineWidth = 2.0;
      c.beginPath();
      h.beginPath();
      c.moveTo(ex + side * 24, ey + cf * 5);
      c.lineTo(ex + side * 46, ey + cf * 11);
      h.moveTo(ex + side * 24, ey + cf * 5);
      h.lineTo(ex + side * 46, ey + cf * 11);
      c.stroke();
      h.stroke();
    }
  }

  // Gaunt sunken cheeks + deep nasolabial folds flanking nose & mouth
  for (const side of [-1, 1]) {
    const chkX = cx + side * 62;
    const chkY = cy + 38;
    const cg = c.createRadialGradient(chkX, chkY, 4, chkX, chkY, 44);
    cg.addColorStop(0, 'rgba(54, 44, 36, 0.65)');
    cg.addColorStop(1, 'rgba(100, 88, 76, 0)');
    c.fillStyle = cg;
    c.beginPath();
    c.ellipse(chkX, chkY, 38, 48, side * 0.25, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = 'rgba(42, 32, 26, 0.72)';
    c.lineWidth = 3.2;
    h.strokeStyle = '#242424';
    h.lineWidth = 4;
    c.beginPath();
    h.beginPath();
    c.moveTo(cx + side * 20, cy + 12);
    c.quadraticCurveTo(cx + side * 42, cy + 48, cx + side * 36, cy + 92);
    h.moveTo(cx + side * 20, cy + 12);
    h.quadraticCurveTo(cx + side * 42, cy + 48, cx + side * 36, cy + 92);
    c.stroke();
    h.stroke();
  }

  // Nose bridge highlight & dark nostril shading
  const noseGlow = c.createLinearGradient(cx, cy - 26, cx, cy + 22);
  noseGlow.addColorStop(0, 'rgba(182, 170, 152, 0.35)');
  noseGlow.addColorStop(1, 'rgba(170, 156, 138, 0.45)');
  c.fillStyle = noseGlow;
  c.beginPath();
  c.ellipse(cx, cy + 2, 13, 24, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = 'rgba(20, 14, 12, 0.85)';
  c.beginPath();
  c.ellipse(cx - 10, cy + 20, 6, 4, -0.3, 0, Math.PI * 2);
  c.ellipse(cx + 10, cy + 20, 6, 4, 0.3, 0, Math.PI * 2);
  c.fill();

  // Parted aged lips & dark mouth cavity outline
  c.fillStyle = '#4e3330';
  c.beginPath();
  c.ellipse(cx, cy + 58, 34, 17, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#090404';
  c.beginPath();
  c.ellipse(cx, cy + 59, 26, 11, 0, 0, Math.PI * 2);
  c.fill();

  // Subtle vertical lip wrinkles & chin cleft
  for (let lx = -24; lx <= 24; lx += 6) {
    c.strokeStyle = 'rgba(42, 26, 22, 0.45)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(cx + lx, cy + 38);
    c.lineTo(cx + lx * 0.9, cy + 46);
    c.stroke();
  }

  // Hairline shadow blending neatly at top & back of skull
  const scalpGrad = c.createLinearGradient(0, 0, 0, H * 0.24);
  scalpGrad.addColorStop(0, 'rgba(54, 52, 50, 0.85)');
  scalpGrad.addColorStop(1, 'rgba(54, 52, 50, 0)');
  c.fillStyle = scalpGrad;
  c.fillRect(0, 0, W, H * 0.24);

  // Subtle dried blood smear on chin corner
  const bloodSmear = c.createRadialGradient(cx + 14, cy + 84, 2, cx + 14, cy + 84, 22);
  bloodSmear.addColorStop(0, 'rgba(68, 14, 12, 0.55)');
  bloodSmear.addColorStop(1, 'rgba(68, 14, 12, 0)');
  c.fillStyle = bloodSmear;
  c.beginPath();
  c.arc(cx + 14, cy + 84, 22, 0, Math.PI * 2);
  c.fill();

  // Wet gloss around lips & lower eyelids
  r.fillStyle = '#888888';
  r.beginPath();
  r.ellipse(cx, cy + 58, 34, 16, 0, 0, Math.PI * 2);
  r.fill();

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const normalMap = heightCanvasToNormalMap(hCanvas, 2.3, false);
  const roughMap = new THREE.CanvasTexture(rCanvas);

  return new THREE.MeshStandardMaterial({
    map: colorMap,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: roughMap,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.34,
  });
}

function createSilverHairMaterial(): {
  hairMat: THREE.MeshStandardMaterial;
  strandMat: THREE.MeshStandardMaterial;
} {
  const S = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const c = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = S;
  hCanvas.height = S;
  const h = hCanvas.getContext('2d')!;

  c.fillStyle = '#9b9b99';
  c.fillRect(0, 0, S, S);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, S, S);

  for (let x = 0; x < S; x += 2) {
    const shade = 115 + Math.round(Math.sin(x * 0.25) * 28 + (Math.random() - 0.5) * 45);
    c.strokeStyle = `rgb(${shade}, ${shade}, ${shade - 2})`;
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + 4, S * 0.35, x - 4, S * 0.7, x, S);
    c.stroke();

    const hv = 95 + Math.round(Math.random() * 75);
    h.strokeStyle = `rgb(${hv},${hv},${hv})`;
    h.lineWidth = 1.5;
    h.beginPath();
    h.moveTo(x, 0);
    h.lineTo(x, S);
    h.stroke();
  }

  const hairMap = new THREE.CanvasTexture(cCanvas);
  hairMap.colorSpace = THREE.SRGBColorSpace;
  hairMap.wrapS = hairMap.wrapT = THREE.RepeatWrapping;
  const hairNorm = heightCanvasToNormalMap(hCanvas, 2.2, true);

  const hairMat = new THREE.MeshStandardMaterial({
    map: hairMap,
    normalMap: hairNorm,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  // Alpha-feathered stray hair lock texture
  const aCanvas = document.createElement('canvas');
  aCanvas.width = 128;
  aCanvas.height = 256;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 42; i++) {
    const sx = 18 + Math.random() * 92;
    const g = aCtx.createLinearGradient(sx, 0, sx, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.65, 'rgba(210,210,210,0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.strokeStyle = g;
    aCtx.lineWidth = 1.8 + Math.random() * 2;
    aCtx.beginPath();
    aCtx.moveTo(sx, 0);
    aCtx.quadraticCurveTo(sx + (Math.random() - 0.5) * 18, 128, sx + (Math.random() - 0.5) * 26, 252);
    aCtx.stroke();
  }
  const alphaMap = new THREE.CanvasTexture(aCanvas);

  const strandMat = new THREE.MeshStandardMaterial({
    map: hairMap,
    normalMap: hairNorm,
    alphaMap,
    transparent: true,
    alphaTest: 0.15,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  return { hairMat, strandMat };
}

function createBloodyBatTextures(): {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const S = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const c = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const b = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const r = rCanvas.getContext('2d')!;

  c.fillStyle = '#6f4c2f';
  c.fillRect(0, 0, S, S);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#c4c4c4';
  r.fillRect(0, 0, S, S);

  for (let x = 0; x < S; x += 3) {
    const wave = Math.sin(x * 0.11) * 10 + (Math.random() - 0.5) * 14;
    const tone = Math.round(92 + wave);
    c.strokeStyle = `rgba(${tone + 18}, ${tone - 14}, ${tone - 42}, 0.55)`;
    c.lineWidth = 1.5 + Math.random() * 2;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(
      x + Math.sin(x * 0.2) * 8,
      S * 0.33,
      x - Math.cos(x * 0.15) * 8,
      S * 0.66,
      x + (Math.random() - 0.5) * 6,
      S
    );
    c.stroke();

    b.strokeStyle = x % 6 === 0 ? 'rgba(155, 155, 155, 0.42)' : 'rgba(105, 105, 105, 0.42)';
    b.lineWidth = 1.5;
    b.beginPath();
    b.moveTo(x, 0);
    b.lineTo(x, S);
    b.stroke();
  }

  for (let i = 0; i < 16; i++) {
    const kx = Math.random() * S;
    const ky = S * 0.15 + Math.random() * S * 0.72;
    c.fillStyle = 'rgba(48, 30, 18, 0.55)';
    c.beginPath();
    c.ellipse(kx, ky, 4 + Math.random() * 5, 10 + Math.random() * 14, 0.1, 0, Math.PI * 2);
    c.fill();
  }

  for (let i = 0; i < 42; i++) {
    const sx = Math.random() * S;
    const sy = Math.random() * S;
    const len = 10 + Math.random() * 34;
    const ang = (Math.random() - 0.5) * 1.1;
    c.strokeStyle = 'rgba(42, 26, 15, 0.5)';
    c.lineWidth = 1 + Math.random() * 1.4;
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    c.stroke();

    b.strokeStyle = 'rgba(52, 52, 52, 0.55)';
    b.beginPath();
    b.moveTo(sx, sy);
    b.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    b.stroke();
  }

  for (let i = 0; i < 34; i++) {
    const bx = Math.random() * S;
    const by = Math.random() * (S * 0.44);
    const brad = 10 + Math.random() * 36;
    const grad = c.createRadialGradient(bx, by, 2, bx, by, brad);
    const stain = i % 3 === 0 ? '58, 14, 12' : i % 3 === 1 ? '41, 9, 8' : '74, 20, 16';
    grad.addColorStop(0, `rgba(${stain}, 0.88)`);
    grad.addColorStop(0.58, `rgba(${stain}, 0.52)`);
    grad.addColorStop(1, 'rgba(45, 12, 10, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(bx, by, brad, 0, Math.PI * 2);
    c.fill();

    if (i % 2 === 0) {
      c.fillStyle = 'rgba(46, 11, 9, 0.65)';
      c.fillRect(bx - 1.5, by, 2.5 + Math.random() * 3, 24 + Math.random() * 82);
    }

    r.fillStyle = 'rgba(135, 135, 135, 0.48)';
    r.beginPath();
    r.arc(bx, by, brad * 0.72, 0, Math.PI * 2);
    r.fill();

    b.fillStyle = 'rgba(168, 168, 168, 0.3)';
    b.beginPath();
    b.arc(bx, by, brad * 0.6, 0, Math.PI * 2);
    b.fill();
  }

  const grimeGrad = c.createLinearGradient(0, S * 0.55, 0, S);
  grimeGrad.addColorStop(0, 'rgba(30, 18, 10, 0)');
  grimeGrad.addColorStop(1, 'rgba(26, 16, 10, 0.48)');
  c.fillStyle = grimeGrad;
  c.fillRect(0, S * 0.55, S, S * 0.45);

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;

  const normalMap = heightCanvasToNormalMap(bCanvas, 2.2, true);
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughMap = new THREE.CanvasTexture(rCanvas);
  roughMap.wrapS = THREE.RepeatWrapping;
  roughMap.wrapT = THREE.ClampToEdgeWrapping;

  return { colorMap, normalMap, roughMap };
}

function createBaseballBat(castShadows: boolean): THREE.Group {
  const batGroup = new THREE.Group();
  const batMaps = createBloodyBatTextures();

  const woodMat = new THREE.MeshStandardMaterial({
    map: batMaps.colorMap,
    normalMap: batMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: batMaps.roughMap,
    roughness: 0.76,
    metalness: 0.04,
  });

  const gripTapeMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b18,
    roughness: 0.92,
    metalness: 0.04,
  });

  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x4b433b,
    roughness: 0.42,
    metalness: 0.76,
  });

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, 0.0),
    new THREE.Vector2(0.024, 0.014),
    new THREE.Vector2(0.018, 0.028),
    new THREE.Vector2(0.0155, 0.05),
    new THREE.Vector2(0.016, 0.16),
    new THREE.Vector2(0.0175, 0.25),
    new THREE.Vector2(0.0215, 0.36),
    new THREE.Vector2(0.0275, 0.48),
    new THREE.Vector2(0.0325, 0.58),
    new THREE.Vector2(0.0345, 0.69),
    new THREE.Vector2(0.0335, 0.74),
    new THREE.Vector2(0.026, 0.768),
    new THREE.Vector2(0.014, 0.778),
    new THREE.Vector2(0.0, 0.782),
  ];

  const batGeo = new THREE.LatheGeometry(profile, 24);
  batGeo.computeVertexNormals();
  const batMesh = new THREE.Mesh(batGeo, woodMat);
  batMesh.castShadow = castShadows;
  batMesh.receiveShadow = true;
  batGroup.add(batMesh);

  const gripMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0176, 0.0168, 0.19, 18),
    gripTapeMat
  );
  gripMesh.position.y = 0.135;
  gripMesh.castShadow = castShadows;
  batGroup.add(gripMesh);

  // Subtle helical leather grip ribs
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0176, 0.0018, 6, 16), gripTapeMat);
    rib.rotation.x = Math.PI / 2 + 0.12;
    rib.position.y = 0.06 + i * 0.028;
    batGroup.add(rib);
  }

  const collarMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.0182, 0.0032, 8, 18),
    collarMat
  );
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = 0.232;
  batGroup.add(collarMesh);

  return batGroup;
}

// ============================================================================
// SMOOTH LOFTED & SKINNED ANATOMICAL MESH BUILDERS
// ============================================================================

interface SkinWeightEntry {
  indices: [number, number, number, number];
  weights: [number, number, number, number];
}

interface LoftRing {
  points: THREE.Vector3[];
  v: number;
  skin: SkinWeightEntry | ((thetaIdx: number, theta: number, p: THREE.Vector3) => SkinWeightEntry);
}

function buildSkinnedLoftGeometry(
  rings: LoftRing[],
  radialSegs: number,
  closedEnds = false
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const ringStride = radialSegs + 1;
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    for (let s = 0; s <= radialSegs; s++) {
      const wrapIdx = s % radialSegs;
      const p = ring.points[wrapIdx];
      positions.push(p.x, p.y, p.z);
      uvs.push(s / radialSegs, ring.v);

      const theta = (wrapIdx / radialSegs) * Math.PI * 2;
      const sw =
        typeof ring.skin === 'function' ? ring.skin(wrapIdx, theta, p) : ring.skin;
      const wSum = sw.weights[0] + sw.weights[1] + sw.weights[2] + sw.weights[3] || 1;
      skinIndices.push(sw.indices[0], sw.indices[1], sw.indices[2], sw.indices[3]);
      skinWeights.push(
        sw.weights[0] / wSum,
        sw.weights[1] / wSum,
        sw.weights[2] / wSum,
        sw.weights[3] / wSum
      );
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * ringStride + s;
      const b = r * ringStride + s + 1;
      const c = (r + 1) * ringStride + s;
      const d = (r + 1) * ringStride + s + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  if (closedEnds && rings.length >= 2) {
    // Bottom cap center
    const botCenterIdx = positions.length / 3;
    const botAvg = new THREE.Vector3();
    for (let s = 0; s < radialSegs; s++) botAvg.add(rings[0].points[s]);
    botAvg.divideScalar(radialSegs);
    positions.push(botAvg.x, botAvg.y, botAvg.z);
    uvs.push(0.5, 0);
    const botSw =
      typeof rings[0].skin === 'function'
        ? rings[0].skin(0, 0, botAvg)
        : rings[0].skin;
    skinIndices.push(...botSw.indices);
    skinWeights.push(...botSw.weights);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(botCenterIdx, s + 1, s);
    }

    // Top cap center
    const topRingIdx = rings.length - 1;
    const topBase = topRingIdx * ringStride;
    const topCenterIdx = positions.length / 3;
    const topAvg = new THREE.Vector3();
    for (let s = 0; s < radialSegs; s++) topAvg.add(rings[topRingIdx].points[s]);
    topAvg.divideScalar(radialSegs);
    positions.push(topAvg.x, topAvg.y, topAvg.z);
    uvs.push(0.5, 1);
    const topSw =
      typeof rings[topRingIdx].skin === 'function'
        ? rings[topRingIdx].skin(0, 0, topAvg)
        : rings[topRingIdx].skin;
    skinIndices.push(...topSw.indices);
    skinWeights.push(...topSw.weights);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(topCenterIdx, topBase + s, topBase + s + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeEllipsePoints(
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  rz: number,
  radialSegs: number,
  modulate?: (theta: number) => { dr?: number; dy?: number; dz?: number; dx?: number }
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let s = 0; s < radialSegs; s++) {
    const theta = (s / radialSegs) * Math.PI * 2;
    const mod = modulate ? modulate(theta) : {};
    const dr = mod.dr ?? 0;
    const px = cx + Math.cos(theta) * (rx + dr) + (mod.dx ?? 0);
    const pz = cz + Math.sin(theta) * (rz + dr) + (mod.dz ?? 0);
    const py = cy + (mod.dy ?? 0);
    pts.push(new THREE.Vector3(px, py, pz));
  }
  return pts;
}

// ============================================================================
// SCULPTED ANATOMICAL HUMAN HEAD, EYEBALLS, TEETH, EARS & GREY HAIR BUN
// ============================================================================

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const segW = 64;
  const segH = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segH; iy++) {
    const v = 1 - iy / segH;
    const phi = (iy / segH) * Math.PI; // 0 = crown, PI = chin/neck base

    for (let ix = 0; ix <= segW; ix++) {
      // Seam at -Z (back of head), u=0.5 dead center +Z (face)
      const u = ix / segW;
      const theta = (u - 0.5) * Math.PI * 2; // 0 at +Z

      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      // Base cranium ellipsoid (head center around local y = 0.05)
      let x = 0.088 * sinPhi * Math.sin(theta);
      let y = 0.125 * cosPhi + 0.038;
      let z = 0.104 * sinPhi * Math.cos(theta);

      // Elongated elderly face & jawline taper below temples
      if (y < 0.03) {
        const jawT = Math.min(1, (0.03 - y) / 0.14);
        x *= 1 - jawT * 0.24;
        if (z > 0) z += jawT * 0.012;
      }

      // Cranial back curve (occiput)
      if (z < -0.02 && y > 0.0) {
        z -= 0.014 * Math.sin(phi);
      }

      // Sculpted facial features on front (+Z)
      if (z > 0.01) {
        // Prominent aged brow ridge
        if (y > 0.045 && y < 0.082 && Math.abs(x) < 0.068) {
          const browFactor = Math.cos((x / 0.068) * (Math.PI / 2)) * Math.cos(((y - 0.062) / 0.02) * (Math.PI / 2));
          z += Math.max(0, browFactor) * 0.014;
        }

        // Deep sunken orbital sockets (left & right eyes at x = +-0.034, y = 0.032)
        for (const side of [-1, 1]) {
          const dx = (x - side * 0.033) / 0.026;
          const dy = (y - 0.032) / 0.020;
          const d = Math.hypot(dx, dy);
          if (d < 1.0) {
            const cup = Math.cos(d * (Math.PI / 2));
            z -= 0.024 * cup;
          }
        }

        // Zygomatic cheekbones (high prominent gaunt cheekbones)
        for (const side of [-1, 1]) {
          const cx = (x - side * 0.052) / 0.028;
          const cy = (y - 0.008) / 0.022;
          const d = Math.hypot(cx, cy);
          if (d < 1.0) {
            z += 0.012 * Math.cos(d * (Math.PI / 2));
            x += side * 0.006 * Math.cos(d * (Math.PI / 2));
          }
        }

        // Gaunt hollowed cheeks beneath cheekbones
        for (const side of [-1, 1]) {
          const hx = (x - side * 0.048) / 0.028;
          const hy = (y + 0.028) / 0.026;
          const d = Math.hypot(hx, hy);
          if (d < 1.0) {
            const hCup = Math.cos(d * (Math.PI / 2));
            x -= side * 0.011 * hCup;
            z -= 0.012 * hCup;
          }
        }

        // Sculpted hooked elderly nose bridge + nostrils
        if (Math.abs(x) < 0.017 && y > -0.018 && y < 0.048) {
          const nx = Math.cos((x / 0.017) * (Math.PI / 2));
          const ny = 1 - Math.abs((y - 0.006) / 0.042);
          z += Math.max(0, nx * ny) * 0.026;
        }
        // Nasal alae (nostril wings)
        for (const side of [-1, 1]) {
          const ax = (x - side * 0.012) / 0.009;
          const ay = (y + 0.012) / 0.009;
          const ad = Math.hypot(ax, ay);
          if (ad < 1.0) z += 0.007 * Math.cos(ad * (Math.PI / 2));
        }

        // Parted lips & recessed dark open mouth cavity (matching image_cb415d95.png)
        const mx = x / 0.028;
        const my = (y + 0.048) / 0.014;
        const md = Math.hypot(mx, my);
        if (md < 1.0) {
          const lipRing = Math.sin(md * Math.PI);
          z += 0.007 * lipRing;
          if (md < 0.65) {
            z -= 0.022 * Math.cos((md / 0.65) * (Math.PI / 2));
          }
        }

        // Prominent elderly pointed chin
        if (y < -0.062 && Math.abs(x) < 0.042) {
          const chinW = Math.cos((x / 0.042) * (Math.PI / 2));
          const chinH = Math.max(0, 1 - Math.abs(y + 0.078) / 0.024);
          z += chinW * chinH * 0.016;
          y -= chinW * chinH * 0.008;
        }
      }

      positions.push(x, y, z);
      // Align texture UV (u=0.5 front, v=0.5 eye/nose level)
      const faceU = 0.5 + (theta / (Math.PI * 2));
      const faceV = 0.5 + (y - 0.02) / 0.27;
      uvs.push(faceU, THREE.MathUtils.clamp(faceV, 0.02, 0.98));
    }
  }

  const stride = segW + 1;
  for (let iy = 0; iy < segH; iy++) {
    for (let ix = 0; ix < segW; ix++) {
      const a = iy * stride + ix;
      const b = iy * stride + ix + 1;
      const c = (iy + 1) * stride + ix;
      const d = (iy + 1) * stride + ix + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createEyeballMesh(castShadows: boolean): THREE.Mesh {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  // Pale jaundiced sclera with subtle bloodshot capillaries
  ctx.fillStyle = '#c8bfa8';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(135, 32, 24, 0.48)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const ang = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(S * 0.5 + Math.cos(ang) * 44, S * 0.5 + Math.sin(ang) * 44);
    ctx.lineTo(S * 0.5 + Math.cos(ang + 0.15) * 20, S * 0.5 + Math.sin(ang + 0.15) * 20);
    ctx.stroke();
  }

  // Eerie pale-amber / milky cataract iris at center (front pole rotated to +Z)
  const irisGrad = ctx.createRadialGradient(S * 0.5, S * 0.5, 4, S * 0.5, S * 0.5, 19);
  irisGrad.addColorStop(0, '#090909');
  irisGrad.addColorStop(0.32, '#090909');
  irisGrad.addColorStop(0.35, '#8f8769');
  irisGrad.addColorStop(0.75, '#59543e');
  irisGrad.addColorStop(1, '#26231a');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 20, 0, Math.PI * 2);
  ctx.fill();

  const eyeTex = new THREE.CanvasTexture(canvas);
  eyeTex.colorSpace = THREE.SRGBColorSpace;
  const eyeMat = new THREE.MeshStandardMaterial({
    map: eyeTex,
    roughness: 0.1,
    metalness: 0.02,
    envMapIntensity: 0.9,
  });

  const geo = new THREE.SphereGeometry(0.0155, 16, 14);
  // Map planar UV onto front +Z cap cleanly
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    if (pz > 0) {
      uv.setXY(i, 0.5 + px / 0.032, 0.5 + py / 0.032);
    } else {
      uv.setXY(i, 0.05, 0.05);
    }
  }
  uv.needsUpdate = true;

  const eye = new THREE.Mesh(geo, eyeMat);
  eye.castShadow = castShadows;
  return eye;
}

function createSculptedHairGroup(
  hairMat: THREE.MeshStandardMaterial,
  strandMat: THREE.MeshStandardMaterial,
  castShadows: boolean
): THREE.Group {
  const hairGroup = new THREE.Group();

  // Contoured swept-back silver-grey hair dome following the skull hairline
  const hairGeo = new THREE.SphereGeometry(0.114, 34, 24, -Math.PI * 0.72, Math.PI * 1.44, 0, Math.PI * 0.68);
  const pos = hairGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    x *= 0.85;
    y *= 1.18;
    z *= 0.98;
    // Center part wave & sweeping grooves back toward the bun
    const wave = Math.sin(y * 38 + Math.abs(x) * 24) * 0.004;
    const partIndent = Math.abs(x) < 0.014 && y > 0.05 ? -0.005 : 0;
    x += Math.sign(x) * wave;
    y += partIndent;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  hairGeo.computeVertexNormals();

  const hairCap = new THREE.Mesh(hairGeo, hairMat);
  hairCap.position.set(0, 0.042, -0.016);
  hairCap.rotation.y = Math.PI; // Opening faces +Z forehead/face
  hairCap.rotation.x = 0.14;
  hairCap.castShadow = castShadows;
  hairGroup.add(hairCap);

  // Twisted rear hair bun (double coiled rings + central knot)
  const bunGroup = new THREE.Group();
  bunGroup.position.set(0, 0.045, -0.125);
  const bunCore = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 14), hairMat);
  bunCore.scale.set(1.05, 0.92, 0.76);
  const bunCoil = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.016, 10, 22), hairMat);
  bunCoil.position.z = -0.005;
  bunGroup.add(bunCore, bunCoil);
  hairGroup.add(bunGroup);

  // Soft wispy stray grey locks draping around temples & nape
  for (let i = 0; i < 12; i++) {
    const side = i < 6 ? -1 : 1;
    const idx = i % 6;
    const lock = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.14 + (idx % 3) * 0.03), strandMat);
    const angle = side * (0.68 + idx * 0.34);
    lock.position.set(
      Math.sin(angle) * 0.094,
      0.01 - idx * 0.008,
      Math.cos(angle) * 0.092 - 0.012
    );
    lock.rotation.y = angle;
    lock.rotation.z = side * (0.06 + idx * 0.03);
    hairGroup.add(lock);
  }

  return hairGroup;
}

// ============================================================================
// ARTICULATED HUMAN HANDS WITH JOINTED FINGERS & OPPOSABLE THUMB
// ============================================================================

interface ArticulatedHand {
  group: THREE.Group;
}

function createArticulatedHand(
  skinMat: THREE.Material,
  nailMat: THREE.Material,
  side: -1 | 1,
  pose: 'bat_grip' | 'lantern_hook',
  castShadows: boolean
): ArticulatedHand {
  const hand = new THREE.Group();

  // Contoured anatomical palm (lofted wrist -> knuckle arch)
  const palmGeo = new THREE.SphereGeometry(0.028, 16, 14);
  const pPos = palmGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    let x = pPos.getX(i);
    let y = pPos.getY(i);
    let z = pPos.getZ(i);
    x *= 1.12;
    y *= 1.55;
    z *= 0.56;
    // Taper slightly toward wrist (+Y) and widen gently across knuckles (-Y)
    const t = (-y + 0.04) / 0.08;
    x *= 0.78 + t * 0.28;
    pPos.setXYZ(i, x, y - 0.038, z);
  }
  pPos.needsUpdate = true;
  palmGeo.computeVertexNormals();
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.castShadow = castShadows;
  hand.add(palm);

  // Build 4 jointed fingers (Index, Middle, Ring, Pinky)
  const fingerLengths = [0.066, 0.072, 0.065, 0.052];
  const fingerRadii = [0.0068, 0.007, 0.0065, 0.0056];

  for (let f = 0; f < 4; f++) {
    const knuckleX = (1.5 - f) * 0.0155 * side;
    const knuckle = new THREE.Group();
    knuckle.position.set(knuckleX, -0.074, 0.004);
    knuckle.rotation.z = (f - 1.5) * 0.04 * side;

    const totalL = fingerLengths[f];
    const r0 = fingerRadii[f];
    const l1 = totalL * 0.46;
    const l2 = totalL * 0.32;
    const l3 = totalL * 0.24;

    // Proximal phalanx
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(r0 * 0.88, l1, 4, 8), skinMat);
    seg1.position.y = -l1 * 0.5;
    seg1.castShadow = castShadows;
    knuckle.add(seg1);

    // Middle joint
    const midJoint = new THREE.Group();
    midJoint.position.y = -l1;
    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(r0 * 0.76, l2, 4, 8), skinMat);
    seg2.position.y = -l2 * 0.5;
    midJoint.add(seg2);

    // Distal phalanx + aged fingernail
    const tipJoint = new THREE.Group();
    tipJoint.position.y = -l2;
    const seg3 = new THREE.Mesh(new THREE.CapsuleGeometry(r0 * 0.64, l3, 4, 8), skinMat);
    seg3.position.y = -l3 * 0.5;
    const nail = new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.62, 6, 6), nailMat);
    nail.scale.set(0.85, 1.25, 0.35);
    nail.position.set(0, -l3 * 0.68, -r0 * 0.52);
    tipJoint.add(seg3, nail);

    midJoint.add(tipJoint);
    knuckle.add(midJoint);

    if (pose === 'bat_grip') {
      // Curl fingers tightly inward around the +Z/-Z bat grip tape cylinder (r = 0.018m)
      knuckle.rotation.x = 0.95 + (f === 3 ? 0.1 : 0);
      midJoint.rotation.x = 1.18;
      tipJoint.rotation.x = 0.95;
    } else {
      // Hook fingers smoothly around the iron lantern handle bail
      knuckle.rotation.x = 0.78;
      midJoint.rotation.x = 1.05;
      tipJoint.rotation.x = 0.85;
    }

    hand.add(knuckle);
  }

  // Opposable 2-segment thumb
  const thumbBase = new THREE.Group();
  thumbBase.position.set(0.028 * side, -0.028, 0.012);
  thumbBase.rotation.z = -0.58 * side;
  thumbBase.rotation.y = 0.55 * side;
  const tSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.028, 4, 8), skinMat);
  tSeg1.position.y = -0.014;
  const thumbTip = new THREE.Group();
  thumbTip.position.y = -0.028;
  const tSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.022, 4, 8), skinMat);
  tSeg2.position.y = -0.011;
  const tNail = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 6), nailMat);
  tNail.scale.set(0.8, 1.2, 0.35);
  tNail.position.set(0, -0.015, -0.0045);
  thumbTip.add(tSeg2, tNail);
  thumbBase.add(tSeg1, thumbTip);

  if (pose === 'bat_grip') {
    thumbBase.rotation.x = 0.75;
    thumbBase.rotation.z = -0.35 * side;
    thumbTip.rotation.x = 0.82;
  } else {
    thumbBase.rotation.x = 0.55;
    thumbTip.rotation.x = 0.65;
  }
  hand.add(thumbBase);

  return { group: hand };
}

function createSculptedShoeMesh(shoeMat: THREE.Material, castShadows: boolean): THREE.Mesh {
  const rings: THREE.Vector3[][] = [];
  // Sculpted old Victorian leather granny shoe from heel (-Z) to rounded toe (+Z)
  const profile = [
    { z: -0.065, rx: 0.036, hBot: 0.0, hTop: 0.065 },
    { z: -0.03, rx: 0.042, hBot: 0.0, hTop: 0.072 },
    { z: 0.015, rx: 0.04, hBot: 0.012, hTop: 0.068 }, // arch instep
    { z: 0.07, rx: 0.045, hBot: 0.0, hTop: 0.056 }, // ball of foot
    { z: 0.125, rx: 0.042, hBot: 0.002, hTop: 0.042 },
    { z: 0.162, rx: 0.026, hBot: 0.006, hTop: 0.028 }, // rounded toe box
  ];
  const segs = 16;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < profile.length; r++) {
    const p = profile[r];
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const vx = Math.cos(a) * p.rx;
      const sinA = Math.sin(a);
      const vy = sinA >= 0 ? THREE.MathUtils.lerp((p.hBot + p.hTop) * 0.5, p.hTop, sinA) : THREE.MathUtils.lerp((p.hBot + p.hTop) * 0.5, p.hBot, -sinA);
      positions.push(vx, vy, p.z);
      if (s < segs) pts.push(new THREE.Vector3(vx, vy, p.z));
    }
    rings.push(pts);
  }

  const stride = segs + 1;
  for (let r = 0; r < profile.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = r * stride + s + 1;
      const c = (r + 1) * stride + s;
      const d = (r + 1) * stride + s + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  // Toe & heel caps
  const heelCenter = positions.length / 3;
  positions.push(0, 0.032, -0.072);
  for (let s = 0; s < segs; s++) indices.push(heelCenter, s, s + 1);

  const toeBase = (profile.length - 1) * stride;
  const toeCenter = positions.length / 3;
  positions.push(0, 0.017, 0.174);
  for (let s = 0; s < segs; s++) indices.push(toeCenter, toeBase + s + 1, toeBase + s);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const shoe = new THREE.Mesh(geo, shoeMat);
  shoe.position.y = -0.05; // Sole touches y = 0 when foot bone is at y = 0.05
  shoe.castShadow = castShadows;
  return shoe;
}

// ============================================================================
// DETAILED WROUGHT-IRON OIL LANTERN
// ============================================================================

function createOilLantern(
  ironMat: THREE.Material,
  brassMat: THREE.Material,
  castShadows: boolean
): { lanternPivot: THREE.Group; lanternLight: THREE.PointLight } {
  const lanternPivot = new THREE.Group();

  // Curved wrought-iron bail handle hanging downward from left hand grip (0,0,0)
  const bailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.055, -0.06, 0),
    new THREE.Vector3(-0.052, -0.015, 0),
    new THREE.Vector3(0, 0.012, 0),
    new THREE.Vector3(0.052, -0.015, 0),
    new THREE.Vector3(0.055, -0.06, 0),
  ]);
  const bail = new THREE.Mesh(new THREE.TubeGeometry(bailCurve, 16, 0.0045, 6, false), ironMat);
  lanternPivot.add(bail);

  // Turned chimney cap & tiered base reservoir via LatheGeometry
  const capProfile = [
    new THREE.Vector2(0.0, -0.04),
    new THREE.Vector2(0.022, -0.042),
    new THREE.Vector2(0.032, -0.058),
    new THREE.Vector2(0.072, -0.075),
    new THREE.Vector2(0.056, -0.082),
  ];
  const cap = new THREE.Mesh(new THREE.LatheGeometry(capProfile, 16), ironMat);
  cap.castShadow = castShadows;

  const baseProfile = [
    new THREE.Vector2(0.0, -0.24),
    new THREE.Vector2(0.066, -0.24),
    new THREE.Vector2(0.068, -0.228),
    new THREE.Vector2(0.058, -0.205),
    new THREE.Vector2(0.05, -0.195),
    new THREE.Vector2(0.0, -0.195),
  ];
  const base = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 16), ironMat);
  base.castShadow = castShadows;

  // Inner brass burner & dirty glass globe
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaab4ad,
    roughness: 0.25,
    metalness: 0.05,
    transmission: 0.55,
    transparent: true,
    opacity: 0.72,
    ior: 1.5,
  });
  const globeProfile = [
    new THREE.Vector2(0.042, -0.195),
    new THREE.Vector2(0.054, -0.16),
    new THREE.Vector2(0.052, -0.115),
    new THREE.Vector2(0.04, -0.08),
  ];
  const globe = new THREE.Mesh(new THREE.LatheGeometry(globeProfile, 16), glassMat);

  const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.022, 10), brassMat);
  burner.position.y = -0.184;

  const lanternGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffa042 })
  );
  lanternGlow.scale.set(0.8, 1.35, 0.8);
  lanternGlow.position.y = -0.15;

  // 4 slender guard struts
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.125, 6), ironMat);
    strut.position.set(Math.cos(a) * 0.056, -0.138, Math.sin(a) * 0.056);
    lanternPivot.add(strut);
  }

  const lanternLight = new THREE.PointLight(0xff8432, 1.75, 8.5, 1.9);
  lanternLight.position.set(-0.04, -0.14, 0.1);

  lanternPivot.add(cap, base, globe, burner, lanternGlow, lanternLight);
  return { lanternPivot, lanternLight };
}

// ============================================================================
// MAIN RIG ASSEMBLY (CONTINUOUS SKINNED HUMANOID GRANNY)
// ============================================================================

export function createCaretakerRig(castShadows: boolean): CaretakerRig {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  const outfit = createGrannyOutfitMaterials();
  const skinMat = createAgedSkinMaterial();
  const faceMat = createSculptedFaceMaterial();
  const { hairMat, strandMat } = createSilverHairMaterial();

  const nailMat = new THREE.MeshStandardMaterial({
    color: 0x3b352c,
    roughness: 0.62,
    metalness: 0.08,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x161311,
    roughness: 0.56,
    metalness: 0.14,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2d2420,
    roughness: 0.65,
    metalness: 0.8,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x8d703b,
    roughness: 0.4,
    metalness: 0.88,
  });

  // --------------------------------------------------------------------------
  // 1. SKELETON BONE HIERARCHY (Rest Pose: Standing Upright, Root at Floor Y=0)
  // --------------------------------------------------------------------------
  const hipsBone = new THREE.Bone();
  hipsBone.position.set(0, 0.92, 0);

  const spineBone = new THREE.Bone();
  spineBone.position.set(0, 0.14, 0); // y = 1.06

  const chestBone = new THREE.Bone();
  chestBone.position.set(0, 0.24, 0); // y = 1.30

  const neckBone = new THREE.Bone();
  neckBone.position.set(0, 0.21, 0.01); // y = 1.51

  const headBone = new THREE.Bone();
  headBone.position.set(0, 0.13, 0.028); // y = 1.64, z = 0.038

  const clavicleL = new THREE.Bone();
  clavicleL.position.set(-0.075, 0.16, 0); // x = -0.075, y = 1.46
  const upperArmL = new THREE.Bone();
  upperArmL.position.set(-0.135, -0.02, 0); // x = -0.21, y = 1.44
  const forearmL = new THREE.Bone();
  forearmL.position.set(0, -0.28, 0); // x = -0.21, y = 1.16
  const handL = new THREE.Bone();
  handL.position.set(0, -0.25, 0); // x = -0.21, y = 0.91

  const clavicleR = new THREE.Bone();
  clavicleR.position.set(0.075, 0.16, 0); // x = +0.075, y = 1.46
  const upperArmR = new THREE.Bone();
  upperArmR.position.set(0.135, -0.02, 0); // x = +0.21, y = 1.44
  const forearmR = new THREE.Bone();
  forearmR.position.set(0, -0.28, 0); // x = +0.21, y = 1.16
  const handR = new THREE.Bone();
  handR.position.set(0, -0.25, 0); // x = +0.21, y = 0.91

  const thighL = new THREE.Bone();
  thighL.position.set(-0.10, -0.02, 0); // x = -0.10, y = 0.90
  const shinL = new THREE.Bone();
  shinL.position.set(0, -0.43, 0); // y = 0.47
  const footL = new THREE.Bone();
  footL.position.set(0, -0.42, 0); // y = 0.05

  const thighR = new THREE.Bone();
  thighR.position.set(0.10, -0.02, 0); // x = +0.10, y = 0.90
  const shinR = new THREE.Bone();
  shinR.position.set(0, -0.43, 0); // y = 0.47
  const footR = new THREE.Bone();
  footR.position.set(0, -0.42, 0); // y = 0.05

  hipsBone.add(spineBone, thighL, thighR);
  spineBone.add(chestBone);
  chestBone.add(neckBone, clavicleL, clavicleR);
  neckBone.add(headBone);
  clavicleL.add(upperArmL);
  upperArmL.add(forearmL);
  forearmL.add(handL);
  clavicleR.add(upperArmR);
  upperArmR.add(forearmR);
  forearmR.add(handR);
  thighL.add(shinL);
  shinL.add(footL);
  thighR.add(shinR);
  shinR.add(footR);

  root.add(hipsBone);

  const bones: THREE.Bone[] = [
    hipsBone, // 0
    spineBone, // 1
    chestBone, // 2
    neckBone, // 3
    headBone, // 4
    clavicleL, // 5
    upperArmL, // 6
    forearmL, // 7
    handL, // 8
    clavicleR, // 9
    upperArmR, // 10
    forearmR, // 11
    handR, // 12
    thighL, // 13
    shinL, // 14
    footL, // 15
    thighR, // 16
    shinR, // 17
    footR, // 18
  ];
  const B = {
    HIPS: 0,
    SPINE: 1,
    CHEST: 2,
    NECK: 3,
    HEAD: 4,
    CLAV_L: 5,
    UARM_L: 6,
    FARM_L: 7,
    HAND_L: 8,
    CLAV_R: 9,
    UARM_R: 10,
    FARM_R: 11,
    HAND_R: 12,
    THIGH_L: 13,
    SHIN_L: 14,
    FOOT_L: 15,
    THIGH_R: 16,
    SHIN_R: 17,
    FOOT_R: 18,
  };

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  // --------------------------------------------------------------------------
  // 2. CONTINUOUS SKINNED FLORAL BLOUSE TORSO + SLEEVES + LACE COLLAR/CUFFS
  // --------------------------------------------------------------------------
  const torsoSegs = 32;
  const torsoProfile = [
    { y: 0.87, rx: 0.168, rz: 0.132, cz: 0.0, skin: { indices: [B.HIPS, B.SPINE, 0, 0] as [number, number, number, number], weights: [0.85, 0.15, 0, 0] as [number, number, number, number] } },
    { y: 0.94, rx: 0.152, rz: 0.118, cz: 0.0, skin: { indices: [B.HIPS, B.SPINE, 0, 0] as [number, number, number, number], weights: [0.55, 0.45, 0, 0] as [number, number, number, number] } },
    { y: 1.02, rx: 0.158, rz: 0.122, cz: -0.005, skin: { indices: [B.SPINE, B.HIPS, B.CHEST, 0] as [number, number, number, number], weights: [0.7, 0.15, 0.15, 0] as [number, number, number, number] } },
    { y: 1.12, rx: 0.172, rz: 0.132, cz: -0.008, skin: { indices: [B.SPINE, B.CHEST, 0, 0] as [number, number, number, number], weights: [0.5, 0.5, 0, 0] as [number, number, number, number] } },
    { y: 1.22, rx: 0.186, rz: 0.138, cz: -0.005, skin: { indices: [B.CHEST, B.SPINE, 0, 0] as [number, number, number, number], weights: [0.78, 0.22, 0, 0] as [number, number, number, number] } },
    { y: 1.32, rx: 0.194, rz: 0.134, cz: 0.002, skin: { indices: [B.CHEST, 0, 0, 0] as [number, number, number, number], weights: [1, 0, 0, 0] as [number, number, number, number] } },
    { y: 1.41, rx: 0.185, rz: 0.116, cz: 0.005, skin: { indices: [B.CHEST, B.CLAV_L, B.CLAV_R, 0] as [number, number, number, number], weights: [0.75, 0.125, 0.125, 0] as [number, number, number, number] } },
    { y: 1.465, rx: 0.135, rz: 0.092, cz: 0.008, skin: { indices: [B.CHEST, B.NECK, 0, 0] as [number, number, number, number], weights: [0.65, 0.35, 0, 0] as [number, number, number, number] } },
    { y: 1.495, rx: 0.072, rz: 0.068, cz: 0.012, skin: { indices: [B.NECK, B.CHEST, 0, 0] as [number, number, number, number], weights: [0.65, 0.35, 0, 0] as [number, number, number, number] } },
  ];

  const torsoRings: LoftRing[] = torsoProfile.map((tp, rIdx) => ({
    v: rIdx / (torsoProfile.length - 1),
    points: makeEllipsePoints(0, tp.y, tp.cz, tp.rx, tp.rz, torsoSegs, (theta) => {
      const sinT = Math.sin(theta);
      // Subtle organic cloth drape + slight anatomical bust & shoulder blade contour
      const fold = Math.sin(theta * 7 + tp.y * 9) * 0.005;
      const bust = tp.y > 1.18 && tp.y < 1.36 && sinT > 0.25 ? Math.pow(sinT, 2) * 0.016 : 0;
      return { dr: fold + bust };
    }),
    skin:
      tp.y >= 1.38 && tp.y <= 1.47
        ? (_idx, theta) => {
            const cosT = Math.cos(theta);
            if (cosT < -0.35) {
              return { indices: [B.CHEST, B.CLAV_L, B.NECK, 0], weights: [0.58, 0.3, 0.12, 0] };
            }
            if (cosT > 0.35) {
              return { indices: [B.CHEST, B.CLAV_R, B.NECK, 0], weights: [0.58, 0.3, 0.12, 0] };
            }
            return tp.skin;
          }
        : tp.skin,
  }));

  const torsoGeo = buildSkinnedLoftGeometry(torsoRings, torsoSegs, true);
  const torsoMesh = new THREE.SkinnedMesh(torsoGeo, outfit.blouseMat);
  torsoMesh.castShadow = castShadows;
  torsoMesh.receiveShadow = true;
  torsoMesh.bind(skeleton);
  root.add(torsoMesh);

  // Continuous Sleeves (smooth deltoid shoulder dome -> bicep -> elbow -> forearm -> cuff)
  const buildSkinnedSleeve = (side: -1 | 1): THREE.SkinnedMesh => {
    const segs = 22;
    const clavIdx = side === -1 ? B.CLAV_L : B.CLAV_R;
    const uIdx = side === -1 ? B.UARM_L : B.UARM_R;
    const fIdx = side === -1 ? B.FARM_L : B.FARM_R;
    const hIdx = side === -1 ? B.HAND_L : B.HAND_R;

    const shoulderX = side * 0.155;
    const armX = side * 0.21;

    const sleeveSlices = [
      { cx: shoulderX, y: 1.46, r: 0.036, skin: { indices: [B.CHEST, clavIdx, uIdx, 0] as [number, number, number, number], weights: [0.55, 0.3, 0.15, 0] as [number, number, number, number] } },
      { cx: side * 0.188, y: 1.45, r: 0.068, skin: { indices: [clavIdx, uIdx, B.CHEST, 0] as [number, number, number, number], weights: [0.45, 0.35, 0.2, 0] as [number, number, number, number] } },
      { cx: armX, y: 1.40, r: 0.068, skin: { indices: [uIdx, clavIdx, 0, 0] as [number, number, number, number], weights: [0.8, 0.2, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 1.30, r: 0.058, skin: { indices: [uIdx, 0, 0, 0] as [number, number, number, number], weights: [1, 0, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 1.21, r: 0.052, skin: { indices: [uIdx, fIdx, 0, 0] as [number, number, number, number], weights: [0.72, 0.28, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 1.16, r: 0.049, skin: { indices: [uIdx, fIdx, 0, 0] as [number, number, number, number], weights: [0.48, 0.52, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 1.10, r: 0.048, skin: { indices: [fIdx, uIdx, 0, 0] as [number, number, number, number], weights: [0.8, 0.2, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 1.00, r: 0.044, skin: { indices: [fIdx, 0, 0, 0] as [number, number, number, number], weights: [1, 0, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 0.945, r: 0.046, skin: { indices: [fIdx, hIdx, 0, 0] as [number, number, number, number], weights: [0.82, 0.18, 0, 0] as [number, number, number, number] } },
      { cx: armX, y: 0.925, r: 0.036, skin: { indices: [fIdx, hIdx, 0, 0] as [number, number, number, number], weights: [0.6, 0.4, 0, 0] as [number, number, number, number] } },
    ];

    const sRings: LoftRing[] = sleeveSlices.map((sl, idx) => ({
      v: idx / (sleeveSlices.length - 1),
      points: makeEllipsePoints(sl.cx, sl.y, 0, sl.r, sl.r * 0.94, segs, (theta) => ({
        dr: Math.sin(theta * 5 + sl.y * 12) * 0.0025,
      })),
      skin: sl.skin,
    }));

    const sGeo = buildSkinnedLoftGeometry(sRings, segs, true);
    const sMesh = new THREE.SkinnedMesh(sGeo, outfit.blouseMat);
    sMesh.castShadow = castShadows;
    sMesh.receiveShadow = true;
    sMesh.bind(skeleton);
    return sMesh;
  };
  root.add(buildSkinnedSleeve(-1), buildSkinnedSleeve(1));

  // Frilled White Lace Collar (draped seamlessly over upper chest & clavicles)
  const collarSegs = 36;
  const collarRings: LoftRing[] = [
    {
      v: 0,
      points: makeEllipsePoints(0, 1.48, 0.01, 0.088, 0.082, collarSegs),
      skin: { indices: [B.NECK, B.CHEST, 0, 0], weights: [0.6, 0.4, 0, 0] },
    },
    {
      v: 0.5,
      points: makeEllipsePoints(0, 1.44, 0.008, 0.148, 0.122, collarSegs, (t) => ({
        dy: Math.sin(t * 14) * 0.006,
      })),
      skin: { indices: [B.CHEST, B.NECK, 0, 0], weights: [0.85, 0.15, 0, 0] },
    },
    {
      v: 1,
      points: makeEllipsePoints(0, 1.385, 0.006, 0.195, 0.148, collarSegs, (t) => ({
        dr: Math.sin(t * 18) * 0.011,
        dy: Math.cos(t * 18) * 0.007,
      })),
      skin: (_idx, theta) => {
        const cosT = Math.cos(theta);
        if (cosT < -0.4) return { indices: [B.CHEST, B.CLAV_L, 0, 0], weights: [0.68, 0.32, 0, 0] };
        if (cosT > 0.4) return { indices: [B.CHEST, B.CLAV_R, 0, 0], weights: [0.68, 0.32, 0, 0] };
        return { indices: [B.CHEST, 0, 0, 0], weights: [1, 0, 0, 0] };
      },
    },
  ];
  const collarMesh = new THREE.SkinnedMesh(buildSkinnedLoftGeometry(collarRings, collarSegs, false), outfit.laceMat);
  collarMesh.castShadow = castShadows;
  collarMesh.bind(skeleton);
  root.add(collarMesh);

  // Ruffled White Lace Wrist Cuffs (attached seamlessly at forearm->hand transition)
  const buildWristCuff = (side: -1 | 1): THREE.SkinnedMesh => {
    const segs = 24;
    const fIdx = side === -1 ? B.FARM_L : B.FARM_R;
    const hIdx = side === -1 ? B.HAND_L : B.HAND_R;
    const cx = side * 0.21;
    const cRings: LoftRing[] = [
      {
        v: 0,
        points: makeEllipsePoints(cx, 0.945, 0, 0.044, 0.042, segs),
        skin: { indices: [fIdx, hIdx, 0, 0], weights: [0.85, 0.15, 0, 0] },
      },
      {
        v: 0.6,
        points: makeEllipsePoints(cx, 0.915, 0, 0.056, 0.052, segs, (t) => ({
          dr: Math.sin(t * 12) * 0.007,
        })),
        skin: { indices: [fIdx, hIdx, 0, 0], weights: [0.65, 0.35, 0, 0] },
      },
      {
        v: 1,
        points: makeEllipsePoints(cx, 0.892, 0, 0.064, 0.058, segs, (t) => ({
          dr: Math.sin(t * 12) * 0.011,
          dy: Math.cos(t * 12) * 0.005,
        })),
        skin: { indices: [fIdx, hIdx, 0, 0], weights: [0.45, 0.55, 0, 0] },
      },
    ];
    const cMesh = new THREE.SkinnedMesh(buildSkinnedLoftGeometry(cRings, segs, false), outfit.laceMat);
    cMesh.castShadow = castShadows;
    cMesh.bind(skeleton);
    return cMesh;
  };
  root.add(buildWristCuff(-1), buildWristCuff(1));

  // Exposed Aged Wrists connecting forearm sleeve cuff -> articulated hand bone
  const buildAgedWrist = (side: -1 | 1): THREE.Mesh => {
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.065, 12), skinMat);
    wrist.position.y = 0.005;
    wrist.castShadow = castShadows;
    return wrist;
  };

  // --------------------------------------------------------------------------
  // 3. SKINNED AGED NECK (Blends smoothly from collar up into head)
  // --------------------------------------------------------------------------
  const neckSegs = 20;
  const neckSlices = [
    { y: 1.46, r: 0.068, cz: 0.012, skin: { indices: [B.CHEST, B.NECK, 0, 0] as [number, number, number, number], weights: [0.65, 0.35, 0, 0] as [number, number, number, number] } },
    { y: 1.52, r: 0.054, cz: 0.016, skin: { indices: [B.NECK, B.CHEST, 0, 0] as [number, number, number, number], weights: [0.85, 0.15, 0, 0] as [number, number, number, number] } },
    { y: 1.58, r: 0.051, cz: 0.024, skin: { indices: [B.NECK, B.HEAD, 0, 0] as [number, number, number, number], weights: [0.5, 0.5, 0, 0] as [number, number, number, number] } },
    { y: 1.63, r: 0.054, cz: 0.032, skin: { indices: [B.HEAD, B.NECK, 0, 0] as [number, number, number, number], weights: [0.85, 0.15, 0, 0] as [number, number, number, number] } },
  ];
  const neckRings: LoftRing[] = neckSlices.map((ns, idx) => ({
    v: idx / (neckSlices.length - 1),
    points: makeEllipsePoints(0, ns.y, ns.cz, ns.r * 0.94, ns.r * 1.02, neckSegs, (t) => ({
      // Subtle sternocleidomastoid tendons & throat cartilage
      dr: Math.sin(t) > 0.5 ? Math.cos((t - Math.PI * 0.5) * 4) * 0.003 : 0,
    })),
    skin: ns.skin,
  }));
  const neckMesh = new THREE.SkinnedMesh(buildSkinnedLoftGeometry(neckRings, neckSegs, false), skinMat);
  neckMesh.castShadow = castShadows;
  neckMesh.bind(skeleton);
  root.add(neckMesh);

  // --------------------------------------------------------------------------
  // 4. CONTINUOUS DRAPED FLOOR-LENGTH BLOOD-STAINED SKIRT / APRON (SkinnedMesh)
  // --------------------------------------------------------------------------
  const skirtSegs = 44;
  const skirtRows = 16;
  const skirtRings: LoftRing[] = [];
  for (let r = 0; r <= skirtRows; r++) {
    const t = r / skirtRows; // 0 = waist (y=0.95), 1 = floor hem (y=0.05)
    const yBase = THREE.MathUtils.lerp(0.95, 0.055, t);
    const rx = THREE.MathUtils.lerp(0.165, 0.285, Math.pow(t, 0.72));
    const rz = THREE.MathUtils.lerp(0.128, 0.245, Math.pow(t, 0.72));

    skirtRings.push({
      v: t,
      points: makeEllipsePoints(0, yBase, 0, rx, rz, skirtSegs, (theta) => {
        const pleat =
          (Math.sin(theta * 10) * 0.015 + Math.sin(theta * 17 + t * 2.5) * 0.006) *
          (0.35 + t * 0.65);
        // Ragged asymmetric tattered hem at bottom edge
        const tatter =
          t > 0.85
            ? (Math.sin(theta * 7 + 1.2) * 0.022 + Math.cos(theta * 13) * 0.012) * ((t - 0.85) / 0.15)
            : 0;
        return { dr: pleat, dy: tatter };
      }),
      skin: (_idx, theta) => {
        // Waist stays anchored to hips; lower skirt follows stride smoothly without splitting
        if (t < 0.14) {
          return { indices: [B.HIPS, B.SPINE, 0, 0], weights: [0.9, 0.1, 0, 0] };
        }
        const cosT = Math.cos(theta); // -1 = left, +1 = right
        const leftFrac = THREE.MathUtils.smoothstep(-cosT, -0.45, 0.45);
        const rightFrac = 1 - leftFrac;
        const hipBlend = THREE.MathUtils.lerp(0.75, 0.16, t);
        const legBlend = 1 - hipBlend;
        const kneeBlend = THREE.MathUtils.smoothstep(t, 0.42, 0.9);
        const thighW = legBlend * (1 - kneeBlend * 0.55);
        const shinW = legBlend * (kneeBlend * 0.55);
        return {
          indices: [B.HIPS, B.THIGH_L, B.THIGH_R, leftFrac >= 0.5 ? B.SHIN_L : B.SHIN_R],
          weights: [hipBlend, thighW * leftFrac, thighW * rightFrac, shinW],
        };
      },
    });
  }
  const skirtMesh = new THREE.SkinnedMesh(buildSkinnedLoftGeometry(skirtRings, skirtSegs, false), outfit.apronMat);
  skirtMesh.castShadow = castShadows;
  skirtMesh.receiveShadow = true;
  skirtMesh.bind(skeleton);
  root.add(skirtMesh);

  // --------------------------------------------------------------------------
  // 5. ANATOMICAL LEGS UNDER SKIRT + SCULPTED VICTORIAN LEATHER SHOES
  // --------------------------------------------------------------------------
  const buildSkinnedLeg = (side: -1 | 1): THREE.SkinnedMesh => {
    const segs = 16;
    const tIdx = side === -1 ? B.THIGH_L : B.THIGH_R;
    const sIdx = side === -1 ? B.SHIN_L : B.SHIN_R;
    const fIdx = side === -1 ? B.FOOT_L : B.FOOT_R;
    const lx = side * 0.10;
    const slices = [
      { y: 0.90, r: 0.068, skin: { indices: [B.HIPS, tIdx, 0, 0] as [number, number, number, number], weights: [0.4, 0.6, 0, 0] as [number, number, number, number] } },
      { y: 0.70, r: 0.056, skin: { indices: [tIdx, 0, 0, 0] as [number, number, number, number], weights: [1, 0, 0, 0] as [number, number, number, number] } },
      { y: 0.48, r: 0.044, skin: { indices: [tIdx, sIdx, 0, 0] as [number, number, number, number], weights: [0.55, 0.45, 0, 0] as [number, number, number, number] } },
      { y: 0.34, r: 0.047, skin: { indices: [sIdx, tIdx, 0, 0] as [number, number, number, number], weights: [0.85, 0.15, 0, 0] as [number, number, number, number] } },
      { y: 0.12, r: 0.032, skin: { indices: [sIdx, fIdx, 0, 0] as [number, number, number, number], weights: [0.85, 0.15, 0, 0] as [number, number, number, number] } },
      { y: 0.05, r: 0.031, skin: { indices: [fIdx, sIdx, 0, 0] as [number, number, number, number], weights: [0.85, 0.15, 0, 0] as [number, number, number, number] } },
    ];
    const lRings: LoftRing[] = slices.map((sl, idx) => ({
      v: idx / (slices.length - 1),
      points: makeEllipsePoints(lx, sl.y, 0, sl.r * 0.94, sl.r * 1.04, segs),
      skin: sl.skin,
    }));
    const lMesh = new THREE.SkinnedMesh(buildSkinnedLoftGeometry(lRings, segs, false), skinMat);
    lMesh.castShadow = castShadows;
    lMesh.bind(skeleton);
    return lMesh;
  };
  root.add(buildSkinnedLeg(-1), buildSkinnedLeg(1));

  footL.add(createSculptedShoeMesh(shoeMat, castShadows));
  footR.add(createSculptedShoeMesh(shoeMat, castShadows));

  // --------------------------------------------------------------------------
  // 6. SCULPTED HEAD, 3D EYEBALLS, TEETH, EARS & GREY HAIR BUN (attached to headBone)
  // --------------------------------------------------------------------------
  const headRigGroup = new THREE.Group();
  headBone.add(headRigGroup);

  const headMesh = new THREE.Mesh(createSculptedHeadGeometry(), faceMat);
  headMesh.castShadow = castShadows;
  headMesh.receiveShadow = true;
  headRigGroup.add(headMesh);

  // Recessed 3D Eyeballs tucked properly inside sculpted orbital sockets
  const eyeL = createEyeballMesh(false);
  eyeL.position.set(-0.032, 0.031, 0.082);
  const eyeR = createEyeballMesh(false);
  eyeR.position.set(0.032, 0.031, 0.082);
  headRigGroup.add(eyeL, eyeR);

  // Crooked weathered upper/lower teeth visible inside parted dark mouth
  const toothMat = new THREE.MeshStandardMaterial({ color: 0x9f9273, roughness: 0.55, metalness: 0.05 });
  const toothOffsets = [-0.015, -0.008, -0.001, 0.007, 0.014];
  toothOffsets.forEach((tx, idx) => {
    if (idx === 2) return; // Missing gap tooth for authentic horror grit
    const upperTooth = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.0075, 0.005), toothMat);
    upperTooth.position.set(tx, -0.043, 0.082 - Math.abs(tx) * 0.25);
    upperTooth.rotation.z = (idx - 2) * 0.06;
    headRigGroup.add(upperTooth);
  });

  // Sculpted Ears on both temples
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), skinMat);
    ear.scale.set(0.38, 1.35, 0.72);
    ear.position.set(side * 0.082, 0.016, -0.012);
    ear.rotation.y = side * 0.28;
    ear.rotation.z = side * -0.1;
    headRigGroup.add(ear);
  }

  // Sculpted silver-grey hair dome + coiled rear bun + stray locks
  headRigGroup.add(createSculptedHairGroup(hairMat, strandMat, castShadows));

  // --------------------------------------------------------------------------
  // 7. ARTICULATED HANDS, LANTERN (LEFT) & BLOOD-STAINED BAT (RIGHT)
  // --------------------------------------------------------------------------
  const lHand = createArticulatedHand(skinMat, nailMat, -1, 'lantern_hook', castShadows);
  handL.add(buildAgedWrist(-1), lHand.group);

  const { lanternPivot, lanternLight } = createOilLantern(ironMat, brassMat, castShadows);
  // Hooked cleanly inside curled left fingers
  lanternPivot.position.set(0, -0.088, 0.025);
  handL.add(lanternPivot);

  const rHand = createArticulatedHand(skinMat, nailMat, 1, 'bat_grip', castShadows);
  handR.add(buildAgedWrist(1), rHand.group);

  // Mount bat directly inside right palm & curled fingers (zero floating!)
  const batMountPivot = new THREE.Group();
  batMountPivot.position.set(-0.004, -0.088, 0.026);
  batMountPivot.rotation.x = Math.PI * 0.48;
  const batGroup = createBaseballBat(castShadows);
  // Hand grips comfortably around lower-mid grip tape (bat y = 0.135)
  batGroup.position.y = -0.135;

  const batBaseMarker = new THREE.Object3D();
  batBaseMarker.position.set(0, 0.1, 0);
  const batTipMarker = new THREE.Object3D();
  batTipMarker.position.set(0, 0.76, 0);
  batGroup.add(batBaseMarker, batTipMarker);

  batMountPivot.add(batGroup);
  handR.add(batMountPivot);

  // --------------------------------------------------------------------------
  // 8. PRE-ALLOCATED ANIMATION STATE & ZERO-GC UPDATE LOOP
  // --------------------------------------------------------------------------
  let walkPhase = 0;
  let doorReachTimer = 0;
  let knockoutDropY = 0;

  const triggerDoorReach = () => {
    doorReachTimer = 0.55;
  };

  const getBatWorldSegment = (outBase: THREE.Vector3, outTip: THREE.Vector3) => {
    root.updateMatrixWorld(true);
    batBaseMarker.getWorldPosition(outBase);
    batTipMarker.getWorldPosition(outTip);
  };

  const updateAnimation = (
    dt: number,
    speed: number,
    turnRate: number,
    state: CaretakerState,
    elapsed: number,
    isKnockedOut: boolean = false,
    attackPhase: CaretakerAttackPhase = 'idle',
    attackProgress: number = 0
  ) => {
    if (isKnockedOut) {
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -Math.PI / 2, 7, dt);
      knockoutDropY = THREE.MathUtils.damp(knockoutDropY, 0.18, 7, dt);
      root.position.y += knockoutDropY;

      hipsBone.position.set(0, 0.92, 0);
      hipsBone.rotation.set(0, 0, 0);
      spineBone.rotation.set(0, 0, 0);
      chestBone.rotation.set(0, 0, 0);
      neckBone.rotation.set(0, 0, 0);
      headBone.rotation.set(0, 0, 0.42);
      upperArmL.rotation.set(-0.25, 0, -0.55);
      forearmL.rotation.set(-0.2, 0, 0);
      upperArmR.rotation.set(-0.25, 0, 0.55);
      forearmR.rotation.set(-0.2, 0, 0);
      batMountPivot.rotation.set(Math.PI * 0.48, 0, 0);
      thighL.rotation.set(0.1, 0, -0.14);
      shinL.rotation.set(0.08, 0, 0);
      thighR.rotation.set(0.15, 0, 0.16);
      shinR.rotation.set(0.08, 0, 0);
      lanternLight.intensity = THREE.MathUtils.damp(lanternLight.intensity, 0.05, 5, dt);
      return;
    }

    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 7, dt);
    knockoutDropY = THREE.MathUtils.damp(knockoutDropY, 0, 7, dt);
    root.position.y += knockoutDropY;

    const isMoving = speed > 0.12;
    const isChasing = state === 'CHASE';
    if (isMoving) {
      // Stride cadence calibrated to real world velocity (~0.72m per half-step) to prevent foot skating
      walkPhase += dt * (speed / 0.44);
    }
    if (doorReachTimer > 0) {
      doorReachTimer = Math.max(0, doorReachTimer - dt);
    }

    const strideAmp = isMoving ? Math.min(0.62, speed * (isChasing ? 0.17 : 0.15)) : 0;
    const stride = Math.sin(walkPhase) * strideAmp;
    const kneeBendL = isMoving ? Math.max(0, -Math.cos(walkPhase)) * (isChasing ? 0.68 : 0.46) : 0.04;
    const kneeBendR = isMoving ? Math.max(0, Math.cos(walkPhase)) * (isChasing ? 0.68 : 0.46) : 0.04;

    thighL.rotation.x = THREE.MathUtils.damp(thighL.rotation.x, stride, 10, dt);
    thighR.rotation.x = THREE.MathUtils.damp(thighR.rotation.x, -stride, 10, dt);
    shinL.rotation.x = THREE.MathUtils.damp(shinL.rotation.x, kneeBendL, 10, dt);
    shinR.rotation.x = THREE.MathUtils.damp(shinR.rotation.x, kneeBendR, 10, dt);
    // Heel-to-toe ankle flexion
    footL.rotation.x = THREE.MathUtils.damp(footL.rotation.x, isMoving ? -stride * 0.32 : 0, 10, dt);
    footR.rotation.x = THREE.MathUtils.damp(footR.rotation.x, isMoving ? stride * 0.32 : 0, 10, dt);

    const idleBreath = Math.sin(elapsed * 2.1) * 0.008;
    const walkBob = isMoving ? Math.abs(Math.sin(walkPhase)) * (isChasing ? 0.042 : 0.022) : 0;
    hipsBone.position.y = 0.92 + walkBob + idleBreath;
    hipsBone.rotation.z = THREE.MathUtils.damp(
      hipsBone.rotation.z,
      isMoving ? Math.sin(walkPhase) * 0.032 : 0,
      8,
      dt
    );

    // Left lantern arm carriage with natural counterweight swing
    const reachAmt = doorReachTimer > 0 ? Math.sin((doorReachTimer / 0.55) * Math.PI) : 0;
    const targetLeftArmX = isMoving ? -0.34 + stride * 0.42 : -0.26 + Math.sin(elapsed * 1.7) * 0.03;
    const targetLeftForearmX = isChasing ? -0.62 : -0.44;
    upperArmL.rotation.x = THREE.MathUtils.damp(upperArmL.rotation.x, targetLeftArmX, 8, dt);
    upperArmL.rotation.z = THREE.MathUtils.damp(upperArmL.rotation.z, -0.06, 8, dt);
    forearmL.rotation.x = THREE.MathUtils.damp(forearmL.rotation.x, targetLeftForearmX, 8, dt);
    lanternPivot.rotation.x = THREE.MathUtils.damp(
      lanternPivot.rotation.x,
      -upperArmL.rotation.x - forearmL.rotation.x + Math.sin(walkPhase) * 0.1,
      8,
      dt
    );

    const p = THREE.MathUtils.clamp(attackProgress, 0, 1);

    if (attackPhase === 'windup') {
      const easeOut = 1 - Math.pow(1 - p, 2);
      upperArmR.rotation.x = THREE.MathUtils.damp(upperArmR.rotation.x, THREE.MathUtils.lerp(-0.45, -2.08, easeOut), 18, dt);
      upperArmR.rotation.z = THREE.MathUtils.damp(upperArmR.rotation.z, THREE.MathUtils.lerp(0.08, 0.44, easeOut), 18, dt);
      upperArmR.rotation.y = THREE.MathUtils.damp(upperArmR.rotation.y, THREE.MathUtils.lerp(0, -0.30, easeOut), 18, dt);
      forearmR.rotation.x = THREE.MathUtils.damp(forearmR.rotation.x, THREE.MathUtils.lerp(-0.35, -0.90, easeOut), 18, dt);
      batMountPivot.rotation.x = THREE.MathUtils.damp(batMountPivot.rotation.x, THREE.MathUtils.lerp(Math.PI * 0.48, 0.25, easeOut), 18, dt);
      batMountPivot.rotation.z = THREE.MathUtils.damp(batMountPivot.rotation.z, THREE.MathUtils.lerp(0, -0.26, easeOut), 18, dt);

      spineBone.rotation.x = THREE.MathUtils.damp(spineBone.rotation.x, 0.04, 10, dt);
      chestBone.rotation.y = THREE.MathUtils.damp(chestBone.rotation.y, THREE.MathUtils.lerp(0, 0.34, easeOut), 12, dt);
      chestBone.rotation.z = THREE.MathUtils.damp(chestBone.rotation.z, -0.05, 10, dt);

      headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, THREE.MathUtils.lerp(0, -0.28, easeOut), 12, dt);
      headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, 0.05, 10, dt);
    } else if (attackPhase === 'swing') {
      const whip = 1 - Math.pow(1 - p, 2.2);
      upperArmR.rotation.x = THREE.MathUtils.lerp(-2.08, -0.68, whip);
      upperArmR.rotation.z = THREE.MathUtils.lerp(0.44, -0.18, whip);
      upperArmR.rotation.y = THREE.MathUtils.lerp(-0.30, 0.32, whip);
      forearmR.rotation.x = THREE.MathUtils.lerp(-0.90, -0.18, whip);
      batMountPivot.rotation.x = THREE.MathUtils.lerp(0.25, 1.52, whip);
      batMountPivot.rotation.z = THREE.MathUtils.lerp(-0.26, 0.20, whip);

      spineBone.rotation.x = THREE.MathUtils.lerp(0.04, 0.28, whip);
      chestBone.rotation.y = THREE.MathUtils.lerp(0.34, -0.38, whip);
      chestBone.rotation.z = THREE.MathUtils.lerp(-0.05, 0.08, whip);

      headBone.rotation.y = THREE.MathUtils.lerp(-0.28, 0.32, whip);
      headBone.rotation.z = THREE.MathUtils.lerp(0.05, -0.04, whip);
    } else if (attackPhase === 'recovery') {
      upperArmR.rotation.x = THREE.MathUtils.damp(upperArmR.rotation.x, -0.52, 8, dt);
      upperArmR.rotation.z = THREE.MathUtils.damp(upperArmR.rotation.z, 0.08, 8, dt);
      upperArmR.rotation.y = THREE.MathUtils.damp(upperArmR.rotation.y, 0, 8, dt);
      forearmR.rotation.x = THREE.MathUtils.damp(forearmR.rotation.x, -0.36, 8, dt);
      batMountPivot.rotation.x = THREE.MathUtils.damp(batMountPivot.rotation.x, Math.PI * 0.46, 8, dt);
      batMountPivot.rotation.z = THREE.MathUtils.damp(batMountPivot.rotation.z, 0, 8, dt);

      spineBone.rotation.x = THREE.MathUtils.damp(spineBone.rotation.x, 0.14, 7, dt);
      chestBone.rotation.y = THREE.MathUtils.damp(chestBone.rotation.y, 0, 8, dt);
      chestBone.rotation.z = THREE.MathUtils.damp(chestBone.rotation.z, 0, 8, dt);

      headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, 0, 8, dt);
      headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, 0, 8, dt);
    } else {
      // Natural elderly hunched spine + breathing chest expansion
      const targetPitch = isChasing ? 0.20 : isMoving ? 0.11 : 0.07 + idleBreath * 1.4;
      const targetRoll = THREE.MathUtils.clamp(-turnRate * 0.075, -0.13, 0.13);
      spineBone.rotation.x = THREE.MathUtils.damp(spineBone.rotation.x, targetPitch * 0.6, 7, dt);
      chestBone.rotation.x = THREE.MathUtils.damp(chestBone.rotation.x, targetPitch * 0.45, 7, dt);
      chestBone.rotation.z = THREE.MathUtils.damp(chestBone.rotation.z, targetRoll, 7, dt);
      chestBone.rotation.y = THREE.MathUtils.damp(
        chestBone.rotation.y,
        isMoving ? Math.sin(walkPhase) * 0.065 : 0,
        8,
        dt
      );

      const targetRightArmX =
        reachAmt > 0.05
          ? -0.95 * reachAmt
          : isChasing
          ? -0.90 + Math.sin(walkPhase) * 0.22
          : -stride * 0.34 - 0.18;
      const targetRightForearmX =
        reachAmt > 0.05 ? -0.25 : isChasing ? -0.46 : -0.34;

      upperArmR.rotation.x = THREE.MathUtils.damp(upperArmR.rotation.x, targetRightArmX, 9, dt);
      upperArmR.rotation.z = THREE.MathUtils.damp(upperArmR.rotation.z, 0.07, 9, dt);
      upperArmR.rotation.y = THREE.MathUtils.damp(upperArmR.rotation.y, 0, 9, dt);
      forearmR.rotation.x = THREE.MathUtils.damp(forearmR.rotation.x, targetRightForearmX, 9, dt);
      batMountPivot.rotation.x = THREE.MathUtils.damp(
        batMountPivot.rotation.x,
        isChasing ? Math.PI * 0.44 : Math.PI * 0.48,
        9,
        dt
      );
      batMountPivot.rotation.z = THREE.MathUtils.damp(batMountPivot.rotation.z, 0, 9, dt);

      if (state === 'SEARCH') {
        neckBone.rotation.y = THREE.MathUtils.damp(neckBone.rotation.y, Math.sin(elapsed * 2.1) * 0.28, 6, dt);
        headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, Math.sin(elapsed * 2.1) * 0.34, 6, dt);
        headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, Math.cos(elapsed * 1.4) * 0.12, 6, dt);
      } else if (isChasing) {
        neckBone.rotation.y = THREE.MathUtils.damp(neckBone.rotation.y, 0, 8, dt);
        headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, 0, 8, dt);
        headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, Math.sin(elapsed * 4.5) * 0.07, 8, dt);
      } else {
        neckBone.rotation.y = THREE.MathUtils.damp(neckBone.rotation.y, Math.sin(elapsed * 0.7) * 0.06, 4, dt);
        headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, Math.sin(elapsed * 0.7) * 0.09, 4, dt);
        headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, 0.05, 4, dt);
      }
    }

    lanternLight.intensity = 1.6 + Math.sin(elapsed * 11) * 0.2 + Math.cos(elapsed * 23) * 0.12;
  };

  return {
    root,
    bodyGroup: hipsBone,
    headGroup: headBone,
    leftArm: upperArmL,
    leftForearm: forearmL,
    rightArm: upperArmR,
    rightForearm: forearmR,
    leftLeg: thighL,
    leftShin: shinL,
    rightLeg: thighR,
    rightShin: shinR,
    batMountPivot,
    batGroup,
    lanternPivot,
    lanternLight,
    skeleton,
    triggerDoorReach,
    getBatWorldSegment,
    updateAnimation,
  };
}
