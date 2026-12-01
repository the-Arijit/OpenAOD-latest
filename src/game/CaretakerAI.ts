import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { SpatialCollisionWorld } from './CollisionSystem';
import { createCaretakerRig, CaretakerAttackPhase, CaretakerRig } from './CaretakerModel';
import { DoorObject } from './MansionBuilder';
import { BoxCollider, FLOOR_ZONES, WAYPOINT_GRAPH, WaypointNode } from './MansionData';
import { MansionNavMesh, NavPoint } from './NavMesh';
import { PLAYER_WALK_SPEED } from './PlayerController';
import { CaretakerState, DifficultyLevel } from './types';

const _dir = new THREE.Vector3();
const _toPlayer = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _batBase = new THREE.Vector3();
const _batTip = new THREE.Vector3();
const _playerChest = new THREE.Vector3();
const _playerHead = new THREE.Vector3();

const CARETAKER_RADIUS = 0.34;
const CARETAKER_HEIGHT = 1.84;

const BAT_WINDUP_SECONDS = 0.34;
const BAT_SWING_SECONDS = 0.22;
const BAT_RECOVERY_SECONDS = 0.42;
const BAT_COOLDOWN_SECONDS = 1.15;
const BAT_STRIKE_RANGE = 1.85;
const BAT_DAMAGE = 50;

function pointToSegmentDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  if (abLenSq < 0.000001) return Math.hypot(apx, apy, apz);
  const t = THREE.MathUtils.clamp((apx * abx + apy * aby + apz * abz) / abLenSq, 0, 1);
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  const cz = a.z + abz * t;
  return Math.hypot(p.x - cx, p.y - cy, p.z - cz);
}

interface DifficultyTuning {
  chaseMultiplier: number;
  patrolMultiplier: number;
  investigateMultiplier: number;
  hearingMultiplier: number;
  sightMultiplier: number;
  lostMemorySeconds: number;
  searchRoomsCount: number;
}

const DIFFICULTY_TUNING: Record<DifficultyLevel, DifficultyTuning> = {
  easy: {
    chaseMultiplier: 0.65,
    patrolMultiplier: 0.52,
    investigateMultiplier: 0.58,
    hearingMultiplier: 0.72,
    sightMultiplier: 0.8,
    lostMemorySeconds: 4.0,
    searchRoomsCount: 0,
  },
  medium: {
    chaseMultiplier: 0.85,
    patrolMultiplier: 0.64,
    investigateMultiplier: 0.74,
    hearingMultiplier: 1.0,
    sightMultiplier: 1.0,
    lostMemorySeconds: 5.8,
    searchRoomsCount: 1,
  },
  hard: {
    chaseMultiplier: 1.0,
    patrolMultiplier: 0.74,
    investigateMultiplier: 0.88,
    hearingMultiplier: 1.18,
    sightMultiplier: 1.14,
    lostMemorySeconds: 7.5,
    searchRoomsCount: 2,
  },
  extreme: {
    chaseMultiplier: 1.3,
    patrolMultiplier: 0.88,
    investigateMultiplier: 1.08,
    hearingMultiplier: 1.38,
    sightMultiplier: 1.3,
    lostMemorySeconds: 9.5,
    searchRoomsCount: 3,
  },
};

function getFloorYAt(x: number, z: number, refY: number): number {
  let bestY = refY;
  let bestDiff = 999;
  let foundStair = false;

  for (const zDef of FLOOR_ZONES) {
    if (!zDef.slopeAxis) continue;
    if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
      const t =
        zDef.slopeAxis === 'z'
          ? THREE.MathUtils.clamp((z - zDef.minZ) / (zDef.maxZ - zDef.minZ), 0, 1)
          : THREE.MathUtils.clamp((x - zDef.minX) / (zDef.maxX - zDef.minX), 0, 1);
      const y = THREE.MathUtils.lerp(zDef.yStart, zDef.yEnd, t);
      const diff = Math.abs(y - refY);
      if (diff <= 1.2 && diff < bestDiff) {
        bestDiff = diff;
        bestY = y;
        foundStair = true;
      }
    }
  }

  if (foundStair) return bestY;

  for (const zDef of FLOOR_ZONES) {
    if (zDef.slopeAxis) continue;
    if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
      const diff = Math.abs(zDef.yStart - refY);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestY = zDef.yStart;
      }
    }
  }
  return bestY;
}

function segmentBlockedByColliders(
  a: THREE.Vector3,
  b: THREE.Vector3,
  colliders: BoxCollider[]
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return false;
  const steps = Math.ceil(dist / 0.25);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const pz = a.z + dz * t;
    for (const c of colliders) {
      if (!c.active) continue;
      if (px >= c.minX && px <= c.maxX && pz >= c.minZ && pz <= c.maxZ && py >= c.minY && py <= c.maxY) {
        return true;
      }
    }
  }
  return false;
}

export class CaretakerAI {
  public rig: CaretakerRig;
  public position = new THREE.Vector3(6.2, 0, 6.0);
  public state: CaretakerState = 'PATROL';
  public yaw = 0;
  public enabled = true;
  public isKnockedOut = false;
  public knockoutTimer = 0;

  public knockout(durationSeconds: number = 90): void {
    this.isKnockedOut = true;
    this.knockoutTimer = durationSeconds;
    this.currentSpeed = 0;
    this.currentPath = [];
    this.state = 'PATROL';
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.attackHitChecked = false;
  }

  private waypointMap = new Map<string, WaypointNode>();
  private navMesh: MansionNavMesh;
  private latestDoors: Map<string, DoorObject> | null = null;
  private currentPath: NavPoint[] = [];
  private pathIndex = 0;
  private currentSpeed = 0;
  private stateTimer = 0;
  private searchWaitTimer = 0;
  private extraSearchRoomsLeft = 0;
  private stepAccum = 0;
  private lastKnownPlayerPos = new THREE.Vector3();
  private lastPathGoal = new THREE.Vector3();
  private sawPlayerEnterHiding = false;
  private stuckTimer = 0;
  private stuckWindowTimer = 0;
  private stuckAnchorPos = new THREE.Vector3();
  private repathCooldown = 0;
  private lastDoorSignature = '';
  private pendingLoseTrackTrapTimer = -1;
  private randomTrapTimer = 18;
  private attackPhase: CaretakerAttackPhase = 'idle';
  private attackTimer = 0;
  private attackCooldown = 0;
  private attackHitChecked = false;

  private patrolOrder: string[] = [
    'wp_dining',
    'wp_foyer',
    'wp_living',
    'wp_library',
    'wp_parlor',
    'wp_start_room',
    'wp_hall_c',
    'wp_stair_gf_bot',
    'wp_stair_ff_top',
    'wp_ff_corr_w',
    'wp_ff_west_hall',
    'wp_ff_nursery',
    'wp_ff_archives',
    'wp_ff_master',
    'wp_ff_corr_e',
    'wp_ff_east_c',
    'wp_ff_bath',
    'wp_stair_ff_top',
    'wp_hall_s',
    'wp_kitchen',
    'wp_conservatory',
    'wp_garden_shed',
    'wp_garden_playhouse',
    'wp_dining',
    'wp_kitchen',
    'wp_bm_storage',
    'wp_bm_center',
    'wp_bm_workshop',
    'wp_bm_boiler',
    'wp_kitchen',
  ];
  private patrolIdx = 0;

  constructor(scene: THREE.Scene, castShadows: boolean, navMesh: MansionNavMesh) {
    this.navMesh = navMesh;
    this.rig = createCaretakerRig(castShadows);
    this.rig.root.position.copy(this.position);
    scene.add(this.rig.root);

    for (const wp of WAYPOINT_GRAPH) {
      this.waypointMap.set(wp.id, wp);
    }
    this.stuckAnchorPos.copy(this.position);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.rig.root.visible = enabled;
    if (!enabled) {
      this.currentSpeed = 0;
      this.currentPath = [];
      this.state = 'PATROL';
      this.attackPhase = 'idle';
      this.attackTimer = 0;
      this.attackCooldown = 0;
      this.attackHitChecked = false;
    }
  }

  public getCurrentPath(): readonly NavPoint[] {
    return this.currentPath;
  }

  public resetForDay(day: number): void {
    if (day % 2 === 1) {
      this.position.set(6.2, 0, 6.0);
      this.patrolIdx = 1;
    } else {
      this.position.set(2.5, 3.6, -1.2);
      this.patrolIdx = 9;
    }
    this.yaw = Math.PI;
    this.currentSpeed = 0;
    this.state = 'PATROL';
    this.currentPath = [];
    this.isKnockedOut = false;
    this.knockoutTimer = 0;
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.attackHitChecked = false;
    this.pathIndex = 0;
    this.stateTimer = 0;
    this.stuckTimer = 0;
    this.stuckWindowTimer = 0;
    this.repathCooldown = 0;
    this.extraSearchRoomsLeft = 0;
    this.sawPlayerEnterHiding = false;
    this.pendingLoseTrackTrapTimer = -1;
    this.randomTrapTimer = 15 + Math.random() * 10;
    this.stuckAnchorPos.copy(this.position);
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.set(0, this.yaw, 0);
  }

  public alertNoise(source: THREE.Vector3, radius: number, day: number, difficulty: DifficultyLevel): void {
    if (!this.enabled || this.isKnockedOut) return;
    const tuning = DIFFICULTY_TUNING[difficulty] ?? DIFFICULTY_TUNING.medium;
    const dayHearingBoost = 1 + (day - 1) * 0.04;
    const effectiveRadius = radius * tuning.hearingMultiplier * dayHearingBoost;

    const dist = this.position.distanceTo(source);
    if (dist > effectiveRadius) return;
    if (this.state === 'CHASE') return;

    this.lastKnownPlayerPos.copy(source);
    this.state = 'INVESTIGATE';
    this.stateTimer = 15;
    this.repathCooldown = 0;
    this.extraSearchRoomsLeft = tuning.searchRoomsCount;
    this.computePathTo(source);
  }

  public computePathTo(target: THREE.Vector3): void {
    if (!this.latestDoors) return;
    this.lastPathGoal.copy(target);
    this.currentPath = this.navMesh.findPath(this.position, target, this.latestDoors, true);
    this.pathIndex = 0;
    // Skip node 0 if we're already standing virtually on top of it and there's a next node
    if (this.currentPath.length > 1) {
      const first = this.currentPath[0];
      if (Math.hypot(first.x - this.position.x, first.z - this.position.z) < 0.36 && Math.abs(first.y - this.position.y) < 0.8) {
        this.pathIndex = 1;
      }
    }
  }

  private getDoorSignature(doors: Map<string, DoorObject>): string {
    let sig = '';
    for (const d of doors.values()) {
      if (!d.unlocked) sig += 'L';
      else if (Math.abs(d.currentAngle) >= Math.PI * 0.42) sig += 'O';
      else if (d.isOpen) sig += 'S';
      else sig += 'C';
    }
    return sig;
  }

  private resolveBodyCollisions(colliders: BoxCollider[]): void {
    const minY = this.position.y + 0.3;
    const maxY = this.position.y + CARETAKER_HEIGHT;

    for (const c of colliders) {
      if (!c.active) continue;
      if (maxY <= c.minY || minY >= c.maxY) continue;

      const cx = THREE.MathUtils.clamp(this.position.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(this.position.z, c.minZ, c.maxZ);
      const dx = this.position.x - cx;
      const dz = this.position.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < CARETAKER_RADIUS * CARETAKER_RADIUS && distSq > 0.00001) {
        const d = Math.sqrt(distSq);
        const push = CARETAKER_RADIUS - d;
        this.position.x += (dx / d) * push;
        this.position.z += (dz / d) * push;
      }
    }
  }

  private steerAroundLocalObstacles(
    dirX: number,
    dirZ: number,
    collisionWorld: SpatialCollisionWorld
  ): { x: number; z: number } {
    const probeDist = 0.65;
    const isProbeClear = (rx: number, rz: number, radScale: number) => {
      const px = this.position.x + rx * probeDist;
      const pz = this.position.z + rz * probeDist;
      const r = CARETAKER_RADIUS * radScale;
      return (
        collisionWorld.isCapsuleClearXZ(px, this.position.y, pz, r, CARETAKER_HEIGHT, false) &&
        !collisionWorld.isBlockedByOpenDoorOBB(px, this.position.y, pz, r, CARETAKER_HEIGHT)
      );
    };

    if (isProbeClear(dirX, dirZ, 0.94)) {
      return { x: dirX, z: dirZ };
    }

    const angles = [0.58, -0.58, 1.05, -1.05, 1.48, -1.48];
    for (const ang of angles) {
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const rx = dirX * c - dirZ * s;
      const rz = dirX * s + dirZ * c;
      if (isProbeClear(rx, rz, 0.92)) {
        return { x: rx, z: rz };
      }
    }

    return { x: dirX, z: dirZ };
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerCrouching: boolean,
    playerHiding: boolean,
    playerFlashlight: boolean,
    day: number,
    difficulty: DifficultyLevel,
    colliders: BoxCollider[],
    collisionWorld: SpatialCollisionWorld,
    doors: Map<string, DoorObject>,
    audio: AudioEngine,
    cameraRight: THREE.Vector3,
    _onCatchPlayer: () => void,
    onFoundPlayer?: () => void,
    onPlaceTrap?: (pos: THREE.Vector3) => boolean,
    onWakeUp?: () => void,
    onBatHit?: (damage: number, attackerPos: THREE.Vector3) => void
  ): void {
    this.latestDoors = doors;
    if (!this.enabled) {
      return;
    }

    if (this.isKnockedOut) {
      this.knockoutTimer -= dt;
      this.currentSpeed = 0;
      this.currentPath = [];
      this.attackPhase = 'idle';
      this.rig.root.position.copy(this.position);
      this.rig.root.rotation.y = this.yaw;
      this.rig.updateAnimation(dt, 0, 0, 'PATROL', elapsed, true, 'idle', 0);
      if (this.knockoutTimer <= 0) {
        this.isKnockedOut = false;
        this.knockoutTimer = 0;
        this.state = 'PATROL';
        this.repathCooldown = 0;
        onWakeUp?.();
      }
      return;
    }

    this.navMesh.decayPenalties(dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    const doorSig = this.getDoorSignature(doors);
    const doorStateChanged = this.lastDoorSignature !== '' && doorSig !== this.lastDoorSignature;
    this.lastDoorSignature = doorSig;

    const tuning = DIFFICULTY_TUNING[difficulty] ?? DIFFICULTY_TUNING.medium;

    // Exact speed scaling directly from PLAYER_WALK_SPEED (no double multiplication)
    const patrolSpeed = PLAYER_WALK_SPEED * tuning.patrolMultiplier;
    const investigateSpeed = PLAYER_WALK_SPEED * tuning.investigateMultiplier;
    const chaseSpeed = PLAYER_WALK_SPEED * tuning.chaseMultiplier;

    // 1. Line of Sight & Vision Detection
    _rayOrigin.set(this.position.x, this.position.y + 1.7, this.position.z);
    _toPlayer.set(playerPos.x, playerPos.y + (playerCrouching ? 0.8 : 1.4), playerPos.z);
    const distToPlayer = _rayOrigin.distanceTo(_toPlayer);
    const horizontalDist = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);

    const maxSight =
      (playerHiding ? 3.5 : playerFlashlight ? 17 : playerCrouching ? 9.5 : 13.5) *
      tuning.sightMultiplier;
    let canSeePlayer = false;

    if (distToPlayer < maxSight) {
      _rayDir.subVectors(_toPlayer, _rayOrigin).normalize();
      const forwardX = Math.sin(this.yaw);
      const forwardZ = Math.cos(this.yaw);
      const dot = _rayDir.x * forwardX + _rayDir.z * forwardZ;

      const fovThreshold = distToPlayer < 2.8 ? -0.15 : 0.28;
      if (dot > fovThreshold && !segmentBlockedByColliders(_rayOrigin, _toPlayer, colliders)) {
        if (!playerHiding || this.sawPlayerEnterHiding || distToPlayer < 2.0) {
          canSeePlayer = true;
        }
      }
    }

    if (canSeePlayer) {
      if (!playerHiding || this.sawPlayerEnterHiding) {
        if (this.state !== 'CHASE') {
          this.extraSearchRoomsLeft = tuning.searchRoomsCount;
          this.repathCooldown = 0;
          this.pendingLoseTrackTrapTimer = -1;
          onFoundPlayer?.();
        }
        this.state = 'CHASE';
        this.lastKnownPlayerPos.copy(playerPos);
        this.stateTimer = tuning.lostMemorySeconds;
        if (playerHiding) this.sawPlayerEnterHiding = true;
      }
    } else if (this.state === 'CHASE' && this.attackPhase === 'idle') {
      this.state = 'LOST_TARGET';
      this.stateTimer = tuning.lostMemorySeconds;
      this.pendingLoseTrackTrapTimer = 1.4 + Math.random() * 1.4;
      this.computePathTo(this.lastKnownPlayerPos);
    }

    if (playerHiding && distToPlayer < 9.5 && !segmentBlockedByColliders(_rayOrigin, _toPlayer, colliders)) {
      this.sawPlayerEnterHiding = true;
    } else if (!playerHiding) {
      this.sawPlayerEnterHiding = false;
    }

    // Bat attack progression when currently executing windup / swing / recovery
    const verticalGap = Math.abs(this.position.y - playerPos.y);
    const sameFloor = Math.abs(playerPos.y - this.position.y) < 0.72;
    const clearStrikeCorridor =
      sameFloor &&
      !segmentBlockedByColliders(_rayOrigin, _toPlayer, colliders) &&
      (playerHiding
        ? collisionWorld.canWalkStraightXZ(
            this.position.x,
            this.position.z,
            THREE.MathUtils.lerp(this.position.x, playerPos.x, 0.72),
            THREE.MathUtils.lerp(this.position.z, playerPos.z, 0.72),
            this.position.y,
            0.18,
            CARETAKER_HEIGHT
          )
        : collisionWorld.canWalkStraightXZ(
            this.position.x,
            this.position.z,
            playerPos.x,
            playerPos.z,
            this.position.y,
            0.18,
            CARETAKER_HEIGHT
          ));

    if (this.attackPhase !== 'idle') {
      this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, 0, 14, dt);
      this.attackTimer += dt;

      // Face player smoothly during windup and early swing
      const toX = playerPos.x - this.position.x;
      const toZ = playerPos.z - this.position.z;
      const toLen = Math.hypot(toX, toZ);
      let turnRate = 0;
      if (toLen > 0.04) {
        const desiredYaw = Math.atan2(toX / toLen, toZ / toLen);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnRateWeight = this.attackPhase === 'windup' ? 12.0 : 5.5;
        const turnDelta = diff * Math.min(1, dt * turnRateWeight);
        this.yaw += turnDelta;
        turnRate = turnDelta / Math.max(0.001, dt);
      }

      this.resolveBodyCollisions(colliders);
      const targetY = getFloorYAt(this.position.x, this.position.z, this.position.y);
      this.position.y = THREE.MathUtils.damp(this.position.y, targetY, 12, dt);

      this.rig.root.position.copy(this.position);
      this.rig.root.rotation.y = this.yaw;

      let phaseDuration = BAT_WINDUP_SECONDS;
      if (this.attackPhase === 'swing') phaseDuration = BAT_SWING_SECONDS;
      else if (this.attackPhase === 'recovery') phaseDuration = BAT_RECOVERY_SECONDS;

      const phaseProgress = Math.min(1, this.attackTimer / phaseDuration);
      this.rig.updateAnimation(
        dt,
        0,
        turnRate,
        'CHASE',
        elapsed,
        false,
        this.attackPhase,
        phaseProgress
      );

      if (this.attackPhase === 'windup') {
        if (this.attackTimer >= BAT_WINDUP_SECONDS) {
          this.attackPhase = 'swing';
          this.attackTimer = 0;
          this.attackHitChecked = false;
          audio.playBatSwing();
        }
      } else if (this.attackPhase === 'swing') {
        if (!this.attackHitChecked && this.attackTimer >= 0.06 && this.attackTimer <= 0.20) {
          this.rig.getBatWorldSegment(_batBase, _batTip);
          _playerChest.set(playerPos.x, playerPos.y + (playerCrouching ? 0.72 : 1.15), playerPos.z);
          _playerHead.set(playerPos.x, playerPos.y + (playerCrouching ? 0.96 : 1.56), playerPos.z);
          const batDist = Math.min(
            pointToSegmentDist(_playerChest, _batBase, _batTip),
            pointToSegmentDist(_playerHead, _batBase, _batTip)
          );

          const facingX = Math.sin(this.yaw);
          const facingZ = Math.cos(this.yaw);
          const faceDot = toLen > 0.01 ? (toX * facingX + toZ * facingZ) / toLen : 1;

          const withinReach =
            batDist <= 0.72 || (horizontalDist <= 1.82 && faceDot >= 0.45);

          if (
            withinReach &&
            verticalGap < 1.35 &&
            (!playerHiding || this.sawPlayerEnterHiding) &&
            clearStrikeCorridor
          ) {
            this.attackHitChecked = true;
            onBatHit?.(BAT_DAMAGE, this.position);
          }
        }

        if (this.attackTimer >= BAT_SWING_SECONDS) {
          this.attackPhase = 'recovery';
          this.attackTimer = 0;
        }
      } else if (this.attackPhase === 'recovery') {
        if (this.attackTimer >= BAT_RECOVERY_SECONDS) {
          this.attackPhase = 'idle';
          this.attackTimer = 0;
          this.attackCooldown = BAT_COOLDOWN_SECONDS;
          this.repathCooldown = 0;
        }
      }
      return;
    }

    // Trigger bat attack when in CHASE & within clear striking range (never while navigating around furniture or through walls/closed doors)
    if (
      this.state === 'CHASE' &&
      this.attackCooldown <= 0 &&
      horizontalDist <= BAT_STRIKE_RANGE &&
      verticalGap < 1.35 &&
      (!playerHiding || this.sawPlayerEnterHiding) &&
      clearStrikeCorridor
    ) {
      this.attackPhase = 'windup';
      this.attackTimer = 0;
      this.attackHitChecked = false;
      this.currentSpeed = 0;
      this.rig.updateAnimation(dt, 0, 0, 'CHASE', elapsed, false, 'windup', 0);
      return;
    }

    // 2. State Machine & Obstacle-Aware NavMesh Path Selection
    let targetSpeed = 0;
    let moveTarget: THREE.Vector3 | null = null;
    this.repathCooldown = Math.max(0, this.repathCooldown - dt);

    if (doorStateChanged && this.state !== 'SEARCH') {
      this.repathCooldown = 0;
    }

    if (this.state === 'CHASE') {
      targetSpeed = chaseSpeed;
      const sameFloor = Math.abs(playerPos.y - this.position.y) < 0.65;
      // Full-body sweep check: NEVER walk straight toward player over tables, sofas, or closed doors!
      const clearStraightBodyPath =
        sameFloor &&
        collisionWorld.canWalkStraightXZ(
          this.position.x,
          this.position.z,
          playerPos.x,
          playerPos.z,
          this.position.y,
          CARETAKER_RADIUS + 0.04,
          CARETAKER_HEIGHT
        );

      if (clearStraightBodyPath) {
        moveTarget = playerPos;
        this.currentPath = [];
      } else {
        const playerShifted = this.lastPathGoal.distanceTo(playerPos) > 1.05;
        if (this.currentPath.length === 0 || this.pathIndex >= this.currentPath.length || this.repathCooldown <= 0 || playerShifted) {
          this.repathCooldown = 0.38;
          this.computePathTo(playerPos);
        }
        const wp = this.currentPath[this.pathIndex];
        if (wp) {
          moveTarget = _dir.set(wp.x, wp.y, wp.z);
          const reachDist = wp.isStair ? 0.58 : 0.48;
          if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < reachDist && Math.abs(wp.y - this.position.y) < 1.1) {
            this.pathIndex++;
          }
        }
      }
    } else if (this.state === 'INVESTIGATE' || this.state === 'LOST_TARGET') {
      targetSpeed = investigateSpeed;
      this.stateTimer -= dt;
      if (doorStateChanged) {
        this.computePathTo(this.lastKnownPlayerPos);
      }
      const wp = this.currentPath[this.pathIndex];
      if (wp) {
        moveTarget = _dir.set(wp.x, wp.y, wp.z);
        const reachDist = wp.isStair ? 0.58 : 0.48;
        if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < reachDist && Math.abs(wp.y - this.position.y) < 1.1) {
          this.pathIndex++;
        }
      } else {
        this.state = 'SEARCH';
        this.searchWaitTimer = 2.4;
      }
      if (this.stateTimer <= 0) {
        this.state = 'SEARCH';
        this.searchWaitTimer = 2.2;
      }
    } else if (this.state === 'SEARCH') {
      targetSpeed = 0;
      this.searchWaitTimer -= dt;
      if (playerHiding && playerFlashlight && distToPlayer < 4.5 && Math.abs(playerPos.y - this.position.y) < 1.2) {
        this.sawPlayerEnterHiding = true;
        onFoundPlayer?.();
        this.state = 'CHASE';
        this.lastKnownPlayerPos.copy(playerPos);
      }
      if (this.searchWaitTimer <= 0) {
        if (this.extraSearchRoomsLeft > 0) {
          this.extraSearchRoomsLeft--;
          const nearby = this.navMesh.pickReachableSearchSpot(this.position, doors);
          if (nearby) {
            this.state = 'INVESTIGATE';
            this.stateTimer = 9.0;
            this.lastKnownPlayerPos.copy(nearby);
            this.computePathTo(nearby);
          } else {
            this.state = 'PATROL';
            this.currentPath = [];
          }
        } else {
          this.state = 'PATROL';
          this.currentPath = [];
        }
      }
    } else {
      targetSpeed = patrolSpeed;
      if (doorStateChanged && this.currentPath.length > 0) {
        const last = this.currentPath[this.currentPath.length - 1];
        this.computePathTo(new THREE.Vector3(last.x, last.y, last.z));
      }
      if (this.currentPath.length === 0 || this.pathIndex >= this.currentPath.length) {
        for (let tries = 0; tries < this.patrolOrder.length; tries++) {
          const nextWpId = this.patrolOrder[this.patrolIdx % this.patrolOrder.length];
          this.patrolIdx++;
          const nextNode = this.waypointMap.get(nextWpId);
          if (nextNode) {
            const targetVec = new THREE.Vector3(nextNode.x, nextNode.y, nextNode.z);
            this.computePathTo(targetVec);
            if (this.currentPath.length > 0) break;
          }
        }
      }
      const wp = this.currentPath[this.pathIndex];
      if (wp) {
        moveTarget = _dir.set(wp.x, wp.y, wp.z);
        const reachDist = wp.isStair ? 0.58 : 0.48;
        if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < reachDist && Math.abs(wp.y - this.position.y) < 1.1) {
          this.pathIndex++;
        }
      }
    }

    // 3. Intelligent Door Interaction (Approach -> Open -> Wait until clear -> Pass)
    let waitingForDoor = false;
    for (const door of doors.values()) {
      const doorCenterX = (door.collider.minX + door.collider.maxX) * 0.5;
      const doorCenterZ = (door.collider.minZ + door.collider.maxZ) * 0.5;
      const dx = doorCenterX - this.position.x;
      const dz = doorCenterZ - this.position.z;
      const dy = Math.abs(door.pivot.position.y - this.position.y);
      const distToDoor = Math.hypot(dx, dz);

      if (dy < 1.2 && distToDoor < 1.75) {
        if (!door.isOpen && door.unlocked) {
          door.isOpen = true;
          door.targetAngle = door.swingDir * (Math.PI * 0.52);
          this.rig.triggerDoorReach();
          audio.playDoorSound(true);
        }

        // Wait outside the swing arc if heading toward this door while its leaf is still opening
        if (moveTarget && distToDoor < 1.56 && Math.abs(door.currentAngle) < Math.PI * 0.42) {
          const toTargetX = moveTarget.x - this.position.x;
          const toTargetZ = moveTarget.z - this.position.z;
          const tLen = Math.hypot(toTargetX, toTargetZ);
          if (tLen > 0.05 && (dx * toTargetX + dz * toTargetZ) / (Math.max(0.01, distToDoor) * tLen) > 0.2) {
            waitingForDoor = true;
          }
        }
      }
    }

    if (waitingForDoor) {
      targetSpeed = 0;
    }

    // 4. Smooth Acceleration/Deceleration, Local Obstacle Steering, Turning, and Swept Collision
    this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, targetSpeed, 8.5, dt);

    let turnRate = 0;
    if (moveTarget) {
      const dx = moveTarget.x - this.position.x;
      const dz = moveTarget.z - this.position.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.04) {
        const rawDirX = dx / len;
        const rawDirZ = dz / len;

        // Smooth rotation even while waiting for a door to swing open
        const desiredYaw = Math.atan2(rawDirX, rawDirZ);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnDelta = diff * Math.min(1, dt * 9.5);
        this.yaw += turnDelta;
        turnRate = turnDelta / Math.max(0.001, dt);

        if (this.currentSpeed > 0.05) {
          const steered = this.steerAroundLocalObstacles(rawDirX, rawDirZ, collisionWorld);
          const moveX = steered.x * this.currentSpeed * dt;
          const moveZ = steered.z * this.currentSpeed * dt;
          collisionWorld.moveCapsuleHorizontal(this.position, moveX, moveZ, CARETAKER_RADIUS, CARETAKER_HEIGHT);
        } else {
          this.resolveBodyCollisions(colliders);
        }
      } else {
        this.resolveBodyCollisions(colliders);
      }
    } else {
      this.resolveBodyCollisions(colliders);
    }

    // Smooth vertical floor/stair tracking
    const targetY = getFloorYAt(this.position.x, this.position.z, this.position.y);
    this.position.y = THREE.MathUtils.damp(this.position.y, targetY, 12, dt);

    // 5. Dedicated Non-Teleporting Stuck Recovery (1.5s net-progress window)
    if (targetSpeed > 0.25 && !waitingForDoor) {
      this.stuckWindowTimer += dt;
      if (this.stuckWindowTimer >= 0.35) {
        const netDist = Math.hypot(
          this.position.x - this.stuckAnchorPos.x,
          this.position.z - this.stuckAnchorPos.z
        );
        if (netDist < 0.14) {
          this.stuckTimer += this.stuckWindowTimer;
        } else {
          this.stuckTimer = 0;
        }
        this.stuckWindowTimer = 0;
        this.stuckAnchorPos.copy(this.position);

        if (this.stuckTimer >= 1.5) {
          this.stuckTimer = 0;
          // Penalize stalled area + slightly ahead so A* immediately finds a detour (never teleports!)
          this.navMesh.penalizeArea(this.position.x, this.position.y, this.position.z, 0.85, 10, 4.5);
          this.navMesh.penalizeArea(
            this.position.x + Math.sin(this.yaw) * 0.7,
            this.position.y,
            this.position.z + Math.cos(this.yaw) * 0.7,
            0.85,
            12,
            4.5
          );

          if (this.state === 'CHASE') {
            this.computePathTo(playerPos);
          } else if (this.state === 'INVESTIGATE' || this.state === 'LOST_TARGET') {
            this.computePathTo(this.lastKnownPlayerPos);
            if (this.currentPath.length === 0) {
              this.state = 'PATROL';
            }
          } else {
            this.patrolIdx++;
            this.currentPath = [];
            this.pathIndex = 0;
          }
        }
      }
    } else {
      this.stuckTimer = 0;
      this.stuckWindowTimer = 0;
      this.stuckAnchorPos.copy(this.position);
    }

    // 6. Spatial Footstep Audio & Bear Trap Placement
    if (this.currentSpeed > 0.2) {
      this.stepAccum += this.currentSpeed * dt;
      const stepStride = this.state === 'CHASE' ? 1.02 : 1.14;
      if (this.stepAccum >= stepStride) {
        this.stepAccum = 0;
        const toEnemyX = this.position.x - playerPos.x;
        const toEnemyZ = this.position.z - playerPos.z;
        const pan = (toEnemyX * cameraRight.x + toEnemyZ * cameraRight.z) / Math.max(2, distToPlayer);
        audio.playEnemyFootstep(distToPlayer, pan, this.state === 'CHASE');
      }
    }

    if (onPlaceTrap && this.state !== 'CHASE' && this.state !== 'SEARCH' && this.currentSpeed > 0.25) {
      if (this.pendingLoseTrackTrapTimer >= 0) {
        this.pendingLoseTrackTrapTimer -= dt;
        if (this.pendingLoseTrackTrapTimer <= 0) {
          const placed = onPlaceTrap(this.position);
          if (placed) {
            this.pendingLoseTrackTrapTimer = -1;
            this.randomTrapTimer = 18 + Math.random() * 14;
          } else {
            // Retry shortly once Granny moves off stairs/creak/open backyard
            this.pendingLoseTrackTrapTimer = 1.6;
          }
        }
      } else {
        this.randomTrapTimer -= dt;
        if (this.randomTrapTimer <= 0) {
          const placed = onPlaceTrap(this.position);
          this.randomTrapTimer = placed ? 20 + Math.random() * 14 : 2.2;
        }
      }
    }

    // Update visual rig transform
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.rig.updateAnimation(dt, this.currentSpeed, turnRate, this.state, elapsed, false, 'idle', 0);
  }
}
