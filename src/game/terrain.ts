import { BIOME_INFO, HOME_X, HOME_Y, TILE_PX, TileId, TileType, WORLD_SIZE } from './types';

export function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise(x * freq, y * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

/**
 * Generates the entire 2048x2048 logical terrain grid (4MB Uint8Array)
 * and renders the 2048x2048 overview RGBA canvas used for the far plane & minimap.
 */
export function generateWorld2048(
  seed: number,
  terrainData: Uint8Array,
  worldCanvas: HTMLCanvasElement,
  roadTiles: Set<string>,
): void {
  const worldCtx = worldCanvas.getContext('2d');
  if (!worldCtx) return;

  const img = worldCtx.createImageData(WORLD_SIZE, WORLD_SIZE);
  const buf32 = new Uint32Array(img.data.buffer);
  const palette32 = new Uint32Array(BIOME_INFO.length);
  for (let i = 0; i < BIOME_INFO.length; i++) {
    const c = BIOME_INFO[i].color;
    palette32[i] = (255 << 24) | ((c & 255) << 16) | (((c >> 8) & 255) << 8) | ((c >> 16) & 255);
  }

  // Coarse 4x4 grid with bilinear interpolation for fast deterministic startup
  const G = 512;
  const elevGrid = new Float32Array((G + 1) * (G + 1));
  const moistGrid = new Float32Array((G + 1) * (G + 1));
  const tempGrid = new Float32Array((G + 1) * (G + 1));

  for (let gy = 0; gy <= G; gy++) {
    for (let gx = 0; gx <= G; gx++) {
      const wx = gx * 4;
      const wy = gy * 4;
      let e = fbm(wx * 0.0028, wy * 0.0028, seed, 4);
      const m = fbm(wx * 0.0038 + 41.7, wy * 0.0038 + 19.3, seed + 313, 3);
      const lat = Math.abs(wy / WORLD_SIZE - 0.5) * 2;
      const t = (1 - lat * 1.15) * 0.72 + fbm(wx * 0.0025 + 9.2, wy * 0.0025 + 77.1, seed + 887, 3) * 0.42;

      // Guarantee a lush fertile valley around the starter Alliance Citadel (1024, 1024)
      const dx = (wx - HOME_X) / 145;
      const dy = (wy - HOME_Y) / 145;
      const dSq = dx * dx + dy * dy;
      if (dSq < 1.0) e = Math.max(e, 0.56 - dSq * 0.14);

      // Soft ocean border around the outer rim of the 2048x2048 world
      const edge = Math.min(wx, wy, WORLD_SIZE - wx, WORLD_SIZE - wy) / 90;
      if (edge < 1.0) e *= Math.max(0, edge);

      const idx = gy * (G + 1) + gx;
      elevGrid[idx] = e;
      moistGrid[idx] = m;
      tempGrid[idx] = t;
    }
  }

  for (let y = 0; y < WORLD_SIZE; y++) {
    const gy = y >> 2;
    const fy = (y & 3) * 0.25;
    const rA = gy * (G + 1);
    const rB = (gy + 1) * (G + 1);
    const tRow = y * WORLD_SIZE;

    for (let x = 0; x < WORLD_SIZE; x++) {
      const gx = x >> 2;
      const fx = (x & 3) * 0.25;
      const i00 = rA + gx;
      const i10 = i00 + 1;
      const i01 = rB + gx;
      const i11 = i01 + 1;

      const e0 = elevGrid[i00] + (elevGrid[i10] - elevGrid[i00]) * fx;
      const e1 = elevGrid[i01] + (elevGrid[i11] - elevGrid[i01]) * fx;
      const e = e0 + (e1 - e0) * fy + (hash2(x, y, 51) - 0.5) * 0.024;
      const m0 = moistGrid[i00] + (moistGrid[i10] - moistGrid[i00]) * fx;
      const m1 = moistGrid[i01] + (moistGrid[i11] - moistGrid[i01]) * fx;
      const m = m0 + (m1 - m0) * fy;
      const t0 = tempGrid[i00] + (tempGrid[i10] - tempGrid[i00]) * fx;
      const t1 = tempGrid[i01] + (tempGrid[i11] - tempGrid[i01]) * fx;
      const temp = t0 + (t1 - t0) * fy;

      let tile: TileId;
      const distHome = Math.hypot(x - HOME_X, y - HOME_Y);
      if (distHome < 32) {
        tile = distHome < 12 ? TileType.GRASS : m > 0.68 ? TileType.FOREST : TileType.GRASS;
      } else if (e < 0.29) {
        tile = TileType.DEEP_WATER;
      } else if (e < 0.36) {
        tile = TileType.WATER;
      } else if (e < 0.405) {
        tile = temp < 0.28 ? TileType.SNOW : TileType.SAND;
      } else if (e > 0.77) {
        tile = temp > 0.66 && m < 0.45 ? TileType.LAVA : TileType.ROCK;
      } else if (temp < 0.27) {
        tile = TileType.SNOW;
      } else if (temp > 0.68 && m < 0.42) {
        tile = e > 0.68 ? TileType.LAVA : TileType.DESERT;
      } else if (m > 0.56) {
        tile = TileType.FOREST;
      } else {
        tile = TileType.GRASS;
      }

      terrainData[tRow + x] = tile;
      let col = palette32[tile];
      if (((x + y) & 1) === 0 && tile !== TileType.DEEP_WATER) {
        const r = Math.min(255, (col & 255) + 5);
        const g = Math.min(255, ((col >> 8) & 255) + 5);
        const b = Math.min(255, ((col >> 16) & 255) + 5);
        col = (255 << 24) | (b << 16) | (g << 8) | r;
      }
      buf32[tRow + x] = col;
    }
  }

  // Starter cobblestone crossroads around the Alliance Citadel
  for (let d = -16; d <= 16; d++) {
    if (Math.abs(d) >= 2) {
      terrainData[HOME_Y * WORLD_SIZE + (HOME_X + d)] = TileType.ROAD;
      terrainData[(HOME_Y + d) * WORLD_SIZE + HOME_X] = TileType.ROAD;
      buf32[HOME_Y * WORLD_SIZE + (HOME_X + d)] = palette32[TileType.ROAD];
      buf32[(HOME_Y + d) * WORLD_SIZE + HOME_X] = palette32[TileType.ROAD];
    }
  }

  // Re-apply saved player-painted roads
  for (const key of roadTiles) {
    const [rxStr, ryStr] = key.split(',');
    const rx = Number(rxStr);
    const ry = Number(ryStr);
    if (rx >= 0 && ry >= 0 && rx < WORLD_SIZE && ry < WORLD_SIZE) {
      terrainData[ry * WORLD_SIZE + rx] = TileType.ROAD;
      buf32[ry * WORLD_SIZE + rx] = palette32[TileType.ROAD];
    }
  }

  worldCtx.putImageData(img, 0, 0);
}

/** Procedural 16x16 2D pixel tile sprites (4 variants per biome) */
export function buildTileSprites(seed: number): HTMLCanvasElement[][] {
  const result: HTMLCanvasElement[][] = [];
  for (let i = 0; i < BIOME_INFO.length; i++) {
    const variants: HTMLCanvasElement[] = [];
    for (let v = 0; v < 4; v++) {
      const c = document.createElement('canvas');
      c.width = TILE_PX;
      c.height = TILE_PX;
      const ctx = c.getContext('2d')!;
      const hex = BIOME_INFO[i].color;
      ctx.fillStyle = `rgb(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255})`;
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);

      for (let p = 0; p < 16; p++) {
        const px = Math.floor(hash2(p, v * 17 + i, seed + 901) * TILE_PX);
        const py = Math.floor(hash2(p * 3, v * 29 + i, seed + 902) * TILE_PX);
        if (i === TileType.GRASS || i === TileType.FOREST) {
          ctx.fillStyle = p % 2 === 0 ? 'rgba(255,255,190,0.14)' : 'rgba(18,52,16,0.18)';
          ctx.fillRect(px, py, 2, 3);
          if (v === 2 && p === 0) {
            ctx.fillStyle = 'rgba(255,235,120,0.75)';
            ctx.fillRect(6, 7, 2, 2);
          }
        } else if (i === TileType.WATER || i === TileType.DEEP_WATER) {
          if (p % 4 === 0) {
            ctx.fillStyle = 'rgba(180,235,255,0.22)';
            ctx.fillRect(px, py, 5, 1);
          }
        } else if (i === TileType.SAND || i === TileType.DESERT) {
          ctx.fillStyle = p % 2 === 0 ? 'rgba(255,245,210,0.22)' : 'rgba(140,100,45,0.18)';
          ctx.fillRect(px, py, 2, 1);
        } else if (i === TileType.SNOW) {
          ctx.fillStyle = p % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(155,185,210,0.22)';
          ctx.fillRect(px, py, 2, 2);
        } else if (i === TileType.ROCK) {
          ctx.fillStyle = p % 2 === 0 ? 'rgba(210,218,225,0.18)' : 'rgba(38,42,48,0.26)';
          ctx.fillRect(px, py, 3, 2);
        } else if (i === TileType.LAVA) {
          ctx.fillStyle = p % 3 === 0 ? 'rgba(255,125,20,0.7)' : 'rgba(25,12,12,0.5)';
          ctx.fillRect(px, py, 3, 2);
          if (p === 1) {
            ctx.fillStyle = 'rgba(255,220,90,0.7)';
            ctx.fillRect(px, py, 2, 1);
          }
        } else if (i === TileType.ROAD) {
          ctx.fillStyle = '#756c60';
          ctx.fillRect(0, 0, TILE_PX, TILE_PX);
          ctx.fillStyle = '#a89f92';
          ctx.fillRect(1, 1, 6, 6);
          ctx.fillRect(8, 1, 7, 6);
          ctx.fillRect(1, 8, 8, 7);
          ctx.fillRect(10, 8, 5, 7);
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(2, 2, 4, 1);
          ctx.fillRect(9, 2, 4, 1);
        }
      }
      if (i !== TileType.DEEP_WATER && i !== TileType.WATER) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(0, 0, TILE_PX, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(0, TILE_PX - 1, TILE_PX, 1);
      }
      variants.push(c);
    }
    result.push(variants);
  }
  return result;
}
