import * as THREE from 'three';

export type SurfaceKind = 'bark' | 'foliage' | 'stone' | 'timber' | 'metal' | 'soil' | 'scales' | 'fur' | 'leather';

// Periodic noise makes the texture wrap seamlessly on UV seams. No network assets.
function noise(x: number, y: number, cellsX: number, cellsY: number, salt: number): number {
  const hash = (i: number, j: number) => {
    i = ((i % cellsX) + cellsX) % cellsX;
    j = ((j % cellsY) + cellsY) % cellsY;
    let n = Math.imul(i + salt, 374761393) ^ Math.imul(j + salt, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const a = x * cellsX, b = y * cellsY;
  const i = Math.floor(a), j = Math.floor(b);
  const fx = a - i, fy = b - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u),
    THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

export function sampleSurface(kind: SurfaceKind, u: number, v: number): number {
  const fine = noise(u, v, 40, 40, 17);
  const broad = noise(u, v, 7, 7, 51);
  const medium = noise(u, v, 15, 15, 97);
  let h: number;
  switch (kind) {
    case 'bark': h = 0.50 * noise(u, v, 30, 3, 73) + 0.30 * medium + 0.20 * fine; break;
    case 'timber': h = 0.58 * noise(u, v, 32, 2, 61) + 0.26 * noise(u, v, 16, 4, 92) + 0.16 * fine; break;
    case 'foliage': h = 0.36 * broad + 0.42 * medium + 0.22 * fine; break;
    case 'stone': h = 0.44 * broad + 0.34 * medium + 0.22 * fine; break;
    case 'scales': {
      const row = Math.floor(v * 18), x = ((u * 24 + (row % 2) * .5) % 1 + 1) % 1, y = ((v * 18) % 1 + 1) % 1;
      const ridge = Math.max(0, Math.min(x, 1-x, y, 1-y) * 6);
      h = .45 * ridge + .32 * medium + .23 * fine; break;
    }
    case 'fur': h = .58 * noise(u, v, 48, 6, 97) + .22 * medium + .20 * fine; break;
    case 'leather': h = .28 * broad + .33 * medium + .39 * fine; break;
    case 'metal': h = 0.3 * broad + 0.48 * noise(u, v, 50, 8, 18) + 0.22 * fine; break;
    default: h = 0.24 * broad + 0.36 * medium + 0.40 * fine;
  }
  return THREE.MathUtils.clamp(h, 0, 1);
}

export function createSurfaceTextures(kind: SurfaceKind): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 128;
  const makeCanvas = () => Object.assign(document.createElement('canvas'), { width: size, height: size });
  const colorCanvas = makeCanvas(), bumpCanvas = makeCanvas();
  const c = colorCanvas.getContext('2d')!, b = bumpCanvas.getContext('2d')!;
  const image = c.createImageData(size, size), height = b.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const t = sampleSurface(kind, x / size, y / size);
    const i = (y * size + x) * 4;
    // Neutral albedo is multiplied by the original asset's palette; bump remains linear.
    const luminance = Math.round(190 + t * 65);
    image.data[i] = image.data[i + 1] = image.data[i + 2] = luminance;
    image.data[i + 3] = 255;
    const h = Math.round(t * 255);
    height.data[i] = height.data[i + 1] = height.data[i + 2] = h;
    height.data[i + 3] = 255;
  }
  c.putImageData(image, 0, 0); b.putImageData(height, 0, 0);
  const color = new THREE.CanvasTexture(colorCanvas), bump = new THREE.CanvasTexture(bumpCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  for (const t of [color, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2;
  }
  return { color, bump };
}
