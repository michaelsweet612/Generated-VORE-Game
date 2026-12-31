import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeThreatTier,
  createInitialSimState,
  formatSurvivalTime,
  generateForestLayout,
  getDragonDetectionRadius,
  isPlayerHiddenInFern,
  mergeBestRecords,
  mulberry32,
  resolveCircleObstacles,
  stepSimulation,
} from './rules';
import { GAME_CONSTANTS } from './types';

test('forest layout spawns player on open path clear of obstacles', () => {
  const layout = generateForestLayout(42);
  assert.ok(layout.obstacles.length >= 15, 'should generate woodland obstacles');
  assert.ok(layout.ferns.length >= 6, 'should generate hiding fern thickets');
  assert.ok(layout.perimeterTrees.length > 60, 'should generate natural timberline perimeter');

  for (const ob of layout.obstacles) {
    const distFromSpawn = Math.hypot(ob.x - 0, ob.z - 3.5);
    assert.ok(
      distFromSpawn >= ob.radius + GAME_CONSTANTS.PLAYER_RADIUS + 2.0,
      `obstacle ${ob.id} too close to player spawn`,
    );
  }
});

test('game starts with 200 player health and survives opening seconds with zero input', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  assert.equal(state.player.hp, 200);
  assert.equal(state.player.maxHp, 200);

  const rand = mulberry32(99);
  for (let i = 0; i < 120; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 1 / 30, rand);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hp, 200, 'player must survive first 4 seconds without input');
});

test('fern thickets reduce dragon detection radius significantly', () => {
  const openRadius = getDragonDetectionRadius('hungry', false);
  const hiddenRadius = getDragonDetectionRadius('hungry', true);
  assert.ok(hiddenRadius < openRadius * 0.4);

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
  const startX = state.player.x;
  const events = stepSimulation(
    state,
    layout,
    { moveX: 1, moveZ: 0, dashJustPressed: true },
    0.04,
    mulberry32(7),
  );

  assert.ok(events.some((e) => e.type === 'dash'), 'should emit dash event');
  assert.ok(state.player.stamina < 100, 'dash consumes stamina');
  assert.ok(state.player.x > startX + 0.5, 'dash moves player rapidly');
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

test('dragon grab swallows player, digests for 5 damage ticks, and punch/kick deals 5 damage to dragon to escape', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  state.elapsed = 10; // past opening grace
  state.dragon.x = state.player.x;
  state.dragon.z = state.player.z - 5;
  state.dragon.state = 'stalk';
  state.dragon.attackCooldown = 0;

  // Step once to enter windup_lunge
  stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.03, mulberry32(1));
  assert.equal(state.dragon.state, 'windup_lunge');
  assert.equal(state.dragon.telegraphType, 'lunge');

  // Advance through windup + lunge until dragon grabs and swallows player
  for (let i = 0; i < 30 && !state.player.swallowed; i++) {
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

  // Punch once -> dragon takes exactly 5 damage (100 -> 95) and escape progress rises
  const startDragonHp = state.dragon.hp;
  const punchEvents = stepSimulation(
    state,
    layout,
    { moveX: 0, moveZ: 0, dashJustPressed: false, punchJustPressed: true },
    0.04,
    mulberry32(4),
  );
  assert.ok(punchEvents.some((e) => e.type === 'punch'));
  assert.equal(state.dragon.hp, startDragonHp - 5, 'dragon takes exactly 5 damage per punch while digesting');
  assert.ok(state.player.escapeProgress > 0);

  // Alternate kicks & punches until player pops free!
  let escaped = false;
  for (let i = 0; i < 40 && state.player.swallowed; i++) {
    // Allow brief struggle cooldown to tick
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
