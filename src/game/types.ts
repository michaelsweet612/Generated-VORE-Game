export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'none' | 'victory' | 'defeat';

export type DragonState =
  | 'patrol'
  | 'stalk'
  | 'windup_lunge'
  | 'lunge'
  | 'windup_swoop'
  | 'swoop'
  | 'windup_puff'
  | 'swallowing'
  | 'recovery';

export type ThreatTier = 'curious' | 'hungry' | 'frenzied';

export interface Obstacle {
  id: number;
  kind: 'tree' | 'boulder' | 'stump';
  x: number;
  z: number;
  radius: number;
  scale: number;
  rotation: number;
}

export interface FernBush {
  id: number;
  x: number;
  z: number;
  radius: number;
  rotation: number;
}

export interface Sunberry {
  id: number;
  x: number;
  z: number;
  collected: boolean;
  bobOffset: number;
}

export interface EmberPuff {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  maxAge: number;
  radius: number;
  active: boolean;
}

export interface MazeNode {
  id: number;
  col: number;
  row: number;
  x: number;
  z: number;
  neighbors: number[];
  isSpawnHouse?: boolean;
}

export interface TrailCorridor {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

export interface ForestLayout {
  arenaRadius: number;
  worldHalfWidth: number;
  worldMinZ: number;
  worldMaxZ: number;
  cellSize: number;
  spawnPos: { x: number; z: number };
  cottagePos: { x: number; z: number; radius: number };
  campfirePos: { x: number; z: number };
  nodes: MazeNode[];
  corridors: TrailCorridor[];
  obstacles: Obstacle[];
  ferns: FernBush[];
  waypoints: Array<{ x: number; z: number }>;
  perimeterTrees: Array<{ x: number; z: number; scale: number; rotation: number; tint: number }>;
}

export interface PlayerSim {
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  dashTimer: number;
  dashCooldown: number;
  dashBuffer: number;
  dashDirX: number;
  dashDirZ: number;
  invulnTimer: number;
  hitFlashTimer: number;
  hiddenInFern: boolean;
  swallowed: boolean;
  escapeProgress: number;
  digestTickTimer: number;
  struggleCooldown: number;
  walkDistance: number;
  scaleX: number;
  scaleY: number;
}

export interface DragonSim {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  state: DragonState;
  stateTimer: number;
  stateDuration: number;
  attackCooldown: number;
  waypointIndex: number;
  currentNodeId: number;
  prevNodeId: number;
  targetNodeId: number;
  playerSpotted: boolean;
  lastSeenX: number;
  lastSeenZ: number;
  loseSightTimer: number;
  targetX: number;
  targetZ: number;
  lungeDirX: number;
  lungeDirZ: number;
  jawOpen: number;
  wingPhase: number;
  tailPhase: number;
  hitFlashTimer: number;
  bellyWobble: number;
  chompHitApplied: boolean;
  swoopHitApplied: boolean;
  telegraphType: 'none' | 'lunge' | 'swoop' | 'puff';
  telegraphProgress: number;
}

export interface SimEvent {
  type:
    | 'dash'
    | 'pickup'
    | 'heal'
    | 'hurt'
    | 'dragon_telegraph_lunge'
    | 'dragon_chomp'
    | 'dragon_swallow'
    | 'punch'
    | 'kick'
    | 'digest_tick'
    | 'escape_pop'
    | 'dragon_telegraph_swoop'
    | 'dragon_slam'
    | 'dragon_puff'
    | 'step'
    | 'victory'
    | 'defeat';
  x: number;
  z: number;
  intensity?: number;
}

export interface GameSimState {
  phase: GamePhase;
  outcome: GameOutcome;
  elapsed: number;
  score: number;
  berriesCollected: number;
  berriesTarget: number;
  threatTier: ThreatTier;
  hitstopTimer: number;
  defeatDelayTimer: number;
  cameraTrauma: number;
  player: PlayerSim;
  dragon: DragonSim;
  berries: Sunberry[];
  embers: EmberPuff[];
  nextEntityId: number;
  lastAlertText: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  hp: number;
  maxHp: number;
  dragonHp: number;
  dragonMaxHp: number;
  dragonSpotted: boolean;
  swallowed: boolean;
  escapeProgress: number;
  berriesCollected: number;
  berriesTarget: number;
  score: number;
  elapsedSeconds: number;
  threatTier: ThreatTier;
  hiddenInFern: boolean;
  alertText: string;
  bestBerries: number;
  bestTimeSeconds: number | null;
  bestScore: number;
  muted: boolean;
  dragonDistance: number;
}

export interface PlayerInputState {
  moveX: number;
  moveZ: number;
  dashJustPressed: boolean;
  punchJustPressed?: boolean;
  kickJustPressed?: boolean;
}

export interface BestRecords {
  bestBerries: number;
  bestTimeSeconds: number | null;
  bestScore: number;
}

export const GAME_CONSTANTS = {
  ARENA_RADIUS: 132,
  MAZE_COLS: 11,
  MAZE_ROWS: 11,
  CELL_SIZE: 16,
  BERRIES_TARGET: 12,
  ACTIVE_BERRIES: 6,
  PLAYER_MAX_HP: 200,
  DRAGON_MAX_HP: 1000,
  DRAGON_VISION_HALF_ANGLE: 0.72, // ~41° each side (~82° total cone)
  DRAGON_CLOSE_SENSE_RADIUS: 2.8,
  DIGEST_TICK_DAMAGE: 5,
  DIGEST_TICK_INTERVAL: 1.0,
  STRUGGLE_DRAGON_DAMAGE: 5,
  PUNCH_ESCAPE_GAIN: 14,
  KICK_ESCAPE_GAIN: 17,
  SWOOP_DAMAGE: 25,
  EMBER_DAMAGE: 15,
  BERRY_HEAL_AMOUNT: 40,
  PLAYER_RADIUS: 0.62,
  PLAYER_SPEED: 7.8,
  PLAYER_DASH_SPEED: 17.0,
  PLAYER_DASH_DURATION: 0.24,
  PLAYER_DASH_COOLDOWN: 0.5,
  PLAYER_DASH_COST: 34,
  PLAYER_STAMINA_REGEN: 30,
  PLAYER_INVULN_DURATION: 1.8,
  DRAGON_RADIUS: 1.65,
  OPENING_GRACE_SECONDS: 4.0,
} as const;
