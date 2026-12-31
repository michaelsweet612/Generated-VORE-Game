import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDragonSeePlayer,
  castVisionRay,
  computeThreatTier,
  createInitialSimState,
  formatSurvivalTime,
  generateForestLayout,
  getDragonDetectionRadius,
  hasLineOfSight,
  isPlayerHiddenInFern,
  mergeBestRecords,
  mulberry32,
  resolveCircleObstacles,
  stepSimulation,
} from './rules';
import { GAME_CONSTANTS } from './types';

test('massive forest maze has looping paths, zero forest dead ends, and exactly 1 dead end at the spawn house', () => {
  const layout = generateForestLayout(20261230);
  assert.ok(layout.worldHalfWidth >= 80, 'map should be vastly larger than the old 33m glade');
  assert.equal(layout.nodes.length, GAME_CONSTANTS.MAZE_COLS * GAME_CONSTANTS.MAZE_ROWS + 1);
  assert.ok(layout.obstacles.length > 200, 'maze walls should be densely populated');
  assert.ok(layout.ferns.length >= 16, 'should place hiding ferns across the big maze');

  // Verify 100% connectivity via BFS from spawn house node
  const spawnNode = layout.nodes.find((n) => n.isSpawnHouse);
  assert.ok(spawnNode, 'must include the spawn house node');
  const visited = new Set<number>([spawnNode.id]);
  const queue = [spawnNode.id];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nb of layout.nodes[cur].neighbors) {
      if (!visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }
  assert.equal(visited.size, layout.nodes.length, 'every pathway in the maze must connect');

  // Verify ONLY ONE dead end exists on the entire map, and it is the spawn house!
  const deadEnds = layout.nodes.filter((n) => n.neighbors.length <= 1);
  assert.equal(deadEnds.length, 1, 'there must be exactly one dead end on the entire map');
  assert.equal(deadEnds[0].isSpawnHouse, true, 'the single dead end must be the spawn house');

  // Verify player spawns clear of obstacles facing open north path
  for (const ob of layout.obstacles) {
    const distFromSpawn = Math.hypot(ob.x - layout.spawnPos.x, ob.z - layout.spawnPos.z);
    assert.ok(
      distFromSpawn >= ob.radius + GAME_CONSTANTS.PLAYER_RADIUS + 1.5,
      `obstacle ${ob.id} too close to player spawn`,
    );
  }
});

test('game starts with 200 player HP and 1000 dragon HP and survives opening seconds with zero input', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  assert.equal(state.player.hp, 200);
  assert.equal(state.player.maxHp, 200);
  assert.equal(state.dragon.hp, 1000);
  assert.equal(state.dragon.maxHp, 1000);

  const rand = mulberry32(99);
  for (let i = 0; i < 120; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 1 / 30, rand);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hp, 200, 'player must survive opening seconds without input');
  assert.equal(state.dragon.playerSpotted, false, 'dragon must not spot player from across the map');
});

test('dragon vision cone respects direction, range, fern cover, and solid wall line-of-sight blocking', () => {
  const wallObstacle = [
    { id: 1, kind: 'tree' as const, x: 0, z: 8, radius: 2.6, scale: 1, rotation: 0 },
  ];

  // Dragon at (0, 0) facing +Z (facing = 0)
  const dragon = { x: 0, z: 0, facing: 0 };

  // 1. Player in front, within range, unobstructed -> SPOTTED
  assert.equal(
    canDragonSeePlayer(dragon, { x: 0, z: 14, hiddenInFern: false }, 'curious', []),
    true,
    'dragon should see unobstructed player inside its forward vision cone',
  );

  // 2. Player directly BEHIND dragon (outside cone) -> NOT SPOTTED
  assert.equal(
    canDragonSeePlayer(dragon, { x: 0, z: -10, hiddenInFern: false }, 'curious', []),
    false,
    'dragon must NOT see player behind it outside its vision cone',
  );

  // 3. Player far away outside cone range -> NOT SPOTTED
  assert.equal(
    canDragonSeePlayer(dragon, { x: 0, z: 40, hiddenInFern: false }, 'curious', []),
    false,
    'dragon must NOT see player outside vision range',
  );

  // 4. Player in front of dragon BUT behind a solid tree wall -> BLOCKED (NOT SPOTTED)
  assert.equal(hasLineOfSight(0, 0, 0, 14, wallObstacle), false);
  assert.equal(
    canDragonSeePlayer(dragon, { x: 0, z: 14, hiddenInFern: false }, 'curious', wallObstacle),
    false,
    'dragon must NOT see through forest walls',
  );

  // 5. Vision raycast clips right at the front of the wall obstacle (~8 - 2.6*0.88 = ~5.7m)
  const clippedDist = castVisionRay(0, 0, 0, 22, wallObstacle);
  assert.ok(clippedDist < 7.0 && clippedDist > 4.5, `expected ray clipped at wall, got ${clippedDist}`);

  // 6. Fern cover hides player even inside the cone at medium distance
  assert.equal(
    canDragonSeePlayer(dragon, { x: 0, z: 10, hiddenInFern: true }, 'hungry', []),
    false,
    'fern cover should hide player from vision cone',
  );
});

test('fern thickets reduce dragon detection radius significantly', () => {
  const openRadius = getDragonDetectionRadius('hungry', false);
  const hiddenRadius = getDragonDetectionRadius('hungry', true);
  assert.ok(hiddenRadius < openRadius * 0.25);

  const ferns = [{ id: 1, x: 10, z: 5, radius: 2.0, rotation: 0 }];
  assert.equal(isPlayerHiddenInFern(10.5, 5.2, ferns), true);
  assert.equal(isPlayerHiddenInFern(14.0, 5.0, ferns), false);
});

test('circle obstacle resolution pushes actor cleanly outside obstacles and arena boundary', () => {
  const obstacles = [{ id: 1, kind: 'boulder' as const, x: 5, z: 0, radius: 1.5, scale: 1, rotation: 0 }];
  const pushed = resolveCircleObstacles(5.2, 0, 0.6, obstacles, 30);
  const dist = Math.hypot(pushed.x - 5, pushed.z - 0);
  assert.ok(dist >= 2.09, 'actor should be pushed out of obstacle');

  const bounded = resolveCircleObstacles(50, 0, 0.6, obstacles, 30);
  assert.ok(Math.hypot(bounded.x, bounded.z) <= 29.41, 'actor clamped within timberline');
});

test('tumble dash consumes stamina and accelerates player', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  const startZ = state.player.z;
  const events = stepSimulation(
    state,
    layout,
    { moveX: 0, moveZ: -1, dashJustPressed: true },
    0.04,
    mulberry32(7),
  );

  assert.ok(events.some((e) => e.type === 'dash'), 'should emit dash event');
  assert.ok(state.player.stamina < 100, 'dash consumes stamina');
  assert.ok(state.player.z < startZ - 0.5, 'dash moves player rapidly north down open path');
});

test('collecting target sunberries triggers dawn victory', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  state.berriesCollected = state.berriesTarget - 1;
  const targetBerry = state.berries[0];
  state.player.x = targetBerry.x;
  state.player.z = targetBerry.z;

  const events = stepSimulation(
    state,
    layout,
    { moveX: 0, moveZ: 0, dashJustPressed: false },
    0.02,
    mulberry32(5),
  );

  assert.equal(state.outcome, 'victory');
  assert.equal(state.phase, 'gameover');
  assert.ok(events.some((e) => e.type === 'victory'));
});

test('dragon grab swallows player, digests for 5 damage ticks, and punch/kick deals 5 damage to 1000-HP dragon to escape', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  state.elapsed = 10; // past opening grace
  // Place dragon directly in front of player facing player with clear line of sight
  state.dragon.x = state.player.x;
  state.dragon.z = state.player.z - 6;
  state.dragon.facing = 0; // facing +Z directly toward player!
  state.dragon.state = 'stalk';
  state.dragon.attackCooldown = 0;

  // Step once to enter windup_lunge
  stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.03, mulberry32(1));
  assert.equal(state.dragon.state, 'windup_lunge');
  assert.equal(state.dragon.telegraphType, 'lunge');

  // Advance through windup + lunge until dragon grabs and swallows player
  for (let i = 0; i < 32 && !state.player.swallowed; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.04, mulberry32(2));
  }
  assert.equal(state.player.swallowed, true, 'dragon lunge should swallow player');
  assert.equal(state.dragon.state, 'swallowing');

  // Wait 1.05s with no struggle -> 1 digest tick deals 5 damage to player (200 -> 195)
  state.hitstopTimer = 0;
  for (let i = 0; i < 26; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.04, mulberry32(3));
  }
  assert.equal(state.player.hp, 195, 'digesting should tick 5 damage on player');

  // Punch once -> dragon takes exactly 5 damage (1000 -> 995) and escape progress rises
  assert.equal(state.dragon.hp, 1000);
  const punchEvents = stepSimulation(
    state,
    layout,
    { moveX: 0, moveZ: 0, dashJustPressed: false, punchJustPressed: true },
    0.04,
    mulberry32(4),
  );
  assert.ok(punchEvents.some((e) => e.type === 'punch'));
  assert.equal(state.dragon.hp, 995, 'dragon takes exactly 5 damage per punch while digesting');
  assert.ok(state.player.escapeProgress > 0);

  // Alternate kicks & punches until player pops free!
  let escaped = false;
  for (let i = 0; i < 40 && state.player.swallowed; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.05, mulberry32(5));
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.05, mulberry32(5));
    const evs = stepSimulation(
      state,
      layout,
      {
        moveX: 0,
        moveZ: 0,
        dashJustPressed: false,
        punchJustPressed: i % 2 === 0,
        kickJustPressed: i % 2 === 1,
      },
      0.04,
      mulberry32(6),
    );
    if (evs.some((e) => e.type === 'escape_pop')) escaped = true;
  }

  assert.equal(escaped, true, 'punching and kicking should let player escape');
  assert.equal(state.player.swallowed, false);
  assert.equal(state.dragon.state, 'recovery');
});

test('defeat is reachable when swallowed player reaches 0 HP without escaping', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  state.player.hp = 5;
  state.player.swallowed = true;
  state.player.digestTickTimer = 0.05;
  state.dragon.state = 'swallowing';

  for (let i = 0; i < 20; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.04, mulberry32(8));
  }
  assert.equal(state.player.hp, 0);
  assert.equal(state.outcome, 'defeat');
  assert.equal(state.phase, 'gameover');
});

test('difficulty ramp and formatting helpers work accurately', () => {
  assert.equal(computeThreatTier(0, 5), 'curious');
  assert.equal(computeThreatTier(4, 15), 'hungry');
  assert.equal(computeThreatTier(8, 25), 'frenzied');
  assert.equal(formatSurvivalTime(125), '02:05');

  const merged = mergeBestRecords(
    { bestBerries: 5, bestTimeSeconds: 90, bestScore: 600 },
    12,
    1850,
    74.2,
    'victory',
  );
  assert.equal(merged.bestBerries, 12);
  assert.equal(merged.bestTimeSeconds, 74);
  assert.equal(merged.bestScore, 1850);
});
