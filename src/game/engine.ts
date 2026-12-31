import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WoodlandAudio } from './audio';
import {
  buildForestEnvironment,
  createDragonModel,
  createDragonVisionCone,
  createEmberPuffMesh,
  createScoutModel,
  createSunberryMesh,
  DragonRig,
  DragonVisionConeRig,
  ScoutRig,
} from './models';
import {
  castVisionRay,
  createInitialSimState,
  distance2D,
  generateForestLayout,
  getDragonVisionRange,
  mergeBestRecords,
  stepSimulation,
} from './rules';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  BestRecords,
  ForestLayout,
  GAME_CONSTANTS,
  GameSimState,
  HudSnapshot,
  Obstacle,
  SimEvent,
} from './types';

const STORAGE_KEY = 'emberwood_run_records_v1';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  colorHex: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 1.2, 0);

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadBestRecords(): BestRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestBerries: 0, bestTimeSeconds: null, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<BestRecords>;
    return {
      bestBerries: typeof parsed.bestBerries === 'number' ? parsed.bestBerries : 0,
      bestTimeSeconds:
        typeof parsed.bestTimeSeconds === 'number' ? parsed.bestTimeSeconds : null,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
    };
  } catch {
    return { bestBerries: 0, bestTimeSeconds: null, bestScore: 0 };
  }
}

function saveBestRecords(records: BestRecords): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onStaminaUpdate: (ratio: number) => void;
}

export class EmberwoodEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private layout: ForestLayout;
  private state: GameSimState;
  private records: BestRecords;
  private audio: WoodlandAudio;

  private scoutRig: ScoutRig;
  private dragonRig: DragonRig;
  private visionConeRig: DragonVisionConeRig;
  private nearbyObstaclesBuf: Obstacle[] = [];
  private sunLight: THREE.DirectionalLight;
  private berryMeshes = new Map<number, THREE.Group>();
  private emberMeshes = new Map<number, THREE.Group>();
  private compassArrow: THREE.Group;
  private threatArrow: THREE.Group;
  private swoopTelegraph: THREE.Mesh;
  private lungeTelegraph: THREE.Mesh;
  private campfireFlame: THREE.Mesh;
  private campfireLight: THREE.PointLight;
  private fernGroups: THREE.Group[];
  private envDispose: () => void;

  // Pooled particles
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Input state
  private keysHeld = new Set<string>();
  private dashQueued = false;
  private punchQueued = false;
  private kickQueued = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private inputBlocked = false;

  // Loop state
  private disposed = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private ambientClock = 0;
  private lastHudPush = 0;
  private recordsCommittedForRun = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autostart: boolean) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.audio = new WoodlandAudio();
    this.records = loadBestRecords();

    // Renderer setup following Three.js skill standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Scene & crisp golden-hour woodland atmosphere spanning the massive maze forest
    this.scene = new THREE.Scene();
    const horizonHex = 0x7ea683;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.Fog(horizonHex, 44, 118);

    // Mandatory studio environment map on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 240);
    this.camera.position.set(14, 16, 114);
    this.camera.lookAt(0, 1.5, 92);

    // 3-point warm/cool outdoor woodland lighting rig
    const hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x26381c, 0.62);
    hemiLight.position.set(0, 45, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffdca0, 2.25);
    sunLight.position.set(26, 38, 116);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 115;
    const d = 38;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);
    this.sunLight = sunLight;

    const rimLight = new THREE.DirectionalLight(0xa3c9ff, 0.48);
    rimLight.position.set(-22, 16, -24);
    this.scene.add(rimLight);

    // Procedural textures & massive braided forest maze layout
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.layout = generateForestLayout(20261230);
    this.state = createInitialSimState(this.layout, autostart ? 'playing' : 'title', 90911);

    const env = buildForestEnvironment(this.scene, this.layout, this.textures);
    this.campfireFlame = env.campfireFlame;
    this.campfireLight = env.campfireLight;
    this.fernGroups = env.fernGroups;
    this.envDispose = env.dispose;

    // Hero composite rigs + wall-clipped ground Vision Cone
    this.scoutRig = createScoutModel(this.textures);
    this.scene.add(this.scoutRig.root);

    this.dragonRig = createDragonModel(this.textures);
    this.scene.add(this.dragonRig.root);

    this.visionConeRig = createDragonVisionCone(28);
    this.scene.add(this.visionConeRig.group);

    // Subtle golden compass pointer at scout's feet pointing to nearest sunberry
    this.compassArrow = new THREE.Group();
    const arrowMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.42, 4),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 }),
    );
    arrowMesh.rotation.x = Math.PI / 2;
    arrowMesh.position.set(0, 0.12, 1.35);
    this.compassArrow.add(arrowMesh);
    this.scene.add(this.compassArrow);

    // Crimson dragon-proximity indicator orbiting scout when dragon stalks nearby
    this.threatArrow = new THREE.Group();
    const threatCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 0.44, 4),
      new THREE.MeshBasicMaterial({ color: 0xff4d3b, transparent: true, opacity: 0.92 }),
    );
    threatCone.rotation.x = Math.PI / 2;
    threatCone.position.set(0, 0.14, 1.65);
    this.threatArrow.add(threatCone);
    this.threatArrow.visible = false;
    this.scene.add(this.threatArrow);

    // Dragon telegraph indicators (swoop landing ring & lunge danger lane)
    const swoopGeo = new THREE.CircleGeometry(3.45, 28);
    swoopGeo.rotateX(-Math.PI / 2);
    this.swoopTelegraph = new THREE.Mesh(
      swoopGeo,
      new THREE.MeshBasicMaterial({
        map: this.textures.swoopRingMap,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.swoopTelegraph.position.y = 0.05;
    this.swoopTelegraph.visible = false;
    this.scene.add(this.swoopTelegraph);

    const lungeGeo = new THREE.PlaneGeometry(2.6, 8.2);
    lungeGeo.rotateX(-Math.PI / 2);
    lungeGeo.translate(0, 0, 4.1);
    this.lungeTelegraph = new THREE.Mesh(
      lungeGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff5a2b,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );
    this.lungeTelegraph.position.y = 0.05;
    this.lungeTelegraph.visible = false;
    this.scene.add(this.lungeTelegraph);

    // Pre-allocated pooled InstancedMesh particle ring buffer
    const maxParticles = 96;
    const pGeo = new THREE.OctahedronGeometry(0.16, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, maxParticles);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        size: 0.001,
        colorHex: 0xffe066,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffe066));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Seed gentle ambient pollen motes around the cottage spawn hollow
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * 22;
      this.spawnParticle(
        this.layout.spawnPos.x + Math.cos(angle) * r,
        0.9 + Math.random() * 3.5,
        this.layout.spawnPos.z + Math.sin(angle) * r,
        (Math.random() - 0.5) * 0.4,
        0.15 + Math.random() * 0.2,
        (Math.random() - 0.5) * 0.4,
        2.5 + Math.random() * 2.5,
        0.55,
        0xfff0a6,
      );
    }

    // On title screen, showcase the dragon & its ground vision cone clearly at the first cross-trail just ahead of the cottage!
    if (!autostart) {
      this.state.dragon.x = 6.2;
      this.state.dragon.z = 80.0;
      this.state.dragon.facing = -Math.PI * 0.62;
      this.state.dragon.waypointIndex = 0;
    }

    // Sync initial meshes, camera, and paint frame 0 immediately (avoids blank frame on mobile/software WebGL)
    this.syncWorldMeshes(0);
    this.updateCamera(1);
    this.syncBodyDataset();
    this.pushHudSnapshot(true);

    // Pre-warm shaders on GPU devices only
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.renderer.render(this.scene, this.camera);

    // Input & resize listeners (including Android orientationchange)
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('pagehide', this.handlePageHide);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Start render loop
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  public startGame(): void {
    this.audio.unlock();
    this.keysHeld.clear();
    this.dashQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.recordsCommittedForRun = false;

    this.clearDynamicMeshes();
    this.state = createInitialSimState(
      this.layout,
      'playing',
      Math.floor(Math.random() * 1_000_000) + 17,
    );

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.syncWorldMeshes(0);
    this.syncBodyDataset();
    this.pushHudSnapshot(true);
    this.callbacks.onStaminaUpdate(1);
  }

  public pauseGame(): void {
    if (this.state.phase !== 'playing') return;
    this.state.phase = 'paused';
    this.keysHeld.clear();
    this.dashQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
    this.syncBodyDataset();
    this.pushHudSnapshot(true);
  }

  public resumeGame(): void {
    if (this.state.phase !== 'paused') return;
    this.audio.unlock();
    this.state.phase = 'playing';
    this.keysHeld.clear();
    this.dashQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.lastTimestamp = performance.now();
    this.syncBodyDataset();
    this.pushHudSnapshot(true);
  }

  public returnToTitle(): void {
    this.keysHeld.clear();
    this.dashQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
    this.clearDynamicMeshes();
    this.state = createInitialSimState(this.layout, 'title', 90911);
    this.state.dragon.x = 6.2;
    this.state.dragon.z = 80.0;
    this.state.dragon.facing = -Math.PI * 0.62;
    this.state.dragon.waypointIndex = 0;
    this.syncWorldMeshes(0);
    this.syncBodyDataset();
    this.pushHudSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.pushHudSnapshot(true);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.pushHudSnapshot(true);
  }

  public setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) {
      this.keysHeld.clear();
      this.dashQueued = false;
      this.punchQueued = false;
      this.kickQueued = false;
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
    }
  }

  public setVirtualMove(x: number, z: number): void {
    if (this.inputBlocked) {
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      return;
    }
    this.virtualMoveX = x;
    this.virtualMoveZ = z;
  }

  public triggerDash(): void {
    if (this.inputBlocked) return;
    this.audio.unlock();
    if (this.state.phase === 'playing') {
      this.dashQueued = true;
    }
  }

  public triggerPunch(): void {
    if (this.inputBlocked) return;
    this.audio.unlock();
    if (this.state.phase === 'playing') {
      this.punchQueued = true;
    }
  }

  public triggerKick(): void {
    if (this.inputBlocked) return;
    this.audio.unlock();
    if (this.state.phase === 'playing') {
      this.kickQueued = true;
    }
  }

  private clearDynamicMeshes(): void {
    for (const mesh of this.berryMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.berryMeshes.clear();
    for (const mesh of this.emberMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.emberMeshes.clear();
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.inputBlocked) return;
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    // Start from title screen with Enter or Space
    if (this.state.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.state.phase === 'gameover' && code === 'Enter') {
      this.startGame();
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.state.phase === 'playing') {
        this.pauseGame();
      } else if (this.state.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (code === 'KeyR' && !e.repeat && (this.state.phase === 'playing' || this.state.phase === 'paused')) {
      this.startGame();
      return;
    }

    if (this.state.phase === 'playing') {
      this.audio.unlock();
      if (!e.repeat) {
        if (code === 'KeyJ' || code === 'KeyZ') {
          this.punchQueued = true;
        } else if (code === 'KeyK' || code === 'KeyX') {
          this.kickQueued = true;
        } else if (this.state.player.swallowed) {
          if (code === 'Space') {
            this.punchQueued = true;
          } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
            this.kickQueued = true;
          }
        } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.dashQueued = true;
        }
      }
      this.keysHeld.add(code);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.keysHeld.clear();
    this.dashQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
  };

  private handlePageHide = (): void => {
    this.keysHeld.clear();
    this.dashQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.audio.suspend();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.dashQueued = false;
      this.punchQueued = false;
      this.kickQueued = false;
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.audio.suspend();
    } else {
      this.audio.resume();
    }
  };

  private handleOrientationChange = (): void => {
    window.setTimeout(() => this.handleResize(), 120);
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    // Slight FOV widening on short landscape phones for wider woodland trail sightlines
    const isShortLandscape = width > height && height <= 500;
    this.camera.fov = isShortLandscape ? 46 : 44;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);
    this.ambientClock += dt;

    // Collect movement intent from keyboard + optional mobile virtual joystick
    let moveX = this.virtualMoveX;
    let moveZ = this.virtualMoveZ;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveX -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveX += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveZ -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveZ += 1;

    const dashJustPressed = this.dashQueued;
    this.dashQueued = false;
    const punchJustPressed = this.punchQueued;
    this.punchQueued = false;
    const kickJustPressed = this.kickQueued;
    this.kickQueued = false;

    const prevPhase = this.state.phase;
    const prevHp = this.state.player.hp;
    const prevDragonHp = this.state.dragon.hp;
    const prevSpotted = this.state.dragon.playerSpotted;
    const prevSwallowed = this.state.player.swallowed;
    const prevEscape = Math.round(this.state.player.escapeProgress);
    const prevBerries = this.state.berriesCollected;
    const prevHidden = this.state.player.hiddenInFern;
    const prevAlert = this.state.lastAlertText;

    const events = stepSimulation(
      this.state,
      this.layout,
      { moveX, moveZ, dashJustPressed, punchJustPressed, kickJustPressed },
      dt,
    );

    for (const ev of events) {
      this.handleSimEvent(ev);
    }

    // Commit best records when run completes
    if (this.state.phase === 'gameover' && !this.recordsCommittedForRun) {
      this.recordsCommittedForRun = true;
      this.records = mergeBestRecords(
        this.records,
        this.state.berriesCollected,
        this.state.score,
        this.state.elapsed,
        this.state.outcome,
      );
      saveBestRecords(this.records);
    }

    // Update 3D visuals, particles, and camera
    this.syncWorldMeshes(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    // Direct DOM stamina mutation (zero React re-render overhead)
    this.callbacks.onStaminaUpdate(this.state.player.stamina / this.state.player.maxStamina);

    // Push HUD snapshot on discrete state changes or throttled <= 6Hz
    const importantChange =
      prevPhase !== this.state.phase ||
      prevHp !== this.state.player.hp ||
      prevDragonHp !== this.state.dragon.hp ||
      prevSpotted !== this.state.dragon.playerSpotted ||
      prevSwallowed !== this.state.player.swallowed ||
      prevEscape !== Math.round(this.state.player.escapeProgress) ||
      prevBerries !== this.state.berriesCollected ||
      prevHidden !== this.state.player.hiddenInFern ||
      prevAlert !== this.state.lastAlertText;

    if (importantChange) {
      this.syncBodyDataset();
      this.pushHudSnapshot(true);
    } else if (now - this.lastHudPush > 180) {
      this.pushHudSnapshot(false);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private handleSimEvent(ev: SimEvent): void {
    this.audio.playEvent(ev);

    switch (ev.type) {
      case 'dash':
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            0.35,
            ev.z,
            Math.cos(a) * (1.8 + Math.random() * 2.2),
            1.4 + Math.random() * 1.4,
            Math.sin(a) * (1.8 + Math.random() * 2.2),
            0.42,
            0.95,
            0x74c67a,
          );
        }
        break;

      case 'pickup':
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            0.7,
            ev.z,
            Math.cos(a) * (2.6 + Math.random() * 1.8),
            2.4 + Math.random() * 2.5,
            Math.sin(a) * (2.6 + Math.random() * 1.8),
            0.58,
            1.15,
            i % 2 === 0 ? 0xffd166 : 0xff9f1c,
          );
        }
        break;

      case 'heal':
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            1.0,
            ev.z,
            Math.cos(a) * 1.8,
            3.2 + Math.random() * 1.4,
            Math.sin(a) * 1.8,
            0.65,
            1.1,
            0x80ed99,
          );
        }
        break;

      case 'hurt':
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            0.85,
            ev.z,
            Math.cos(a) * (3.2 + Math.random() * 3.4),
            2.5 + Math.random() * 2.6,
            Math.sin(a) * (3.2 + Math.random() * 3.4),
            0.55,
            1.25,
            i % 2 === 0 ? 0xff6b6b : 0xffe66d,
          );
        }
        break;

      case 'dragon_slam':
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          this.spawnParticle(
            ev.x + Math.cos(a) * 1.2,
            0.3,
            ev.z + Math.sin(a) * 1.2,
            Math.cos(a) * (4.5 + Math.random() * 2.5),
            1.8 + Math.random() * 2.2,
            Math.sin(a) * (4.5 + Math.random() * 2.5),
            0.62,
            1.45,
            i % 3 === 0 ? 0xff9f1c : 0xc9b18f,
          );
        }
        break;

      case 'dragon_chomp':
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            1.4,
            ev.z,
            Math.cos(a) * 2.8,
            1.5 + Math.random() * 1.8,
            Math.sin(a) * 2.8,
            0.42,
            1.0,
            0xffb703,
          );
        }
        break;

      case 'dragon_swallow':
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          this.spawnParticle(
            ev.x + Math.cos(a) * 0.9,
            1.8,
            ev.z + Math.sin(a) * 0.9,
            Math.cos(a) * (2.6 + Math.random() * 1.6),
            2.4 + Math.random() * 1.8,
            Math.sin(a) * (2.6 + Math.random() * 1.6),
            0.55,
            1.2,
            i % 2 === 0 ? 0xffd166 : 0xfff3d1,
          );
        }
        break;

      case 'punch':
      case 'kick':
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(
            ev.x + Math.cos(a) * 1.1,
            1.55 + Math.random() * 0.7,
            ev.z + Math.sin(a) * 1.1,
            Math.cos(a) * (3.2 + Math.random() * 2.4),
            2.2 + Math.random() * 2.2,
            Math.sin(a) * (3.2 + Math.random() * 2.4),
            0.42,
            1.15,
            ev.type === 'punch'
              ? i % 2 === 0
                ? 0xffe066
                : 0xffffff
              : i % 2 === 0
                ? 0xff9f1c
                : 0x90e0ef,
          );
        }
        break;

      case 'digest_tick':
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(
            ev.x + Math.cos(a) * 0.9,
            1.35,
            ev.z + Math.sin(a) * 0.9,
            Math.cos(a) * 1.5,
            1.6 + Math.random() * 1.0,
            Math.sin(a) * 1.5,
            0.48,
            0.85,
            i % 2 === 0 ? 0xfbbf24 : 0x95d5b2,
          );
        }
        break;

      case 'escape_pop':
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            1.6,
            ev.z,
            Math.cos(a) * (4.0 + Math.random() * 2.8),
            3.2 + Math.random() * 2.6,
            Math.sin(a) * (4.0 + Math.random() * 2.8),
            0.68,
            1.35,
            i % 3 === 0 ? 0xffe066 : i % 3 === 1 ? 0x80ed99 : 0xffffff,
          );
        }
        break;
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    size: number,
    colorHex: number,
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.size = size;
    slot.colorHex = colorHex;
  }

  private updateParticles(dt: number): void {
    // Periodic gentle woodland pollen mote
    if (Math.random() < dt * 4.5) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 22;
      this.spawnParticle(
        this.state.player.x + Math.cos(a) * r,
        0.5 + Math.random() * 2.6,
        this.state.player.z + Math.sin(a) * r,
        (Math.random() - 0.5) * 0.45,
        0.22 + Math.random() * 0.2,
        (Math.random() - 0.5) * 0.45,
        2.6,
        0.5,
        0xfff2a8,
      );
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const isPollen = p.maxAge > 1.8;
      if (!isPollen) {
        p.vy -= 7.8 * dt;
      }
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const lifeRatio = 1 - p.age / p.maxAge;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.age * 3, p.age * 2, 0);
      _dummy.scale.setScalar(Math.max(0.01, p.size * lifeRatio));
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(p.colorHex));
    }

    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private syncWorldMeshes(dt: number): void {
    const p = this.state.player;
    const d = this.state.dragon;

    // 1. Scout rig transform + walk gait + squash-stretch + crouch in fern
    this.scoutRig.root.visible = !p.swallowed;
    this.scoutRig.root.position.set(p.x, 0, p.z);
    this.scoutRig.root.rotation.y = p.facing;

    const crouchScaleY = p.hiddenInFern ? 0.78 : 1.0;
    const walkBob = Math.abs(Math.sin(p.walkDistance * 2.5)) * 0.14;
    this.scoutRig.bodyGroup.position.y = p.dashTimer > 0 ? 0.18 : walkBob;
    this.scoutRig.bodyGroup.scale.set(p.scaleX, p.scaleY * crouchScaleY, p.scaleX);
    this.scoutRig.bodyGroup.rotation.x = p.dashTimer > 0 ? 0.34 : 0;

    // Alternating boots synced to distance traveled
    const stride = Math.sin(p.walkDistance * 2.5);
    this.scoutRig.leftFoot.position.z = 0.04 + stride * 0.18;
    this.scoutRig.rightFoot.position.z = 0.04 - stride * 0.18;
    this.scoutRig.leftFoot.position.y = 0.12 + Math.max(0, stride) * 0.08;
    this.scoutRig.rightFoot.position.y = 0.12 + Math.max(0, -stride) * 0.08;

    // Invulnerability blink & hit flash
    const blinkHide = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0;
    this.scoutRig.bodyGroup.visible = !blinkHide;
    for (const mat of this.scoutRig.hitFlashMaterials) {
      mat.emissive.setHex(p.hitFlashTimer > 0 ? 0xffffff : 0x000000);
      mat.emissiveIntensity = p.hitFlashTimer > 0 ? 0.85 : 0;
    }

    // 2. Big Dragon rig transform + articulated wings, jaw, legs, tail
    this.dragonRig.root.position.set(d.x, 0, d.z);
    this.dragonRig.root.rotation.y = d.facing;

    const dragonBob = d.y > 0.2 ? 0 : Math.abs(Math.sin(d.wingPhase * 0.85)) * 0.16;
    this.dragonRig.bodyGroup.position.y = d.y + dragonBob;

    // Cartoon puffed wobble while player punches & kicks to break free
    const wobbleLerp = 1 - Math.exp(-14 * (dt || 0.016));
    if (p.swallowed) {
      const w = d.bellyWobble;
      const targetSx = 1.09 + w * 0.15 * Math.sin(this.ambientClock * 42);
      const targetSy = 1.05 - w * 0.11 * Math.abs(Math.sin(this.ambientClock * 36));
      const targetSz = 1.09 + w * 0.13 * Math.cos(this.ambientClock * 38);
      this.dragonRig.bodyGroup.scale.x += (targetSx - this.dragonRig.bodyGroup.scale.x) * wobbleLerp;
      this.dragonRig.bodyGroup.scale.y += (targetSy - this.dragonRig.bodyGroup.scale.y) * wobbleLerp;
      this.dragonRig.bodyGroup.scale.z += (targetSz - this.dragonRig.bodyGroup.scale.z) * wobbleLerp;
    } else {
      this.dragonRig.bodyGroup.scale.x += (1 - this.dragonRig.bodyGroup.scale.x) * wobbleLerp;
      this.dragonRig.bodyGroup.scale.y += (1 - this.dragonRig.bodyGroup.scale.y) * wobbleLerp;
      this.dragonRig.bodyGroup.scale.z += (1 - this.dragonRig.bodyGroup.scale.z) * wobbleLerp;
    }

    // Pitch body forward on lunge or dive, wiggle slightly when wobbling
    const targetPitch =
      d.state === 'swallowing'
        ? Math.sin(this.ambientClock * 16) * (0.05 + d.bellyWobble * 0.12)
        : d.state === 'windup_lunge'
          ? -0.22
          : d.state === 'lunge'
            ? 0.22
            : d.state === 'swoop'
              ? 0.38
              : d.state === 'windup_swoop'
                ? -0.25
                : 0;
    this.dragonRig.bodyGroup.rotation.x +=
      (targetPitch - this.dragonRig.bodyGroup.rotation.x) * (1 - Math.exp(-10 * (dt || 0.016)));

    // Wing flap
    const flapAmp = d.y > 0.4 ? 0.72 : d.state === 'windup_lunge' ? 0.48 : d.state === 'swallowing' ? 0.34 : 0.22;
    const flap = Math.sin(d.wingPhase) * flapAmp;
    this.dragonRig.leftWing.rotation.z = -0.18 + flap;
    this.dragonRig.rightWing.rotation.z = 0.18 - flap;

    // Hinged lower jaw opening
    this.dragonRig.jawGroup.rotation.x = d.jawOpen * 0.82;

    // Glowing eyes intensify during telegraph windup; flash warm gold on struggle hit
    const isTelegraphing = d.telegraphType !== 'none';
    this.dragonRig.eyeMaterial.emissiveIntensity = isTelegraphing || d.hitFlashTimer > 0 ? 2.8 : 1.25;
    if (d.hitFlashTimer > 0) {
      this.dragonRig.scaleMaterial.emissive.setHex(0xffe066);
      this.dragonRig.scaleMaterial.emissiveIntensity = 0.7;
    } else {
      this.dragonRig.scaleMaterial.emissive.setHex(isTelegraphing ? 0xff4d00 : 0x000000);
      this.dragonRig.scaleMaterial.emissiveIntensity = isTelegraphing
        ? 0.25 + d.telegraphProgress * 0.35
        : 0;
    }

    // Striding legs & undulating tail
    for (let i = 0; i < this.dragonRig.legs.length; i++) {
      const phase = d.tailPhase * 1.4 + (i % 2 === 0 ? 0 : Math.PI);
      this.dragonRig.legs[i].rotation.x = d.y > 0.5 ? 0.35 : Math.sin(phase) * 0.25;
    }
    for (let i = 0; i < this.dragonRig.tailSegments.length; i++) {
      this.dragonRig.tailSegments[i].rotation.y = Math.sin(d.tailPhase - i * 0.65) * 0.28;
    }

    // Dragon contact shadow shrinks smoothly with altitude
    const shadowScale = Math.max(0.45, 1 - d.y * 0.055);
    this.dragonRig.shadowDisc.scale.setScalar(shadowScale);
    (this.dragonRig.shadowDisc.material as THREE.MeshBasicMaterial).opacity =
      0.52 * shadowScale;

    // 3. Dragon Telegraph Ground Indicators
    if (d.telegraphType === 'swoop') {
      this.swoopTelegraph.visible = true;
      this.swoopTelegraph.position.set(d.targetX, 0.05, d.targetZ);
      this.swoopTelegraph.rotation.y = this.ambientClock * 1.8;
      const pulse = 0.72 + d.telegraphProgress * 0.32;
      this.swoopTelegraph.scale.setScalar(pulse);
    } else {
      this.swoopTelegraph.visible = false;
    }

    if (d.telegraphType === 'lunge') {
      this.lungeTelegraph.visible = true;
      this.lungeTelegraph.position.set(d.x, 0.05, d.z);
      this.lungeTelegraph.rotation.y = Math.atan2(d.lungeDirX, d.lungeDirZ);
      (this.lungeTelegraph.material as THREE.MeshBasicMaterial).opacity =
        0.25 + d.telegraphProgress * 0.42;
    } else {
      this.lungeTelegraph.visible = false;
    }

    // 4. Sunberries sync & nearest-berry compass
    const activeIds = new Set<number>();
    let nearestDist = Infinity;
    let nearestBerryX = 0;
    let nearestBerryZ = 0;

    for (const berry of this.state.berries) {
      if (berry.collected) continue;
      activeIds.add(berry.id);
      let mesh = this.berryMeshes.get(berry.id);
      if (!mesh) {
        mesh = createSunberryMesh(this.textures);
        this.scene.add(mesh);
        this.berryMeshes.set(berry.id, mesh);
      }
      mesh.position.set(berry.x, 0, berry.z);
      const cluster = mesh.getObjectByName('berryCluster');
      if (cluster) {
        cluster.position.y = 0.72 + Math.sin(this.ambientClock * 3.1 + berry.bobOffset) * 0.14;
        cluster.rotation.y = this.ambientClock * 1.3 + berry.bobOffset;
      }
      const dist = distance2D(p.x, p.z, berry.x, berry.z);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestBerryX = berry.x;
        nearestBerryZ = berry.z;
      }
    }

    for (const [id, mesh] of this.berryMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.berryMeshes.delete(id);
      }
    }

    if (this.state.phase === 'playing' && !p.swallowed && nearestDist < Infinity) {
      this.compassArrow.visible = true;
      this.compassArrow.position.set(p.x, 0, p.z);
      this.compassArrow.rotation.y = Math.atan2(nearestBerryX - p.x, nearestBerryZ - p.z);
    } else {
      this.compassArrow.visible = false;
    }

    // Show crimson dragon-direction arrow when dragon is within threat distance
    const distDragon = distance2D(p.x, p.z, d.x, d.z);
    if (this.state.phase === 'playing' && !p.swallowed && distDragon < 22) {
      this.threatArrow.visible = true;
      this.threatArrow.position.set(p.x, 0, p.z);
      this.threatArrow.rotation.y = Math.atan2(d.x - p.x, d.z - p.z);
    } else {
      this.threatArrow.visible = false;
    }

    // 5. Ember Puffs sync
    const activeEmbers = new Set<number>();
    for (const ember of this.state.embers) {
      if (!ember.active) continue;
      activeEmbers.add(ember.id);
      let mesh = this.emberMeshes.get(ember.id);
      if (!mesh) {
        mesh = createEmberPuffMesh();
        this.scene.add(mesh);
        this.emberMeshes.set(ember.id, mesh);
      }
      const bounceY = 0.52 + Math.abs(Math.sin(ember.age * 7.5)) * 0.65;
      mesh.position.set(ember.x, bounceY, ember.z);
      mesh.rotation.y = ember.age * 5;
    }
    for (const [id, mesh] of this.emberMeshes.entries()) {
      if (!activeEmbers.has(id)) {
        this.scene.remove(mesh);
        this.emberMeshes.delete(id);
      }
    }

    // 6. Wall-clipped Dragon Ground Vision Cone (visual truth matches LOS gameplay 1:1!)
    this.updateDragonVisionCone();

    // 7. Keep directional sun shadow frustum centered on scout across the huge 200m forest
    this.sunLight.position.set(p.x + 26, 38, p.z + 22);
    this.sunLight.target.position.set(p.x, 0, p.z);

    // 8. Campfire gentle flicker & subtle fern breeze sway
    const flicker = 1 + Math.sin(this.ambientClock * 11) * 0.1 + Math.cos(this.ambientClock * 17) * 0.06;
    this.campfireFlame.scale.set(1, flicker, 1);
    this.campfireLight.intensity = 3.0 * flicker;

    for (let i = 0; i < this.fernGroups.length; i++) {
      this.fernGroups[i].rotation.z = Math.sin(this.ambientClock * 1.9 + i) * 0.04;
    }
  }

  private updateDragonVisionCone(): void {
    const p = this.state.player;
    const d = this.state.dragon;
    const rig = this.visionConeRig;

    // Hide ground cone while player is swallowed or dragon is soaring overhead
    if (p.swallowed || d.y > 2.5) {
      rig.group.visible = false;
      return;
    }

    rig.group.visible = true;
    const visionRange = getDragonVisionRange(this.state.threatTier, false);
    const halfAngle = GAME_CONSTANTS.DRAGON_VISION_HALF_ANGLE;
    const isAlert =
      d.playerSpotted ||
      d.state === 'stalk' ||
      d.state === 'windup_lunge' ||
      d.state === 'lunge';

    rig.fillMat.color.setHex(isAlert ? 0xff3b30 : 0xffb703);
    rig.fillMat.opacity = isAlert ? 0.34 : 0.24;
    rig.borderMat.color.setHex(isAlert ? 0xff7b6b : 0xffe066);
    rig.borderMat.opacity = isAlert ? 0.94 : 0.82;

    // Pre-filter obstacles within visionRange + 4.5m once per frame for fast 29-ray clipping
    const nearby = this.nearbyObstaclesBuf;
    nearby.length = 0;
    const maxCheckSq = (visionRange + 4.5) * (visionRange + 4.5);
    for (let i = 0; i < this.layout.obstacles.length; i++) {
      const ob = this.layout.obstacles[i];
      const dx = ob.x - d.x;
      const dz = ob.z - d.z;
      if (dx * dx + dz * dz <= maxCheckSq) {
        nearby.push(ob);
      }
    }

    const fillAttr = rig.fillGeo.getAttribute('position') as THREE.BufferAttribute;
    const borderAttr = rig.borderGeo.getAttribute('position') as THREE.BufferAttribute;
    const segs = rig.segments;

    const originY = 0.08;
    const borderY = 0.11;
    fillAttr.setXYZ(0, d.x, originY, d.z);
    borderAttr.setXYZ(0, d.x, borderY, d.z);

    for (let i = 0; i <= segs; i++) {
      const frac = i / segs;
      const rayAngle = d.facing - halfAngle + frac * halfAngle * 2;
      const hitDist = castVisionRay(d.x, d.z, rayAngle, visionRange, nearby);
      const rx = d.x + Math.sin(rayAngle) * hitDist;
      const rz = d.z + Math.cos(rayAngle) * hitDist;
      fillAttr.setXYZ(i + 1, rx, originY, rz);
      borderAttr.setXYZ(i + 1, rx, borderY, rz);
    }

    borderAttr.setXYZ(segs + 2, d.x, borderY, d.z);
    fillAttr.needsUpdate = true;
    borderAttr.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    const damp = 1 - Math.exp(-6.5 * dt);

    if (this.state.phase === 'title') {
      // Unobstructed storybook view over the cottage garden framing cottage, scout, looping trails, AND dragon + vision cone
      const sway = Math.sin(this.ambientClock * 0.22) * 3.2;
      _camTargetPos.set(
        2.5 + sway,
        18.2,
        this.layout.spawnPos.z + 15.5,
      );
      _camLookTarget.set(1.2, 1.4, this.layout.spawnPos.z - 9.5);
      this.camera.position.lerp(_camTargetPos, damp);
      _currentLook.lerp(_camLookTarget, damp);
      this.camera.lookAt(_currentLook);
      return;
    }

    const p = this.state.player;
    const d = this.state.dragon;
    const distToDragon = distance2D(p.x, p.z, d.x, d.z);

    // Subtle zoom-out when dragon approaches or on narrow portrait phone screens
    const threatZoom = distToDragon < 18 ? (18 - distToDragon) * 0.2 : 0;
    const portraitZoom = this.camera.aspect < 0.85 ? (0.85 - this.camera.aspect) * 14 : 0;

    if (p.swallowed) {
      // Keep camera outside in the sunlit woods, framed closely on the wobbling dragon
      _camTargetPos.set(
        d.x,
        11.6 + portraitZoom * 0.7,
        d.z + 12.2 + portraitZoom * 0.8,
      );
      _camLookTarget.set(d.x, 1.85, d.z);
    } else {
      const lookLeadX = p.vx * 0.22;
      const lookLeadZ = p.vz * 0.22;

      _camTargetPos.set(
        p.x + lookLeadX * 0.4,
        17.5 + (threatZoom + portraitZoom) * 0.85,
        p.z + 17.8 + (threatZoom + portraitZoom) * 0.9,
      );
      _camLookTarget.set(p.x + lookLeadX * 0.5, 0.9, p.z + lookLeadZ * 0.5);
    }

    this.camera.position.lerp(_camTargetPos, damp);
    _currentLook.lerp(_camLookTarget, damp);

    // Decaying trauma * trauma camera shake
    const traumaSq = this.state.cameraTrauma * this.state.cameraTrauma;
    const shakeX = traumaSq > 0.001 ? (Math.random() - 0.5) * 1.15 * traumaSq : 0;
    const shakeY = traumaSq > 0.001 ? (Math.random() - 0.5) * 0.85 * traumaSq : 0;

    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.lookAt(_currentLook);
  }

  private syncBodyDataset(): void {
    document.body.dataset.state = this.state.phase;
    document.body.dataset.outcome = this.state.outcome;
    document.body.dataset.hp = String(this.state.player.hp);
    document.body.dataset.dragonHp = String(this.state.dragon.hp);
    document.body.dataset.spotted = String(this.state.dragon.playerSpotted);
    document.body.dataset.swallowed = String(this.state.player.swallowed);
    document.body.dataset.berries = String(this.state.berriesCollected);
  }

  private pushHudSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 160) return;
    this.lastHudPush = now;

    const dist = Math.round(
      distance2D(
        this.state.player.x,
        this.state.player.z,
        this.state.dragon.x,
        this.state.dragon.z,
      ),
    );

    this.callbacks.onHudUpdate({
      phase: this.state.phase,
      outcome: this.state.outcome,
      hp: this.state.player.hp,
      maxHp: this.state.player.maxHp,
      dragonHp: this.state.dragon.hp,
      dragonMaxHp: this.state.dragon.maxHp,
      dragonSpotted: this.state.dragon.playerSpotted,
      swallowed: this.state.player.swallowed,
      escapeProgress: Math.round(this.state.player.escapeProgress),
      berriesCollected: this.state.berriesCollected,
      berriesTarget: this.state.berriesTarget,
      score: Math.round(this.state.score),
      elapsedSeconds: Math.floor(this.state.elapsed),
      threatTier: this.state.threatTier,
      hiddenInFern: this.state.player.hiddenInFern,
      alertText: this.state.lastAlertText,
      bestBerries: this.records.bestBerries,
      bestTimeSeconds: this.records.bestTimeSeconds,
      bestScore: this.records.bestScore,
      muted: this.audio.isMuted(),
      dragonDistance: dist,
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pagehide', this.handlePageHide);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver.disconnect();

    this.visionConeRig.dispose();
    this.envDispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
