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

test('game survives opening seconds with zero input', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  const rand = mulberry32(99);

  for (let i = 0; i < 120; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 1 / 30, rand);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hp, 3, 'player must survive first 4 seconds without input');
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

test('dragon lunge telegraph transitions to active lunge and defeat is reachable', () => {
  const layout = generateForestLayout(42);
  const state = createInitialSimState(layout, 'playing', 101);
  state.elapsed = 10; // past opening grace
  state.player.hp = 1;
  state.dragon.x = state.player.x;
  state.dragon.z = state.player.z - 5;
  state.dragon.state = 'stalk';
  state.dragon.attackCooldown = 0;

  // Step once to enter windup_lunge
  stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.03, mulberry32(1));
  assert.equal(state.dragon.state, 'windup_lunge');
  assert.equal(state.dragon.telegraphType, 'lunge');

  // Advance through windup + lunge + defeat delay while standing still
  for (let i = 0; i < 60; i++) {
    stepSimulation(state, layout, { moveX: 0, moveZ: 0, dashJustPressed: false }, 0.04, mulberry32(2));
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
