import {
  BestRecords,
  DragonSim,
  EmberPuff,
  FernBush,
  ForestLayout,
  GAME_CONSTANTS,
  GameSimState,
  Obstacle,
  PlayerInputState,
  SimEvent,
  Sunberry,
  ThreatTier,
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

export function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * clamp(alpha, 0, 1);
}

export function computeThreatTier(berriesCollected: number, elapsed: number): ThreatTier {
  if (berriesCollected >= 8 || elapsed >= 75) return 'frenzied';
  if (berriesCollected >= 4 || elapsed >= 32) return 'hungry';
  return 'curious';
}

export function getDragonDetectionRadius(tier: ThreatTier, hiddenInFern: boolean): number {
  const base = tier === 'frenzied' ? 21.5 : tier === 'hungry' ? 18.0 : 14.5;
  return hiddenInFern ? base * 0.32 : base;
}

export function getDragonSpeeds(tier: ThreatTier): {
  patrol: number;
  stalk: number;
  lunge: number;
  cooldown: number;
} {
  if (tier === 'frenzied') {
    return { patrol: 6.2, stalk: 6.45, lunge: 18.2, cooldown: 1.55 };
  }
  if (tier === 'hungry') {
    return { patrol: 5.3, stalk: 5.75, lunge: 16.4, cooldown: 2.05 };
  }
  return { patrol: 4.5, stalk: 5.05, lunge: 14.8, cooldown: 2.6 };
}

export function generateForestLayout(seed = 20261230): ForestLayout {
  const rand = mulberry32(seed);
  const arenaRadius = GAME_CONSTANTS.ARENA_RADIUS;
  const obstacles: Obstacle[] = [];
  const ferns: FernBush[] = [];
  let idCounter = 1;

  // Center glade around (0, 0) radius 8.5 is open for player spawn (0, 3.5) and campfire at (0, -2.5)
  // Add campfire stump landmark at (0, -2.2) so player spawns facing it across clear path
  obstacles.push({
    id: idCounter++,
    kind: 'stump',
    x: 0,
    z: -2.2,
    radius: 1.25,
    scale: 1,
    rotation: 0.4,
  });

  // Ring of interior trees and boulders with generous navigable gaps (>= 3.6m between obstacle edges)
  const targetObstacles = 28;
  let attempts = 0;
  while (obstacles.length < targetObstacles && attempts < 600) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 9.5 + rand() * (arenaRadius - 13.0);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Keep player spawn corridor clear
    if (distance2D(x, z, 0, 3.5) < 5.5) continue;
    // Keep dragon spawn area clear
    if (distance2D(x, z, 0, -23) < 5.5) continue;

    const roll = rand();
    const kind: Obstacle['kind'] = roll < 0.62 ? 'tree' : roll < 0.9 ? 'boulder' : 'stump';
    const scale = 0.85 + rand() * 0.35;
    const radius = kind === 'tree' ? 1.15 * scale : kind === 'boulder' ? 1.45 * scale : 0.95 * scale;

    let overlaps = false;
    for (const other of obstacles) {
      const minClearance = radius + other.radius + 3.4;
      if (distance2D(x, z, other.x, other.z) < minClearance) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    obstacles.push({
      id: idCounter++,
      kind,
      x,
      z,
      radius,
      scale,
      rotation: rand() * Math.PI * 2,
    });
  }

  // Place 9 hiding fern thickets around mid-forest so the scout can always duck for cover
  const fernAngles = [0.2, 0.9, 1.6, 2.35, 3.05, 3.8, 4.5, 5.2, 5.85];
  for (let i = 0; i < fernAngles.length; i++) {
    const baseAngle = fernAngles[i];
    for (let tries = 0; tries < 25; tries++) {
      const a = baseAngle + (rand() - 0.5) * 0.35;
      const d = 10 + rand() * 16;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (distance2D(x, z, 0, 3.5) < 4.5) continue;
      let clear = true;
      for (const ob of obstacles) {
        if (distance2D(x, z, ob.x, ob.z) < ob.radius + 2.3) {
          clear = false;
          break;
        }
      }
      for (const f of ferns) {
        if (distance2D(x, z, f.x, f.z) < 6.5) {
          clear = false;
          break;
        }
      }
      if (clear) {
        ferns.push({
          id: idCounter++,
          x,
          z,
          radius: 2.05,
          rotation: rand() * Math.PI * 2,
        });
        break;
      }
    }
  }

  // Dragon patrol waypoints forming a smooth scenic loop around the woods
  const waypoints: Array<{ x: number; z: number }> = [];
  const wpCount = 8;
  for (let i = 0; i < wpCount; i++) {
    const a = -Math.PI / 2 + (i / wpCount) * Math.PI * 2;
    const r = 19 + (i % 2 === 0 ? 4 : -2);
    waypoints.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }

  // Dense natural perimeter pine grove outside the playable arena (no boxy walls!)
  const perimeterTrees: ForestLayout['perimeterTrees'] = [];
  const rings = [
    { rMin: arenaRadius + 1.4, rMax: arenaRadius + 4.5, count: 44 },
    { rMin: arenaRadius + 5.0, rMax: arenaRadius + 11.5, count: 62 },
    { rMin: arenaRadius + 12.0, rMax: arenaRadius + 21.0, count: 68 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const r = ring.rMin + rand() * (ring.rMax - ring.rMin);
      perimeterTrees.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        scale: 0.95 + rand() * 0.75,
        rotation: rand() * Math.PI * 2,
        tint: rand(),
      });
    }
  }

  return { arenaRadius, obstacles, ferns, waypoints, perimeterTrees };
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

  for (let pass = 0; pass < 2; pass++) {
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

export function spawnSingleSunberry(
  layout: ForestLayout,
  existing: Sunberry[],
  playerX: number,
  playerZ: number,
  id: number,
  rand: () => number,
): Sunberry {
  for (let tries = 0; tries < 120; tries++) {
    const angle = rand() * Math.PI * 2;
    const dist = 5.5 + rand() * (layout.arenaRadius - 9.0);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    if (distance2D(x, z, playerX, playerZ) < 6.5 && tries < 80) continue;

    let blocked = false;
    for (const ob of layout.obstacles) {
      if (distance2D(x, z, ob.x, ob.z) < ob.radius + 1.8) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    for (const b of existing) {
      if (!b.collected && distance2D(x, z, b.x, b.z) < 7.5) {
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

  // Fallback safe open point near glade edge
  return {
    id,
    x: 6.5,
    z: 0,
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

  // Place first berry directly ahead/visible from spawn so the player immediately sees an objective!
  berries.push({
    id: nextId++,
    x: 4.5,
    z: -4.2,
    collected: false,
    bobOffset: 0,
  });

  while (berries.length < GAME_CONSTANTS.ACTIVE_BERRIES) {
    berries.push(spawnSingleSunberry(layout, berries, 0, 3.5, nextId++, rand));
  }

  const player = {
    x: 0,
    z: 3.5,
    vx: 0,
    vz: 0,
    facing: Math.PI, // facing -Z toward campfire & open clearing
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

  const dragon: DragonSim = {
    x: -14,
    y: 0,
    z: -21,
    vx: 0,
    vz: 0,
    facing: Math.PI / 2,
    hp: GAME_CONSTANTS.DRAGON_MAX_HP,
    maxHp: GAME_CONSTANTS.DRAGON_MAX_HP,
    state: 'patrol',
    stateTimer: 0,
    stateDuration: 0,
    attackCooldown: 3.0,
    waypointIndex: 1,
    targetX: layout.waypoints[1]?.x ?? 14,
    targetZ: layout.waypoints[1]?.z ?? -18,
    lungeDirX: 0,
    lungeDirZ: 1,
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
    // Still animate ambient dragon patrol on title screen so the live world feels alive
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
  // and dealing 5 damage per strike to the dragon!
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

    // Punch or Kick input (also accept Space/dashJustPressed as a quick punch shortcut!)
    const didPunch = Boolean(input.punchJustPressed || input.dashJustPressed);
    const didKick = Boolean(input.kickJustPressed);

    if ((didPunch || didKick) && p.struggleCooldown <= 0) {
      p.struggleCooldown = 0.09;
      const gain = didKick ? GAME_CONSTANTS.KICK_ESCAPE_GAIN : GAME_CONSTANTS.PUNCH_ESCAPE_GAIN;
      p.escapeProgress = Math.min(100, p.escapeProgress + gain);
      // Dragon takes 5 damage when digesting the player and getting punched/kicked
      d.hp = Math.max(0, d.hp - GAME_CONSTANTS.STRUGGLE_DRAGON_DAMAGE);
      d.hitFlashTimer = 0.14;
      d.bellyWobble = 1.0;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.22);
      events.push({ type: didKick ? 'kick' : 'punch', x: d.x, z: d.z, intensity: 0.7 });

      // Break free once escape meter fills!
      if (p.escapeProgress >= 100) {
        p.swallowed = false;
        p.escapeProgress = 0;
        p.invulnTimer = GAME_CONSTANTS.PLAYER_INVULN_DURATION + 0.4;
        p.stamina = Math.min(p.maxStamina, p.stamina + 40);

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
          state.score += 200;
        } else {
          state.score += 75;
        }

        d.state = 'recovery';
        d.stateTimer = 0;
        d.stateDuration = dragonStaggered ? 4.2 : 2.4;
        d.attackCooldown = 2.6;
        d.jawOpen = 0.95;
        state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.45);
        state.lastAlertText = '';
        events.push({ type: 'escape_pop', x: p.x, z: p.z, intensity: 1 });
      }
    }

    // Keep stray embers updating while swallowed so they fizzle naturally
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
      const nearDragonBonus = distance2D(p.x, p.z, state.dragon.x, state.dragon.z) < 11 ? 50 : 0;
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
        state.score += Math.round(p.hp * 4 + Math.max(0, 180 - state.elapsed) * 5);
        events.push({ type: 'victory', x: p.x, z: p.z, intensity: 1 });
        return events;
      }
    }
  }

  // Keep enough berries spawned on the map up to remaining target
  const remainingNeeded = state.berriesTarget - state.berriesCollected;
  const desiredActive = Math.min(GAME_CONSTANTS.ACTIVE_BERRIES, remainingNeeded);
  if (activeCount < desiredActive) {
    // Clean collected entries before spawning new one
    state.berries = state.berries.filter((b) => !b.collected);
    while (state.berries.length < desiredActive) {
      state.berries.push(
        spawnSingleSunberry(layout, state.berries, p.x, p.z, state.nextEntityId++, rand),
      );
    }
  }

  // Step Dragon AI
  stepDragonAI(state, layout, dt, events, rand);

  // Step Ember Puffs
  stepEmberPuffs(state, layout, dt, events);

  // Passive survival score tick (10 pts/sec reflected smoothly)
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
  const detectRadius = getDragonDetectionRadius(state.threatTier, p.hiddenInFern);
  const inOpeningGrace = state.elapsed < GAME_CONSTANTS.OPENING_GRACE_SECONDS;

  d.telegraphType = 'none';
  d.telegraphProgress = 0;
  state.lastAlertText = '';

  switch (d.state) {
    case 'patrol': {
      d.y += (0 - d.y) * (1 - Math.exp(-10 * dt));
      d.jawOpen += (0.12 - d.jawOpen) * (1 - Math.exp(-8 * dt));

      const wp = layout.waypoints[d.waypointIndex % layout.waypoints.length];
      const dx = wp.x - d.x;
      const dz = wp.z - d.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.6) {
        d.waypointIndex = (d.waypointIndex + 1) % layout.waypoints.length;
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
        d.facing = lerpAngle(d.facing, Math.atan2(dx, dz), 1 - Math.exp(-6 * dt));
      }

      if (!inOpeningGrace && distToPlayer < detectRadius) {
        d.state = 'stalk';
        d.stateTimer = 0;
      }
      break;
    }

    case 'stalk': {
      d.y += (0 - d.y) * (1 - Math.exp(-10 * dt));
      d.jawOpen += (0.28 - d.jawOpen) * (1 - Math.exp(-8 * dt));

      // Lose player if they duck into a fern bush and stay out of sniff range
      if (distToPlayer > detectRadius * 1.35) {
        d.state = 'patrol';
        d.stateTimer = 0;
        break;
      }

      if (distToPlayer > 0.1) {
        d.vx = (toPlayerX / distToPlayer) * speeds.stalk;
        d.vz = (toPlayerZ / distToPlayer) * speeds.stalk;
        const resolved = resolveCircleObstacles(
          d.x + d.vx * dt,
          d.z + d.vz * dt,
          GAME_CONSTANTS.DRAGON_RADIUS,
          layout.obstacles,
          layout.arenaRadius,
        );
        d.x = resolved.x;
        d.z = resolved.z;
        d.facing = lerpAngle(d.facing, Math.atan2(toPlayerX, toPlayerZ), 1 - Math.exp(-8 * dt));
      }

      // Choose among 3 distinct attack policies when cooldown is ready
      if (d.attackCooldown <= 0) {
        const roll = rand();
        if (distToPlayer < 9.8) {
          // Policy 1: Line-of-Sight Chomp Lunge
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
        } else if (state.threatTier !== 'curious' && distToPlayer < 21) {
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
      if (distToPlayer < GAME_CONSTANTS.DRAGON_RADIUS + GAME_CONSTANTS.PLAYER_RADIUS * 0.85) {
        swallowPlayer(state, events);
      }
      break;
    }

    case 'windup_lunge': {
      d.telegraphType = 'lunge';
      d.telegraphProgress = clamp(d.stateTimer / d.stateDuration, 0, 1);
      state.lastAlertText = 'CHOMP INCOMING!';

      // Track player during first half of windup, then lock aim so dodge is fair & skill-based
      if (d.telegraphProgress < 0.55 && distToPlayer > 0.1) {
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
      // Snapping jaw animation
      d.jawOpen = progress < 0.6 ? 1.05 : Math.max(0.05, 1.05 - (progress - 0.6) * 2.6);

      // Chomp grab hitbox slightly ahead of dragon snout -> swallows the player!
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

      // Follow target loosely during first 45% then lock landing zone for fair evasion
      if (d.telegraphProgress < 0.45) {
        const track = 1 - Math.exp(-5.5 * dt);
        d.targetX += (p.x - d.targetX) * track;
        d.targetZ += (p.z - d.targetZ) * track;
      }
      // Clamp landing spot within arena
      const tDist = Math.hypot(d.targetX, d.targetZ);
      if (tDist > layout.arenaRadius - 2.5) {
        d.targetX = (d.targetX / tDist) * (layout.arenaRadius - 2.5);
        d.targetZ = (d.targetZ / tDist) * (layout.arenaRadius - 2.5);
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
      if (distToPlayer > 0.1) {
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
        d.state = distToPlayer < detectRadius * 1.2 ? 'stalk' : 'patrol';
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

    // Bounce/fizzle on trees & boulders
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
