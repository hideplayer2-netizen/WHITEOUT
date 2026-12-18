import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodColor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  snowColor: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  iceBump: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  alleyColor: THREE.CanvasTexture;
  parkingColor: THREE.CanvasTexture;
  grassColor: THREE.CanvasTexture;
  plazaColor: THREE.CanvasTexture;
  plasterColor: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Warm Oak Wood Floor (Color + Bump)
  const woodC = document.createElement('canvas');
  woodC.width = 256;
  woodC.height = 256;
  const wCtx = woodC.getContext('2d')!;
  wCtx.fillStyle = '#9b6b43';
  wCtx.fillRect(0, 0, 256, 256);

  const woodB = document.createElement('canvas');
  woodB.width = 256;
  woodB.height = 256;
  const wbCtx = woodB.getContext('2d')!;
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const tone = 138 + ((row * 17) % 24) - 12;
    wCtx.fillStyle = `rgb(${tone + 18}, ${tone - 20}, ${tone - 56})`;
    wCtx.fillRect(0, y, 256, plankH - 1);

    for (let g = 0; g < 18; g++) {
      const gy = y + ((g * 7 + row * 3) % (plankH - 3)) + 1;
      wCtx.fillStyle = g % 2 === 0 ? 'rgba(65,38,18,0.14)' : 'rgba(225,180,130,0.09)';
      wCtx.fillRect(0, gy, 256, 1.5);
      wbCtx.fillStyle = g % 2 === 0 ? '#747474' : '#8c8c8c';
      wbCtx.fillRect(0, gy, 256, 1.5);
    }

    wCtx.fillStyle = 'rgba(42, 24, 12, 0.55)';
    wCtx.fillRect(0, y + plankH - 1, 256, 1);
    wbCtx.fillStyle = '#303030';
    wbCtx.fillRect(0, y + plankH - 1, 256, 2);

    const jointX = ((row * 97 + 45) % 220) + 18;
    wCtx.fillRect(jointX, y, 1.5, plankH);
    wbCtx.fillRect(jointX, y, 2, plankH);
  }

  // 2. Crisp Snow Surface (Color + Bump)
  const snowC = document.createElement('canvas');
  snowC.width = 256;
  snowC.height = 256;
  const sCtx = snowC.getContext('2d')!;
  sCtx.fillStyle = '#edf5fb';
  sCtx.fillRect(0, 0, 256, 256);

  const snowB = document.createElement('canvas');
  snowB.width = 256;
  snowB.height = 256;
  const sbCtx = snowB.getContext('2d')!;
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 1 + (i % 5);
    const cool = i % 3 === 0;
    sCtx.fillStyle = cool ? 'rgba(186, 212, 236, 0.25)' : 'rgba(255, 255, 255, 0.65)';
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();

    sbCtx.fillStyle = cool ? '#686868' : '#a8a8a8';
    sbCtx.beginPath();
    sbCtx.arc(x, y, r * 1.2, 0, Math.PI * 2);
    sbCtx.fill();
  }

  // 2b. Crystalline Fractured Ice Bump (for ice, frozen snow & permafrost)
  const iceB = document.createElement('canvas');
  iceB.width = 256;
  iceB.height = 256;
  const ibCtx = iceB.getContext('2d')!;
  ibCtx.fillStyle = '#888888';
  ibCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const x1 = (i * 61) % 256;
    const y1 = (i * 89) % 256;
    const angle = ((i * 47) % 360) * (Math.PI / 180);
    const len = 28 + (i % 55);
    ibCtx.strokeStyle = i % 2 === 0 ? '#dadada' : '#3a3a3a';
    ibCtx.lineWidth = i % 3 === 0 ? 2.2 : 1.1;
    ibCtx.beginPath();
    ibCtx.moveTo(x1, y1);
    ibCtx.lineTo(x1 + Math.cos(angle) * len, y1 + Math.sin(angle) * len);
    ibCtx.stroke();
  }

  // 3. Asphalt Road with Subtle Aggregate (Color + Bump)
  const aspC = document.createElement('canvas');
  aspC.width = 256;
  aspC.height = 256;
  const aCtx = aspC.getContext('2d')!;
  aCtx.fillStyle = '#334155';
  aCtx.fillRect(0, 0, 256, 256);

  const aspB = document.createElement('canvas');
  aspB.width = 256;
  aspB.height = 256;
  const abCtx = aspB.getContext('2d')!;
  abCtx.fillStyle = '#808080';
  abCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = (i * 53) % 256;
    const y = (i * 109) % 256;
    const v = 42 + (i % 34);
    aCtx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
    aCtx.fillRect(x, y, 2, 2);
    const bv = 95 + (i % 65);
    abCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
    abCtx.fillRect(x, y, 2, 2);
  }
  aCtx.fillStyle = 'rgba(241, 200, 92, 0.72)';
  aCtx.fillRect(124, 16, 8, 86);
  aCtx.fillRect(124, 144, 8, 86);

  // 3b. Narrow Residential Alley / Cobble Driveway (warm grey pavers, no highway stripes)
  const alleyC = document.createElement('canvas');
  alleyC.width = 256;
  alleyC.height = 256;
  const alCtx = alleyC.getContext('2d')!;
  alCtx.fillStyle = '#6b7280';
  alCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const ox = (row % 2) * 32;
      const px = (col * 64 + ox) % 256;
      const py = row * 32;
      const tone = 112 + ((row * 13 + col * 19) % 26);
      alCtx.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 8})`;
      alCtx.fillRect(px + 2, py + 2, 60, 28);
    }
  }

  // 3c. Commercial Parking Lot (clean asphalt bays with white stall lines)
  const parkC = document.createElement('canvas');
  parkC.width = 256;
  parkC.height = 256;
  const pkCtx = parkC.getContext('2d')!;
  pkCtx.fillStyle = '#3b4758';
  pkCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = (i * 71) % 256;
    const y = (i * 113) % 256;
    pkCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.12)';
    pkCtx.fillRect(x, y, 2, 2);
  }
  pkCtx.fillStyle = 'rgba(241, 245, 249, 0.78)';
  pkCtx.fillRect(8, 18, 240, 6);
  pkCtx.fillRect(8, 232, 240, 6);
  for (let s = 0; s <= 4; s++) {
    pkCtx.fillRect(8 + s * 60, 18, 5, 84);
    pkCtx.fillRect(8 + s * 60, 154, 5, 84);
  }

  // 4. Revealed Winter-Spring Grass
  const grassC = document.createElement('canvas');
  grassC.width = 256;
  grassC.height = 256;
  const gCtx = grassC.getContext('2d')!;
  gCtx.fillStyle = '#4d7c49';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const x = (i * 67) % 256;
    const y = (i * 91) % 256;
    gCtx.fillStyle = i % 2 === 0 ? 'rgba(104, 152, 82, 0.45)' : 'rgba(54, 92, 51, 0.45)';
    gCtx.fillRect(x, y, 3, 6);
  }

  // 5. Stone Plaza Tiles
  const plazaC = document.createElement('canvas');
  plazaC.width = 256;
  plazaC.height = 256;
  const pCtx = plazaC.getContext('2d')!;
  pCtx.fillStyle = '#94a3b8';
  pCtx.fillRect(0, 0, 256, 256);
  const tile = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = 148 + ((gx * 11 + gy * 19) % 22);
      pCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
      pCtx.fillRect(gx * tile + 2, gy * tile + 2, tile - 4, tile - 4);
    }
  }

  // 6. Warm Interior Wall Plaster
  const plasterC = document.createElement('canvas');
  plasterC.width = 256;
  plasterC.height = 256;
  const plCtx = plasterC.getContext('2d')!;
  plCtx.fillStyle = '#efe6d8';
  plCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = (i * 83) % 256;
    const y = (i * 127) % 256;
    plCtx.fillStyle = i % 2 === 0 ? 'rgba(210, 195, 175, 0.25)' : 'rgba(255, 252, 245, 0.25)';
    plCtx.fillRect(x, y, 4, 4);
  }

  const woodColor = configureTexture(woodC, true, 4, 4, aniso);
  const woodBump = configureTexture(woodB, false, 4, 4, aniso);
  const snowColor = configureTexture(snowC, true, 24, 24, aniso);
  const snowBump = configureTexture(snowB, false, 24, 24, aniso);
  const iceBump = configureTexture(iceB, false, 3, 3, aniso);
  const asphaltColor = configureTexture(aspC, true, 1, 6, aniso);
  const asphaltBump = configureTexture(aspB, false, 1, 6, aniso);
  const alleyColor = configureTexture(alleyC, true, 2, 3, aniso);
  const parkingColor = configureTexture(parkC, true, 2, 2, aniso);
  const grassColor = configureTexture(grassC, true, 6, 6, aniso);
  const plazaColor = configureTexture(plazaC, true, 6, 6, aniso);
  const plasterColor = configureTexture(plasterC, true, 2, 2, aniso);

  const all = [
    woodColor,
    woodBump,
    snowColor,
    snowBump,
    iceBump,
    asphaltColor,
    asphaltBump,
    alleyColor,
    parkingColor,
    grassColor,
    plazaColor,
    plasterColor,
  ];

  return {
    woodColor,
    woodBump,
    snowColor,
    snowBump,
    iceBump,
    asphaltColor,
    asphaltBump,
    alleyColor,
    parkingColor,
    grassColor,
    plazaColor,
    plasterColor,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
