import * as THREE from 'three';

export interface ProceduralTextureSet {
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  dragonScaleMap: THREE.CanvasTexture;
  dragonScaleBump: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  swoopRingMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Seamless forest floor mossy meadow texture (toroidal wrap prevents any tile seams)
  const [gCanvas, gCtx] = createCanvas(512);
  const [gbCanvas, gbCtx] = createCanvas(512);

  gCtx.fillStyle = '#2f572d';
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 512, 512);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const drawWrapped = (
    drawFn: (ox: number, oy: number) => void,
  ) => {
    for (let ox = -512; ox <= 512; ox += 512) {
      for (let oy = -512; oy <= 512; oy += 512) {
        drawFn(ox, oy);
      }
    }
  };

  for (let i = 0; i < 150; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 22 + rand() * 48;
    const palette = ['#396934', '#264926', '#457537', '#3f5c2d', '#4d522f'];
    const color = palette[Math.floor(rand() * palette.length)];
    const bVal = Math.floor(108 + rand() * 44);

    drawWrapped((ox, oy) => {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + r < 0 || cx - r > 512 || cy + r < 0 || cy - r > 512) return;
      const grad = gCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(47, 87, 45, 0)');
      gCtx.fillStyle = grad;
      gCtx.beginPath();
      gCtx.arc(cx, cy, r, 0, Math.PI * 2);
      gCtx.fill();

      gbCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.3)`;
      gbCtx.beginPath();
      gbCtx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
      gbCtx.fill();
    });
  }

  // Tiny grass blades & fallen golden pine needles (wrapped seamlessly)
  for (let i = 0; i < 900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 4 + rand() * 7;
    const ang = rand() * Math.PI * 2;
    const isNeedle = rand() < 0.2;
    const strokeColor = isNeedle
      ? 'rgba(176, 134, 62, 0.45)'
      : rand() < 0.5
        ? 'rgba(92, 146, 66, 0.4)'
        : 'rgba(22, 48, 22, 0.42)';
    const lw = isNeedle ? 1.3 : 1.1;

    drawWrapped((ox, oy) => {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + len < 0 || cx - len > 512 || cy + len < 0 || cy - len > 512) return;
      gCtx.strokeStyle = strokeColor;
      gCtx.lineWidth = lw;
      gCtx.beginPath();
      gCtx.moveTo(cx, cy);
      gCtx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      gCtx.stroke();

      gbCtx.strokeStyle = 'rgba(205,205,205,0.32)';
      gbCtx.lineWidth = 1.1;
      gbCtx.beginPath();
      gbCtx.moveTo(cx, cy);
      gbCtx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      gbCtx.stroke();
    });
  }

  const groundMap = new THREE.CanvasTexture(gCanvas);
  groundMap.colorSpace = THREE.SRGBColorSpace;
  groundMap.wrapS = groundMap.wrapT = THREE.RepeatWrapping;
  groundMap.repeat.set(30, 30);
  groundMap.anisotropy = aniso;

  const groundBump = new THREE.CanvasTexture(gbCanvas);
  groundBump.wrapS = groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(30, 30);
  groundBump.anisotropy = aniso;

  // 2. Pine tree bark texture
  const [bCanvas, bCtx] = createCanvas(256);
  bCtx.fillStyle = '#533422';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = rand() * 256;
    const w = 3 + rand() * 9;
    bCtx.fillStyle = rand() < 0.5 ? '#3d2416' : '#69432c';
    bCtx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 120; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    bCtx.fillStyle = 'rgba(30, 17, 10, 0.38)';
    bCtx.fillRect(x, y, 2 + rand() * 5, 10 + rand() * 24);
  }
  const barkMap = new THREE.CanvasTexture(bCanvas);
  barkMap.colorSpace = THREE.SRGBColorSpace;
  barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping;
  barkMap.anisotropy = aniso;

  // 3. Rich storybook crimson dragon scale texture + bump
  const [dsCanvas, dsCtx] = createCanvas(256);
  const [dsbCanvas, dsbCtx] = createCanvas(256);
  dsCtx.fillStyle = '#9e1f1a';
  dsCtx.fillRect(0, 0, 256, 256);
  dsbCtx.fillStyle = '#606060';
  dsbCtx.fillRect(0, 0, 256, 256);

  const step = 32;
  for (let row = -1; row <= 9; row++) {
    for (let col = -1; col <= 9; col++) {
      const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
      const cy = row * (step * 0.72);
      const r = step * 0.55;

      const grad = dsCtx.createRadialGradient(cx, cy - 4, 2, cx, cy, r);
      grad.addColorStop(0, '#cf3226');
      grad.addColorStop(0.72, '#961c17');
      grad.addColorStop(1, '#5e0f0d');
      dsCtx.fillStyle = grad;
      dsCtx.beginPath();
      dsCtx.arc(cx, cy, r, 0, Math.PI * 2);
      dsCtx.fill();

      const bGrad = dsbCtx.createRadialGradient(cx, cy - 3, 2, cx, cy, r);
      bGrad.addColorStop(0, '#e8e8e8');
      bGrad.addColorStop(0.8, '#888888');
      bGrad.addColorStop(1, '#303030');
      dsbCtx.fillStyle = bGrad;
      dsbCtx.beginPath();
      dsbCtx.arc(cx, cy, r, 0, Math.PI * 2);
      dsbCtx.fill();
    }
  }
  const dragonScaleMap = new THREE.CanvasTexture(dsCanvas);
  dragonScaleMap.colorSpace = THREE.SRGBColorSpace;
  dragonScaleMap.wrapS = dragonScaleMap.wrapT = THREE.RepeatWrapping;
  dragonScaleMap.repeat.set(3, 3);
  dragonScaleMap.anisotropy = aniso;

  const dragonScaleBump = new THREE.CanvasTexture(dsbCanvas);
  dragonScaleBump.wrapS = dragonScaleBump.wrapT = THREE.RepeatWrapping;
  dragonScaleBump.repeat.set(3, 3);
  dragonScaleBump.anisotropy = aniso;

  // 4. Radial soft contact shadow disc
  const [csCanvas, csCtx] = createCanvas(128);
  const csGrad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(12, 18, 12, 0.72)');
  csGrad.addColorStop(0.55, 'rgba(12, 18, 12, 0.34)');
  csGrad.addColorStop(1, 'rgba(12, 18, 12, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(csCanvas);

  // 5. Dragon swoop landing telegraph ring
  const [srCanvas, srCtx] = createCanvas(256);
  srCtx.clearRect(0, 0, 256, 256);
  const srGrad = srCtx.createRadialGradient(128, 128, 10, 128, 128, 120);
  srGrad.addColorStop(0, 'rgba(255, 118, 42, 0.25)');
  srGrad.addColorStop(0.75, 'rgba(255, 76, 36, 0.42)');
  srGrad.addColorStop(0.88, 'rgba(255, 224, 118, 0.92)');
  srGrad.addColorStop(0.97, 'rgba(255, 72, 32, 0.95)');
  srGrad.addColorStop(1, 'rgba(255, 72, 32, 0)');
  srCtx.fillStyle = srGrad;
  srCtx.beginPath();
  srCtx.arc(128, 128, 122, 0, Math.PI * 2);
  srCtx.fill();

  // Inner dashed target ring
  srCtx.strokeStyle = 'rgba(255, 240, 175, 0.9)';
  srCtx.lineWidth = 5;
  srCtx.setLineDash([14, 10]);
  srCtx.beginPath();
  srCtx.arc(128, 128, 72, 0, Math.PI * 2);
  srCtx.stroke();

  const swoopRingMap = new THREE.CanvasTexture(srCanvas);
  swoopRingMap.colorSpace = THREE.SRGBColorSpace;

  return {
    groundMap,
    groundBump,
    barkMap,
    dragonScaleMap,
    dragonScaleBump,
    contactShadowMap,
    swoopRingMap,
    dispose: () => {
      groundMap.dispose();
      groundBump.dispose();
      barkMap.dispose();
      dragonScaleMap.dispose();
      dragonScaleBump.dispose();
      contactShadowMap.dispose();
      swoopRingMap.dispose();
    },
  };
}
