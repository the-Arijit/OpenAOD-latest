import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioEngine } from './AudioEngine';
import { BearTrapManager } from './BearTrapManager';
import { CaretakerAI } from './CaretakerAI';
import { SpatialCollisionWorld } from './CollisionSystem';
import {
  clearSavedRun,
  INITIAL_PUZZLE_PROGRESS,
  ITEM_CATALOG,
  loadLastMatchPlacements,
  saveLastMatchPlacements,
  saveRunState,
} from './ItemCatalog';
import {
  buildMansion,
  createItemMesh,
  createSculptedPistolMesh,
  InteractiveTarget,
  MansionBuildResult,
} from './MansionBuilder';
import { CONTAINER_DEFS, HidingSpotDef, OPEN_ITEM_SPOTS } from './MansionData';
import { MansionNavMesh } from './NavMesh';
import { PlayerController } from './PlayerController';
import { createMansionMaterials, MansionMaterials } from './ProceduralTextures';
import {
  GameMode,
  GamePhase,
  GameSettings,
  HudState,
  InventoryItem,
  ItemId,
  PuzzleProgress,
  SavedRunState,
} from './types';

const DAY_DURATION_SECONDS = 180;
const MAX_DAYS = 5;
const INVENTORY_SIZE = 5;

const _screenCenter = new THREE.Vector2(0, 0);
const _camRight = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isObjectChainVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  const mesh = obj as THREE.Mesh;
  if (mesh.material) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (mats.every((m) => m && m.visible === false)) return false;
  }
  return true;
}

export interface EngineCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onHudUpdate: (hud: HudState) => void;
  onToast: (message: string) => void;
  onInspectItem: (item: InventoryItem) => void;
  onContextLostChange?: (lost: boolean) => void;
}

interface ThrownItemFlight {
  itemId: ItemId;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  isHeavy: boolean;
  age: number;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremEnv: THREE.Texture;
  private materials: MansionMaterials;
  private mansion: MansionBuildResult;
  private collisionWorld: SpatialCollisionWorld;
  private navMesh: MansionNavMesh;
  private player: PlayerController;
  private caretaker: CaretakerAI;
  private bearTraps: BearTrapManager;
  public audio: AudioEngine;

  private raycaster = new THREE.Raycaster();
  private shootRaycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private adaptiveDprScale = 1.0;
  private slowFrameTime = 0;
  private slowFrameCount = 0;

  private settings: GameSettings;
  private phase: GamePhase = 'menu';
  private gameMode: GameMode = 'survival';

  // Gameplay state
  private day = 1;
  private dayTimeRemaining = DAY_DURATION_SECONDS;
  private elapsedRunSeconds = 0;
  private inventory: (InventoryItem | null)[] = Array(INVENTORY_SIZE).fill(null);
  private selectedSlot = 0;
  private puzzleProgress: PuzzleProgress = { ...INITIAL_PUZZLE_PROGRESS };
  private itemPlacements: Record<string, ItemId> = {};
  private currentTarget: InteractiveTarget | null = null;
  private pointerLocked = false;
  private hudThrottle = 0;
  private secretSlideProgress = 0;
  private exitOpenProgress = 0;
  private vaultOpenProgress = 0;
  private breakerAnimProgress = 0;
  private thrownFlights: ThrownItemFlight[] = [];
  private isKeyEHeld = false;
  private trappedTrapId: string | null = null;
  private trapEscapeProgress = 0;
  private isLookingAtTrap = false;

  private viewmodelGunGroup!: THREE.Group;
  private viewmodelMuzzleLight!: THREE.PointLight;
  private viewmodelMuzzleFlashMesh!: THREE.Mesh;
  private gunRecoilZ = 0;
  private gunRecoilPitch = 0;
  private muzzleFlashTimer = 0;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
    preloadedAudioBytes?: ArrayBuffer | null
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88 * this.settings.brightness;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyGraphicsPixelRatio();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030404);
    this.scene.fog = new THREE.FogExp2(0x030404, 0.062);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    this.scene.environmentIntensity = 0.44;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      72,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.06,
      120
    );

    this.raycaster.layers.set(1);
    this.raycaster.far = 2.95;
    this.shootRaycaster.far = 18.0;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.materials = createMansionMaterials(maxAniso, this.isSoftwareGl);
    this.mansion = buildMansion(this.materials, !this.isSoftwareGl && this.settings.graphics !== 'low');
    this.scene.add(this.mansion.root);

    this.collisionWorld = new SpatialCollisionWorld(
      this.mansion.colliders,
      this.mansion.dynamicColliderIds,
      this.mansion.doorColliders
    );

    this.navMesh = new MansionNavMesh(this.collisionWorld, this.mansion.colliders);

    this.audio = new AudioEngine();
    if (preloadedAudioBytes) {
      this.audio.setPreloadedJumpscareBytes(preloadedAudioBytes);
    }
    this.audio.applySettings(this.settings);

    this.player = new PlayerController(this.scene, this.camera);
    this.caretaker = new CaretakerAI(
      this.scene,
      !this.isSoftwareGl && this.settings.graphics !== 'low',
      this.navMesh
    );
    this.bearTraps = new BearTrapManager(
      this.scene,
      !this.isSoftwareGl && this.settings.graphics !== 'low'
    );

    this.viewmodelGunGroup = this.createViewmodelGun();
    this.camera.add(this.viewmodelGunGroup);
    this.scene.add(this.camera);

    this.bindEvents();
    this.setupWorldItemsNewSeed();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private applyGraphicsPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const mobileDevice =
      this.isTouchControlsActive() ||
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    const baseMaxDpr =
      this.settings.graphics === 'high'
        ? mobileDevice
          ? 1.5
          : 2.0
        : this.settings.graphics === 'medium'
        ? mobileDevice
          ? 1.15
          : 1.45
        : mobileDevice
        ? 0.9
        : 1.0;
    const effective = Math.max(0.75, Math.min(window.devicePixelRatio || 1, baseMaxDpr) * this.adaptiveDprScale);
    this.renderer.setPixelRatio(effective);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.adaptiveDprScale = 1.0;
    this.renderer.toneMappingExposure = 0.88 * next.brightness;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && next.graphics !== 'low';
    this.applyGraphicsPixelRatio();
    this.audio.applySettings(next);
    this.emitHudSnapshot();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('click', this.onCanvasClick);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0 && this.phase === 'playing' && this.pointerLocked) {
      const active = this.getSelectedItem();
      if (active?.id === 'pistol') {
        this.shootPistol();
      }
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.isKeyEHeld = false;
    this.player.clearKeys();
    if (this.phase === 'playing') {
      this.pauseGame();
    }
    this.callbacks.onContextLostChange?.(true);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.applyGraphicsPixelRatio();
    this.callbacks.onContextLostChange?.(false);
  };

  private onWindowBlur = (): void => {
    this.isKeyEHeld = false;
    this.player.clearKeys();
    if (this.phase === 'playing') {
      this.pauseGame();
    }
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.isKeyEHeld = false;
      this.player.clearKeys();
      if (this.phase === 'playing') {
        this.pauseGame();
      } else {
        this.audio.suspend();
      }
    }
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyGraphicsPixelRatio();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && this.phase === 'playing' && !this.isTouchControlsActive()) {
      this.isKeyEHeld = false;
      this.player.clearKeys();
      this.setPhase('paused');
    }
    this.emitHudSnapshot();
  };

  private isTouchControlsActive(): boolean {
    return (
      this.settings.touchControls === 'always' ||
      (this.settings.touchControls === 'auto' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0))
    );
  }

  private onCanvasClick = (): void => {
    this.audio.init();
    if (this.phase === 'playing' && !this.pointerLocked && !this.isTouchControlsActive()) {
      this.requestPointerLock();
    }
  };

  public requestPointerLock(): void {
    if (this.isTouchControlsActive()) return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore pointer lock rejection
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || !this.pointerLocked) return;
    this.player.onMouseMove(e.movementX, e.movementY, this.settings.mouseSensitivity);
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.selectedSlot = (this.selectedSlot + dir + INVENTORY_SIZE) % INVENTORY_SIZE;
    this.emitHudSnapshot();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase === 'inspecting') {
      if (e.code === 'Escape' || e.code === 'KeyQ' || e.code === 'KeyE') {
        this.closeInspect();
      }
      return;
    }

    if (e.code === 'Escape') {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    this.player.setKey(e.code, true);

    if (e.code === 'KeyF') {
      this.player.toggleFlashlight(this.audio);
      this.emitHudSnapshot();
    } else if (e.code === 'KeyE') {
      this.isKeyEHeld = true;
      if (!this.trappedTrapId && !e.repeat) {
        this.handleInteract();
      }
    } else if (e.code === 'KeyG' && !e.repeat) {
      this.dropSelectedItem();
    } else if (e.code === 'KeyQ' && !e.repeat) {
      this.inspectOrUseSelectedItem();
    } else if (e.code === 'KeyR' && !e.repeat) {
      this.tryCombineCompatibleItems();
    } else if (e.code.startsWith('Digit')) {
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= INVENTORY_SIZE) {
        this.selectedSlot = n - 1;
        this.emitHudSnapshot();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'KeyE') {
      this.isKeyEHeld = false;
    }
    this.player.setKey(e.code, false);
  };

  // =========================================================================
  // GAME LIFECYCLE (New Game, Test Mode, Continue, Pause, Resume, Next Day, Victory)
  // =========================================================================
  public startNewGame(mode: GameMode = 'survival'): void {
    this.audio.init();
    this.audio.resume();
    clearSavedRun();
    this.gameMode = mode;
    this.day = 1;
    this.dayTimeRemaining = DAY_DURATION_SECONDS;
    this.elapsedRunSeconds = 0;
    this.inventory = Array(INVENTORY_SIZE).fill(null);
    this.selectedSlot = 0;
    this.puzzleProgress = { ...INITIAL_PUZZLE_PROGRESS };
    this.player.battery = 100;
    this.player.flashlightOn = true;

    this.resetMansionInteractables();
    this.setupWorldItemsNewSeed();

    this.player.resetToSpawn();
    this.caretaker.setEnabled(mode === 'survival');
    if (mode === 'survival') {
      this.caretaker.resetForDay(this.day);
    }
    this.saveCurrentProgress();

    this.setPhase('playing');
    this.requestPointerLock();
    this.callbacks.onToast(
      mode === 'practice'
        ? 'Test Mode — No enemy active. Explore the mansion and escape at your own pace.'
        : 'Day 1 — Find a way to unlock the Main Exit. Stay quiet.'
    );
  }

  public continueSavedGame(saved: SavedRunState): void {
    this.audio.init();
    this.audio.resume();
    this.gameMode = saved.gameMode ?? 'survival';
    this.day = saved.day;
    this.dayTimeRemaining = saved.dayTimeRemaining;
    this.elapsedRunSeconds = saved.elapsedRunSeconds || 0;
    this.inventory = [...saved.inventory];
    while (this.inventory.length < INVENTORY_SIZE) this.inventory.push(null);
    this.selectedSlot = 0;
    this.puzzleProgress = { ...INITIAL_PUZZLE_PROGRESS, ...saved.puzzleProgress };
    this.player.battery = saved.battery ?? 100;
    this.player.flashlightOn = this.player.battery > 0;

    this.resetMansionInteractables();
    this.restoreWorldFromSave(saved);

    this.player.resetToSpawn();
    this.player.health = saved.health ?? 100;
    this.caretaker.setEnabled(this.gameMode === 'survival');
    if (this.gameMode === 'survival') {
      this.caretaker.resetForDay(this.day);
    }

    this.setPhase('playing');
    this.requestPointerLock();
    this.callbacks.onToast(`Continued on Day ${this.day} of ${MAX_DAYS}.`);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.isKeyEHeld = false;
    this.player.clearKeys();
    this.exitPointerLock();
    this.audio.suspend();
    this.setPhase('paused');
  }

  public resumeGame(): void {
    if (this.phase !== 'paused' && this.phase !== 'inspecting') return;
    this.audio.init();
    this.audio.resume();
    this.setPhase('playing');
    this.requestPointerLock();
  }

  public returnToMenu(): void {
    this.isKeyEHeld = false;
    this.player.clearKeys();
    this.exitPointerLock();
    this.audio.suspend();
    this.setPhase('menu');
  }

  public closeInspect(): void {
    if (this.phase === 'inspecting') {
      this.setPhase('playing');
      this.requestPointerLock();
    }
  }

  private setPhase(p: GamePhase): void {
    this.phase = p;
    this.callbacks.onPhaseChange(p);
    this.emitHudSnapshot();
  }

  private clearThrownFlights(): void {
    for (const f of this.thrownFlights) {
      this.scene.remove(f.mesh);
    }
    this.thrownFlights = [];
  }

  private resetMansionInteractables(): void {
    this.bearTraps.reset();
    this.clearThrownFlights();
    this.trappedTrapId = null;
    this.trapEscapeProgress = 0;
    this.isLookingAtTrap = false;
    this.isKeyEHeld = false;

    for (const d of this.mansion.doors.values()) {
      d.isOpen = false;
      d.targetAngle = 0;
      d.currentAngle = 0;
      d.pivot.rotation.y = 0;
      d.collider.active = true;
      d.obb.angle = 0;
      d.obb.active = true;
      d.unlocked = !d.lockedKey;
    }
    for (const c of this.mansion.containers.values()) {
      c.isOpen = false;
      c.openProgress = 0;
      c.drawerMesh.position.z = 0.08;
      c.containedItem = null;
      if (c.itemMesh) {
        c.drawerMesh.remove(c.itemMesh);
        c.itemMesh = null;
      }
    }
    for (const pk of this.mansion.pickups.values()) {
      this.mansion.removePickupMesh(pk.uid);
    }
    this.mansion.pickups.clear();

    this.secretSlideProgress = 0;
    this.mansion.secretBookcaseGroup.position.x = -9.5;
    this.mansion.secretBookcaseCollider.minX = -10.825;
    this.mansion.secretBookcaseCollider.maxX = -8.175;
    this.mansion.secretBookcaseCollider.active = true;

    this.mansion.atticPlanksGroup.visible = true;
    this.mansion.atticPlanksCollider.active = true;

    this.mansion.exitPlanksGroup.visible = true;
    this.mansion.exitDoorCollider.active = true;
    this.exitOpenProgress = 0;
    this.mansion.exitLeftDoor.rotation.y = 0;
    this.mansion.exitRightDoor.rotation.y = 0;
    this.mansion.exitLeftObb.angle = 0;
    this.mansion.exitRightObb.angle = 0;

    this.vaultOpenProgress = 0;
    this.mansion.vaultDoorPivot.rotation.y = 0;
    this.mansion.vaultDoorObb.angle = 0;

    this.breakerAnimProgress = 0;
    this.mansion.breakerLeverPivot.rotation.x = 0.7;
    this.mansion.breakerStatusMat.color.setHex(0x7a1c16);
    this.mansion.breakerStatusMat.emissive.setHex(0x7a1c16);
    this.mansion.exitAlarmLedMat.color.setHex(0x2a1414);
    this.mansion.exitAlarmLedMat.emissive.setHex(0x000000);

    this.mansion.gunCabinetDoorPivot.rotation.y = 0;
    this.mansion.gunCabinetPistolMesh.visible = true;
    this.mansion.gunCabinetAmmoMesh.visible = true;
  }

  private placeItemInSlot(slotId: string, itemId: ItemId): void {
    if (this.mansion.containers.has(slotId)) {
      this.placeItemInContainer(slotId, itemId);
      return;
    }
    const openSpot = OPEN_ITEM_SPOTS.find((s) => s.id === slotId);
    if (openSpot) {
      this.mansion.spawnPickupMesh(itemId, new THREE.Vector3(openSpot.x, openSpot.y, openSpot.z), slotId);
    }
  }

  private pickNonRepeatingSlot(
    itemId: ItemId,
    candidateIds: string[],
    usedSlots: Set<string>,
    previousPlacements: Record<string, ItemId>
  ): string | null {
    const available = candidateIds.filter((id) => !usedSlots.has(id));
    if (available.length === 0) return null;

    // 1st priority: slot was unused in previous match AND didn't hold this item
    const freshUnused = available.filter((id) => !(id in previousPlacements));
    if (freshUnused.length > 0) {
      return freshUnused[Math.floor(Math.random() * freshUnused.length)];
    }

    // 2nd priority: slot did NOT hold this exact item in previous match
    const differentItem = available.filter((id) => previousPlacements[id] !== itemId);
    if (differentItem.length > 0) {
      return differentItem[Math.floor(Math.random() * differentItem.length)];
    }

    return available[Math.floor(Math.random() * available.length)];
  }

  private setupWorldItemsNewSeed(): void {
    const prev = loadLastMatchPlacements();
    const placements: Record<string, ItemId> = {};
    const usedSlots = new Set<string>();

    // Tier 1 slots (all Day-1 unlocked containers + open tabletop/bench/gazebo spots across the mansion)
    const tier1Slots = shuffleArray([
      ...CONTAINER_DEFS.filter((c) => c.tier === 1).map((c) => c.id),
      ...OPEN_ITEM_SPOTS.filter((s) => s.tier === 1).map((s) => s.id),
    ]);

    const tier1Items: ItemId[] = [
      'storage_key',
      'gun_key',
      'hammer',
      'carved_crest',
      'copper_wire',
      'blown_fuse',
      'battery',
      'battery',
      'battery',
      'note_welcome',
      'note_fuse',
      'note_passage',
      'note_exit',
    ];

    for (const itemId of tier1Items) {
      const slot = this.pickNonRepeatingSlot(itemId, tier1Slots, usedSlots, prev);
      if (slot) {
        usedSlots.add(slot);
        this.placeItemInSlot(slot, itemId);
        placements[slot] = itemId;
      }
    }

    // Tier 2 slots (behind Storage Room Lock OR Attic Barricade — 5 distinct slots)
    const tier2Slots = shuffleArray([
      ...CONTAINER_DEFS.filter((c) => c.tier === 2).map((c) => c.id),
      ...OPEN_ITEM_SPOTS.filter((s) => s.tier === 2).map((s) => s.id),
    ]);
    const tier2Items: ItemId[] = ['pliers', 'study_key'];
    for (const itemId of tier2Items) {
      const slot = this.pickNonRepeatingSlot(itemId, tier2Slots, usedSlots, prev);
      if (slot) {
        usedSlots.add(slot);
        this.placeItemInSlot(slot, itemId);
        placements[slot] = itemId;
      }
    }

    // Tier 3 slots (inside Locked Study: drawer OR study desk top)
    const tier3Slots = shuffleArray([
      ...CONTAINER_DEFS.filter((c) => c.tier === 3).map((c) => c.id),
      ...OPEN_ITEM_SPOTS.filter((s) => s.tier === 3).map((s) => s.id),
    ]);
    const accessSlot = this.pickNonRepeatingSlot('access_card', tier3Slots, usedSlots, prev);
    if (accessSlot) {
      usedSlots.add(accessSlot);
      this.placeItemInSlot(accessSlot, 'access_card');
      placements[accessSlot] = 'access_card';
    }

    this.itemPlacements = placements;
    saveLastMatchPlacements(placements);
  }

  private restoreWorldFromSave(saved: SavedRunState): void {
    this.itemPlacements = { ...saved.itemPlacements };
    // Sync puzzle states visually
    if (this.puzzleProgress.storageUnlocked) {
      const d = this.mansion.doors.get('door_storage_locked');
      if (d) d.unlocked = true;
    }
    if (this.puzzleProgress.studyUnlocked) {
      const d = this.mansion.doors.get('door_ff_study_locked');
      if (d) d.unlocked = true;
    }
    if (this.puzzleProgress.secretPassageOpen) {
      this.secretSlideProgress = 1;
      this.mansion.secretBookcaseGroup.position.x = -6.7;
      this.mansion.secretBookcaseCollider.minX = -6.7 - 1.325;
      this.mansion.secretBookcaseCollider.maxX = -6.7 + 1.325;
      this.mansion.secretBookcaseCollider.active = true;
    }
    if (this.puzzleProgress.atticUnbarred) {
      this.mansion.atticPlanksGroup.visible = false;
      this.mansion.atticPlanksCollider.active = false;
    }
    if (this.puzzleProgress.powerRestored) {
      this.breakerAnimProgress = 1;
      this.mansion.breakerLeverPivot.rotation.x = -0.65;
      this.mansion.breakerStatusMat.color.setHex(0x49a65d);
      this.mansion.breakerStatusMat.emissive.setHex(0x49a65d);
      this.mansion.exitAlarmLedMat.color.setHex(0xb8372e);
      this.mansion.exitAlarmLedMat.emissive.setHex(0xb8372e);
    }
    if (this.puzzleProgress.vaultUnlocked) {
      this.vaultOpenProgress = 1;
      this.mansion.vaultDoorPivot.rotation.y = -Math.PI * 0.65;
      this.mansion.vaultDoorObb.angle = -Math.PI * 0.65;
    }
    if (this.puzzleProgress.exitPlanksRemoved) {
      this.mansion.exitPlanksGroup.visible = false;
    }
    if (this.puzzleProgress.exitAlarmCut) {
      this.mansion.exitAlarmLedMat.color.setHex(0x334036);
      this.mansion.exitAlarmLedMat.emissive.setHex(0x000000);
    }
    if (this.puzzleProgress.gunCabinetUnlocked) {
      this.mansion.gunCabinetDoorPivot.rotation.y = -Math.PI * 0.62;
    }
    this.mansion.gunCabinetPistolMesh.visible = !this.puzzleProgress.gunCabinetPistolTaken;
    this.mansion.gunCabinetAmmoMesh.visible = !this.puzzleProgress.gunCabinetAmmoTaken;
    if (
      this.puzzleProgress.exitPlanksRemoved &&
      this.puzzleProgress.exitAlarmCut &&
      this.puzzleProgress.exitDeadboltUnlocked
    ) {
      this.mansion.exitDoorCollider.active = false;
      this.exitOpenProgress = 1;
      this.mansion.exitLeftDoor.rotation.y = -Math.PI * 0.52;
      this.mansion.exitRightDoor.rotation.y = Math.PI * 0.52;
      this.mansion.exitLeftObb.angle = -Math.PI * 0.52;
      this.mansion.exitRightObb.angle = Math.PI * 0.52;
    }

    const collected = new Set(saved.collectedWorldItems);
    for (const [key, itemId] of Object.entries(this.itemPlacements)) {
      if (collected.has(key)) continue;
      if (this.mansion.containers.has(key)) {
        this.placeItemInContainer(key, itemId);
      } else if (key === 'world_master_key') {
        this.mansion.spawnPickupMesh(itemId, this.mansion.vaultMasterKeySpot, key);
      } else {
        this.placeItemInSlot(key, itemId);
      }
    }
  }

  private placeItemInContainer(containerId: string, itemId: ItemId): void {
    const c = this.mansion.containers.get(containerId);
    if (!c) return;
    c.containedItem = itemId;
    const mesh = createItemMesh(itemId, this.materials);
    const baseY = mesh.position.y;
    mesh.position.set(0, 0.082 + baseY, 0.14);
    mesh.visible = false;
    c.drawerMesh.add(mesh);
    c.itemMesh = mesh;
  }

  private saveCurrentProgress(): void {
    const collectedWorldItems: string[] = [];
    for (const [cid, c] of this.mansion.containers.entries()) {
      if (!c.containedItem) collectedWorldItems.push(cid);
    }
    for (const [uid, pk] of this.mansion.pickups.entries()) {
      if (pk.collected) collectedWorldItems.push(uid);
    }

    const save: SavedRunState = {
      day: this.day,
      dayTimeRemaining: this.dayTimeRemaining,
      health: this.player.health,
      battery: this.player.battery,
      inventory: this.inventory,
      puzzleProgress: this.puzzleProgress,
      unlockedDoors: Array.from(this.mansion.doors.values())
        .filter((d) => d.unlocked)
        .map((d) => d.id),
      openedContainers: Array.from(this.mansion.containers.values())
        .filter((c) => c.isOpen)
        .map((c) => c.id),
      collectedWorldItems,
      itemPlacements: this.itemPlacements,
      elapsedRunSeconds: this.elapsedRunSeconds,
      difficulty: this.settings.difficulty,
      gameMode: this.gameMode,
    };
    saveRunState(save);
  }

  // =========================================================================
  // PLAYER INTERACTIONS, INVENTORY & PUZZLES
  // =========================================================================
  private hasItem(id: ItemId): boolean {
    return this.inventory.some((slot) => slot?.id === id);
  }

  private getSelectedItem(): InventoryItem | null {
    return this.inventory[this.selectedSlot] ?? null;
  }

  private addItemToInventory(itemId: ItemId): boolean {
    const emptyIdx = this.inventory.findIndex((s) => s === null);
    if (emptyIdx === -1) {
      this.callbacks.onToast('Inventory full — press [G] to drop an item.');
      return false;
    }
    this.inventory[emptyIdx] = {
      uid: `inv_${itemId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      id: itemId,
    };
    this.selectedSlot = emptyIdx;
    this.audio.playPickup();
    this.callbacks.onToast(`Collected: ${ITEM_CATALOG[itemId].name}`);

    // Auto-hint if combinable pair is now held
    const def = ITEM_CATALOG[itemId];
    if (def.combineWith && this.hasItem(def.combineWith)) {
      this.callbacks.onToast(`Tip: Press [R] to combine ${def.name} + ${ITEM_CATALOG[def.combineWith].name}!`);
    }

    this.saveCurrentProgress();
    this.emitHudSnapshot();
    return true;
  }

  private consumeItem(itemId: ItemId): void {
    const idx = this.inventory.findIndex((s) => s?.id === itemId);
    if (idx >= 0) {
      this.inventory[idx] = null;
      this.emitHudSnapshot();
    }
  }

  public selectSlot(slot: number): void {
    if (slot >= 0 && slot < INVENTORY_SIZE) {
      this.selectedSlot = slot;
      this.emitHudSnapshot();
    }
  }

  public dropSelectedItem(): void {
    const item = this.getSelectedItem();
    if (!item) return;

    this.inventory[this.selectedSlot] = null;
    this.emitHudSnapshot();

    const dirX = Math.cos(this.player.pitch) * -Math.sin(this.player.yaw);
    const dirY = Math.sin(this.player.pitch);
    const dirZ = Math.cos(this.player.pitch) * -Math.cos(this.player.yaw);

    const eyeY = this.player.position.y + (this.player.isCrouching ? 0.85 : 1.32);
    const startPos = new THREE.Vector3(
      this.player.position.x + dirX * 0.36,
      eyeY + dirY * 0.25,
      this.player.position.z + dirZ * 0.36
    );
    const vel = new THREE.Vector3(
      dirX * 6.8,
      dirY * 6.8 + 1.4,
      dirZ * 6.8
    );

    const mesh = createItemMesh(item.id, this.materials);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.thrownFlights.push({
      itemId: item.id,
      mesh,
      pos: startPos.clone(),
      prevPos: startPos.clone(),
      vel,
      isHeavy: ITEM_CATALOG[item.id].category !== 'note',
      age: 0,
    });
  }

  public inspectOrUseSelectedItem(): void {
    const item = this.getSelectedItem();
    if (!item) return;
    const def = ITEM_CATALOG[item.id];
    if (def.consumable && item.id === 'battery') {
      if (this.player.battery >= 99) {
        this.callbacks.onToast('Flashlight battery is already full.');
        return;
      }
      this.player.battery = Math.min(100, this.player.battery + 45);
      this.consumeItem('battery');
      this.audio.playPickup();
      this.callbacks.onToast('Replaced battery (+45% charge).');
      return;
    } else if (item.id === 'pistol_ammo') {
      if (this.puzzleProgress.pistolAmmo >= 6) {
        this.callbacks.onToast('Pistol magazine is already full (6 / 6).');
        return;
      }
      this.consumeItem('pistol_ammo');
      this.puzzleProgress.pistolAmmo = Math.min(6, this.puzzleProgress.pistolAmmo + 3);
      this.audio.playReloadSound();
      this.callbacks.onToast(`Loaded +3 cartridges! Total ammunition: ${this.puzzleProgress.pistolAmmo} / 6`);
      this.saveCurrentProgress();
      this.emitHudSnapshot();
      return;
    }

    this.isKeyEHeld = false;
    this.player.clearKeys();
    this.exitPointerLock();
    this.setPhase('inspecting');
    this.callbacks.onInspectItem(item);
  }

  public tryCombineCompatibleItems(): void {
    const hasWire = this.hasItem('copper_wire');
    const hasFuse = this.hasItem('blown_fuse');
    if (hasWire && hasFuse) {
      this.consumeItem('copper_wire');
      this.consumeItem('blown_fuse');
      this.addItemToInventory('repaired_fuse');
      this.audio.playPuzzleAction('unlock');
      this.callbacks.onToast('Combined Copper Coil + Blown Fuse → Repaired Main Fuse!');
      return;
    }

    const sel = this.getSelectedItem();
    if (sel) {
      const def = ITEM_CATALOG[sel.id];
      if (def.combineWith) {
        this.callbacks.onToast(`Needs ${ITEM_CATALOG[def.combineWith].name} to combine.`);
      } else {
        this.callbacks.onToast('Selected item cannot be combined.');
      }
    }
  }

  private handleInteract(): void {
    if (this.player.isHiding) {
      this.player.exitHiding();
      this.audio.playDoorSound(false);
      this.emitHudSnapshot();
      return;
    }

    const target = this.currentTarget;
    if (!target) return;

    switch (target.kind) {
      case 'door': {
        const door = this.mansion.doors.get(target.id);
        if (!door) return;
        if (!door.unlocked && door.lockedKey) {
          if (this.hasItem(door.lockedKey)) {
            door.unlocked = true;
            this.consumeItem(door.lockedKey);
            if (door.lockedKey === 'storage_key') this.puzzleProgress.storageUnlocked = true;
            if (door.lockedKey === 'study_key') this.puzzleProgress.studyUnlocked = true;
            this.audio.playPuzzleAction('unlock');
            this.callbacks.onToast(`Unlocked ${door.label}!`);
            this.saveCurrentProgress();
          } else {
            this.audio.playLockedRattle();
            this.callbacks.onToast(`Locked — Requires ${ITEM_CATALOG[door.lockedKey].name}.`);
            return;
          }
        }
        door.isOpen = !door.isOpen;
        door.targetAngle = door.isOpen ? door.swingDir * (Math.PI * 0.52) : 0;
        this.audio.playDoorSound(door.isOpen);
        this.player.emitNoise(0.45);
        this.caretaker.alertNoise(door.pivot.position, 8, this.day, this.settings.difficulty);
        break;
      }

      case 'container': {
        const c = this.mansion.containers.get(target.id);
        if (!c) return;
        if (!c.isOpen) {
          c.isOpen = true;
          if (c.itemMesh) c.itemMesh.visible = true;
          this.audio.playDrawerSlide();
          this.player.emitNoise(0.35);
          this.caretaker.alertNoise(this.player.position, 6, this.day, this.settings.difficulty);
        } else if (c.containedItem) {
          const ok = this.addItemToInventory(c.containedItem);
          if (ok) {
            c.containedItem = null;
            if (c.itemMesh) {
              c.drawerMesh.remove(c.itemMesh);
              c.itemMesh = null;
            }
          }
        } else {
          c.isOpen = false;
          this.audio.playDrawerSlide();
        }
        break;
      }

      case 'hiding': {
        const spot = target.data?.spot as HidingSpotDef | undefined;
        if (spot) {
          this.player.enterHiding(spot);
          this.audio.playDoorSound(false);
          this.emitHudSnapshot();
        }
        break;
      }

      case 'pickup': {
        const uid = target.data?.uid as string;
        const itemId = target.data?.itemId as ItemId;
        if (uid && itemId) {
          const ok = this.addItemToInventory(itemId);
          if (ok) {
            this.mansion.removePickupMesh(uid);
          }
        }
        break;
      }

      case 'switch': {
        const lid = target.data?.lightId as string;
        const rl = this.mansion.roomLights.find((l) => l.id === lid);
        if (rl) {
          if (rl.requiresPower && !this.puzzleProgress.powerRestored) {
            this.audio.playFlashlightClick();
            this.callbacks.onToast('No power — restore the Basement Circuit Breaker first.');
            return;
          }
          rl.isOn = !rl.isOn;
          this.audio.playFlashlightClick();
        }
        break;
      }

      case 'secret_bookcase': {
        if (this.puzzleProgress.secretPassageOpen) return;
        if (this.hasItem('carved_crest')) {
          this.consumeItem('carved_crest');
          this.puzzleProgress.secretPassageOpen = true;
          this.audio.playPuzzleAction('secret');
          this.caretaker.alertNoise(this.mansion.secretBookcaseGroup.position, 14, this.day, this.settings.difficulty);
          this.callbacks.onToast('Secret Passage opened behind the bookcase!');
          this.saveCurrentProgress();
        } else {
          this.audio.playLockedRattle();
          this.callbacks.onToast('A crest-shaped slot is empty. Find the Hollow Book Crest.');
        }
        break;
      }

      case 'attic_planks': {
        if (this.puzzleProgress.atticUnbarred) return;
        if (this.hasItem('hammer')) {
          this.puzzleProgress.atticUnbarred = true;
          this.mansion.atticPlanksGroup.visible = false;
          this.mansion.atticPlanksCollider.active = false;
          this.audio.playPuzzleAction('smash');
          this.player.emitNoise(0.95);
          this.caretaker.alertNoise(this.player.position, 22, this.day, this.settings.difficulty);
          this.callbacks.onToast('Pried off Attic barricade planks!');
          this.saveCurrentProgress();
        } else {
          this.audio.playLockedRattle();
          this.callbacks.onToast('Nailed shut — Requires Claw Hammer.');
        }
        break;
      }

      case 'breaker_box': {
        if (!this.puzzleProgress.breakerFuseInstalled) {
          if (this.hasItem('repaired_fuse')) {
            this.consumeItem('repaired_fuse');
            this.puzzleProgress.breakerFuseInstalled = true;
            this.audio.playPuzzleAction('unlock');
            this.callbacks.onToast('Installed Repaired Main Fuse! Interact again to throw the power lever.');
            this.saveCurrentProgress();
          } else {
            this.audio.playLockedRattle();
            this.callbacks.onToast('Missing Main Fuse — combine Copper Coil + Blown Fuse.');
          }
        } else if (!this.puzzleProgress.powerRestored) {
          this.puzzleProgress.powerRestored = true;
          this.audio.playPuzzleAction('power');
          this.mansion.breakerStatusMat.color.setHex(0x49a65d);
          this.mansion.breakerStatusMat.emissive.setHex(0x49a65d);
          this.mansion.exitAlarmLedMat.color.setHex(0xb8372e);
          this.mansion.exitAlarmLedMat.emissive.setHex(0xb8372e);
          const workLight = this.mansion.roomLights.find((l) => l.id === 'basement_work');
          if (workLight) workLight.isOn = true;
          this.caretaker.alertNoise(this.player.position, 16, this.day, this.settings.difficulty);
          this.callbacks.onToast('Mansion Power Restored! Foyer security terminal is now energized.');
          this.saveCurrentProgress();
        }
        break;
      }

      case 'vault_safe': {
        if (this.puzzleProgress.vaultUnlocked) return;
        if (this.hasItem('access_card')) {
          this.consumeItem('access_card');
          this.puzzleProgress.vaultUnlocked = true;
          this.audio.playPuzzleAction('unlock');
          this.mansion.spawnPickupMesh('master_key', this.mansion.vaultMasterKeySpot, 'world_master_key');
          this.itemPlacements['world_master_key'] = 'master_key';
          this.callbacks.onToast('Security Vault unlocked — Master Exit Key is inside!');
          this.saveCurrentProgress();
        } else {
          this.audio.playLockedRattle();
          this.callbacks.onToast('Card reader locked — Requires Security Access Card.');
        }
        break;
      }

      case 'exit_planks': {
        if (this.puzzleProgress.exitPlanksRemoved) return;
        if (this.hasItem('hammer')) {
          this.puzzleProgress.exitPlanksRemoved = true;
          this.mansion.exitPlanksGroup.visible = false;
          this.audio.playPuzzleAction('smash');
          this.player.emitNoise(1.0);
          this.caretaker.alertNoise(this.player.position, 24, this.day, this.settings.difficulty);
          this.callbacks.onToast('Exit barricade removed!');
          this.checkExitUnlock();
          this.saveCurrentProgress();
        } else {
          this.audio.playLockedRattle();
          this.callbacks.onToast('Timber planks block the exit — Requires Claw Hammer.');
        }
        break;
      }

      case 'exit_alarm': {
        if (this.puzzleProgress.exitAlarmCut) return;
        if (!this.puzzleProgress.powerRestored) {
          this.audio.playLockedRattle();
          this.callbacks.onToast('Mag-lock dead — Restore Basement Breaker Power first!');
          return;
        }
        if (this.hasItem('pliers')) {
          this.puzzleProgress.exitAlarmCut = true;
          this.mansion.exitAlarmLedMat.color.setHex(0x334036);
          this.mansion.exitAlarmLedMat.emissive.setHex(0x000000);
          this.audio.playPuzzleAction('snip');
          this.callbacks.onToast('Severed Foyer Security Wire! Mag-lock disengaged.');
          this.checkExitUnlock();
          this.saveCurrentProgress();
        } else {
          this.audio.playLockedRattle();
          this.callbacks.onToast('Alarm terminal live — Cut wire with Insulated Pliers.');
        }
        break;
      }

      case 'exit_deadbolt': {
        if (this.puzzleProgress.exitDeadboltUnlocked) return;
        if (this.hasItem('master_key')) {
          this.consumeItem('master_key');
          this.puzzleProgress.exitDeadboltUnlocked = true;
          this.audio.playPuzzleAction('unlock');
          this.callbacks.onToast('Master Deadbolt unlocked!');
          this.checkExitUnlock();
          this.saveCurrentProgress();
        } else {
          this.audio.playLockedRattle();
          this.callbacks.onToast('Heavy Deadbolt — Requires Master Exit Key.');
        }
        break;
      }

      case 'underground_grate': {
        this.audio.playLockedRattle();
        this.callbacks.onToast('Welded shut from the outside. The Main Entrance Foyer is the only way out.');
        break;
      }

      case 'gun_cabinet': {
        if (!this.puzzleProgress.gunCabinetUnlocked) {
          if (this.hasItem('gun_key')) {
            this.consumeItem('gun_key');
            this.puzzleProgress.gunCabinetUnlocked = true;
            this.audio.playGunCabinetUnlock();
            this.callbacks.onToast('Unlocked Gun Cabinet!');
            this.saveCurrentProgress();
          } else {
            this.audio.playLockedRattle();
            this.callbacks.onToast('Locked — Requires Gun Cabinet Key.');
          }
        } else {
          if (this.mansion.gunCabinetPistolMesh.visible) {
            const ok = this.addItemToInventory('pistol');
            if (ok) {
              this.mansion.gunCabinetPistolMesh.visible = false;
              this.puzzleProgress.gunCabinetPistolTaken = true;
              this.saveCurrentProgress();
            }
          } else if (this.mansion.gunCabinetAmmoMesh.visible) {
            const ok = this.addItemToInventory('pistol_ammo');
            if (ok) {
              this.mansion.gunCabinetAmmoMesh.visible = false;
              this.puzzleProgress.gunCabinetAmmoTaken = true;
              this.saveCurrentProgress();
            }
          } else {
            this.callbacks.onToast('Gun Cabinet is empty.');
          }
        }
        break;
      }
    }
  }

  private checkExitUnlock(): void {
    const p = this.puzzleProgress;
    if (p.exitPlanksRemoved && p.exitAlarmCut && p.exitDeadboltUnlocked) {
      this.mansion.exitDoorCollider.active = false;
      this.audio.playDoorSound(true);
      this.callbacks.onToast('THE MAIN EXIT IS OPEN! Step outside into the night to escape!');
    }
  }

  private handlePlayerCaught = (): void => {
    if (this.phase !== 'playing') return;
    if (this.gameMode === 'practice') return;
    this.isKeyEHeld = false;
    this.trappedTrapId = null;
    this.trapEscapeProgress = 0;
    this.isLookingAtTrap = false;
    this.player.isTrapped = false;
    this.player.clearKeys();
    this.exitPointerLock();
    this.audio.playCaptureSting();

    if (this.day >= MAX_DAYS) {
      saveLastMatchPlacements(this.itemPlacements);
      clearSavedRun();
      this.setPhase('gameover');
    } else {
      this.day += 1;
      this.dayTimeRemaining = DAY_DURATION_SECONDS;
      this.saveCurrentProgress();
      this.setPhase('caught');
    }
  };

  public wakeUpNextDay(): void {
    this.trappedTrapId = null;
    this.trapEscapeProgress = 0;
    this.isLookingAtTrap = false;
    this.isKeyEHeld = false;
    this.clearThrownFlights();
    this.player.resetToSpawn();
    this.audio.resume();
    if (this.gameMode === 'survival') {
      this.caretaker.resetForDay(this.day);
    }
    this.setPhase('playing');
    this.requestPointerLock();
    this.callbacks.onToast(`Day ${this.day} — He grows more vigilant. Be careful.`);
  }

  // =========================================================================
  // PER-FRAME LOOP & RAYCASTING
  // =========================================================================
  private updateThrownItems(dt: number): void {
    for (let i = this.thrownFlights.length - 1; i >= 0; i--) {
      const f = this.thrownFlights[i];
      f.age += dt;
      f.prevPos.copy(f.pos);
      f.vel.y -= 13.5 * dt;

      const nextX = f.pos.x + f.vel.x * dt;
      const nextZ = f.pos.z + f.vel.z * dt;
      const clearXZ = this.collisionWorld.isCapsuleClearXZ(
        nextX,
        f.pos.y - 0.06,
        nextZ,
        0.09,
        0.16,
        true
      );
      if (clearXZ) {
        f.pos.x = nextX;
        f.pos.z = nextZ;
      } else {
        f.vel.x *= -0.15;
        f.vel.z *= -0.15;
      }

      f.pos.y += f.vel.y * dt;
      f.mesh.position.copy(f.pos);
      f.mesh.rotation.y += dt * 5.2;

      if (f.isHeavy) {
        const hitTrap = this.bearTraps.checkObjectTrigger(f.pos, f.prevPos);
        if (hitTrap) {
          this.scene.remove(f.mesh);
          this.thrownFlights.splice(i, 1);

          const dist = this.player.position.distanceTo(hitTrap.position);
          const toX = hitTrap.position.x - this.player.position.x;
          const toZ = hitTrap.position.z - this.player.position.z;
          const pan = (toX * _camRight.x + toZ * _camRight.z) / Math.max(2, dist);
          this.audio.playBearTrapSnap(dist, pan);

          const spawnSpot = new THREE.Vector3(
            hitTrap.position.x + 0.32,
            hitTrap.position.y,
            hitTrap.position.z + 0.14
          );
          this.mansion.spawnPickupMesh(f.itemId, spawnSpot);
          this.player.emitNoise(0.95);
          if (this.gameMode === 'survival') {
            this.caretaker.alertNoise(hitTrap.position, 45, this.day, this.settings.difficulty);
          }
          this.callbacks.onToast(`Triggered a Bear Trap with ${ITEM_CATALOG[f.itemId].name}!`);
          continue;
        }
      }

      const surf = this.collisionWorld.sampleWalkableSurface(f.pos.x, f.pos.z, 0.1, f.pos.y + 0.12);
      const floorY = surf.found ? surf.y : -3.6;

      if ((f.pos.y <= floorY + 0.02 && f.vel.y <= 0) || f.age > 3.0) {
        const landPos = new THREE.Vector3(f.pos.x, floorY, f.pos.z);
        this.scene.remove(f.mesh);
        this.thrownFlights.splice(i, 1);

        this.mansion.spawnPickupMesh(f.itemId, landPos);
        this.audio.playItemDrop();
        this.player.emitNoise(0.95);
        if (this.gameMode === 'survival') {
          this.caretaker.alertNoise(landPos, 26, this.day, this.settings.difficulty);
        }
        this.callbacks.onToast(`Dropped ${ITEM_CATALOG[f.itemId].name} — Loud noise!`);
      }
    }
  }

  private updateBearTraps(dt: number): void {
    this.bearTraps.update(dt);

    if (!this.trappedTrapId) {
      const stepped = this.bearTraps.checkPlayerStep(this.player.position, this.player.isHiding);
      if (stepped) {
        this.trappedTrapId = stepped.id;
        this.trapEscapeProgress = 0;
        this.isLookingAtTrap = this.player.pitch <= -0.42;
        this.player.isTrapped = true;
        this.player.position.x = stepped.position.x;
        this.player.position.z = stepped.position.z;

        this.audio.playBearTrapSnap(0, 0);
        this.player.emitNoise(0.98);
        if (this.gameMode === 'survival') {
          this.caretaker.alertNoise(stepped.position, 45, this.day, this.settings.difficulty);
        }
        this.callbacks.onToast('Caught in a Bear Trap! Look down and hold [E] to remove it!');
        this.emitHudSnapshot();
      }
      return;
    }

    const trap = this.bearTraps.getTrapById(this.trappedTrapId);
    if (!trap) {
      this.trappedTrapId = null;
      this.trapEscapeProgress = 0;
      this.isLookingAtTrap = false;
      this.player.isTrapped = false;
      return;
    }

    this.isLookingAtTrap = this.player.pitch <= -0.42;

    if (this.isKeyEHeld && this.isLookingAtTrap) {
      this.trapEscapeProgress = Math.min(1, this.trapEscapeProgress + dt / 2.2);
      if (this.trapEscapeProgress >= 1) {
        this.bearTraps.releaseTrap(trap.id);
        this.trappedTrapId = null;
        this.trapEscapeProgress = 0;
        this.isLookingAtTrap = false;
        this.isKeyEHeld = false;
        this.player.isTrapped = false;
        this.audio.playBearTrapRelease();
        this.callbacks.onToast('Removed the Bear Trap!');
        this.emitHudSnapshot();
      }
    } else {
      this.trapEscapeProgress = Math.max(0, this.trapEscapeProgress - dt * 0.45);
    }
  }

  private updateRaycastPrompt(): void {
    if (this.player.isHiding || this.trappedTrapId) {
      this.currentTarget = null;
      return;
    }

    this.raycaster.setFromCamera(_screenCenter, this.camera);
    const hits = this.raycaster.intersectObjects(this.mansion.interactables, false);
    if (hits.length === 0) {
      this.currentTarget = null;
      return;
    }

    const hitObj = hits[0].object;
    const target = hitObj.userData?.interactive as InteractiveTarget | undefined;
    if (!target) {
      this.currentTarget = null;
      return;
    }

    // Dynamic contextual prompt refinement
    if (target.kind === 'door') {
      const door = this.mansion.doors.get(target.id);
      if (door) {
        if (!door.unlocked && door.lockedKey) {
          target.prompt = this.hasItem(door.lockedKey)
            ? `Unlock ${door.label} (${ITEM_CATALOG[door.lockedKey].name})`
            : `Locked — Needs ${ITEM_CATALOG[door.lockedKey].name}`;
        } else {
          target.prompt = door.isOpen ? `Close ${door.label}` : `Open ${door.label}`;
        }
      }
    } else if (target.kind === 'container') {
      const c = this.mansion.containers.get(target.id);
      if (c) {
        if (!c.isOpen) target.prompt = `Open ${c.label}`;
        else if (c.containedItem) target.prompt = `Take ${ITEM_CATALOG[c.containedItem].name}`;
        else target.prompt = `Close ${c.label} (Empty)`;
      }
    } else if (target.kind === 'pickup') {
      const id = target.data?.itemId as ItemId;
      if (id) target.prompt = `Pick up ${ITEM_CATALOG[id].name}`;
    } else if (target.kind === 'breaker_box') {
      if (this.puzzleProgress.powerRestored) target.prompt = 'Circuit Breaker — Power Active';
      else if (this.puzzleProgress.breakerFuseInstalled) target.prompt = 'Flip Power Lever';
      else target.prompt = this.hasItem('repaired_fuse') ? 'Install Repaired Main Fuse' : 'Circuit Breaker (Needs Repaired Fuse)';
    } else if (target.kind === 'secret_bookcase') {
      target.prompt = this.puzzleProgress.secretPassageOpen
        ? 'Secret Passage Open'
        : this.hasItem('carved_crest')
        ? 'Insert Hollow Book Crest'
        : 'Bookcase Recess (Needs Hollow Book Crest)';
    } else if (target.kind === 'attic_planks') {
      target.prompt = this.hasItem('hammer') ? 'Pry Attic Planks (Claw Hammer)' : 'Barricaded (Needs Claw Hammer)';
    } else if (target.kind === 'vault_safe') {
      target.prompt = this.puzzleProgress.vaultUnlocked
        ? 'Vault Open'
        : this.hasItem('access_card')
        ? 'Swipe Security Access Card'
        : 'Security Vault (Needs Access Card)';
    } else if (target.kind === 'exit_planks') {
      target.prompt = this.hasItem('hammer') ? 'Remove Exit Planks (Hammer)' : 'Exit Barricaded (Needs Hammer)';
    } else if (target.kind === 'exit_alarm') {
      if (this.puzzleProgress.exitAlarmCut) target.prompt = 'Security Wire Severed';
      else if (!this.puzzleProgress.powerRestored) target.prompt = 'Security Terminal (No Power)';
      else target.prompt = this.hasItem('pliers') ? 'Cut Security Wire (Pliers)' : 'Live Wire (Needs Pliers)';
    } else if (target.kind === 'exit_deadbolt') {
      if (this.puzzleProgress.exitDeadboltUnlocked) target.prompt = 'Deadbolt Unlocked';
      else target.prompt = this.hasItem('master_key') ? 'Unlock Master Deadbolt' : 'Master Deadbolt (Needs Master Key)';
    } else if (target.kind === 'gun_cabinet') {
      if (this.puzzleProgress.gunCabinetUnlocked) {
        if (this.mansion.gunCabinetPistolMesh.visible) {
          target.prompt = 'Take Vintage Service Pistol';
        } else if (this.mansion.gunCabinetAmmoMesh.visible) {
          target.prompt = 'Take Ammunition Box (+3 Rounds)';
        } else {
          target.prompt = 'Gun Cabinet (Empty)';
        }
      } else {
        target.prompt = this.hasItem('gun_key')
          ? 'Unlock Gun Cabinet (Gun Cabinet Key)'
          : 'Gun Cabinet (Locked — Needs Gun Cabinet Key)';
      }
    }

    this.currentTarget = target;
  }

  private createViewmodelGun(): THREE.Group {
    const g = new THREE.Group();
    const gunInner = new THREE.Group();
    // Rotate +X gun axis to point forward along camera's -Z aim axis
    gunInner.rotation.y = Math.PI / 2;
    gunInner.position.y = -0.026;

    const steel = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.28, metalness: 0.88 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x3e2316, roughness: 0.72 });

    const sculptedPistol = createSculptedPistolMesh(steel, gripMat);
    gunInner.add(sculptedPistol);

    this.viewmodelMuzzleLight = new THREE.PointLight(0xffd699, 0, 3.5);
    this.viewmodelMuzzleLight.position.set(0.16, 0.062, 0);
    gunInner.add(this.viewmodelMuzzleLight);

    const flareMat = new THREE.MeshBasicMaterial({ color: 0xfffae0, transparent: true, opacity: 0 });
    this.viewmodelMuzzleFlashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), flareMat);
    this.viewmodelMuzzleFlashMesh.position.set(0.16, 0.062, 0);
    gunInner.add(this.viewmodelMuzzleFlashMesh);

    g.add(gunInner);
    g.position.set(0.24, -0.22, -0.42);
    g.visible = false;
    return g;
  }

  public shootPistol(): void {
    const active = this.getSelectedItem();
    if (!active || active.id !== 'pistol') return;

    if (this.puzzleProgress.pistolAmmo <= 0) {
      this.audio.playEmptyGunClick();
      this.callbacks.onToast('Pistol is empty! Equip & use Ammunition Box [Q] to reload.');
      return;
    }

    this.puzzleProgress.pistolAmmo--;
    this.audio.playGunshot();
    this.gunRecoilZ = 0.075;
    this.gunRecoilPitch = 0.2;
    this.muzzleFlashTimer = 0.07;
    this.player.emitNoise(1.0);

    this.shootRaycaster.setFromCamera(_screenCenter, this.camera);
    this.shootRaycaster.far = 18.0;

    // Determine nearest solid architectural obstacle along bullet path
    const mansionHits = this.shootRaycaster.intersectObject(this.mansion.root, true);
    let wallDist = Infinity;
    for (const hit of mansionHits) {
      if (isObjectChainVisible(hit.object)) {
        wallDist = hit.distance;
        break;
      }
    }

    if (this.gameMode === 'survival' && this.caretaker.enabled) {
      const caretakerHits = this.shootRaycaster.intersectObject(this.caretaker.rig.root, true);
      if (caretakerHits.length > 0 && caretakerHits[0].distance < 16.0 && caretakerHits[0].distance < wallDist) {
        if (!this.caretaker.isKnockedOut) {
          this.audio.playGrannyDeathSound();
          this.caretaker.knockout(90);
          this.puzzleProgress.caretakerKnockedOut = true;
          this.puzzleProgress.caretakerKnockoutTimer = 90;
          this.callbacks.onToast('Direct hit! The Caretaker is knocked out for 90 seconds.');
        } else {
          this.callbacks.onToast('The Caretaker is already knocked out.');
        }
        this.emitHudSnapshot();
        this.saveCurrentProgress();
        return;
      }
    }

    const trapHit = this.bearTraps.checkRaycastTrigger(this.camera, Math.min(7.5, wallDist));
    if (trapHit) {
      const dist = this.player.position.distanceTo(trapHit.position);
      const toX = trapHit.position.x - this.player.position.x;
      const toZ = trapHit.position.z - this.player.position.z;
      const pan = (toX * _camRight.x + toZ * _camRight.z) / Math.max(2, dist);
      this.audio.playBearTrapSnap(dist, pan);
      if (this.gameMode === 'survival') {
        this.caretaker.alertNoise(trapHit.position, 45, this.day, this.settings.difficulty);
      }
      this.callbacks.onToast('Shot & triggered a Bear Trap from safety!');
    } else {
      if (this.gameMode === 'survival') {
        this.caretaker.alertNoise(this.player.position, 35, this.day, this.settings.difficulty);
      }
      this.callbacks.onToast(`Shot fired! Ammunition remaining: ${this.puzzleProgress.pistolAmmo} / 6`);
    }

    this.saveCurrentProgress();
    this.emitHudSnapshot();
  }

  public setTouchMove(x: number, y: number, isRunning: boolean): void {
    this.player.setTouchMove(x, y, isRunning);
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    this.player.onMouseMove(dx, dy, this.settings.mouseSensitivity * 0.85);
  }

  public setTrapHold(held: boolean): void {
    if (this.phase !== 'playing') {
      this.isKeyEHeld = false;
      return;
    }
    this.isKeyEHeld = held && Boolean(this.trappedTrapId);
  }

  public triggerTouchAction(
    action: 'interact' | 'drop' | 'inspect' | 'crouch' | 'flashlight' | 'shoot' | 'trap' | 'combine' | 'pause'
  ): void {
    if (this.phase !== 'playing') return;
    switch (action) {
      case 'interact':
        this.handleInteract();
        break;
      case 'drop':
        this.dropSelectedItem();
        break;
      case 'inspect':
        this.inspectOrUseSelectedItem();
        break;
      case 'crouch':
        this.player.toggleCrouch();
        this.emitHudSnapshot();
        break;
      case 'flashlight':
        this.player.toggleFlashlight(this.audio);
        this.emitHudSnapshot();
        break;
      case 'shoot':
        this.shootPistol();
        break;
      case 'trap':
        if (this.trappedTrapId) {
          this.isKeyEHeld = true;
        }
        break;
      case 'combine':
        this.tryCombineCompatibleItems();
        break;
      case 'pause':
        this.pauseGame();
        break;
    }
  }

  private updateAnimatedProps(dt: number, elapsed: number): void {
    // Smooth doors + sync physical rotated OBB & LOS collider state
    for (const d of this.mansion.doors.values()) {
      d.currentAngle = THREE.MathUtils.damp(d.currentAngle, d.targetAngle, 10, dt);
      d.pivot.rotation.y = d.currentAngle;
      d.obb.angle = d.currentAngle;
      d.collider.active = Math.abs(d.currentAngle) < Math.PI * 0.28;
    }

    // Smooth drawers
    for (const c of this.mansion.containers.values()) {
      const target = c.isOpen ? 1 : 0;
      c.openProgress = THREE.MathUtils.damp(c.openProgress, target, 10, dt);
      c.drawerMesh.position.z = 0.08 + c.openProgress * 0.36;
    }

    // Secret bookcase slide + move its physical collider with it
    if (this.puzzleProgress.secretPassageOpen && this.secretSlideProgress < 1) {
      this.secretSlideProgress = Math.min(1, this.secretSlideProgress + dt * 0.85);
      const nextX = THREE.MathUtils.lerp(-9.5, -6.7, this.secretSlideProgress);
      this.mansion.secretBookcaseGroup.position.x = nextX;
      this.mansion.secretBookcaseCollider.minX = nextX - 1.325;
      this.mansion.secretBookcaseCollider.maxX = nextX + 1.325;
    }

    // Breaker lever throw
    if (this.puzzleProgress.powerRestored && this.breakerAnimProgress < 1) {
      this.breakerAnimProgress = Math.min(1, this.breakerAnimProgress + dt * 3);
      this.mansion.breakerLeverPivot.rotation.x = THREE.MathUtils.lerp(0.7, -0.65, this.breakerAnimProgress);
    }

    // Vault safe door swing + OBB sync
    if (this.puzzleProgress.vaultUnlocked && this.vaultOpenProgress < 1) {
      this.vaultOpenProgress = Math.min(1, this.vaultOpenProgress + dt * 1.4);
      const angle = THREE.MathUtils.lerp(0, -Math.PI * 0.65, this.vaultOpenProgress);
      this.mansion.vaultDoorPivot.rotation.y = angle;
      this.mansion.vaultDoorObb.angle = angle;
    }

    // Main exit double doors swing open when all 3 locks cleared
    if (!this.mansion.exitDoorCollider.active && this.exitOpenProgress < 1) {
      this.exitOpenProgress = Math.min(1, this.exitOpenProgress + dt * 1.1);
      this.mansion.exitLeftDoor.rotation.y = -this.exitOpenProgress * Math.PI * 0.52;
      this.mansion.exitRightDoor.rotation.y = this.exitOpenProgress * Math.PI * 0.52;
      this.mansion.exitLeftObb.angle = this.mansion.exitLeftDoor.rotation.y;
      this.mansion.exitRightObb.angle = this.mansion.exitRightDoor.rotation.y;
    }

    // Gun cabinet door swing open
    if (this.puzzleProgress.gunCabinetUnlocked && this.mansion.gunCabinetDoorPivot.rotation.y > -Math.PI * 0.58) {
      this.mansion.gunCabinetDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.mansion.gunCabinetDoorPivot.rotation.y,
        -Math.PI * 0.62,
        6,
        dt
      );
    }

    // Subtle horror light flicker & cull inactive point lights for mobile GPU performance
    for (const rl of this.mansion.roomLights) {
      if (!rl.isOn) {
        rl.light.visible = false;
        rl.light.intensity = 0;
        rl.bulbMat.emissiveIntensity = 0.04;
      } else {
        rl.light.visible = true;
        const flick = Math.sin(elapsed * 7.5 + rl.flickerSeed) * Math.sin(elapsed * 19 + rl.flickerSeed) > 0.86 ? 0.55 : 1;
        rl.light.intensity = rl.baseIntensity * flick;
        rl.bulbMat.emissiveIntensity = 1.3 * flick;
      }
    }

    // Viewmodel gun animation (sway, bob, recoil, muzzle flash)
    if (this.viewmodelGunGroup) {
      const active = this.getSelectedItem();
      const pistolEquipped = this.phase === 'playing' && active?.id === 'pistol';
      this.viewmodelGunGroup.visible = pistolEquipped;
      if (pistolEquipped) {
        this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
        const flashActive = this.muzzleFlashTimer > 0;
        this.viewmodelMuzzleLight.intensity = flashActive ? 3.5 : 0;
        (this.viewmodelMuzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = flashActive ? 0.95 : 0;

        this.gunRecoilZ = THREE.MathUtils.damp(this.gunRecoilZ, 0, 18, dt);
        this.gunRecoilPitch = THREE.MathUtils.damp(this.gunRecoilPitch, 0, 18, dt);

        const bobPhase = this.player.getHeadBobPhase();
        const bobX = Math.sin(bobPhase * 2) * 0.008;
        const bobY = Math.abs(Math.cos(bobPhase)) * 0.012;

        this.viewmodelGunGroup.position.set(
          0.24 + bobX,
          -0.22 + bobY - this.gunRecoilPitch * 0.08,
          -0.42 + this.gunRecoilZ
        );
        this.viewmodelGunGroup.rotation.x = this.gunRecoilPitch;
      }
    }
  }

  private emitHudSnapshot(): void {
    const dist = this.player.position.distanceTo(this.caretaker.position);
    const visibility = this.player.isHiding
      ? 0.08
      : this.player.flashlightOn
      ? 0.92
      : this.player.isCrouching
      ? 0.28
      : 0.58;

    const activeItem = this.getSelectedItem();
    const activeDef = activeItem ? ITEM_CATALOG[activeItem.id] : null;

    this.callbacks.onHudUpdate({
      day: this.day,
      maxDays: MAX_DAYS,
      dayTimeRemaining: this.dayTimeRemaining,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      damageFlash: this.player.damageFlash,
      stamina: this.player.stamina,
      battery: this.player.battery,
      flashlightOn: this.player.flashlightOn,
      isCrouching: this.player.isCrouching,
      isHiding: this.player.isHiding,
      hidingLabel: this.player.activeHidingSpot?.label ?? '',
      noiseLevel: this.player.noiseLevel,
      visibilityLevel: visibility,
      caretakerState: this.caretaker.state,
      caretakerDistance: dist,
      interactionPrompt: this.trappedTrapId
        ? null
        : this.player.isHiding
        ? `[E] Exit ${this.player.activeHidingSpot?.label ?? 'Hiding Spot'}`
        : this.currentTarget
        ? `[E] ${this.currentTarget.prompt}`
        : null,
      interactionKind: this.trappedTrapId
        ? null
        : this.player.isHiding
        ? 'hiding'
        : this.currentTarget?.kind ?? null,
      secondaryPrompt: this.trappedTrapId ? null : this.currentTarget?.secondaryPrompt ?? null,
      inventory: [...this.inventory],
      selectedSlot: this.selectedSlot,
      selectedItemName: activeDef?.name ?? null,
      selectedItemConsumable: Boolean(activeDef?.consumable),
      selectedItemCategory: activeDef?.category ?? null,
      puzzleProgress: { ...this.puzzleProgress },
      elapsedRunSeconds: this.elapsedRunSeconds,
      currentAreaName: this.player.currentAreaName,
      pointerLocked: this.pointerLocked,
      gameMode: this.gameMode,
      trappedByTrap: Boolean(this.trappedTrapId),
      trapEscapeProgress: this.trapEscapeProgress,
      isLookingAtTrap: this.isLookingAtTrap,
      pistolEquipped: activeItem?.id === 'pistol',
      ammoCount: this.puzzleProgress.pistolAmmo,
      caretakerKnockedOut: this.caretaker.isKnockedOut,
      caretakerKnockoutRemaining: this.caretaker.knockoutTimer,
      touchControlsActive: this.isTouchControlsActive(),
    });
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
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
    };

    const tick = () => {
      if (this.disposed) return;

      const rawDt = this.clock.getDelta();
      const dt = Math.min(0.05, rawDt);
      const elapsed = this.clock.elapsedTime;

      this.updateAnimatedProps(dt, elapsed);

      if (this.phase === 'menu') {
        // Atmospheric slow foyer/hallway drift camera on Main Menu
        this.camera.position.set(
          Math.sin(elapsed * 0.22) * 1.4,
          1.75 + Math.sin(elapsed * 0.45) * 0.08,
          9.6 - Math.sin(elapsed * 0.14) * 2.8
        );
        this.camera.rotation.set(-0.04, Math.sin(elapsed * 0.18) * 0.25, 0, 'YXZ');
        this.player.flashlight.intensity = 0;
      } else if (this.phase === 'playing') {
        this.elapsedRunSeconds += dt;
        if (this.gameMode === 'survival') {
          this.dayTimeRemaining -= dt;
        }
        if (this.gameMode === 'survival' && this.dayTimeRemaining <= 0) {
          this.handlePlayerCaught();
        } else {
          this.player.update(dt, elapsed, this.camera, this.collisionWorld, this.audio, (pos, radius) => {
            if (this.gameMode === 'survival') {
              this.caretaker.alertNoise(pos, radius, this.day, this.settings.difficulty);
            }
          });

          _camRight.set(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
          this.updateThrownItems(dt);
          this.updateBearTraps(dt);

          if (this.gameMode === 'survival') {
            this.caretaker.update(
              dt,
              elapsed,
              this.player.position,
              this.player.isCrouching,
              this.player.isHiding,
              this.player.flashlightOn,
              this.day,
              this.settings.difficulty,
              this.mansion.colliders,
              this.collisionWorld,
              this.mansion.doors,
              this.audio,
              _camRight,
              this.handlePlayerCaught,
              () => {
                this.audio.playGrannyFoundJumpscare(elapsed);
              },
              (trapPos) => {
                const trap = this.bearTraps.tryPlaceTrap(trapPos, this.mansion.colliders);
                if (!trap) return false;
                const dist = this.player.position.distanceTo(trap.position);
                const toX = trap.position.x - this.player.position.x;
                const toZ = trap.position.z - this.player.position.z;
                const pan = (toX * _camRight.x + toZ * _camRight.z) / Math.max(2, dist);
                this.audio.playBearTrapPlace(dist, pan);
                return true;
              },
              () => {
                this.puzzleProgress.caretakerKnockedOut = false;
                this.puzzleProgress.caretakerKnockoutTimer = 0;
                this.callbacks.onToast('The Caretaker has awakened!');
                this.emitHudSnapshot();
              },
              (damage, attackerPos) => {
                this.player.applyDamage(damage, attackerPos);
                this.audio.playBatHitPlayer();
                this.emitHudSnapshot();
                if (this.player.health <= 0) {
                  this.handlePlayerCaught();
                } else {
                  this.callbacks.onToast('Struck by The Caretaker! Run!');
                }
              }
            );
            this.puzzleProgress.caretakerKnockedOut = this.caretaker.isKnockedOut;
            this.puzzleProgress.caretakerKnockoutTimer = this.caretaker.knockoutTimer;
          }

          this.updateRaycastPrompt();

          // Victory check when stepping out the Main Entrance onto Ground Front Driveway
          if (
            !this.mansion.exitDoorCollider.active &&
            this.player.position.z > 13.4 &&
            this.player.position.y > -1 &&
            this.player.position.y < 1.5 &&
            Math.abs(this.player.position.x) < 4.5
          ) {
            this.player.clearKeys();
            this.exitPointerLock();
            saveLastMatchPlacements(this.itemPlacements);
            clearSavedRun();
            this.audio.playVictoryChord();
            this.setPhase('victory');
          }

          // Tension audio bed
          if (this.gameMode === 'survival') {
            const dist = this.player.position.distanceTo(this.caretaker.position);
            const proxTension = Math.max(0, 1 - dist / 15);
            const stateTension = this.caretaker.state === 'CHASE' ? 1.0 : this.caretaker.state === 'SEARCH' ? 0.55 : proxTension;
            this.audio.updateAtmosphere(stateTension, this.player.isHiding, elapsed);
          } else {
            this.audio.updateAtmosphere(0, false, elapsed);
          }

          this.hudThrottle += dt;
          const hudInterval = this.player.damageFlash > 0.01 ? 0.025 : 0.08;
          if (this.hudThrottle >= hudInterval) {
            this.hudThrottle = 0;
            this.emitHudSnapshot();
          }
        }
      }

      if (!document.hidden && !this.contextLost) {
        if (this.phase === 'playing' && !this.isSoftwareGl) {
          this.slowFrameTime += rawDt;
          this.slowFrameCount++;
          if (this.slowFrameTime >= 2.5) {
            const avgMs = (this.slowFrameTime / Math.max(1, this.slowFrameCount)) * 1000;
            if (avgMs > 32 && this.adaptiveDprScale > 0.78) {
              this.adaptiveDprScale = Math.max(0.75, this.adaptiveDprScale - 0.12);
              this.applyGraphicsPixelRatio();
            }
            this.slowFrameTime = 0;
            this.slowFrameCount = 0;
          }
        }
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('click', this.onCanvasClick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.exitPointerLock();
    this.audio.dispose();
    this.materials.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.bumpMap?.dispose();
          std.roughnessMap?.dispose();
          std.normalMap?.dispose();
          mat.dispose();
        }
      }
    });
    this.pmremEnv.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
