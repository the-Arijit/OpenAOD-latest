import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { SpatialCollisionWorld } from './CollisionSystem';
import { CREAKING_FLOOR_ZONES, HidingSpotDef } from './MansionData';
import { FloorMaterial } from './types';

export const PLAYER_WALK_SPEED = 3.15;

const STAND_HEIGHT = 1.76;
const CROUCH_HEIGHT = 1.08;
const STAND_EYE = 1.64;
const CROUCH_EYE = 0.96;
const PLAYER_RADIUS = 0.34;
const GRAVITY = 18.0;
const JUMP_VELOCITY = 5.25;

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wishDir = new THREE.Vector3();

export class PlayerController {
  public position = new THREE.Vector3(-8.0, 0.0, 9.5);
  public velocityY = 0;
  public yaw = 0;
  public pitch = 0;
  public health = 100;
  public readonly maxHealth = 100;
  public damageFlash = 0;
  public stamina = 100;
  public battery = 100;
  public flashlightOn = false;
  public isCrouching = false;
  public isHiding = false;
  public isTrapped = false;
  public activeHidingSpot: HidingSpotDef | null = null;
  public currentAreaName = 'Guest Quarters';
  public currentFloorMat: FloorMaterial = 'wood';
  public noiseLevel = 0;
  public touchMoveX = 0;
  public touchMoveY = 0;
  public touchRunning = false;
  public touchCrouch = false;

  public flashlight: THREE.SpotLight;
  public flashlightTarget: THREE.Object3D;

  private keys: Record<string, boolean> = {};
  private eyeHeight = STAND_EYE;
  private velX = 0;
  private velZ = 0;
  private isGrounded = true;
  private stepAccum = 0;
  private headBobPhase = 0;
  private hitRoll = 0;
  private creakCooldowns = new Map<string, number>();

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.flashlight = new THREE.SpotLight(0xffe6ba, 0, 28, Math.PI / 4.7, 0.60, 1.4);
    this.flashlightTarget = new THREE.Object3D();
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
    camera.rotation.order = 'YXZ';
  }

  public resetToSpawn(): void {
    this.position.set(-7.6, 0.0, 9.2);
    this.velocityY = 0;
    this.velX = 0;
    this.velZ = 0;
    this.yaw = -Math.PI * 0.65;
    this.pitch = 0;
    this.health = this.maxHealth;
    this.damageFlash = 0;
    this.hitRoll = 0;
    this.stamina = 100;
    this.isCrouching = false;
    this.isHiding = false;
    this.isTrapped = false;
    this.isGrounded = true;
    this.activeHidingSpot = null;
    this.eyeHeight = STAND_EYE;
    this.noiseLevel = 0;
    this.creakCooldowns.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchRunning = false;
    this.touchCrouch = false;
  }

  public setTouchMove(x: number, y: number, isRunning: boolean = false): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
    this.touchRunning = isRunning;
  }

  public toggleCrouch(): void {
    this.touchCrouch = !this.touchCrouch;
  }

  public setKey(code: string, down: boolean): void {
    this.keys[code] = down;
  }

  public clearKeys(): void {
    this.keys = {};
    this.velX = 0;
    this.velZ = 0;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchRunning = false;
  }

  public onMouseMove(dx: number, dy: number, sensitivity: number): void {
    const safeDx = THREE.MathUtils.clamp(dx, -140, 140);
    const safeDy = THREE.MathUtils.clamp(dy, -140, 140);
    const scale = 0.0021 * sensitivity;
    this.yaw -= safeDx * scale;
    this.pitch -= safeDy * scale;
    const limit = this.isHiding ? 0.55 : 1.48;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -limit, limit);

    if (this.isHiding && this.activeHidingSpot) {
      const base = this.activeHidingSpot.lookYaw;
      let diff = this.yaw - base;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = THREE.MathUtils.clamp(diff, -0.58, 0.58);
      this.yaw = base + diff;
    }
  }

  public toggleFlashlight(audio: AudioEngine): void {
    if (!this.flashlightOn && this.battery <= 0.5) {
      audio.playFlashlightClick();
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    audio.playFlashlightClick();
  }

  public getHeadBobPhase(): number {
    return this.headBobPhase;
  }

  public enterHiding(spot: HidingSpotDef): void {
    this.isHiding = true;
    this.isTrapped = false;
    this.activeHidingSpot = spot;
    this.position.set(spot.x, spot.y, spot.z);
    this.yaw = spot.lookYaw;
    this.pitch = 0;
    this.velocityY = 0;
    this.velX = 0;
    this.velZ = 0;
  }

  public exitHiding(): void {
    if (!this.activeHidingSpot) return;
    this.position.set(
      this.activeHidingSpot.exitX,
      this.activeHidingSpot.y,
      this.activeHidingSpot.exitZ
    );
    this.isHiding = false;
    this.isGrounded = true;
    this.velocityY = 0;
    this.activeHidingSpot = null;
  }

  public emitNoise(amount: number): void {
    this.noiseLevel = Math.max(this.noiseLevel, Math.min(1, amount));
  }

  public applyDamage(amount: number, attackerPos?: THREE.Vector3): void {
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 1.0;
    const rollSign = Math.random() < 0.5 ? -1 : 1;
    this.hitRoll = rollSign * 0.16;
    this.pitch = THREE.MathUtils.clamp(this.pitch + 0.08, -1.48, 1.48);
    if (attackerPos && !this.isHiding && !this.isTrapped) {
      const dx = this.position.x - attackerPos.x;
      const dz = this.position.z - attackerPos.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.01) {
        this.velX += (dx / len) * 3.4;
        this.velZ += (dz / len) * 3.4;
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    collisionWorld: SpatialCollisionWorld,
    audio: AudioEngine,
    onNoise: (pos: THREE.Vector3, radius: number) => void
  ): void {
    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 1.45);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.hitRoll = THREE.MathUtils.damp(this.hitRoll, 0, 10, dt);

    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - dt * 0.72);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        audio.playFlashlightClick();
      }
    }

    if (this.isHiding && this.activeHidingSpot) {
      const targetEye = this.activeHidingSpot.type === 'bed' ? 0.42 : 1.52;
      this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);
      camera.position.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
      camera.rotation.set(this.pitch, this.yaw, this.hitRoll, 'YXZ');
      this.updateFlashlightTransform(camera, elapsed);
      return;
    }

    if (this.isTrapped) {
      this.velX = 0;
      this.velZ = 0;
      this.velocityY = 0;
      this.isGrounded = true;
      this.headBobPhase = 0;
      this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, this.isCrouching ? CROUCH_EYE : STAND_EYE, 12, dt);
      this.stamina = Math.min(100, this.stamina + dt * 12);
      camera.position.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
      camera.rotation.set(this.pitch, this.yaw, this.hitRoll, 'YXZ');
      this.updateFlashlightTransform(camera, elapsed);
      return;
    }

    // Crouch state with ceiling clearance check before standing up
    const wantsCrouch = Boolean(
      this.keys['ControlLeft'] || this.keys['ControlRight'] || this.keys['KeyC'] || this.touchCrouch
    );
    if (wantsCrouch) {
      this.isCrouching = true;
    } else if (this.isCrouching) {
      const ceilClamp = collisionWorld.findCeilingClampY(
        this.position.x,
        this.position.z,
        PLAYER_RADIUS,
        this.position.y,
        STAND_HEIGHT + 0.04
      );
      this.isCrouching = ceilClamp !== null;
    }

    const playerHeight = this.isCrouching ? CROUCH_HEIGHT : STAND_HEIGHT;
    const targetEye = this.isCrouching ? CROUCH_EYE : STAND_EYE;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    // Sprint & Stamina
    const touchMagRaw = Math.hypot(this.touchMoveX, this.touchMoveY);
    const touchActive = touchMagRaw > 0.12;
    const wantsMove =
      this.keys['KeyW'] || this.keys['KeyS'] || this.keys['KeyA'] || this.keys['KeyD'] || touchActive;
    const wantsRun = Boolean(
      (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchRunning) && !this.isCrouching && wantsMove
    );
    const isRunning = wantsRun && this.stamina > 2;

    if (isRunning) {
      this.stamina = Math.max(0, this.stamina - dt * 21);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (wantsMove ? 11 : 18));
    }

    const targetSpeed = isRunning ? 5.15 : this.isCrouching ? 1.85 : PLAYER_WALK_SPEED;

    // Horizontal directional input (normalized so diagonals never move faster)
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _wishDir.set(0, 0, 0);

    const hasKeyboardInput = Boolean(
      this.keys['KeyW'] || this.keys['KeyS'] || this.keys['KeyA'] || this.keys['KeyD']
    );
    if (this.keys['KeyW']) _wishDir.add(_forward);
    if (this.keys['KeyS']) _wishDir.sub(_forward);
    if (this.keys['KeyD']) _wishDir.add(_right);
    if (this.keys['KeyA']) _wishDir.sub(_right);
    if (touchActive) {
      _wishDir.addScaledVector(_forward, this.touchMoveY);
      _wishDir.addScaledVector(_right, this.touchMoveX);
    }

    const hasInput = _wishDir.lengthSq() > 0.001;
    let wishVX = 0;
    let wishVZ = 0;
    if (hasInput) {
      _wishDir.normalize();
      const analogScale = hasKeyboardInput
        ? 1.0
        : THREE.MathUtils.clamp((touchMagRaw - 0.12) / 0.45, 0.38, 1.0);
      const effectiveSpeed = targetSpeed * analogScale;
      wishVX = _wishDir.x * effectiveSpeed;
      wishVZ = _wishDir.z * effectiveSpeed;
    }

    // Smooth acceleration & crisp deceleration
    const accelRate = this.isGrounded ? (hasInput ? 22 : 26) : 9;
    this.velX = THREE.MathUtils.damp(this.velX, wishVX, accelRate, dt);
    this.velZ = THREE.MathUtils.damp(this.velZ, wishVZ, accelRate, dt);

    const prevX = this.position.x;
    const prevZ = this.position.z;

    // Continuous swept sub-stepped horizontal capsule collision (walls, doors, stairs, furniture)
    if (Math.abs(this.velX) > 0.001 || Math.abs(this.velZ) > 0.001) {
      collisionWorld.moveCapsuleHorizontal(
        this.position,
        this.velX * dt,
        this.velZ * dt,
        PLAYER_RADIUS,
        playerHeight
      );
    }

    const actualMovedDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);

    // Jump restriction: only when firmly grounded, not crouching, and headroom exists
    if (this.keys['Space'] && this.isGrounded && !this.isCrouching) {
      const ceilAbove = collisionWorld.findCeilingClampY(
        this.position.x,
        this.position.z,
        PLAYER_RADIUS,
        this.position.y,
        STAND_HEIGHT + 0.25
      );
      if (ceilAbove === null || ceilAbove > this.position.y + STAND_HEIGHT + 0.12) {
        this.velocityY = JUMP_VELOCITY;
        this.isGrounded = false;
        this.emitNoise(0.55);
        onNoise(this.position, 9);
      }
    }

    // Gravity & Ceiling Collision
    this.velocityY -= GRAVITY * dt;
    this.position.y += this.velocityY * dt;

    if (this.velocityY > 0) {
      const ceilY = collisionWorld.findCeilingClampY(
        this.position.x,
        this.position.z,
        PLAYER_RADIUS,
        this.position.y,
        playerHeight
      );
      if (ceilY !== null && this.position.y + playerHeight > ceilY) {
        this.position.y = ceilY - playerHeight - 0.01;
        this.velocityY = 0;
      }
    }

    // Floor & Staircase Grounding
    const surface = collisionWorld.sampleWalkableSurface(
      this.position.x,
      this.position.z,
      PLAYER_RADIUS,
      this.position.y
    );

    if (surface.found) {
      this.currentFloorMat = surface.material;
      this.currentAreaName = surface.areaName;

      if (this.position.y <= surface.y + 0.07 && this.velocityY <= 0) {
        if (!this.isGrounded && this.velocityY < -4.5) {
          audio.playFootstep(this.currentFloorMat, true, false);
          this.emitNoise(0.6);
          onNoise(this.position, 10);
        }
        this.position.y = surface.y;
        this.velocityY = 0;
        this.isGrounded = true;
      } else if (this.position.y > surface.y + 0.16) {
        this.isGrounded = false;
      }
    } else {
      this.isGrounded = false;
    }

    // Safety basement floor clamp
    if (this.position.y < -3.6) {
      this.position.y = -3.6;
      this.velocityY = 0;
      this.isGrounded = true;
    }

    // Footsteps & Head Bob based on actual unblocked horizontal distance
    // Note: Normal walking and crouching footsteps are quiet to Granny's AI; only sprinting, landings, and creaking floorboards alert her.
    let bobOffset = 0;
    if (actualMovedDist > 0.001 && this.isGrounded) {
      this.stepAccum += actualMovedDist;
      this.headBobPhase += dt * (isRunning ? 13.5 : this.isCrouching ? 6.5 : 9.0);
      bobOffset = Math.sin(this.headBobPhase) * (isRunning ? 0.052 : this.isCrouching ? 0.018 : 0.032);

      const strideLen = isRunning ? 1.42 : this.isCrouching ? 1.05 : 1.28;
      if (this.stepAccum >= strideLen) {
        this.stepAccum = 0;
        audio.playFootstep(this.currentFloorMat, isRunning, this.isCrouching);
        if (isRunning) {
          this.emitNoise(0.85);
          onNoise(this.position, 16);
        } else {
          this.emitNoise(this.isCrouching ? 0.06 : 0.16);
        }
      }

      // Check organic unstable / creaking floorboard zones
      if (actualMovedDist > 0.002) {
        for (const cz of CREAKING_FLOOR_ZONES) {
          if (Math.abs(this.position.y - cz.y) > 0.45) continue;
          if (
            this.position.x >= cz.minX &&
            this.position.x <= cz.maxX &&
            this.position.z >= cz.minZ &&
            this.position.z <= cz.maxZ
          ) {
            const lastTime = this.creakCooldowns.get(cz.id) ?? -10;
            if (elapsed - lastTime > 1.4) {
              this.creakCooldowns.set(cz.id, elapsed);
              audio.playCreakingFloorboard(0.55);
              this.emitNoise(0.92);
              onNoise(this.position, 22);
            }
          }
        }
      }
    } else if (!hasInput) {
      this.headBobPhase = 0;
    }

    camera.position.set(this.position.x, this.position.y + this.eyeHeight + bobOffset, this.position.z);
    camera.rotation.set(this.pitch, this.yaw, this.hitRoll, 'YXZ');
    this.updateFlashlightTransform(camera, elapsed);
  }

  private updateFlashlightTransform(camera: THREE.PerspectiveCamera, elapsed: number): void {
    if (!this.flashlightOn) {
      this.flashlight.intensity = 0;
      return;
    }

    let flicker = 1;
    if (this.battery < 18) {
      flicker = Math.sin(elapsed * 29) * Math.cos(elapsed * 13) > -0.35 ? 0.85 : 0.12;
    }
    this.flashlight.intensity = 7.8 * flicker;

    const dir = _forward.set(0, 0, -1).applyEuler(camera.rotation);
    this.flashlight.position.copy(camera.position).addScaledVector(dir, 0.12);
    this.flashlightTarget.position.copy(camera.position).addScaledVector(dir, 6.0);
    this.flashlightTarget.updateMatrixWorld();
  }
}
