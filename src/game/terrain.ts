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

/** Smooth world-scale patches across tiles, independent of biome/spawn logic. */
export function grassTint(x:number,y:number,seed:number):number {
  return (valueNoise(x*.14,y*.14,seed+937)-.5)*.26
    +(valueNoise(x*.045,y*.045,seed+111)-.5)*.30;
}
/** Seeded, natural terrain swatches: soft pigment, grass blades, sediment and worn stone.
 * Keeps the same tile footprint, logical biome and local atlas below 2048 pixels per side.
 */
export function buildTileSprites(seed: number): HTMLCanvasElement[][] {
  const result: HTMLCanvasElement[][] = [];
  const size = TILE_PX;
  for (let i = 0; i < BIOME_INFO.length; i++) {
    const variants: HTMLCanvasElement[] = [];
    for (let v = 0; v < 4; v++) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const hex = i === TileType.GRASS ? 0x657a48 : i === TileType.FOREST ? 0x405b37 : BIOME_INFO[i].color;
      const base = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
      const salt = seed + i * 171 + v * 7919;
      const water = i === TileType.WATER || i === TileType.DEEP_WATER;
      const grass = i === TileType.GRASS || i === TileType.FOREST;
      const pixels = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const mottling = valueNoise(x * 0.075, y * 0.075, salt + 7) - 0.5;
        const grain = hash2(x, y, salt + 31) - 0.5;
        const ripples = water ? Math.sin(y * 1.6 + Math.sin(x * 0.39 + v) * 1.8) * 3 : 0;
        const tone = mottling * (grass ? 13 : 18) + grain * (grass ? 4 : 8) + ripples;
        const off = (y * size + x) * 4;
        for (let c = 0; c < 3; c++) pixels.data[off + c] = Math.round(Math.max(0, Math.min(255, base[c] + tone)));
        pixels.data[off + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
      ctx.scale(size/16,size/16); // preserve stone joint and foliage scale at higher raster resolution
      if (i === TileType.ROAD) {
        ctx.fillStyle = '#60594c'; ctx.fillRect(0, 0, 16, 16);
        // Alternating weathered ashlar courses; recesses stay open at each tile boundary.
        for (let row = 0; row < 3; row++) for (let col = -1; col < 4; col++) {
          const x = col * 6 + (row % 2) * 3, y = row * 5;
          const shade = Math.round(115 + hash2(col, row, salt) * 36);
          ctx.fillStyle = `rgb(${shade + 8},${shade + 2},${shade - 5})`;
          ctx.beginPath();ctx.moveTo(x+.7,y+.7);ctx.lineTo(x+5.3,y+.55);ctx.lineTo(x+5.65,y+1.05);
          ctx.lineTo(x+5.55,y+4.2);ctx.lineTo(x+.8,y+4.7);ctx.lineTo(x+.40,y+4.15);ctx.closePath();ctx.fill();
          ctx.fillStyle = 'rgba(255,240,209,.18)'; ctx.fillRect(x + 0.9, y + 0.7, 4.1, 0.35);
        }
      } else {
        for (let p = 0; p < 18; p++) {
          const x = hash2(p, 91, salt) * 16, y = hash2(p, 97, salt) * 16;
          if (grass) {
            ctx.strokeStyle = p % 3 ? 'rgba(31,55,24,.13)' : 'rgba(189,205,137,.17)';
            ctx.lineWidth = 0.65; ctx.beginPath(); ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x - 0.65, y - 0.85, x + (p % 2 ? 0.65 : -0.65), y - 2.0); ctx.stroke();
            if (v === 2 && p < 1) { ctx.fillStyle = 'rgba(231,198,117,.40)'; ctx.fillRect(x, y, 0.9, 0.9); }
          } else if (water) {
            if (p % 4 === 0) { ctx.fillStyle = 'rgba(183,225,240,.20)'; ctx.fillRect(x, y, 2.7 + p % 3, 0.55); }
          } else if (i === TileType.SAND || i === TileType.DESERT) {
            ctx.fillStyle = p % 2 ? 'rgba(120,82,39,.19)' : 'rgba(255,245,211,.25)';
            ctx.fillRect(x, y, 1.5, 0.65);
          } else if (i === TileType.SNOW) {
            ctx.fillStyle = p % 2 ? 'rgba(136,174,200,.22)' : 'rgba(255,255,255,.48)';
            ctx.fillRect(x, y, 1.2, 1.0);
          } else if (i === TileType.ROCK) {
            ctx.strokeStyle = p % 2 ? 'rgba(40,43,47,.28)' : 'rgba(219,225,228,.23)';
            ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2, y + (p % 3) - 1); ctx.stroke();
          } else if (i === TileType.LAVA) {
            ctx.fillStyle = p % 4 ? 'rgba(24,12,10,.30)' : 'rgba(255,121,39,.55)'; ctx.fillRect(x, y, 2, 0.7);
          }
        }
      }
      variants.push(canvas);
    }
    result.push(variants);
  }
  return result;
}
