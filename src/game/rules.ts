import {
  BestRecords,
  DragonSim,
  FernBush,
  ForestLayout,
  GAME_CONSTANTS,
  GameSimState,
  MazeNode,
  Obstacle,
  PlayerInputState,
  PlayerSim,
  SimEvent,
  Sunberry,
  ThreatTier,
  TrailCorridor,
} from './types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

export function normalizeAngle(angle: number): number {
  let a = ((angle + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * clamp(alpha, 0, 1);
}

export function computeThreatTier(berriesCollected: number, elapsed: number): ThreatTier {
  if (berriesCollected >= 8 || elapsed >= 110) return 'frenzied';
  if (berriesCollected >= 4 || elapsed >= 48) return 'hungry';
  return 'curious';
}

export function getDragonVisionRange(tier: ThreatTier, hiddenInFern: boolean): number {
  const base = tier === 'frenzied' ? 28.0 : tier === 'hungry' ? 25.0 : 22.0;
  return hiddenInFern ? 2.6 : base;
}

/** Backwards-compatible alias used by tests & helpers */
export function getDragonDetectionRadius(tier: ThreatTier, hiddenInFern: boolean): number {
  return getDragonVisionRange(tier, hiddenInFern);
}

export function getDragonSpeeds(tier: ThreatTier): {
  patrol: number;
  stalk: number;
  lunge: number;
  cooldown: number;
} {
  if (tier === 'frenzied') {
    return { patrol: 6.5, stalk: 6.9, lunge: 18.6, cooldown: 1.55 };
  }
  if (tier === 'hungry') {
    return { patrol: 5.6, stalk: 6.1, lunge: 16.8, cooldown: 2.05 };
  }
  return { patrol: 4.8, stalk: 5.35, lunge: 15.2, cooldown: 2.55 };
}

/**
 * Analytical 2D ray-circle intersection. Returns closest hit distance in [0, maxDist]
 * or maxDist if the ray misses the circle.
 */
export function rayCircleDistance(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  radius: number,
  maxDist: number,
): number {
  const fx = ox - cx;
  const fz = oz - cz;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  if (c <= 0) return 0; // Ray starts inside obstacle
  const disc = b * b - 4 * c;
  if (disc < 0) return maxDist;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) * 0.5;
  if (t1 >= 0 && t1 < maxDist) return t1;
  return maxDist;
}

/**
 * Checks whether a clear line of sight exists between (ax, az) and (bx, bz)
 * without being blocked by forest maze walls, boulders, or the cottage.
 */
export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obstacles: Obstacle[],
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return true;
  const ndx = dx / dist;
  const ndz = dz / dist;

  for (const ob of obstacles) {
    // Fast bounding-box reject
    const minX = Math.min(ax, bx) - ob.radius;
    const maxX = Math.max(ax, bx) + ob.radius;
    if (ob.x < minX || ob.x > maxX) continue;
    const minZ = Math.min(az, bz) - ob.radius;
    const maxZ = Math.max(az, bz) + ob.radius;
    if (ob.z < minZ || ob.z > maxZ) continue;

    // Slight inward visual radius (0.88) so grazing a tree trunk doesn't unfairly block or leak
    const hitT = rayCircleDistance(ax, az, ndx, ndz, ob.x, ob.z, ob.radius * 0.88, dist);
    if (hitT < dist - 0.35) {
      return false;
    }
  }
  return true;
}

/**
 * Casts a single vision cone ray from (ox, oz) along `angle` (atan2(x, z) convention)
 * and returns the distance to the first blocking obstacle (or `maxDist`).
 */
export function castVisionRay(
  ox: number,
  oz: number,
  angle: number,
  maxDist: number,
  obstacles: Obstacle[],
): number {
  const dx = Math.sin(angle);
  const dz = Math.cos(angle);
  let best = maxDist;
  for (const ob of obstacles) {
    const hitT = rayCircleDistance(ox, oz, dx, dz, ob.x, ob.z, ob.radius * 0.88, best);
    if (hitT < best) {
      best = hitT;
    }
  }
  return Math.max(0.5, best);
}

/**
 * True directional vision check: the dragon can ONLY spot the player if:
 * 1. Player is within vision range,
 * 2. Player is inside the dragon's forward vision cone (or brushing right against its flank),
 * 3. Player is not hidden in a fern bush (unless practically stepped on), AND
 * 4. There is clear unobstructed line-of-sight (no forest tree walls or cottage in between).
 */
export function canDragonSeePlayer(
  dragon: Pick<DragonSim, 'x' | 'z' | 'facing'>,
  player: Pick<PlayerSim, 'x' | 'z' | 'hiddenInFern'>,
  tier: ThreatTier,
  obstacles: Obstacle[],
): boolean {
  const dx = player.x - dragon.x;
  const dz = player.z - dragon.z;
  const dist = Math.hypot(dx, dz);
  const range = getDragonVisionRange(tier, player.hiddenInFern);
  if (dist > range) return false;

  if (player.hiddenInFern) {
    return hasLineOfSight(dragon.x, dragon.z, player.x, player.z, obstacles);
  }

  // Tactile bump awareness if player brushes directly against the dragon
  if (dist <= GAME_CONSTANTS.DRAGON_CLOSE_SENSE_RADIUS) {
    return hasLineOfSight(dragon.x, dragon.z, player.x, player.z, obstacles);
  }

  const angleToPlayer = Math.atan2(dx, dz);
  const angleDiff = Math.abs(normalizeAngle(angleToPlayer - dragon.facing));
  if (angleDiff > GAME_CONSTANTS.DRAGON_VISION_HALF_ANGLE) {
    return false;
  }

  return hasLineOfSight(dragon.x, dragon.z, player.x, player.z, obstacles);
}

/**
 * Generates an expansive 11x11 braided woodland maze (176m x 176m interior)
 * where EVERY forest pathway connects into loops with ZERO dead ends,
 * plus ONE single dead-end cul-de-sac on the south edge: the Scout's Woodland Cottage spawn!
 */
export function generateForestLayout(seed = 20261230): ForestLayout {
  const rand = mulberry32(seed);
  const cols = GAME_CONSTANTS.MAZE_COLS;
  const rows = GAME_CONSTANTS.MAZE_ROWS;
  const cellSize = GAME_CONSTANTS.CELL_SIZE;
  const halfCols = (cols - 1) * 0.5; // 5
  const halfRows = (rows - 1) * 0.5; // 5
  const worldHalfWidth = cols * cellSize * 0.5; // 88
  const worldMinZ = -rows * cellSize * 0.5; // -88
  const worldMaxZ = rows * cellSize * 0.5 + cellSize; // +104 (includes cottage hollow)
  const arenaRadius = GAME_CONSTANTS.ARENA_RADIUS;

  const nodeIndex = (c: number, r: number) => r * cols + c;
  const nodes: MazeNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      nodes.push({
        id: nodeIndex(c, r),
        col: c,
        row: r,
        x: (c - halfCols) * cellSize,
        z: (r - halfRows) * cellSize,
        neighbors: [],
      });
    }
  }

  const linkNodes = (a: number, b: number) => {
    if (!nodes[a].neighbors.includes(b)) nodes[a].neighbors.push(b);
    if (!nodes[b].neighbors.includes(a)) nodes[b].neighbors.push(a);
  };

  const getOrthoCandidates = (id: number): number[] => {
    const n = nodes[id];
    const out: number[] = [];
    if (n.col > 0) out.push(nodeIndex(n.col - 1, n.row));
    if (n.col < cols - 1) out.push(nodeIndex(n.col + 1, n.row));
    if (n.row > 0) out.push(nodeIndex(n.col, n.row - 1));
    if (n.row < rows - 1) out.push(nodeIndex(n.col, n.row + 1));
    return out;
  };

  // 1. Spanning tree via seeded randomized DFS starting from south-center entry (5, 10)
  const entryCol = Math.floor(cols / 2); // 5
  const entryRow = rows - 1; // 10
  const entryId = nodeIndex(entryCol, entryRow);
  const visited = new Set<number>([entryId]);
  const stack: number[] = [entryId];

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const unvisited = getOrthoCandidates(cur).filter((nid) => !visited.has(nid));
    if (unvisited.length === 0) {
      stack.pop();
    } else {
      const next = unvisited[Math.floor(rand() * unvisited.length)];
      linkNodes(cur, next);
      visited.add(next);
      stack.push(next);
    }
  }

  // 2. Braid Pass: eliminate EVERY dead end inside the 11x11 forest maze so every trail loops!
  for (let id = 0; id < cols * rows; id++) {
    if (nodes[id].neighbors.length <= 1) {
      const unlinked = getOrthoCandidates(id).filter(
        (nid) => !nodes[id].neighbors.includes(nid),
      );
      if (unlinked.length > 0) {
        // Prefer connecting two dead ends together when possible to create crisp loops
        const deadEndPeers = unlinked.filter((nid) => nodes[nid].neighbors.length <= 1);
        const pool = deadEndPeers.length > 0 ? deadEndPeers : unlinked;
        const pick = pool[Math.floor(rand() * pool.length)];
        linkNodes(id, pick);
      }
    }
  }

  // 3. Extra Loop Pass: carve ~22% additional interior connections for scenic multi-loop pathways
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = nodeIndex(c, r);
      if (c < cols - 1) {
        const right = nodeIndex(c + 1, r);
        if (!nodes[id].neighbors.includes(right) && rand() < 0.22) {
          linkNodes(id, right);
        }
      }
      if (r < rows - 1) {
        const down = nodeIndex(c, r + 1);
        if (!nodes[id].neighbors.includes(down) && rand() < 0.22) {
          linkNodes(id, down);
        }
      }
    }
  }

  // Ensure entry node connects nicely east or west in addition to north so exiting the cottage immediately offers looping choices
  const entryLeft = nodeIndex(entryCol - 1, entryRow);
  const entryRight = nodeIndex(entryCol + 1, entryRow);
  linkNodes(entryId, entryLeft);
  linkNodes(entryId, entryRight);

  // 4. Append the ONE AND ONLY dead end on the map: the Scout's Woodland Cottage Hollow!
  const spawnNodeId = nodes.length; // 121
  const spawnNodeX = 0;
  const spawnNodeZ = (rows - halfRows) * cellSize; // +96
  nodes.push({
    id: spawnNodeId,
    col: entryCol,
    row: rows,
    x: spawnNodeX,
    z: spawnNodeZ,
    neighbors: [],
    isSpawnHouse: true,
  });
  linkNodes(spawnNodeId, entryId);

  // 5. Build Trail Corridor list for visual golden-dirt pathways
  const corridors: TrailCorridor[] = [];
  for (const node of nodes) {
    for (const nbId of node.neighbors) {
      if (nbId > node.id) {
        const nb = nodes[nbId];
        corridors.push({ ax: node.x, az: node.z, bx: nb.x, bz: nb.z });
      }
    }
  }

  // 6. Build Solid Forest Hedge & Boulder Maze Walls
  const obstacles: Obstacle[] = [];
  let idCounter = 1;

  const pushWallTreeOrBoulder = (x: number, z: number, radius: number, allowBoulder: boolean) => {
    const isBoulder = allowBoulder && rand() < 0.16;
    const scale = isBoulder ? 0.92 + rand() * 0.2 : 0.95 + rand() * 0.35;
    obstacles.push({
      id: idCounter++,
      kind: isBoulder ? 'boulder' : 'tree',
      x,
      z,
      radius,
      scale,
      rotation: rand() * Math.PI * 2,
    });
  };

  // Grid corners (12 x 12) + 2 southern corners of the cottage hollow
  for (let gr = 0; gr <= rows; gr++) {
    for (let gc = 0; gc <= cols; gc++) {
      const x = (gc - cols * 0.5) * cellSize;
      const z = (gr - rows * 0.5) * cellSize;
      pushWallTreeOrBoulder(x, z, 2.65, true);
    }
  }
  // Cottage hollow south-west & south-east corners
  const cottageSouthZ = rows * cellSize * 0.5 + cellSize + 2.5; // +106.5 (extra room behind cottage roof!)
  pushWallTreeOrBoulder(-cellSize * 0.5, cottageSouthZ, 2.65, false);
  pushWallTreeOrBoulder(cellSize * 0.5, cottageSouthZ, 2.65, false);

  const addClosedWallSpan = (ax: number, az: number, bx: number, bz: number, allowBoulder = true) => {
    // 3 evenly spaced blockers at t = 0.25, 0.5, 0.75 (spaced 4m apart, radius 2.55m -> completely airtight!)
    for (const t of [0.25, 0.5, 0.75]) {
      const jitter = (rand() - 0.5) * 0.35;
      const x = ax + (bx - ax) * t + (az === bz ? 0 : jitter);
      const z = az + (bz - az) * t + (ax === bx ? 0 : jitter);
      pushWallTreeOrBoulder(x, z, 2.55, allowBoulder);
    }
  };

  // Horizontal edges (between row r-1 and row r, for r = 0..rows)
  for (let r = 0; r <= rows; r++) {
    const z = (r - rows * 0.5) * cellSize;
    for (let c = 0; c < cols; c++) {
      const xLeft = (c - cols * 0.5) * cellSize;
      const xRight = xLeft + cellSize;

      // Single open south exit from entry cell (5, 10) into Cottage Spawn Hollow
      if (r === rows && c === entryCol) {
        continue;
      }

      const isOuter = r === 0 || r === rows;
      const connected =
        !isOuter && nodes[nodeIndex(c, r - 1)].neighbors.includes(nodeIndex(c, r));
      if (!connected) {
        addClosedWallSpan(xLeft, z, xRight, z, !isOuter);
      }
    }
  }

  // Vertical edges (between col c-1 and col c, for c = 0..cols)
  for (let r = 0; r < rows; r++) {
    const zTop = (r - rows * 0.5) * cellSize;
    const zBot = zTop + cellSize;
    for (let c = 0; c <= cols; c++) {
      const x = (c - cols * 0.5) * cellSize;
      const isOuter = c === 0 || c === cols;
      const connected =
        !isOuter && nodes[nodeIndex(c - 1, r)].neighbors.includes(nodeIndex(c, r));
      if (!connected) {
        addClosedWallSpan(x, zTop, x, zBot, !isOuter);
      }
    }
  }

  // Cottage dead-end hollow enclosure walls (West, East, and South behind the cottage)
  const hollowNorthZ = rows * cellSize * 0.5; // +88
  addClosedWallSpan(-cellSize * 0.5, hollowNorthZ, -cellSize * 0.5, cottageSouthZ, false);
  addClosedWallSpan(cellSize * 0.5, hollowNorthZ, cellSize * 0.5, cottageSouthZ, false);
  addClosedWallSpan(-cellSize * 0.5, cottageSouthZ, cellSize * 0.5, cottageSouthZ, false);

  // Scout's Woodland Cottage obstacle at dead end + cozy campfire off to the side
  const spawnPos = { x: 0, z: 91.5 };
  const cottagePos = { x: 0, z: 100.4, radius: 2.85 };
  const campfirePos = { x: -3.7, z: 92.2 };

  obstacles.push({
    id: idCounter++,
    kind: 'stump', // Rendered as the full 3D Woodland Cottage in models.ts
    x: cottagePos.x,
    z: cottagePos.z,
    radius: cottagePos.radius,
    scale: 1,
    rotation: 0,
  });

  obstacles.push({
    id: idCounter++,
    kind: 'stump', // Rendered as the glowing Campfire Hearth in models.ts
    x: campfirePos.x,
    z: campfirePos.z,
    radius: 1.05,
    scale: 1,
    rotation: 0.4,
  });

  // 7. Place 26 lush hiding fern thickets tucked neatly at trail bends & intersections
  const ferns: FernBush[] = [];
  const candidateNodes = nodes.filter((n) => !n.isSpawnHouse);
  // Deterministic shuffle of nodes to pick fern locations across the entire map
  const shuffled = [...candidateNodes];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  for (const n of shuffled) {
    if (ferns.length >= 26) break;
    // Tuck fern slightly off-center of node so it feels natural while staying clear of walls
    const angle = rand() * Math.PI * 2;
    const fx = n.x + Math.cos(angle) * 2.4;
    const fz = n.z + Math.sin(angle) * 2.4;
    if (distance2D(fx, fz, spawnPos.x, spawnPos.z) < 8) continue;

    let clear = true;
    for (const ob of obstacles) {
      if (distance2D(fx, fz, ob.x, ob.z) < ob.radius + 2.0) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    for (const existing of ferns) {
      if (distance2D(fx, fz, existing.x, existing.z) < 20) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;

    ferns.push({
      id: idCounter++,
      x: fx,
      z: fz,
      radius: 2.15,
      rotation: rand() * Math.PI * 2,
    });
  }

  // 8. Scenic outer perimeter pine backdrop beyond the maze walls
  const perimeterTrees: ForestLayout['perimeterTrees'] = [];
  const outerHalf = worldHalfWidth + 6;
  for (let i = 0; i < 160; i++) {
    const side = i % 4;
    const t = (rand() * 2 - 1) * (outerHalf + 18);
    const depth = 6 + rand() * 22;
    let px = 0;
    let pz = 0;
    if (side === 0) {
      px = t;
      pz = -outerHalf - depth;
    } else if (side === 1) {
      px = t;
      pz = outerHalf + depth;
      // Keep cottage hollow clear
      if (Math.abs(px) < 12 && pz < cottageSouthZ + 5) {
        pz = cottageSouthZ + 5 + rand() * 14;
      }
    } else if (side === 2) {
      px = -outerHalf - depth;
      pz = t;
    } else {
      px = outerHalf + depth;
      pz = t;
    }
    perimeterTrees.push({
      x: px,
      z: pz,
      scale: 1.05 + rand() * 0.8,
      rotation: rand() * Math.PI * 2,
      tint: rand(),
    });
  }

  // 9. Ambient title-screen patrol waypoints looping visibly across the southern clearing north of the cottage
  const waypoints: Array<{ x: number; z: number }> = [
    { x: -16, z: 80 },
    { x: 0, z: 80 },
    { x: 16, z: 80 },
    { x: 16, z: 64 },
    { x: 0, z: 64 },
    { x: -16, z: 64 },
  ];

  return {
    arenaRadius,
    worldHalfWidth,
    worldMinZ,
    worldMaxZ,
    cellSize,
    spawnPos,
    cottagePos,
    campfirePos,
    nodes,
    corridors,
    obstacles,
    ferns,
    waypoints,
    perimeterTrees,
  };
}

export function resolveCircleObstacles(
  x: number,
  z: number,
  actorRadius: number,
  obstacles: Obstacle[],
  arenaRadius: number,
): { x: number; z: number } {
  let rx = x;
  let rz = z;

  for (let pass = 0; pass < 3; pass++) {
    for (const ob of obstacles) {
      const dx = rx - ob.x;
      const dz = rz - ob.z;
      const minDist = actorRadius + ob.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += minDist;
        }
      }
    }

    const maxR = arenaRadius - actorRadius;
    const radial = Math.hypot(rx, rz);
    if (radial > maxR && radial > 0.0001) {
      rx = (rx / radial) * maxR;
      rz = (rz / radial) * maxR;
    }
  }

  return { x: rx, z: rz };
}

export function isPlayerHiddenInFern(
  playerX: number,
  playerZ: number,
  ferns: FernBush[],
): boolean {
  for (const fern of ferns) {
    if (distance2D(playerX, playerZ, fern.x, fern.z) <= fern.radius) {
      return true;
    }
  }
  return false;
}

export function findNearestMazeNodeId(
  x: number,
  z: number,
  nodes: MazeNode[],
  excludeSpawnHouse = false,
): number {
  let bestId = 0;
  let bestDistSq = Infinity;
  for (const n of nodes) {
    if (excludeSpawnHouse && n.isSpawnHouse) continue;
    const dx = n.x - x;
    const dz = n.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = n.id;
    }
  }
  return bestId;
}

export function spawnSingleSunberry(
  layout: ForestLayout,
  existing: Sunberry[],
  playerX: number,
  playerZ: number,
  id: number,
  rand: () => number,
): Sunberry {
  const forestNodes = layout.nodes.filter((n) => !n.isSpawnHouse);
  for (let tries = 0; tries < 100; tries++) {
    const node = forestNodes[Math.floor(rand() * forestNodes.length)];
    const jitterAngle = rand() * Math.PI * 2;
    const jitterR = rand() * 3.0;
    const x = node.x + Math.cos(jitterAngle) * jitterR;
    const z = node.z + Math.sin(jitterAngle) * jitterR;

    if (distance2D(x, z, playerX, playerZ) < 12 && tries < 70) continue;

    let blocked = false;
    for (const ob of layout.obstacles) {
      if (distance2D(x, z, ob.x, ob.z) < ob.radius + 1.6) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    for (const b of existing) {
      if (!b.collected && distance2D(x, z, b.x, b.z) < 18) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    return {
      id,
      x,
      z,
      collected: false,
      bobOffset: rand() * Math.PI * 2,
    };
  }

  // Fallback safe forest intersection
  const fallback = forestNodes[0] ?? { x: 0, z: 80 };
  return {
    id,
    x: fallback.x,
    z: fallback.z,
    collected: false,
    bobOffset: 0,
  };
}

export function createInitialSimState(
  layout: ForestLayout,
  startPhase: GameSimState['phase'] = 'title',
  seed = 777123,
): GameSimState {
  const rand = mulberry32(seed);
  let nextId = 100;
  const berries: Sunberry[] = [];

  // Place first golden sunberry right down the welcoming trail from your cottage so you see it immediately!
  berries.push({
    id: nextId++,
    x: 0,
    z: 81.5,
    collected: false,
    bobOffset: 0,
  });

  while (berries.length < GAME_CONSTANTS.ACTIVE_BERRIES) {
    berries.push(
      spawnSingleSunberry(layout, berries, layout.spawnPos.x, layout.spawnPos.z, nextId++, rand),
    );
  }

  const player: PlayerSim = {
    x: layout.spawnPos.x,
    z: layout.spawnPos.z,
    vx: 0,
    vz: 0,
    facing: Math.PI, // Facing North (-Z) straight down the garden path into the forest maze
    hp: GAME_CONSTANTS.PLAYER_MAX_HP,
    maxHp: GAME_CONSTANTS.PLAYER_MAX_HP,
    stamina: 100,
    maxStamina: 100,
    dashTimer: 0,
    dashCooldown: 0,
    dashBuffer: 0,
    dashDirX: 0,
    dashDirZ: -1,
    invulnTimer: 0,
    hitFlashTimer: 0,
    hiddenInFern: false,
    swallowed: false,
    escapeProgress: 0,
    digestTickTimer: GAME_CONSTANTS.DIGEST_TICK_INTERVAL,
    struggleCooldown: 0,
    walkDistance: 0,
    scaleX: 1,
    scaleY: 1,
  };

  // Start dragon patrolling along a looping forest lane north-east of the cottage entry
  const startDragonNodeId = findNearestMazeNodeId(16, 48, layout.nodes, true);
  const startNode = layout.nodes[startDragonNodeId];
  const initialTargetId =
    startNode.neighbors.find((nid) => !layout.nodes[nid].isSpawnHouse) ?? startDragonNodeId;
  const targetNode = layout.nodes[initialTargetId];
  const startFacing = Math.atan2(targetNode.x - startNode.x, targetNode.z - startNode.z);

  const dragon: DragonSim = {
    x: startNode.x,
    y: 0,
    z: startNode.z,
    vx: 0,
    vz: 0,
    facing: startFacing,
    hp: GAME_CONSTANTS.DRAGON_MAX_HP,
    maxHp: GAME_CONSTANTS.DRAGON_MAX_HP,
    state: 'patrol',
    stateTimer: 0,
    stateDuration: 0,
    attackCooldown: 2.5,
    waypointIndex: 0,
    currentNodeId: startDragonNodeId,
    prevNodeId: startDragonNodeId,
    targetNodeId: initialTargetId,
    playerSpotted: false,
    lastSeenX: startNode.x,
    lastSeenZ: startNode.z,
    loseSightTimer: 0,
    targetX: targetNode.x,
    targetZ: targetNode.z,
    lungeDirX: Math.sin(startFacing),
    lungeDirZ: Math.cos(startFacing),
    jawOpen: 0.12,
    wingPhase: 0,
    tailPhase: 0,
    hitFlashTimer: 0,
    bellyWobble: 0,
    chompHitApplied: false,
    swoopHitApplied: false,
    telegraphType: 'none',
    telegraphProgress: 0,
  };

  return {
    phase: startPhase,
    outcome: 'none',
    elapsed: 0,
    score: 0,
    berriesCollected: 0,
    berriesTarget: GAME_CONSTANTS.BERRIES_TARGET,
    threatTier: 'curious',
    hitstopTimer: 0,
    defeatDelayTimer: 0,
    cameraTrauma: 0,
    player,
    dragon,
    berries,
    embers: [],
    nextEntityId: nextId,
    lastAlertText: '',
  };
}

function damagePlayer(
  state: GameSimState,
  fromX: number,
  fromZ: number,
  amount: number,
  events: SimEvent[],
): void {
  const p = state.player;
  if (p.invulnTimer > 0 || p.dashTimer > 0 || p.swallowed || state.outcome !== 'none') return;

  p.hp = Math.max(0, p.hp - amount);
  p.invulnTimer = GAME_CONSTANTS.PLAYER_INVULN_DURATION;
  p.hitFlashTimer = 0.22;
  state.hitstopTimer = 0.055;
  state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.55);

  const dx = p.x - fromX;
  const dz = p.z - fromZ;
  const len = Math.hypot(dx, dz) || 1;
  p.vx = (dx / len) * 14;
  p.vz = (dz / len) * 14;
  p.scaleX = 1.32;
  p.scaleY = 0.72;

  events.push({ type: 'hurt', x: p.x, z: p.z, intensity: 1 });

  if (p.hp <= 0) {
    state.outcome = 'defeat';
    state.defeatDelayTimer = 0.55;
    events.push({ type: 'defeat', x: p.x, z: p.z, intensity: 1 });
  }
}

function swallowPlayer(state: GameSimState, events: SimEvent[]): void {
  const p = state.player;
  const d = state.dragon;
  if (p.invulnTimer > 0 || p.dashTimer > 0 || p.swallowed || state.outcome !== 'none') return;

  p.swallowed = true;
  p.hiddenInFern = false;
  p.escapeProgress = 0;
  p.digestTickTimer = GAME_CONSTANTS.DIGEST_TICK_INTERVAL;
  p.struggleCooldown = 0;
  p.vx = 0;
  p.vz = 0;
  p.x = d.x;
  p.z = d.z;

  d.state = 'swallowing';
  d.stateTimer = 0;
  d.stateDuration = 0;
  d.y = 0;
  d.jawOpen = 0.1;
  d.playerSpotted = true;
  d.telegraphType = 'none';
  d.telegraphProgress = 0;
  d.bellyWobble = 1.0;

  state.hitstopTimer = 0.06;
  state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.5);
  state.lastAlertText = 'GULPED! PUNCH & KICK TO ESCAPE!';
  events.push({ type: 'dragon_swallow', x: d.x, z: d.z, intensity: 1 });
}

export function stepSimulation(
  state: GameSimState,
  layout: ForestLayout,
  input: PlayerInputState,
  rawDt: number,
  rand: () => number = Math.random,
): SimEvent[] {
  const events: SimEvent[] = [];
  const dt = clamp(rawDt, 0, 0.05);

  // Decay visual trauma, belly wobble, and hit flashes in real dt
  state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.4);
  state.player.hitFlashTimer = Math.max(0, state.player.hitFlashTimer - dt);
  state.dragon.hitFlashTimer = Math.max(0, state.dragon.hitFlashTimer - dt);
  state.dragon.bellyWobble = Math.max(0, state.dragon.bellyWobble - dt * 2.4);

  if (state.phase !== 'playing') {
    if (state.phase === 'title') {
      stepAmbientDragonPatrol(state.dragon, layout, dt);
    }
    return events;
  }

  // Handle brief defeat beat before showing Game Over modal
  if (state.outcome === 'defeat') {
    state.defeatDelayTimer -= dt;
    state.dragon.jawOpen = clamp(state.dragon.jawOpen - dt * 2, 0.1, 1);
    if (state.defeatDelayTimer <= 0) {
      state.phase = 'gameover';
    }
    return events;
  }

  if (state.outcome === 'victory') {
    state.phase = 'gameover';
    return events;
  }

  // Simulation hitstop pauses physics briefly on heavy impact
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  state.elapsed += dt;
  state.threatTier = computeThreatTier(state.berriesCollected, state.elapsed);

  const p = state.player;
  const d = state.dragon;

  // Special Swallowed Struggle Loop: player punches & kicks to escape while taking 5 HP/sec ticks
  // and dealing 5 damage per strike to the 1000-HP dragon!
  if (p.swallowed) {
    p.x = d.x;
    p.z = d.z;
    p.struggleCooldown = Math.max(0, p.struggleCooldown - dt);
    p.escapeProgress = Math.max(0, p.escapeProgress - dt * 4.5);
    d.wingPhase += dt * 5.2;
    d.tailPhase += dt * 5.8;
    d.jawOpen = 0.08 + d.bellyWobble * 0.25;
    state.lastAlertText = 'GULPED! PUNCH & KICK TO ESCAPE!';

    // Digesting tick: deals 5 damage to player per tick interval
    p.digestTickTimer -= dt;
    if (p.digestTickTimer <= 0) {
      p.digestTickTimer += GAME_CONSTANTS.DIGEST_TICK_INTERVAL;
      p.hp = Math.max(0, p.hp - GAME_CONSTANTS.DIGEST_TICK_DAMAGE);
      d.bellyWobble = Math.max(d.bellyWobble, 0.45);
      events.push({ type: 'digest_tick', x: d.x, z: d.z, intensity: 0.45 });

      if (p.hp <= 0) {
        state.outcome = 'defeat';
        state.defeatDelayTimer = 0.55;
        events.push({ type: 'defeat', x: d.x, z: d.z, intensity: 1 });
        return events;
      }
    }

    // Punch or Kick input (Space/dashJustPressed acts as Punch shortcut)
    const didPunch = Boolean(input.punchJustPressed || input.dashJustPressed);
    const didKick = Boolean(input.kickJustPressed);

    if ((didPunch || didKick) && p.struggleCooldown <= 0) {
      p.struggleCooldown = 0.09;
      const gain = didKick ? GAME_CONSTANTS.KICK_ESCAPE_GAIN : GAME_CONSTANTS.PUNCH_ESCAPE_GAIN;
      p.escapeProgress = Math.min(100, p.escapeProgress + gain);
      // Dragon takes 5 damage per strike while digesting
      d.hp = Math.max(0, d.hp - GAME_CONSTANTS.STRUGGLE_DRAGON_DAMAGE);
      d.hitFlashTimer = 0.14;
      d.bellyWobble = 1.0;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.22);
      events.push({ type: didKick ? 'kick' : 'punch', x: d.x, z: d.z, intensity: 0.7 });

      if (p.escapeProgress >= 100) {
        p.swallowed = false;
        p.escapeProgress = 0;
        p.invulnTimer = GAME_CONSTANTS.PLAYER_INVULN_DURATION + 0.4;
        p.stamina = Math.min(p.maxStamina, p.stamina + 45);

        const outX = Math.sin(d.facing);
        const outZ = Math.cos(d.facing);
        const popPos = resolveCircleObstacles(
          d.x + outX * 3.8,
          d.z + outZ * 3.8,
          GAME_CONSTANTS.PLAYER_RADIUS,
          layout.obstacles,
          layout.arenaRadius,
        );
        p.x = popPos.x;
        p.z = popPos.z;
        p.vx = outX * 11;
        p.vz = outZ * 11;
        p.scaleX = 0.8;
        p.scaleY = 1.28;

        const dragonStaggered = d.hp <= 0;
        if (dragonStaggered) {
          d.hp = d.maxHp;
          state.score += 400;
        } else {
          state.score += 75;
        }

        d.state = 'recovery';
        d.stateTimer = 0;
        d.stateDuration = dragonStaggered ? 4.5 : 2.5;
        d.attackCooldown = 2.6;
        d.jawOpen = 0.95;
        d.playerSpotted = false;
        state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.45);
        state.lastAlertText = '';
        events.push({ type: 'escape_pop', x: p.x, z: p.z, intensity: 1 });
      }
    }

    stepEmberPuffs(state, layout, dt, events);
    return events;
  }

  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);

  if (input.dashJustPressed) {
    p.dashBuffer = 0.13;
  } else {
    p.dashBuffer = Math.max(0, p.dashBuffer - dt);
  }

  // Normalize movement vector
  let mx = input.moveX;
  let mz = input.moveZ;
  const mLen = Math.hypot(mx, mz);
  if (mLen > 0.01) {
    mx /= mLen;
    mz /= mLen;
  } else {
    mx = 0;
    mz = 0;
  }

  // Trigger buffered dash if ready
  if (
    p.dashBuffer > 0 &&
    p.dashTimer <= 0 &&
    p.dashCooldown <= 0 &&
    p.stamina >= GAME_CONSTANTS.PLAYER_DASH_COST
  ) {
    p.dashBuffer = 0;
    p.dashTimer = GAME_CONSTANTS.PLAYER_DASH_DURATION;
    p.dashCooldown = GAME_CONSTANTS.PLAYER_DASH_COOLDOWN;
    p.stamina = Math.max(0, p.stamina - GAME_CONSTANTS.PLAYER_DASH_COST);
    if (mLen > 0.01) {
      p.dashDirX = mx;
      p.dashDirZ = mz;
    } else {
      p.dashDirX = Math.sin(p.facing);
      p.dashDirZ = Math.cos(p.facing);
    }
    p.facing = Math.atan2(p.dashDirX, p.dashDirZ);
    p.scaleX = 0.82;
    p.scaleY = 1.24;
    events.push({ type: 'dash', x: p.x, z: p.z, intensity: 0.6 });
  }

  // Move player
  const prevX = p.x;
  const prevZ = p.z;
  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.vx = p.dashDirX * GAME_CONSTANTS.PLAYER_DASH_SPEED;
    p.vz = p.dashDirZ * GAME_CONSTANTS.PLAYER_DASH_SPEED;
  } else {
    p.stamina = Math.min(p.maxStamina, p.stamina + GAME_CONSTANTS.PLAYER_STAMINA_REGEN * dt);
    const targetVx = mx * GAME_CONSTANTS.PLAYER_SPEED;
    const targetVz = mz * GAME_CONSTANTS.PLAYER_SPEED;
    const accel = mLen > 0.01 ? 15 : 12;
    const blend = 1 - Math.exp(-accel * dt);
    p.vx += (targetVx - p.vx) * blend;
    p.vz += (targetVz - p.vz) * blend;
    if (mLen > 0.01) {
      const targetFacing = Math.atan2(mx, mz);
      p.facing = lerpAngle(p.facing, targetFacing, 1 - Math.exp(-16 * dt));
    }
  }

  const nextPos = resolveCircleObstacles(
    p.x + p.vx * dt,
    p.z + p.vz * dt,
    GAME_CONSTANTS.PLAYER_RADIUS,
    layout.obstacles,
    layout.arenaRadius,
  );
  p.x = nextPos.x;
  p.z = nextPos.z;

  const movedDist = distance2D(prevX, prevZ, p.x, p.z);
  const prevStepBucket = Math.floor(p.walkDistance / 1.85);
  p.walkDistance += movedDist;
  const nextStepBucket = Math.floor(p.walkDistance / 1.85);
  if (nextStepBucket > prevStepBucket && p.dashTimer <= 0) {
    events.push({ type: 'step', x: p.x, z: p.z, intensity: 0.25 });
  }

  // Smooth squash-and-stretch recovery
  const scaleBlend = 1 - Math.exp(-12 * dt);
  p.scaleX += (1 - p.scaleX) * scaleBlend;
  p.scaleY += (1 - p.scaleY) * scaleBlend;

  p.hiddenInFern = isPlayerHiddenInFern(p.x, p.z, layout.ferns) && p.dashTimer <= 0;

  // Check sunberry pickups
  let activeCount = 0;
  for (const berry of state.berries) {
    if (berry.collected) continue;
    activeCount++;
    if (distance2D(p.x, p.z, berry.x, berry.z) <= GAME_CONSTANTS.PLAYER_RADIUS + 0.95) {
      berry.collected = true;
      activeCount--;
      state.berriesCollected += 1;
      const nearDragonBonus = distance2D(p.x, p.z, state.dragon.x, state.dragon.z) < 14 ? 50 : 0;
      state.score += 100 + nearDragonBonus;
      p.stamina = Math.min(p.maxStamina, p.stamina + 35);
      p.scaleX = 0.86;
      p.scaleY = 1.18;
      events.push({ type: 'pickup', x: berry.x, z: berry.z, intensity: 0.8 });

      // Every 4 berries restores +40 HP if damaged
      if (state.berriesCollected % 4 === 0 && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + GAME_CONSTANTS.BERRY_HEAL_AMOUNT);
        events.push({ type: 'heal', x: p.x, z: p.z, intensity: 0.9 });
      }

      if (state.berriesCollected >= state.berriesTarget) {
        state.outcome = 'victory';
        state.phase = 'gameover';
        state.score += Math.round(p.hp * 4 + Math.max(0, 240 - state.elapsed) * 5);
        events.push({ type: 'victory', x: p.x, z: p.z, intensity: 1 });
        return events;
      }
    }
  }

  // Keep enough berries spawned across the sprawling maze
  const remainingNeeded = state.berriesTarget - state.berriesCollected;
  const desiredActive = Math.min(GAME_CONSTANTS.ACTIVE_BERRIES, remainingNeeded);
  if (activeCount < desiredActive) {
    state.berries = state.berries.filter((b) => !b.collected);
    while (state.berries.length < desiredActive) {
      state.berries.push(
        spawnSingleSunberry(layout, state.berries, p.x, p.z, state.nextEntityId++, rand),
      );
    }
  }

  // Step Dragon AI (graph-guided patrol + true directional vision cone + LOS!)
  stepDragonAI(state, layout, dt, events, rand);

  // Step Ember Puffs
  stepEmberPuffs(state, layout, dt, events);

  // Passive survival score tick
  state.score += dt * 5;

  return events;
}

function stepAmbientDragonPatrol(
  dragon: DragonSim,
  layout: ForestLayout,
  dt: number,
): void {
  dragon.wingPhase += dt * 3.8;
  dragon.tailPhase += dt * 3.2;
  const wp = layout.waypoints[dragon.waypointIndex % layout.waypoints.length];
  const dx = wp.x - dragon.x;
  const dz = wp.z - dragon.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 2.2) {
    dragon.waypointIndex = (dragon.waypointIndex + 1) % layout.waypoints.length;
  } else {
    const speed = 4.2;
    dragon.x += (dx / dist) * speed * dt;
    dragon.z += (dz / dist) * speed * dt;
    dragon.facing = lerpAngle(dragon.facing, Math.atan2(dx, dz), 1 - Math.exp(-5 * dt));
  }
  dragon.y = Math.max(0, Math.sin(dragon.wingPhase * 0.5) * 0.15);
  dragon.jawOpen = 0.14 + Math.sin(dragon.tailPhase) * 0.05;
}

function chooseNextPatrolNode(
  dragon: DragonSim,
  layout: ForestLayout,
  rand: () => number,
): number {
  const cur = layout.nodes[dragon.targetNodeId] ?? layout.nodes[0];
  // Avoid entering the player's cottage spawn dead-end while casually patrolling
  const valid = cur.neighbors.filter((nid) => !layout.nodes[nid]?.isSpawnHouse);
  const pool = valid.length > 0 ? valid : cur.neighbors;
  const forward = pool.filter((nid) => nid !== dragon.prevNodeId);
  const choices = forward.length > 0 ? forward : pool;
  if (choices.length === 0) return cur.id;
  return choices[Math.floor(rand() * choices.length)];
}

function stepDragonAI(
  state: GameSimState,
  layout: ForestLayout,
  dt: number,
  events: SimEvent[],
  rand: () => number,
): void {
  const d = state.dragon;
  const p = state.player;
  const speeds = getDragonSpeeds(state.threatTier);

  d.attackCooldown = Math.max(0, d.attackCooldown - dt);
  d.stateTimer += dt;
  d.wingPhase += dt * (d.state === 'windup_swoop' || d.state === 'swoop' ? 12.5 : 4.5);
  d.tailPhase += dt * 4.2;

  const toPlayerX = p.x - d.x;
  const toPlayerZ = p.z - d.z;
  const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
  const inOpeningGrace = state.elapsed < GAME_CONSTANTS.OPENING_GRACE_SECONDS;

  // True directional vision cone + wall-blocked line-of-sight check!
  const spottedNow =
    !inOpeningGrace && canDragonSeePlayer(d, p, state.threatTier, layout.obstacles);
  d.playerSpotted = spottedNow;

  d.telegraphType = 'none';
  d.telegraphProgress = 0;
  state.lastAlertText = '';

  switch (d.state) {
    case 'patrol': {
      d.y += (0 - d.y) * (1 - Math.exp(-10 * dt));
      d.jawOpen += (0.12 - d.jawOpen) * (1 - Math.exp(-8 * dt));

      const targetNode = layout.nodes[d.targetNodeId] ?? layout.nodes[0];
      const dx = targetNode.x - d.x;
      const dz = targetNode.z - d.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 2.6 || d.stateTimer > 12) {
        const nextId = chooseNextPatrolNode(d, layout, rand);
        d.prevNodeId = d.currentNodeId;
        d.currentNodeId = d.targetNodeId;
        d.targetNodeId = nextId;
        d.stateTimer = 0;
      } else {
        d.vx = (dx / dist) * speeds.patrol;
        d.vz = (dz / dist) * speeds.patrol;
        const resolved = resolveCircleObstacles(
          d.x + d.vx * dt,
          d.z + d.vz * dt,
          GAME_CONSTANTS.DRAGON_RADIUS,
          layout.obstacles,
          layout.arenaRadius,
        );
        d.x = resolved.x;
        d.z = resolved.z;
        // Subtle natural scanning sway while patrolling down trails so the ground vision cone feels alive
        const scanSway = Math.sin(state.elapsed * 1.4) * 0.16;
        d.facing = lerpAngle(
          d.facing,
          Math.atan2(dx, dz) + scanSway,
          1 - Math.exp(-6 * dt),
        );
      }

      if (spottedNow) {
        d.state = 'stalk';
        d.stateTimer = 0;
        d.lastSeenX = p.x;
        d.lastSeenZ = p.z;
        d.loseSightTimer = 0;
      }
      break;
    }

    case 'stalk': {
      d.y += (0 - d.y) * (1 - Math.exp(-10 * dt));
      d.jawOpen += (0.28 - d.jawOpen) * (1 - Math.exp(-8 * dt));

      if (spottedNow) {
        d.lastSeenX = p.x;
        d.lastSeenZ = p.z;
        d.loseSightTimer = 0;
      } else {
        // Player broke line of sight (behind maze wall, outside cone, or hid in fern)
        d.loseSightTimer += dt;
        const distToLastSeen = distance2D(d.x, d.z, d.lastSeenX, d.lastSeenZ);
        if (d.loseSightTimer >= 2.6 || distToLastSeen < 2.4) {
          // Dragon lost the player and returns to patrolling the nearest looping trail!
          const nearest = findNearestMazeNodeId(d.x, d.z, layout.nodes, true);
          d.currentNodeId = nearest;
          d.prevNodeId = nearest;
          d.targetNodeId = chooseNextPatrolNode(d, layout, rand);
          d.state = 'patrol';
          d.stateTimer = 0;
          d.loseSightTimer = 0;
          break;
        }
      }

      const goalX = spottedNow ? p.x : d.lastSeenX;
      const goalZ = spottedNow ? p.z : d.lastSeenZ;
      const gx = goalX - d.x;
      const gz = goalZ - d.z;
      const gDist = Math.hypot(gx, gz);

      if (gDist > 0.1) {
        d.vx = (gx / gDist) * speeds.stalk;
        d.vz = (gz / gDist) * speeds.stalk;
        const resolved = resolveCircleObstacles(
          d.x + d.vx * dt,
          d.z + d.vz * dt,
          GAME_CONSTANTS.DRAGON_RADIUS,
          layout.obstacles,
          layout.arenaRadius,
        );
        d.x = resolved.x;
        d.z = resolved.z;
        d.facing = lerpAngle(d.facing, Math.atan2(gx, gz), 1 - Math.exp(-8 * dt));
      }

      // Only initiate ranged/lunge attacks when the dragon ACTUALLY sees the player!
      if (spottedNow && d.attackCooldown <= 0) {
        const roll = rand();
        if (distToPlayer < 10.5) {
          // Policy 1: Line-of-Sight Chomp Lunge -> Swallow grab!
          d.state = 'windup_lunge';
          d.stateTimer = 0;
          d.stateDuration = 0.62;
          d.telegraphType = 'lunge';
          d.telegraphProgress = 0;
          state.lastAlertText = 'CHOMP INCOMING!';
          d.lungeDirX = distToPlayer > 0.01 ? toPlayerX / distToPlayer : Math.sin(d.facing);
          d.lungeDirZ = distToPlayer > 0.01 ? toPlayerZ / distToPlayer : Math.cos(d.facing);
          d.chompHitApplied = false;
          events.push({ type: 'dragon_telegraph_lunge', x: d.x, z: d.z, intensity: 0.7 });
        } else if (distToPlayer < 19.5 && (roll < 0.52 || state.threatTier === 'curious')) {
          // Policy 2: Aerial Swoop Slam
          d.state = 'windup_swoop';
          d.stateTimer = 0;
          d.stateDuration = 0.85;
          d.telegraphType = 'swoop';
          d.telegraphProgress = 0;
          state.lastAlertText = 'DRAGON SWOOP!';
          d.targetX = p.x;
          d.targetZ = p.z;
          d.swoopHitApplied = false;
          events.push({ type: 'dragon_telegraph_swoop', x: p.x, z: p.z, intensity: 0.8 });
        } else if (state.threatTier !== 'curious' && distToPlayer < 22) {
          // Policy 3: Bouncy Ember Puff Barrage
          d.state = 'windup_puff';
          d.stateTimer = 0;
          d.stateDuration = 0.58;
          d.telegraphType = 'puff';
          d.telegraphProgress = 0;
          state.lastAlertText = 'EMBER PUFFS!';
          d.lungeDirX = distToPlayer > 0.01 ? toPlayerX / distToPlayer : Math.sin(d.facing);
          d.lungeDirZ = distToPlayer > 0.01 ? toPlayerZ / distToPlayer : Math.cos(d.facing);
          events.push({ type: 'dragon_telegraph_lunge', x: d.x, z: d.z, intensity: 0.55 });
        }
      }

      // Direct grab if scout runs right into dragon's snout
      if (
        spottedNow &&
        distToPlayer < GAME_CONSTANTS.DRAGON_RADIUS + GAME_CONSTANTS.PLAYER_RADIUS * 0.85
      ) {
        swallowPlayer(state, events);
      }
      break;
    }

    case 'windup_lunge': {
      d.telegraphType = 'lunge';
      d.telegraphProgress = clamp(d.stateTimer / d.stateDuration, 0, 1);
      state.lastAlertText = 'CHOMP INCOMING!';

      if (d.telegraphProgress < 0.55 && spottedNow && distToPlayer > 0.1) {
        d.lungeDirX = toPlayerX / distToPlayer;
        d.lungeDirZ = toPlayerZ / distToPlayer;
      }
      d.facing = lerpAngle(d.facing, Math.atan2(d.lungeDirX, d.lungeDirZ), 1 - Math.exp(-14 * dt));
      d.jawOpen = 0.25 + d.telegraphProgress * 0.85;
      d.y = Math.sin(d.telegraphProgress * Math.PI) * 0.55;

      if (d.stateTimer >= d.stateDuration) {
        d.state = 'lunge';
        d.stateTimer = 0;
        d.stateDuration = 0.46;
        events.push({ type: 'dragon_chomp', x: d.x, z: d.z, intensity: 0.9 });
      }
      break;
    }

    case 'lunge': {
      const progress = clamp(d.stateTimer / d.stateDuration, 0, 1);
      const lungeSpeed = speeds.lunge * (1 - progress * 0.3);
      const resolved = resolveCircleObstacles(
        d.x + d.lungeDirX * lungeSpeed * dt,
        d.z + d.lungeDirZ * lungeSpeed * dt,
        GAME_CONSTANTS.DRAGON_RADIUS,
        layout.obstacles,
        layout.arenaRadius,
      );
      d.x = resolved.x;
      d.z = resolved.z;
      d.y = 0;
      d.jawOpen = progress < 0.6 ? 1.05 : Math.max(0.05, 1.05 - (progress - 0.6) * 2.6);

      const snoutX = d.x + d.lungeDirX * 1.4;
      const snoutZ = d.z + d.lungeDirZ * 1.4;
      if (!d.chompHitApplied && distance2D(p.x, p.z, snoutX, snoutZ) < 2.35) {
        d.chompHitApplied = true;
        swallowPlayer(state, events);
        break;
      }

      if (d.stateTimer >= d.stateDuration) {
        d.state = 'recovery';
        d.stateTimer = 0;
        d.stateDuration = 0.72;
        d.attackCooldown = speeds.cooldown;
      }
      break;
    }

    case 'windup_swoop': {
      d.telegraphType = 'swoop';
      d.telegraphProgress = clamp(d.stateTimer / d.stateDuration, 0, 1);
      state.lastAlertText = 'DRAGON SWOOP!';

      if (d.telegraphProgress < 0.45 && spottedNow) {
        const track = 1 - Math.exp(-5.5 * dt);
        d.targetX += (p.x - d.targetX) * track;
        d.targetZ += (p.z - d.targetZ) * track;
      }

      // Rise into the air and glide halfway toward target
      d.y = Math.sin(d.telegraphProgress * Math.PI * 0.5) * 9.5;
      const glide = 1 - Math.exp(-2.8 * dt);
      d.x += (d.targetX - d.x) * glide;
      d.z += (d.targetZ - d.z) * glide;
      d.facing = lerpAngle(
        d.facing,
        Math.atan2(d.targetX - d.x, d.targetZ - d.z),
        1 - Math.exp(-10 * dt),
      );
      d.jawOpen = 0.45 + d.telegraphProgress * 0.5;

      if (d.stateTimer >= d.stateDuration) {
        d.state = 'swoop';
        d.stateTimer = 0;
        d.stateDuration = 0.32;
      }
      break;
    }

    case 'swoop': {
      d.telegraphType = 'swoop';
      d.telegraphProgress = 1;
      const progress = clamp(d.stateTimer / d.stateDuration, 0, 1);
      const diveBlend = 1 - Math.exp(-16 * dt);
      d.x += (d.targetX - d.x) * diveBlend;
      d.z += (d.targetZ - d.z) * diveBlend;
      d.y = (1 - progress * progress) * 9.5;
      d.jawOpen = 0.95;

      if (progress >= 0.88 && !d.swoopHitApplied) {
        d.swoopHitApplied = true;
        d.y = 0;
        const resolved = resolveCircleObstacles(
          d.x,
          d.z,
          GAME_CONSTANTS.DRAGON_RADIUS,
          layout.obstacles,
          layout.arenaRadius,
        );
        d.x = resolved.x;
        d.z = resolved.z;
        state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.45);
        events.push({ type: 'dragon_slam', x: d.x, z: d.z, intensity: 1 });

        if (distance2D(p.x, p.z, d.x, d.z) < 3.45) {
          damagePlayer(state, d.x, d.z, GAME_CONSTANTS.SWOOP_DAMAGE, events);
        }
      }

      if (d.stateTimer >= d.stateDuration) {
        d.y = 0;
        d.state = 'recovery';
        d.stateTimer = 0;
        d.stateDuration = 0.85;
        d.attackCooldown = speeds.cooldown + 0.35;
      }
      break;
    }

    case 'windup_puff': {
      d.telegraphType = 'puff';
      d.telegraphProgress = clamp(d.stateTimer / d.stateDuration, 0, 1);
      state.lastAlertText = 'EMBER PUFFS!';
      if (spottedNow && distToPlayer > 0.1) {
        d.lungeDirX = toPlayerX / distToPlayer;
        d.lungeDirZ = toPlayerZ / distToPlayer;
      }
      d.facing = lerpAngle(d.facing, Math.atan2(d.lungeDirX, d.lungeDirZ), 1 - Math.exp(-12 * dt));
      d.jawOpen = 0.2 + d.telegraphProgress * 0.7;

      if (d.stateTimer >= d.stateDuration) {
        const baseAngle = Math.atan2(d.lungeDirX, d.lungeDirZ);
        const count = state.threatTier === 'frenzied' ? 4 : 3;
        const spread = 0.32;
        const startOffset = -((count - 1) * spread) / 2;
        for (let i = 0; i < count; i++) {
          const a = baseAngle + startOffset + i * spread;
          const speed = state.threatTier === 'frenzied' ? 11.2 : 9.6;
          state.embers.push({
            id: state.nextEntityId++,
            x: d.x + Math.sin(a) * 1.9,
            z: d.z + Math.cos(a) * 1.9,
            vx: Math.sin(a) * speed,
            vz: Math.cos(a) * speed,
            age: 0,
            maxAge: 2.9,
            radius: 0.62,
            active: true,
          });
        }
        events.push({ type: 'dragon_puff', x: d.x, z: d.z, intensity: 0.75 });
        d.state = 'recovery';
        d.stateTimer = 0;
        d.stateDuration = 0.65;
        d.attackCooldown = speeds.cooldown;
      }
      break;
    }

    case 'recovery': {
      d.y += (0 - d.y) * (1 - Math.exp(-12 * dt));
      d.jawOpen = 0.18 + Math.sin(d.stateTimer * 14) * 0.08;
      if (d.stateTimer >= d.stateDuration) {
        if (spottedNow) {
          d.state = 'stalk';
          d.lastSeenX = p.x;
          d.lastSeenZ = p.z;
          d.loseSightTimer = 0;
        } else {
          const nearest = findNearestMazeNodeId(d.x, d.z, layout.nodes, true);
          d.currentNodeId = nearest;
          d.prevNodeId = nearest;
          d.targetNodeId = chooseNextPatrolNode(d, layout, rand);
          d.state = 'patrol';
        }
        d.stateTimer = 0;
      }
      break;
    }
  }
}

function stepEmberPuffs(
  state: GameSimState,
  layout: ForestLayout,
  dt: number,
  events: SimEvent[],
): void {
  const p = state.player;
  for (const e of state.embers) {
    if (!e.active) continue;
    e.age += dt;
    e.x += e.vx * dt;
    e.z += e.vz * dt;

    if (e.age >= e.maxAge || Math.hypot(e.x, e.z) > layout.arenaRadius) {
      e.active = false;
      continue;
    }

    // Bounce/fizzle on maze trees, boulders, & cottage
    for (const ob of layout.obstacles) {
      if (distance2D(e.x, e.z, ob.x, ob.z) < ob.radius + e.radius * 0.75) {
        e.active = false;
        break;
      }
    }
    if (!e.active) continue;

    if (distance2D(e.x, e.z, p.x, p.z) < e.radius + GAME_CONSTANTS.PLAYER_RADIUS) {
      e.active = false;
      damagePlayer(state, e.x, e.z, GAME_CONSTANTS.EMBER_DAMAGE, events);
    }
  }

  if (state.embers.length > 24) {
    state.embers = state.embers.filter((e) => e.active);
  }
}

export function formatSurvivalTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function mergeBestRecords(
  prev: BestRecords,
  berriesCollected: number,
  score: number,
  elapsed: number,
  outcome: GameSimState['outcome'],
): BestRecords {
  const roundedScore = Math.round(score);
  const roundedTime = Math.round(elapsed);
  const bestBerries = Math.max(prev.bestBerries, berriesCollected);
  const bestScore = Math.max(prev.bestScore, roundedScore);
  let bestTimeSeconds = prev.bestTimeSeconds;
  if (outcome === 'victory') {
    bestTimeSeconds =
      bestTimeSeconds === null ? roundedTime : Math.min(bestTimeSeconds, roundedTime);
  }
  return { bestBerries, bestTimeSeconds, bestScore };
}
