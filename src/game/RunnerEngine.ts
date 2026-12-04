import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { CHARACTER_SKINS, LEVEL_CONFIGS } from '../data/characters';
import { CharacterSkin, HudSnapshot } from '../types/game';
import {
  CharacterRig,
  ObstacleKind,
  PowerUpKind,
  TeacherRig,
  createCharacterModel,
  createCityChunk,
  createCoinModel,
  createObstacleModel,
  createPassThroughGateModel,
  createPowerUpModel,
  createSkyCloudGroup,
  createTeacherChaserModel,
} from './models';

const LANE_X = [-2.6, 0, 2.6] as const;
const CHUNK_LENGTH = 28;
const CHUNK_COUNT = 7;

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

interface SpawnedObstacle {
  id: number;
  kind: ObstacleKind;
  lane: number;
  z: number;
  mustSlide: boolean;
  jumpable: boolean;
  height: number;
  halfDepth: number;
  group: THREE.Group;
  hit: boolean;
}

interface SpawnedCoin {
  lane: number;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface SpawnedPowerUp {
  kind: PowerUpKind;
  lane: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface ParticleBurstItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ActivePassGate {
  gateNumber: number;
  z: number;
  group: THREE.Group;
  passed: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGatePassed: (gateNumber: number) => void;
  onCrashToStart: (finalHud: HudSnapshot) => void;
  onPlayerHitFeedback: (livesLeft: number, fatal: boolean) => void;
}

export class RunnerEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private frameId = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  private mode: 'menu' | 'playing' | 'paused' | 'crashing' | 'ended' = 'menu';
  private skin: CharacterSkin = CHARACTER_SKINS[0];
  private character!: CharacterRig;
  private teacherChaser!: TeacherRig;
  private cityChunks: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];

  // Player kinematics
  private targetLane = 1;
  private currentX = 0;
  private currentY = 0;
  private velocityY = 0;
  private isGrounded = true;
  private jumpBufferTime = 0;
  private slideTimer = 0;
  private runAnimPhase = 0;

  // 3-Lives & Teacher Pursuit
  private lives = 3;
  private readonly maxLives = 3;
  private invincibleTimer = 0;
  private stumbleSlowTimer = 0;
  private teacherZ = 2.85;
  private teacherX = 0;
  private teacherSwingTimer = 0;

  // Game progress & timed gate rules
  private currentLevel: 1 | 2 | 3 = 1;
  private speed = 13.0;
  private score = 0;
  private runCoins = 0;
  private comboCoins = 0;
  private distanceMeters = 0;
  private nextGateNumber = 1;
  private totalGates = 5;
  private gateIntervalMinSeconds = 30;
  private gateIntervalMaxSeconds = 60;
  private secondsToNextGate = 12;

  // Power-ups
  private magnetTime = 0;
  private doubleScoreTime = 0;

  // Feel & Juice
  private hitstopTimer = 0;
  private crashResetTimer = 0;
  private shakeIntensity = 0;
  private elapsedMenuTime = 0;
  private hudEmitAccum = 0;
  private isBoosting = false;
  private boostFactor = 0;

  // Entities
  private obstacles: SpawnedObstacle[] = [];
  private coins: SpawnedCoin[] = [];
  private powerUps: SpawnedPowerUp[] = [];
  private activeGate: ActivePassGate | null = null;
  private particles: ParticleBurstItem[] = [];
  private nextSpawnDistance = 26;
  private obstacleIdCounter = 1;

  private particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private coinTemplate: THREE.Group;

  // Touch state
  private touchStartX = 0;
  private touchStartY = 0;
  private boostHoldTimer: number | null = null;

  constructor(
    container: HTMLElement,
    initialSkin: CharacterSkin,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.skin = initialSkin;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color('#5fd4ff');
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog('#cffafe', 54, 155);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.2, 185);
    this.camera.position.set(0.25, 2.25, 6.2);
    this.camera.lookAt(0, 1.5, -22);

    this.setupLighting();
    this.setupCityChunks();
    this.setupClouds();
    this.coinTemplate = createCoinModel();
    this.rebuildCharacter(this.skin);
    this.character.root.rotation.y = Math.PI - 0.14;
    this.teacherChaser = createTeacherChaserModel();
    this.teacherChaser.root.visible = false;
    this.scene.add(this.teacherChaser.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.clock.start();
    this.startLoop();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#475569', 1.15);
    hemi.position.set(0, 45, 0);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fffbeb', 1.95);
    keyLight.position.set(16, 30, 20);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 85;
    const d = 18;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.85);
    rimLight.position.set(-14, 14, -22);
    this.scene.add(rimLight);
  }

  private setupCityChunks(): void {
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = createCityChunk(i, CHUNK_LENGTH, this.maxAnisotropy);
      chunk.position.z = 14 - i * CHUNK_LENGTH;
      this.cityChunks.push(chunk);
      this.scene.add(chunk);
    }
  }

  private setupClouds(): void {
    const cloudSpots: [number, number, number, number][] = [
      [-26, 26, -78, 1.8],
      [22, 29, -95, 2.2],
      [-10, 32, -120, 2.5],
      [34, 24, -62, 1.6],
      [-38, 22, -48, 1.5],
    ];
    for (const [x, y, z, s] of cloudSpots) {
      const cloud = createSkyCloudGroup();
      cloud.position.set(x, y, z);
      cloud.scale.setScalar(s);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  public setSkin(skin: CharacterSkin): void {
    if (this.skin.id === skin.id && this.character) return;
    this.skin = skin;
    this.rebuildCharacter(skin);
  }

  private rebuildCharacter(skin: CharacterSkin): void {
    if (this.character) {
      this.scene.remove(this.character.root);
    }
    this.character = createCharacterModel(skin, this.maxAnisotropy);
    this.character.root.position.set(this.currentX, 0, 0);
    this.character.root.rotation.set(0, this.mode === 'menu' ? Math.PI - 0.14 : 0, 0);
    this.character.hoverboard.visible = this.mode === 'menu';
    this.scene.add(this.character.root);
  }

  private getRandomGateInterval(): number {
    const min = Math.max(5, Math.min(180, this.gateIntervalMinSeconds));
    const max = Math.max(min, Math.min(180, this.gateIntervalMaxSeconds));
    return min + Math.random() * (max - min);
  }

  public setBoost(active: boolean): void {
    const next = active && this.mode === 'playing';
    if (this.isBoosting !== next) {
      this.isBoosting = next;
      this.emitHud();
    }
  }

  public startRun(
    level: 1 | 2 | 3,
    options?: {
      totalGates?: number;
      gateIntervalMinSeconds?: number;
      gateIntervalMaxSeconds?: number;
    }
  ): void {
    this.clearDynamicEntities();
    for (let i = 0; i < this.cityChunks.length; i++) {
      this.cityChunks[i].position.z = 14 - i * CHUNK_LENGTH;
    }
    this.currentLevel = level;
    const cfg = LEVEL_CONFIGS[level];
    this.speed = cfg.baseSpeed;
    this.isBoosting = false;
    this.boostFactor = 0;
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
    this.score = 0;
    this.runCoins = 0;
    this.comboCoins = 0;
    this.distanceMeters = 0;
    this.targetLane = 1;
    this.currentX = 0;
    this.currentY = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.magnetTime = 0;
    this.doubleScoreTime = 0;
    this.crashResetTimer = 0;
    this.lives = this.maxLives;
    this.invincibleTimer = 0;
    this.stumbleSlowTimer = 0;
    this.teacherZ = 2.85;
    this.teacherX = 0;
    this.teacherSwingTimer = 0;
    this.totalGates = Math.min(
      30,
      Math.max(1, Math.round(options?.totalGates ?? 5))
    );
    this.gateIntervalMinSeconds = Math.min(
      180,
      Math.max(5, Math.round(options?.gateIntervalMinSeconds ?? 30))
    );
    this.gateIntervalMaxSeconds = Math.max(
      this.gateIntervalMinSeconds,
      Math.min(180, Math.round(options?.gateIntervalMaxSeconds ?? 60))
    );
    this.nextGateNumber = 1;
    this.secondsToNextGate = Math.min(this.gateIntervalMinSeconds, 12);
    this.character.root.rotation.set(0, 0, 0);
    this.character.root.visible = true;
    this.character.bodyGroup.visible = true;
    this.character.hoverboard.visible = false;
    this.teacherChaser.root.visible = true;
    this.teacherChaser.root.position.set(0, 0, this.teacherZ);
    this.teacherChaser.root.rotation.set(0, 0, 0);

    this.nextSpawnDistance = level === 1 ? 26 : level === 2 ? 18 : 13;
    this.mode = 'playing';
    this.clock.getDelta();
    this.emitHud();
  }

  public setModeMenu(): void {
    this.clearDynamicEntities();
    for (let i = 0; i < this.cityChunks.length; i++) {
      this.cityChunks[i].position.z = 14 - i * CHUNK_LENGTH;
    }
    this.mode = 'menu';
    this.isBoosting = false;
    this.boostFactor = 0;
    this.lives = this.maxLives;
    this.invincibleTimer = 0;
    this.stumbleSlowTimer = 0;
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
    this.currentX = 0;
    this.currentY = 0;
    this.slideTimer = 0;
    this.character.root.position.set(0, 0, 0);
    this.character.root.rotation.set(0, Math.PI - 0.14, 0);
    this.character.root.visible = true;
    this.character.bodyGroup.visible = true;
    this.character.hoverboard.visible = true;
    this.teacherChaser.root.visible = false;
  }

  public pause(): void {
    if (this.mode === 'playing') {
      this.isBoosting = false;
      this.mode = 'paused';
      this.emitHud();
    }
  }

  public resume(): void {
    if (this.mode === 'paused') {
      this.isBoosting = false;
      this.mode = 'playing';
      this.clock.getDelta();
    }
  }

  public celebrateCorrectAnswer(): void {
    this.score += 10;
    this.runCoins += 10;
    this.spawnBurst(this.currentX, this.currentY + 1.4, 0, '#34d399', 16);
    this.emitHud();
  }

  public finishVictory(): void {
    this.isBoosting = false;
    this.mode = 'ended';
    this.teacherChaser.root.visible = false;
    soundEngine.playGateOpen();
    this.spawnBurst(this.currentX, this.currentY + 1.6, 0, '#facc15', 24);
    this.emitHud();
  }

  public moveLeft(): void {
    if (this.mode !== 'playing') return;
    if (this.targetLane > 0) {
      this.targetLane -= 1;
      soundEngine.playLaneShift();
    }
  }

  public moveRight(): void {
    if (this.mode !== 'playing') return;
    if (this.targetLane < 2) {
      this.targetLane += 1;
      soundEngine.playLaneShift();
    }
  }

  public triggerJump(): void {
    if (this.mode !== 'playing') return;
    this.jumpBufferTime = 0.16;
  }

  public triggerSlide(): void {
    if (this.mode !== 'playing') return;
    if (!this.isGrounded) {
      this.velocityY = Math.min(this.velocityY, -18);
    }
    if (this.slideTimer <= 0.1) {
      soundEngine.playSlide();
    }
    this.slideTimer = 0.75;
  }

  private clearDynamicEntities(): void {
    for (const o of this.obstacles) this.scene.remove(o.group);
    for (const c of this.coins) this.scene.remove(c.mesh);
    for (const p of this.powerUps) this.scene.remove(p.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    if (this.activeGate) {
      this.scene.remove(this.activeGate.group);
      this.activeGate = null;
    }
    this.obstacles = [];
    this.coins = [];
    this.powerUps = [];
    this.particles = [];
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count = 12
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x, y, z);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 7,
        2 + Math.random() * 6,
        (Math.random() - 0.5) * 7
      );
      this.scene.add(m);
      this.particles.push({ mesh: m, vel, life: 0.55, maxLife: 0.55 });
    }
  }

  private spawnWave(): void {
    const spawnZ = -108;

    const patternRoll = Math.random();
    const obstaclePool: ObstacleKind[] =
      this.currentLevel === 1
        ? ['barrier', 'crate', 'money_stack', 'high_fence', 'finance_icon']
        : this.currentLevel === 2
          ? [
              'barrier',
              'crate',
              'high_fence',
              'vehicle',
              'money_stack',
              'finance_icon',
            ]
          : [
              'barrier',
              'crate',
              'high_fence',
              'vehicle',
              'closed_gate',
              'money_stack',
              'finance_icon',
            ];

    const lanes = [0, 1, 2];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const twoLaneChance =
      this.currentLevel === 1 ? 0.25 : this.currentLevel === 2 ? 0.58 : 0.86;
    const blockTwoLanes = patternRoll < twoLaneChance;
    const countToBlock = blockTwoLanes ? 2 : 1;

    for (let i = 0; i < countToBlock; i++) {
      const lane = lanes[i];
      const kind = obstaclePool[Math.floor(Math.random() * obstaclePool.length)];
      const built = createObstacleModel(kind);
      built.group.position.set(LANE_X[lane], 0, spawnZ);
      this.scene.add(built.group);

      this.obstacles.push({
        id: this.obstacleIdCounter++,
        kind,
        lane,
        z: spawnZ,
        mustSlide: built.mustSlide,
        jumpable: built.jumpable,
        height: built.height,
        halfDepth: kind === 'vehicle' || kind === 'closed_gate' ? 1.55 : 0.65,
        group: built.group,
        hit: false,
      });

      if (built.jumpable && Math.random() < 0.55) {
        this.spawnCoin(lane, 2.05, spawnZ);
      }
    }

    const freeLane = lanes[countToBlock];
    const coinCount = 3 + Math.floor(Math.random() * 3);
    for (let c = 0; c < coinCount; c++) {
      this.spawnCoin(freeLane, 0.72, spawnZ - c * 2.3);
    }

    if (Math.random() < 0.12) {
      const kinds: PowerUpKind[] = ['magnet', 'double_score'];
      const pKind = kinds[Math.floor(Math.random() * kinds.length)];
      const pMesh = createPowerUpModel(pKind);
      pMesh.position.set(LANE_X[freeLane], 1.15, spawnZ + 2.6);
      this.scene.add(pMesh);
      this.powerUps.push({
        kind: pKind,
        lane: freeLane,
        z: spawnZ + 2.6,
        mesh: pMesh,
        collected: false,
      });
    }
  }

  private spawnCoin(lane: number, y: number, z: number): void {
    const mesh = this.coinTemplate.clone();
    const x = LANE_X[lane];
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.coins.push({ lane, x, y, z, mesh, collected: false });
  }

  private snapshotHud(): HudSnapshot {
    return {
      score: Math.floor(this.score),
      runCoins: this.runCoins,
      level: this.currentLevel,
      distanceMeters: Math.floor(this.distanceMeters),
      nextGateNumber: this.nextGateNumber,
      totalGates: this.totalGates,
      secondsToNextGate: Math.max(0, Number(this.secondsToNextGate.toFixed(1))),
      powerUps: {
        magnetTime: Math.max(0, Number(this.magnetTime.toFixed(1))),
        doubleScoreTime: Math.max(0, Number(this.doubleScoreTime.toFixed(1))),
      },
      comboCoins: this.comboCoins,
      boosting: this.isBoosting,
      lives: this.lives,
      maxLives: this.maxLives,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.snapshotHud());
  }

  private updateClouds(dt: number): void {
    for (const cloud of this.clouds) {
      cloud.position.x += dt * 1.1;
      if (cloud.position.x > 48) {
        cloud.position.x = -48;
      }
    }
  }

  private updateMenuScene(dt: number): void {
    this.elapsedMenuTime += dt;
    this.updateClouds(dt);

    // Gentle lively avenue motion matching the hero jogging toward the camera
    const menuScroll = dt * 3.4;
    for (const chunk of this.cityChunks) {
      chunk.position.z -= menuScroll;
      if (chunk.position.z < 14 - (CHUNK_COUNT - 0.5) * CHUNK_LENGTH) {
        chunk.position.z += CHUNK_COUNT * CHUNK_LENGTH;
      }
    }

    const panX = Math.sin(this.elapsedMenuTime * 0.55) * 0.48 + 0.25;
    const panY = 2.22 + Math.sin(this.elapsedMenuTime * 0.8) * 0.08;
    const panZ = 6.15 + Math.cos(this.elapsedMenuTime * 0.45) * 0.28;
    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      panX,
      3.5,
      dt
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      panY,
      3.5,
      dt
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      panZ,
      3.5,
      dt
    );
    _vec3A.set(0, 1.52, -22);
    this.camera.lookAt(_vec3A);

    this.character.root.rotation.y = THREE.MathUtils.damp(
      this.character.root.rotation.y,
      Math.PI - 0.18 + Math.sin(this.elapsedMenuTime * 1.1) * 0.12,
      5,
      dt
    );
    this.character.hoverboard.visible = true;
    this.runAnimPhase += dt * 5.2;
    this.animateCharacter(dt, true);
  }

  private animateCharacter(dt: number, isHoverboardMenu = false): void {
    const onHoverboard =
      isHoverboardMenu || this.magnetTime > 0 || this.doubleScoreTime > 0;
    this.character.hoverboard.visible = onHoverboard;

    const sliding = this.slideTimer > 0;

    if (onHoverboard && !sliding) {
      // Iconic Subway Surfers hoverboard surfing stance (one foot forward, arms out balancing)
      const hoverFloat = Math.sin(this.runAnimPhase * 1.1) * 0.04;
      this.character.hoverboard.position.y = 0.11 + hoverFloat;
      this.character.hoverboard.rotation.z =
        Math.sin(this.elapsedMenuTime * 1.4) * (isHoverboardMenu ? 0.08 : 0.03);
      this.character.hoverboard.rotation.y = isHoverboardMenu ? 0.28 : 0.22;

      this.character.leftLeg.rotation.x = 0.26;
      this.character.rightLeg.rotation.x = -0.28;
      this.character.leftArm.rotation.x = -0.15;
      this.character.leftArm.rotation.z = -0.58;
      this.character.rightArm.rotation.x = isHoverboardMenu
        ? -1.35 + Math.sin(this.elapsedMenuTime * 4) * 0.18
        : 0.2;
      this.character.rightArm.rotation.z = 0.58;
    } else {
      const legSwing = this.isGrounded ? Math.sin(this.runAnimPhase) * 0.72 : 0.35;
      const armSwing = this.isGrounded ? Math.sin(this.runAnimPhase) * 0.65 : -0.6;

      this.character.leftLeg.rotation.x = legSwing;
      this.character.rightLeg.rotation.x = -legSwing;
      this.character.leftArm.rotation.x = -armSwing;
      this.character.rightArm.rotation.x = armSwing;
      this.character.leftArm.rotation.z = 0;
      this.character.rightArm.rotation.z = 0;
    }

    const baseHeight = onHoverboard ? 1.0 : 0.88;
    const targetBodyY = sliding
      ? 0.44
      : baseHeight +
        (onHoverboard
          ? Math.sin(this.runAnimPhase * 1.1) * 0.04
          : Math.abs(Math.sin(this.runAnimPhase)) * 0.06);
    const targetBodyRotX = sliding ? -0.95 : -0.06;
    const targetScaleY = sliding ? 0.65 : 1.0;

    this.character.bodyGroup.position.y = THREE.MathUtils.damp(
      this.character.bodyGroup.position.y,
      targetBodyY,
      18,
      dt
    );
    this.character.bodyGroup.rotation.x = THREE.MathUtils.damp(
      this.character.bodyGroup.rotation.x,
      targetBodyRotX,
      16,
      dt
    );
    this.character.bodyGroup.scale.y = THREE.MathUtils.damp(
      this.character.bodyGroup.scale.y,
      targetScaleY,
      16,
      dt
    );

    const laneDiff = LANE_X[this.targetLane] - this.currentX;
    this.character.root.rotation.z = THREE.MathUtils.damp(
      this.character.root.rotation.z,
      -laneDiff * 0.14,
      14,
      dt
    );

    const shadowScale = Math.max(0.45, 1 - this.currentY * 0.25);
    this.character.shadowMesh.scale.setScalar(shadowScale);
    this.character.shadowMesh.position.y = -this.currentY + 0.025;
  }

  private animateTeacherChaser(dt: number): void {
    if (!this.teacherChaser.root.visible) return;

    const baseZ =
      this.lives >= 3 ? 2.85 : this.lives === 2 ? 2.05 : 1.35;
    const targetZ = Math.max(
      1.05,
      baseZ + (this.isBoosting ? 0.75 : 0) - (this.stumbleSlowTimer > 0 ? 0.55 : 0)
    );
    this.teacherZ = THREE.MathUtils.damp(this.teacherZ, targetZ, 5.5, dt);
    this.teacherX = THREE.MathUtils.damp(this.teacherX, this.currentX, 8.5, dt);

    this.teacherChaser.root.position.set(this.teacherX, 0, this.teacherZ);
    const leanZ = -(this.currentX - this.teacherX) * 0.16;
    this.teacherChaser.root.rotation.z = THREE.MathUtils.damp(
      this.teacherChaser.root.rotation.z,
      leanZ,
      10,
      dt
    );

    const teacherPhase = this.runAnimPhase * 1.12 + 0.6;
    const legSwing = Math.sin(teacherPhase) * 0.78;
    this.teacherChaser.leftLeg.rotation.x = legSwing;
    this.teacherChaser.rightLeg.rotation.x = -legSwing;
    this.teacherChaser.leftArm.rotation.x = -legSwing * 0.85;

    if (this.teacherSwingTimer > 0) {
      this.teacherSwingTimer = Math.max(0, this.teacherSwingTimer - dt);
    }
    const swingAngle =
      this.teacherSwingTimer > 0
        ? -1.45 - Math.sin(this.teacherSwingTimer * 18) * 0.65
        : -1.05 + Math.sin(teacherPhase * 1.35) * 0.35;
    this.teacherChaser.rightArm.rotation.x = swingAngle;
    this.teacherChaser.bodyGroup.position.y =
      0.96 + Math.abs(Math.sin(teacherPhase)) * 0.065;
    this.teacherChaser.bodyGroup.rotation.x = -0.14;
  }

  private updateCrashing(dt: number): void {
    this.updateParticles(dt);
    this.teacherZ = THREE.MathUtils.damp(this.teacherZ, 0.65, 10, dt);
    this.teacherX = THREE.MathUtils.damp(this.teacherX, this.currentX, 12, dt);
    this.teacherChaser.root.position.set(this.teacherX, 0, this.teacherZ);
    if (this.teacherSwingTimer > 0) {
      this.teacherSwingTimer = Math.max(0, this.teacherSwingTimer - dt);
    }
    this.teacherChaser.rightArm.rotation.x =
      -1.35 - Math.sin(this.crashResetTimer * 18) * 0.7;

    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(
        this.shakeIntensity,
        0,
        8,
        dt
      );
    }
    this.crashResetTimer -= dt;
    if (this.crashResetTimer <= 0) {
      this.mode = 'ended';
      this.callbacks.onCrashToStart(this.snapshotHud());
    }
  }

  private updatePlaying(dt: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.updateClouds(dt);
    if (this.magnetTime > 0) this.magnetTime = Math.max(0, this.magnetTime - dt);
    if (this.doubleScoreTime > 0)
      this.doubleScoreTime = Math.max(0, this.doubleScoreTime - dt);
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }
    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
      this.character.bodyGroup.visible =
        Math.floor(this.invincibleTimer * 16) % 2 === 0;
    } else {
      this.character.bodyGroup.visible = true;
    }
    if (this.stumbleSlowTimer > 0) {
      this.stumbleSlowTimer = Math.max(0, this.stumbleSlowTimer - dt);
    }

    if (this.jumpBufferTime > 0) {
      this.jumpBufferTime -= dt;
      if (this.isGrounded) {
        this.velocityY = 11.8;
        this.isGrounded = false;
        this.jumpBufferTime = 0;
        this.slideTimer = 0;
        soundEngine.playJump();
      }
    }

    if (!this.isGrounded) {
      this.velocityY += -31.5 * dt;
      this.currentY += this.velocityY * dt;
      if (this.currentY <= 0) {
        this.currentY = 0;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    }

    const targetX = LANE_X[this.targetLane];
    this.currentX = THREE.MathUtils.damp(this.currentX, targetX, 15, dt);
    this.character.root.position.set(this.currentX, this.currentY, 0);

    // Speed ramp scaled by level + hold-to-sprint boost (+60% speed) + brief stumble slowdown
    const cfg = LEVEL_CONFIGS[this.currentLevel];
    const accelRate =
      this.currentLevel === 1 ? 0.08 : this.currentLevel === 2 ? 0.16 : 0.28;
    this.speed = Math.min(cfg.maxSpeed, this.speed + dt * accelRate);
    this.boostFactor = THREE.MathUtils.damp(
      this.boostFactor,
      this.isBoosting ? 1 : 0,
      9,
      dt
    );
    const stumbleFactor = this.stumbleSlowTimer > 0 ? 0.72 : 1;
    const effectiveSpeed =
      this.speed * (1 + this.boostFactor * 0.6) * stumbleFactor;

    const speedFovBoost = Math.max(0, (this.speed - 12.5) * 0.28);
    const targetFov = 56 + speedFovBoost + this.boostFactor * 8.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.06) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.runAnimPhase += dt * (effectiveSpeed * 0.85);
    this.animateCharacter(dt);
    this.animateTeacherChaser(dt);

    const moveZ = effectiveSpeed * dt;
    const scoreMult = this.doubleScoreTime > 0 ? 2 : 1;
    this.score += moveZ * 0.85 * scoreMult;
    this.distanceMeters += moveZ;

    for (const chunk of this.cityChunks) {
      chunk.position.z += moveZ;
      if (chunk.position.z > CHUNK_LENGTH + 14) {
        chunk.position.z -= CHUNK_COUNT * CHUNK_LENGTH;
      }
    }

    // Timed 3D pass-through gate management (totalGates, configured spacing)
    if (this.nextGateNumber <= this.totalGates && !this.activeGate) {
      const timeDrain = dt * (1 + this.boostFactor * 0.6);
      this.secondsToNextGate = Math.max(0, this.secondsToNextGate - timeDrain);
      if (this.secondsToNextGate <= 5.5) {
        const spawnGateZ = -Math.max(
          40,
          effectiveSpeed * this.secondsToNextGate
        );
        const gateGroup = createPassThroughGateModel(
          this.nextGateNumber,
          this.maxAnisotropy
        );
        gateGroup.position.set(0, 0, spawnGateZ);
        this.scene.add(gateGroup);
        this.activeGate = {
          gateNumber: this.nextGateNumber,
          z: spawnGateZ,
          group: gateGroup,
          passed: false,
        };
      }
    }

    if (this.activeGate) {
      this.activeGate.z += moveZ;
      this.activeGate.group.position.z = this.activeGate.z;

      if (!this.activeGate.passed) {
        this.secondsToNextGate = Math.max(
          0,
          -this.activeGate.z / Math.max(1, effectiveSpeed)
        );
        if (this.activeGate.z >= 0) {
          this.activeGate.passed = true;
          const passedGate = this.activeGate.gateNumber;
          this.isBoosting = false;
          soundEngine.playGateOpen();
          this.spawnBurst(this.currentX, this.currentY + 1.6, 0, '#38bdf8', 18);
          this.nextGateNumber = passedGate + 1;
          this.secondsToNextGate =
            this.nextGateNumber <= this.totalGates
              ? this.getRandomGateInterval()
              : 0;
          this.callbacks.onGatePassed(passedGate);
          this.emitHud();
        }
      } else if (this.activeGate.z > 14) {
        this.scene.remove(this.activeGate.group);
        this.activeGate = null;
      }
    }

    this.nextSpawnDistance -= moveZ;
    if (this.nextSpawnDistance <= 0) {
      const tooCloseToGate =
        this.activeGate && Math.abs(this.activeGate.z - -108) < 12;
      if (!tooCloseToGate) {
        this.spawnWave();
      }
      if (this.currentLevel === 1) {
        this.nextSpawnDistance = 24 + Math.random() * 7;
      } else if (this.currentLevel === 2) {
        this.nextSpawnDistance = 16.5 + Math.random() * 5;
      } else {
        this.nextSpawnDistance = 11.8 + Math.random() * 4.2;
      }
    }

    const playerSliding = this.slideTimer > 0;
    const playerBottomY = this.currentY;
    const playerTopY = this.currentY + (playerSliding ? 0.92 : 1.75);

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z += moveZ;
      obs.group.position.z = obs.z;

      if (obs.kind === 'finance_icon') {
        obs.group.children[2].rotation.y += dt * 2.5;
      }

      if (!obs.hit && Math.abs(obs.z) < obs.halfDepth + 0.35) {
        const laneX = LANE_X[obs.lane];
        if (Math.abs(this.currentX - laneX) < 0.88) {
          let collided = true;
          if (obs.mustSlide) {
            if (playerTopY < 1.2) collided = false;
          } else if (obs.jumpable) {
            if (playerBottomY > obs.height - 0.14) collided = false;
          }

          if (collided) {
            obs.hit = true;
            this.handleObstacleCrash();
            return;
          }
        }
      }

      if (obs.z > 12) {
        this.scene.remove(obs.group);
        this.obstacles.splice(i, 1);
      }
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += moveZ;
      c.mesh.rotation.y += dt * 3.8;

      if (this.magnetTime > 0 && c.z > -18 && c.z < 3) {
        c.x = THREE.MathUtils.damp(c.x, this.currentX, 11, dt);
        c.y = THREE.MathUtils.damp(c.y, this.currentY + 0.95, 11, dt);
      }
      c.mesh.position.set(c.x, c.y, c.z);

      if (
        !c.collected &&
        Math.abs(c.z) < 1.15 &&
        Math.abs(c.x - this.currentX) < 1.1 &&
        Math.abs(c.y - (this.currentY + 0.85)) < 1.35
      ) {
        c.collected = true;
        const mult = this.doubleScoreTime > 0 ? 2 : 1;
        this.runCoins += 1 * mult;
        this.score += 10 * mult;
        this.comboCoins += 1;
        soundEngine.playCoin();
        this.spawnBurst(c.x, c.y, 0, '#fbbf24', 6);
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
        continue;
      }

      if (c.z > 10) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.z += moveZ;
      p.mesh.rotation.y += dt * 2.6;
      p.mesh.position.set(
        LANE_X[p.lane],
        1.15 + Math.sin(performance.now() * 0.005) * 0.14,
        p.z
      );

      if (
        !p.collected &&
        Math.abs(p.z) < 1.15 &&
        Math.abs(LANE_X[p.lane] - this.currentX) < 1.15
      ) {
        p.collected = true;
        soundEngine.playPowerUp();
        if (p.kind === 'magnet') this.magnetTime = 8.5;
        else if (p.kind === 'double_score') this.doubleScoreTime = 10.0;
        this.spawnBurst(LANE_X[p.lane], 1.2, 0, '#38bdf8', 14);
        this.scene.remove(p.mesh);
        this.powerUps.splice(i, 1);
        this.emitHud();
        continue;
      }

      if (p.z > 10) {
        this.scene.remove(p.mesh);
        this.powerUps.splice(i, 1);
      }
    }

    this.updateParticles(dt);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(
        this.shakeIntensity,
        0,
        9,
        dt
      );
    } else {
      this.shakeIntensity = 0;
    }

    const camTargetX = this.currentX * 0.55 + shakeX;
    const camTargetY = 4.4 + this.currentY * 0.35 + shakeY;
    const camTargetZ = 8.4;

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      camTargetX,
      10,
      dt
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      camTargetY,
      10,
      dt
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      camTargetZ,
      10,
      dt
    );

    _vec3B.set(this.currentX * 0.35, 1.55 + this.currentY * 0.2, -10);
    this.camera.lookAt(_vec3B);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private handleObstacleCrash(): void {
    if (this.invincibleTimer > 0) return;

    this.lives = Math.max(0, this.lives - 1);
    this.isBoosting = false;
    this.comboCoins = 0;
    this.hitstopTimer = 0.06;
    soundEngine.playHit();

    if (this.lives > 0) {
      this.invincibleTimer = 1.65;
      this.stumbleSlowTimer = 1.35;
      this.teacherSwingTimer = 0.75;
      this.shakeIntensity = 0.55;
      this.spawnBurst(this.currentX, 1.0, 0, '#f97316', 16);
      this.callbacks.onPlayerHitFeedback(this.lives, false);
      this.emitHud();
    } else {
      this.character.bodyGroup.visible = true;
      this.shakeIntensity = 0.85;
      this.crashResetTimer = 0.9;
      this.teacherSwingTimer = 0.9;
      this.mode = 'crashing';
      this.spawnBurst(this.currentX, 1.0, 0, '#ef4444', 24);
      this.callbacks.onPlayerHitFeedback(0, true);
      this.emitHud();
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 15 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 6;
      const s = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    if (this.mode === 'menu') {
      this.updateMenuScene(dt);
    } else if (this.mode === 'playing') {
      this.updatePlaying(dt);
    } else if (this.mode === 'crashing') {
      this.updateCrashing(dt);
    } else {
      this.updateParticles(dt * 0.35);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop(): void {
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
  };

  private clearBoostHoldTimer(): void {
    if (this.boostHoldTimer !== null) {
      window.clearTimeout(this.boostHoldTimer);
      this.boostHoldTimer = null;
    }
  }

  private onTouchStart = (e: TouchEvent): void => {
    if (this.mode !== 'playing' || e.touches.length === 0) return;
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
    this.clearBoostHoldTimer();
    this.boostHoldTimer = window.setTimeout(() => {
      if (this.mode === 'playing') {
        this.setBoost(true);
      }
    }, 160);
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.mode !== 'playing' || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - this.touchStartX;
    const dy = e.touches[0].clientY - this.touchStartY;
    if (Math.abs(dx) > 18 || Math.abs(dy) > 18) {
      this.clearBoostHoldTimer();
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    this.clearBoostHoldTimer();
    this.setBoost(false);
    if (this.mode !== 'playing' || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - this.touchStartX;
    const dy = e.changedTouches[0].clientY - this.touchStartY;
    const threshold = 26;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) this.moveLeft();
      else this.moveRight();
    } else {
      if (dy < 0) this.triggerJump();
      else this.triggerSlide();
    }
  };

  private onTouchCancel = (): void => {
    this.clearBoostHoldTimer();
    this.setBoost(false);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: true });
    canvas.addEventListener('touchend', this.onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', this.onTouchCancel, { passive: true });
  }

  public dispose(): void {
    this.disposed = true;
    this.clearBoostHoldTimer();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('touchstart', this.onTouchStart);
    canvas.removeEventListener('touchmove', this.onTouchMove);
    canvas.removeEventListener('touchend', this.onTouchEnd);
    canvas.removeEventListener('touchcancel', this.onTouchCancel);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
