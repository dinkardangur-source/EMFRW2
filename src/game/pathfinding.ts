export interface Point2 {
  x: number;
  z: number;
}

export interface NavProgressState {
  stuckTimer: number;
  lastX: number;
  lastZ: number;
  repathCooldown: number;
  detourSign: number;
  waypoints: Point2[];
  goalX: number;
  goalZ: number;
}

export interface CitadelGatePoints {
  apronX: number;
  apronZ: number;
  thresholdX: number;
  thresholdZ: number;
  interiorX: number;
  interiorZ: number;
  axisX: number;
  axisZ: number;
}

export function createNavState(x: number, z: number): NavProgressState {
  return {
    stuckTimer: 0,
    lastX: x,
    lastZ: z,
    repathCooldown: 0,
    detourSign: 1,
    waypoints: [],
    goalX: x,
    goalZ: z,
  };
}

export function resetNavProgress(nav: NavProgressState, x: number, z: number): void {
  nav.stuckTimer = 0;
  nav.lastX = x;
  nav.lastZ = z;
}

/** Tracks net progress toward a target; flips detour side and signals repath when stalled. */
export function tickStuckWatchdog(
  nav: NavProgressState,
  x: number,
  z: number,
  dt: number,
  opts?: { minMove?: number; windowSec?: number; cooldownSec?: number },
): boolean {
  const minMove = opts?.minMove ?? 0.28;
  const windowSec = opts?.windowSec ?? 0.85;
  const cooldownSec = opts?.cooldownSec ?? 0.7;

  if (nav.repathCooldown > 0) nav.repathCooldown = Math.max(0, nav.repathCooldown - dt);
  nav.stuckTimer += Math.max(0, dt);

  const moved = Math.hypot(x - nav.lastX, z - nav.lastZ);
  if (moved >= minMove) {
    nav.lastX = x;
    nav.lastZ = z;
    nav.stuckTimer = 0;
    return false;
  }

  if (nav.stuckTimer >= windowSec && nav.repathCooldown <= 0) {
    nav.stuckTimer = 0;
    nav.lastX = x;
    nav.lastZ = z;
    nav.repathCooldown = cooldownSec;
    nav.detourSign = -nav.detourSign;
    return true;
  }
  return false;
}

/** Sample straight-line walkability in small steps so paths only prune safe segments. */
export function isLineClear(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  isBlocked: (x: number, z: number) => boolean,
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(dist / 0.45));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (isBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
  }
  return true;
}

function findNearestWalkableTile(
  tx: number,
  tz: number,
  isBlockedTile: (x: number, z: number) => boolean,
  maxRadius = 4,
): { tx: number; tz: number } | null {
  if (!isBlockedTile(tx, tz)) return { tx, tz };
  for (let r = 1; r <= maxRadius; r++) {
    let best: { tx: number; tz: number } | null = null;
    let bestD = Infinity;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = tx + dx;
        const nz = tz + dz;
        if (!isBlockedTile(nx, nz)) {
          const d = dx * dx + dz * dz;
          if (d < bestD) {
            bestD = d;
            best = { tx: nx, tz: nz };
          }
        }
      }
    }
    if (best) return best;
  }
  return null;
}

const NEIGHBORS = [
  { dx: 1, dz: 0, cost: 1 },
  { dx: -1, dz: 0, cost: 1 },
  { dx: 0, dz: 1, cost: 1 },
  { dx: 0, dz: -1, cost: 1 },
  { dx: 1, dz: 1, cost: 1.4142 },
  { dx: 1, dz: -1, cost: 1.4142 },
  { dx: -1, dz: 1, cost: 1.4142 },
  { dx: -1, dz: -1, cost: 1.4142 },
] as const;

/**
 * Bounded 8-direction A* pathfinder with corner-cut prevention and line-of-sight pruning.
 * Fast enough for dynamic obstacle reroutes across the tile world without frame hitches.
 */
export function findGridPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  isBlocked: (x: number, z: number) => boolean,
  maxExpanded = 1200,
): Point2[] {
  if (Math.hypot(goalX - startX, goalZ - startZ) < 0.75) {
    return [{ x: goalX, z: goalZ }];
  }
  if (isLineClear(startX, startZ, goalX, goalZ, isBlocked)) {
    return [{ x: goalX, z: goalZ }];
  }

  const isBlockedTile = (tx: number, tz: number) => isBlocked(tx + 0.5, tz + 0.5);
  const startNode = findNearestWalkableTile(Math.floor(startX), Math.floor(startZ), isBlockedTile, 3);
  const goalNode = findNearestWalkableTile(Math.floor(goalX), Math.floor(goalZ), isBlockedTile, 4);
  if (!startNode || !goalNode) {
    return [{ x: goalX, z: goalZ }];
  }

  const key = (tx: number, tz: number) => `${tx},${tz}`;
  const startKey = key(startNode.tx, startNode.tz);
  const goalKey = key(goalNode.tx, goalNode.tz);
  if (startKey === goalKey) {
    return [{ x: goalX, z: goalZ }];
  }

  const heuristic = (tx: number, tz: number) => {
    const dx = Math.abs(goalNode.tx - tx);
    const dz = Math.abs(goalNode.tz - tz);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };

  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, { tx: number; tz: number }>();
  const closed = new Set<string>();
  const open: Array<{ tx: number; tz: number; key: string; f: number; g: number }> = [
    { tx: startNode.tx, tz: startNode.tz, key: startKey, f: heuristic(startNode.tx, startNode.tz), g: 0 },
  ];

  let bestPartialKey = startKey;
  let bestPartialNode = startNode;
  let bestPartialH = heuristic(startNode.tx, startNode.tz);
  let expanded = 0;
  let reachedGoal = false;

  while (open.length > 0 && expanded < maxExpanded) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];
    if (closed.has(curr.key)) continue;
    closed.add(curr.key);
    expanded++;

    const ch = heuristic(curr.tx, curr.tz);
    if (ch < bestPartialH) {
      bestPartialH = ch;
      bestPartialKey = curr.key;
      bestPartialNode = { tx: curr.tx, tz: curr.tz };
    }

    if (curr.key === goalKey) {
      reachedGoal = true;
      break;
    }

    for (const n of NEIGHBORS) {
      const nx = curr.tx + n.dx;
      const nz = curr.tz + n.dz;
      const nk = key(nx, nz);
      if (closed.has(nk)) continue;
      if (isBlockedTile(nx, nz)) continue;
      // Prevent cutting diagonally across solid wall corners
      if (n.dx !== 0 && n.dz !== 0) {
        if (isBlockedTile(curr.tx + n.dx, curr.tz) || isBlockedTile(curr.tx, curr.tz + n.dz)) {
          continue;
        }
      }
      const ng = curr.g + n.cost;
      const prevG = gScore.get(nk);
      if (prevG === undefined || ng < prevG) {
        gScore.set(nk, ng);
        cameFrom.set(nk, { tx: curr.tx, tz: curr.tz });
        open.push({ tx: nx, tz: nz, key: nk, g: ng, f: ng + heuristic(nx, nz) });
      }
    }
  }

  const endNode = reachedGoal ? goalNode : bestPartialNode;
  const endKey = reachedGoal ? goalKey : bestPartialKey;
  if (endKey === startKey) {
    return [{ x: goalX, z: goalZ }];
  }

  const raw: Point2[] = [];
  let cursorKey = endKey;
  let cursor: { tx: number; tz: number } | undefined = endNode;
  while (cursor && cursorKey !== startKey) {
    raw.push({ x: cursor.tx + 0.5, z: cursor.tz + 0.5 });
    cursor = cameFrom.get(cursorKey);
    if (cursor) cursorKey = key(cursor.tx, cursor.tz);
  }
  raw.reverse();

  // Append exact requested goal if the tile search ended on the goal tile
  if (reachedGoal) {
    raw.push({ x: goalX, z: goalZ });
  }

  // Smooth path with greedy line-of-sight pruning
  const smoothed: Point2[] = [];
  let anchorX = startX;
  let anchorZ = startZ;
  let idx = 0;
  while (idx < raw.length) {
    let farthest = idx;
    for (let j = raw.length - 1; j > idx; j--) {
      if (isLineClear(anchorX, anchorZ, raw[j].x, raw[j].z, isBlocked)) {
        farthest = j;
        break;
      }
    }
    const chosen = raw[farthest];
    smoothed.push(chosen);
    anchorX = chosen.x;
    anchorZ = chosen.z;
    idx = farthest + 1;
  }

  return smoothed.length > 0 ? smoothed : [{ x: goalX, z: goalZ }];
}

/**
 * Computes aligned gatehouse apron, door threshold, and shaded interior points
 * along the Citadel's outward gate axis (local +Z rotated by rotationRad).
 */
export function computeCitadelGatePoints(
  cx: number,
  cz: number,
  size: number,
  rotationRad: number,
): CitadelGatePoints {
  const axisX = Math.sin(rotationRad);
  const axisZ = Math.cos(rotationRad);
  const half = size * 0.5;
  const apronR = half + 0.85;
  const thresholdR = Math.min(1.18, half - 0.12);
  const interiorR = Math.max(0.35, half - 0.72);
  return {
    apronX: cx + axisX * apronR,
    apronZ: cz + axisZ * apronR,
    thresholdX: cx + axisX * thresholdR,
    thresholdZ: cz + axisZ * thresholdR,
    interiorX: cx + axisX * interiorR,
    interiorZ: cz + axisZ * interiorR,
    axisX,
    axisZ,
  };
}

/** True once a returning troop or cart crosses through the open doorway into the gate interior. */
export function isPastGateThreshold(x: number, z: number, gate: CitadelGatePoints, tolerance = 0.08): boolean {
  const dx = x - gate.thresholdX;
  const dz = z - gate.thresholdZ;
  const alongAxis = dx * gate.axisX + dz * gate.axisZ;
  const lateral = Math.abs(-dx * gate.axisZ + dz * gate.axisX);
  return alongAxis <= tolerance && lateral <= 1.25;
}
