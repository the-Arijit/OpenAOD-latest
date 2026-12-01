import * as THREE from 'three';
import {
  BACKYARD_TRAP_ALLOWED_ANCHORS,
  BACKYARD_ZONE_IDS,
  BoxCollider,
  CREAKING_FLOOR_ZONES,
  DOOR_DEFS,
  FLOOR_ZONES,
} from './MansionData';

export interface BearTrapInstance {
  id: string;
  position: THREE.Vector3;
  triggered: boolean;
  disarmed: boolean;
  armedDelay: number;
  jawCloseProgress: number;
  group: THREE.Group;
  jawLeftPivot: THREE.Group;
  jawRightPivot: THREE.Group;
  panMesh: THREE.Mesh;
}

const MAX_ACTIVE_TRAPS = 6;

export class BearTrapManager {
  public traps: BearTrapInstance[] = [];
  private scene: THREE.Scene;
  private ironMat: THREE.MeshStandardMaterial;
  private darkIronMat: THREE.MeshStandardMaterial;
  private panMat: THREE.MeshStandardMaterial;
  private castShadows: boolean;
  private idCounter = 0;

  constructor(scene: THREE.Scene, castShadows: boolean) {
    this.scene = scene;
    this.castShadows = castShadows;
    this.ironMat = new THREE.MeshStandardMaterial({
      color: 0x3b3835,
      roughness: 0.62,
      metalness: 0.82,
    });
    this.darkIronMat = new THREE.MeshStandardMaterial({
      color: 0x201d1b,
      roughness: 0.78,
      metalness: 0.7,
    });
    this.panMat = new THREE.MeshStandardMaterial({
      color: 0x6e5d48,
      roughness: 0.5,
      metalness: 0.72,
    });
  }

  private createTrapMesh(): {
    group: THREE.Group;
    jawLeftPivot: THREE.Group;
    jawRightPivot: THREE.Group;
    panMesh: THREE.Mesh;
  } {
    const group = new THREE.Group();

    // Base cast-iron ring & cross bar
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.018, 8, 20),
      this.darkIronMat
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.022;
    baseRing.castShadow = this.castShadows;

    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.022, 0.055),
      this.darkIronMat
    );
    crossBar.position.y = 0.016;
    crossBar.castShadow = this.castShadows;

    // Torsion spring loops on left and right
    const springL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.09, 10),
      this.ironMat
    );
    springL.rotation.x = Math.PI / 2;
    springL.position.set(-0.27, 0.032, 0);
    const springR = springL.clone();
    springR.position.x = 0.27;

    // Central sculpted trigger pan with raised rim
    const panMesh = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.008),
          new THREE.Vector2(0.078, 0.008),
          new THREE.Vector2(0.09, 0.014),
          new THREE.Vector2(0.092, 0.0),
          new THREE.Vector2(0.0, 0.0),
        ],
        18
      ),
      this.panMat
    );
    panMesh.position.y = 0.032;

    // Hinged serrated jaws (open flat at +-1.32 rad, snap shut at +-0.18 rad)
    const buildJaw = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.03, side * 0.02);

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.016, 8, 16, Math.PI),
        this.ironMat
      );
      arch.rotation.y = Math.PI / 2;
      arch.rotation.z = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      arch.castShadow = this.castShadows;
      pivot.add(arch);

      // Serrated teeth along the jaw arch
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 7) * (i + 1);
        const tooth = new THREE.Mesh(
          new THREE.ConeGeometry(0.013, 0.038, 6),
          this.ironMat
        );
        const radius = 0.205;
        tooth.position.set(
          Math.cos(ang) * radius,
          0.022,
          side * Math.sin(ang) * radius
        );
        tooth.rotation.x = side * 0.35;
        pivot.add(tooth);
      }

      pivot.rotation.x = side * 1.32;
      return pivot;
    };

    const jawLeftPivot = buildJaw(-1);
    const jawRightPivot = buildJaw(1);

    // Articulated interlocking iron anchor chain tail
    const chainGroup = new THREE.Group();
    chainGroup.position.set(0.27, 0.014, 0.03);
    chainGroup.rotation.y = -0.32;
    const linkGeo = new THREE.TorusGeometry(0.021, 0.0052, 6, 12);
    for (let li = 0; li < 5; li++) {
      const link = new THREE.Mesh(linkGeo, this.darkIronMat);
      link.position.set(li * 0.032, 0, 0);
      link.rotation.x = li % 2 === 0 ? Math.PI / 2 : 0.25;
      link.rotation.y = Math.PI / 2;
      chainGroup.add(link);
    }

    group.add(
      baseRing,
      crossBar,
      springL,
      springR,
      panMesh,
      jawLeftPivot,
      jawRightPivot,
      chainGroup
    );

    return { group, jawLeftPivot, jawRightPivot, panMesh };
  }

  public isTrapPlacementAllowed(
    x: number,
    y: number,
    z: number,
    colliders: BoxCollider[]
  ): { allowed: boolean; floorY: number } {
    // 1. Must sit on a flat floor zone (never on staircases)
    let matchedZoneId: string | null = null;
    let floorY = y;
    let bestDiff = 999;

    for (const fz of FLOOR_ZONES) {
      if (fz.slopeAxis) {
        // Reject if inside a staircase footprint at matching height
        if (x >= fz.minX - 0.35 && x <= fz.maxX + 0.35 && z >= fz.minZ - 0.35 && z <= fz.maxZ + 0.35) {
          const minY = Math.min(fz.yStart, fz.yEnd) - 0.5;
          const maxY = Math.max(fz.yStart, fz.yEnd) + 0.5;
          if (y >= minY && y <= maxY) {
            return { allowed: false, floorY: y };
          }
        }
        continue;
      }

      if (x >= fz.minX + 0.35 && x <= fz.maxX - 0.35 && z >= fz.minZ + 0.35 && z <= fz.maxZ - 0.35) {
        const diff = Math.abs(fz.yStart - y);
        if (diff < 0.55 && diff < bestDiff) {
          bestDiff = diff;
          matchedZoneId = fz.id;
          floorY = fz.yStart;
        }
      }
    }

    if (!matchedZoneId) {
      return { allowed: false, floorY: y };
    }

    // 2. Never place in main backyard area EXCEPT near the Shed or Playhouse
    if (BACKYARD_ZONE_IDS.has(matchedZoneId)) {
      let nearAllowedBackyardStructure = false;
      for (const anchor of BACKYARD_TRAP_ALLOWED_ANCHORS) {
        if (Math.hypot(x - anchor.x, z - anchor.z) <= anchor.radius) {
          nearAllowedBackyardStructure = true;
          break;
        }
      }
      if (!nearAllowedBackyardStructure) {
        return { allowed: false, floorY };
      }
    }

    // 3. Never place on unstable / creaking floorboards
    for (const cz of CREAKING_FLOOR_ZONES) {
      if (Math.abs(cz.y - floorY) > 0.6) continue;
      if (
        x >= cz.minX - 0.75 &&
        x <= cz.maxX + 0.75 &&
        z >= cz.minZ - 0.75 &&
        z <= cz.maxZ + 0.75
      ) {
        return { allowed: false, floorY };
      }
    }

    // 4. Never place directly inside door thresholds
    for (const door of DOOR_DEFS) {
      if (Math.abs(door.y - floorY) > 0.7) continue;
      if (Math.hypot(x - door.x, z - door.z) < 1.35) {
        return { allowed: false, floorY };
      }
    }

    // 5. Never place on player's wake-up spawn bed
    if (Math.abs(floorY) < 0.5 && Math.hypot(x - -7.6, z - 9.2) < 2.5) {
      return { allowed: false, floorY };
    }

    // 6. Never overlap furniture, walls, or cabinets
    const pad = 0.42;
    const checkMinY = floorY + 0.12;
    const checkMaxY = floorY + 1.25;
    for (const c of colliders) {
      if (!c.active) continue;
      if (checkMaxY <= c.minY || checkMinY >= c.maxY) continue;
      if (
        x + pad > c.minX &&
        x - pad < c.maxX &&
        z + pad > c.minZ &&
        z - pad < c.maxZ
      ) {
        return { allowed: false, floorY };
      }
    }

    // 7. Keep reasonable spacing from other existing traps
    for (const t of this.traps) {
      if (Math.abs(t.position.y - floorY) > 0.6) continue;
      if (Math.hypot(t.position.x - x, t.position.z - z) < 2.3) {
        return { allowed: false, floorY };
      }
    }

    return { allowed: true, floorY };
  }

  public tryPlaceTrap(
    pos: THREE.Vector3,
    colliders: BoxCollider[]
  ): BearTrapInstance | null {
    const check = this.isTrapPlacementAllowed(pos.x, pos.y, pos.z, colliders);
    if (!check.allowed) return null;

    // Recycle oldest trap if cap reached (prioritize triggered/disarmed ones first)
    if (this.traps.length >= MAX_ACTIVE_TRAPS) {
      let removeIdx = this.traps.findIndex((t) => t.triggered || t.disarmed);
      if (removeIdx === -1) removeIdx = 0;
      const old = this.traps.splice(removeIdx, 1)[0];
      this.scene.remove(old.group);
    }

    const { group, jawLeftPivot, jawRightPivot, panMesh } = this.createTrapMesh();
    const trapPos = new THREE.Vector3(pos.x, check.floorY, pos.z);
    group.position.copy(trapPos);
    group.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(group);

    const trap: BearTrapInstance = {
      id: `trap_${++this.idCounter}`,
      position: trapPos,
      triggered: false,
      disarmed: false,
      armedDelay: 0.75,
      jawCloseProgress: 0,
      group,
      jawLeftPivot,
      jawRightPivot,
      panMesh,
    };

    this.traps.push(trap);
    return trap;
  }

  public checkPlayerStep(
    playerPos: THREE.Vector3,
    isHiding: boolean
  ): BearTrapInstance | null {
    if (isHiding) return null;
    for (const trap of this.traps) {
      if (trap.triggered || trap.disarmed || trap.armedDelay > 0) continue;
      if (Math.abs(playerPos.y - trap.position.y) > 0.55) continue;
      const dist = Math.hypot(
        playerPos.x - trap.position.x,
        playerPos.z - trap.position.z
      );
      if (dist <= 0.48) {
        trap.triggered = true;
        trap.panMesh.position.y = 0.02;
        return trap;
      }
    }
    return null;
  }

  public checkObjectTrigger(
    pos: THREE.Vector3,
    prevPos: THREE.Vector3
  ): BearTrapInstance | null {
    const steps = 4;
    for (const trap of this.traps) {
      if (trap.triggered || trap.disarmed || trap.armedDelay > 0) continue;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const sx = THREE.MathUtils.lerp(prevPos.x, pos.x, t);
        const sy = THREE.MathUtils.lerp(prevPos.y, pos.y, t);
        const sz = THREE.MathUtils.lerp(prevPos.z, pos.z, t);
        if (sy < trap.position.y - 0.15 || sy > trap.position.y + 0.45) continue;
        if (Math.hypot(sx - trap.position.x, sz - trap.position.z) <= 0.56) {
          trap.triggered = true;
          trap.panMesh.position.y = 0.02;
          return trap;
        }
      }
    }
    return null;
  }

  public checkRaycastTrigger(camera: THREE.PerspectiveCamera, maxDistance: number): BearTrapInstance | null {
    const raycaster = new THREE.Raycaster();
    const _center = new THREE.Vector2(0, 0);
    raycaster.setFromCamera(_center, camera);
    raycaster.far = maxDistance;

    for (const trap of this.traps) {
      if (trap.triggered || trap.disarmed || trap.armedDelay > 0) continue;
      const hits = raycaster.intersectObject(trap.group, true);
      if (hits.length > 0 && hits[0].distance <= maxDistance) {
        trap.triggered = true;
        trap.panMesh.position.y = 0.02;
        return trap;
      }
    }
    return null;
  }

  public getTrapById(id: string | null): BearTrapInstance | null {
    if (!id) return null;
    return this.traps.find((t) => t.id === id) ?? null;
  }

  public releaseTrap(id: string): void {
    const idx = this.traps.findIndex((t) => t.id === id);
    if (idx >= 0) {
      const trap = this.traps.splice(idx, 1)[0];
      trap.disarmed = true;
      this.scene.remove(trap.group);
    }
  }

  public update(dt: number): void {
    for (const trap of this.traps) {
      if (trap.armedDelay > 0) {
        trap.armedDelay = Math.max(0, trap.armedDelay - dt);
      }
      if (trap.triggered && trap.jawCloseProgress < 1) {
        trap.jawCloseProgress = Math.min(1, trap.jawCloseProgress + dt * 16);
        const angle = THREE.MathUtils.lerp(1.32, 0.18, trap.jawCloseProgress);
        trap.jawLeftPivot.rotation.x = -angle;
        trap.jawRightPivot.rotation.x = angle;
      }
    }
  }

  public reset(): void {
    for (const trap of this.traps) {
      this.scene.remove(trap.group);
    }
    this.traps = [];
  }
}
