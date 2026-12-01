import * as THREE from 'three';
import { BoxCollider, FLOOR_ZONES } from './MansionData';
import { FloorMaterial } from './types';

export interface OrientedDoorCollider {
  id: string;
  hingeX: number;
  hingeZ: number;
  minY: number;
  maxY: number;
  localMinX: number;
  localMaxX: number;
  localMinZ: number;
  localMaxZ: number;
  angle: number;
  active: boolean;
}

const CELL_SIZE = 2.0;
const MAX_SUBSTEP_DIST = 0.032;

function cellKey(cx: number, cz: number): number {
  // Pack signed cell coords into a safe 32-bit int key (range -500..500)
  return ((cx + 512) << 12) | (cz + 512);
}

export class SpatialCollisionWorld {
  private grid = new Map<number, BoxCollider[]>();
  private dynamicBoxes: BoxCollider[] = [];
  private doorColliders: OrientedDoorCollider[] = [];

  // Pre-allocated scratch structures to avoid per-frame GC allocations
  private queryResult: BoxCollider[] = [];
  private seenIds = new Set<BoxCollider>();

  constructor(
    allBoxes: BoxCollider[],
    dynamicIds: Set<string>,
    doors: OrientedDoorCollider[]
  ) {
    this.doorColliders = doors;

    for (const box of allBoxes) {
      if (dynamicIds.has(box.id)) {
        this.dynamicBoxes.push(box);
        continue;
      }
      const cMinX = Math.floor(box.minX / CELL_SIZE);
      const cMaxX = Math.floor(box.maxX / CELL_SIZE);
      const cMinZ = Math.floor(box.minZ / CELL_SIZE);
      const cMaxZ = Math.floor(box.maxZ / CELL_SIZE);

      for (let cx = cMinX; cx <= cMaxX; cx++) {
        for (let cz = cMinZ; cz <= cMaxZ; cz++) {
          const key = cellKey(cx, cz);
          let list = this.grid.get(key);
          if (!list) {
            list = [];
            this.grid.set(key, list);
          }
          list.push(box);
        }
      }
    }
  }

  private queryNearbyBoxes(x: number, z: number, radius: number): BoxCollider[] {
    this.queryResult.length = 0;
    this.seenIds.clear();

    const cMinX = Math.floor((x - radius) / CELL_SIZE);
    const cMaxX = Math.floor((x + radius) / CELL_SIZE);
    const cMinZ = Math.floor((z - radius) / CELL_SIZE);
    const cMaxZ = Math.floor((z + radius) / CELL_SIZE);

    for (let cx = cMinX; cx <= cMaxX; cx++) {
      for (let cz = cMinZ; cz <= cMaxZ; cz++) {
        const list = this.grid.get(cellKey(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (!this.seenIds.has(b)) {
            this.seenIds.add(b);
            this.queryResult.push(b);
          }
        }
      }
    }

    for (let i = 0; i < this.dynamicBoxes.length; i++) {
      this.queryResult.push(this.dynamicBoxes[i]);
    }

    return this.queryResult;
  }

  private resolveBoxXZ(
    pos: THREE.Vector3,
    prevX: number,
    prevZ: number,
    r: number,
    minPlayerY: number,
    maxPlayerY: number,
    c: BoxCollider
  ): void {
    if (!c.active) return;
    const footY = c.id === 'floor_slab' ? minPlayerY + 0.24 : minPlayerY;
    if (maxPlayerY <= c.minY || footY >= c.maxY) return;

    const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
    const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= r * r) return;

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      // Also guard against tunneling past the box center from prevX/prevZ
      const prevClosestX = THREE.MathUtils.clamp(prevX, c.minX, c.maxX);
      const prevClosestZ = THREE.MathUtils.clamp(prevZ, c.minZ, c.maxZ);
      const pdx = prevX - prevClosestX;
      const pdz = prevZ - prevClosestZ;
      if (pdx * dx + pdz * dz < -0.0001 && (Math.abs(pdx) > 0.001 || Math.abs(pdz) > 0.001)) {
        // Crossed centerline in one substep — push back toward previous side
        const pLen = Math.hypot(pdx, pdz) || 1;
        pos.x = prevClosestX + (pdx / pLen) * r;
        pos.z = prevClosestZ + (pdz / pLen) * r;
        return;
      }

      const overlap = r - dist;
      pos.x += (dx / dist) * overlap;
      pos.z += (dz / dist) * overlap;
    } else {
      // Center is inside the box: push back toward the side prevX/prevZ came from
      const dLeft = Math.abs(prevX - c.minX);
      const dRight = Math.abs(c.maxX - prevX);
      const dTop = Math.abs(prevZ - c.minZ);
      const dBot = Math.abs(c.maxZ - prevZ);
      const m = Math.min(dLeft, dRight, dTop, dBot);
      if (m === dLeft) pos.x = c.minX - r;
      else if (m === dRight) pos.x = c.maxX + r;
      else if (m === dTop) pos.z = c.minZ - r;
      else pos.z = c.maxZ + r;
    }
  }

  private resolveDoorXZ(
    pos: THREE.Vector3,
    prevX: number,
    prevZ: number,
    r: number,
    minPlayerY: number,
    maxPlayerY: number,
    d: OrientedDoorCollider
  ): void {
    if (!d.active) return;
    if (maxPlayerY <= d.minY || minPlayerY >= d.maxY) return;

    const cosA = Math.cos(d.angle);
    const sinA = Math.sin(d.angle);

    // Transform pos & prev into door hinge local space (inverse rotation.y)
    const rx = pos.x - d.hingeX;
    const rz = pos.z - d.hingeZ;
    let lx = rx * cosA - rz * sinA;
    let lz = rx * sinA + rz * cosA;

    const prx = prevX - d.hingeX;
    const prz = prevZ - d.hingeZ;
    const plx = prx * cosA - prz * sinA;
    const plz = prx * sinA + prz * cosA;

    const closestLX = THREE.MathUtils.clamp(lx, d.localMinX, d.localMaxX);
    const closestLZ = THREE.MathUtils.clamp(lz, d.localMinZ, d.localMaxZ);
    const dx = lx - closestLX;
    const dz = lz - closestLZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= r * r) return;

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      const pClosestLX = THREE.MathUtils.clamp(plx, d.localMinX, d.localMaxX);
      const pClosestLZ = THREE.MathUtils.clamp(plz, d.localMinZ, d.localMaxZ);
      const pdx = plx - pClosestLX;
      const pdz = plz - pClosestLZ;
      if (pdx * dx + pdz * dz < -0.0001 && (Math.abs(pdx) > 0.001 || Math.abs(pdz) > 0.001)) {
        const pLen = Math.hypot(pdx, pdz) || 1;
        lx = pClosestLX + (pdx / pLen) * r;
        lz = pClosestLZ + (pdz / pLen) * r;
      } else {
        const overlap = r - dist;
        lx += (dx / dist) * overlap;
        lz += (dz / dist) * overlap;
      }
    } else {
      const dLeft = Math.abs(plx - d.localMinX);
      const dRight = Math.abs(d.localMaxX - plx);
      const dTop = Math.abs(plz - d.localMinZ);
      const dBot = Math.abs(d.localMaxZ - plz);
      const m = Math.min(dLeft, dRight, dTop, dBot);
      if (m === dLeft) lx = d.localMinX - r;
      else if (m === dRight) lx = d.localMaxX + r;
      else if (m === dTop) lz = d.localMinZ - r;
      else lz = d.localMaxZ + r;
    }

    // Transform corrected local coords back to world space
    pos.x = d.hingeX + lx * cosA + lz * sinA;
    pos.z = d.hingeZ - lx * sinA + lz * cosA;
  }

  /**
   * Swept sub-stepped horizontal capsule collision against all solid boxes & rotating doors.
   * Ensures zero tunneling through thin walls, doors, or diagonal corners.
   */
  public moveCapsuleHorizontal(
    pos: THREE.Vector3,
    moveX: number,
    moveZ: number,
    radius: number,
    playerHeight: number
  ): void {
    const totalDist = Math.hypot(moveX, moveZ);
    const steps = Math.max(1, Math.ceil(totalDist / MAX_SUBSTEP_DIST));
    const stepX = moveX / steps;
    const stepZ = moveZ / steps;

    const minPlayerY = pos.y + 0.22;
    const maxPlayerY = pos.y + playerHeight;

    for (let s = 0; s < steps; s++) {
      const prevX = pos.x;
      const prevZ = pos.z;
      pos.x += stepX;
      pos.z += stepZ;

      const boxes = this.queryNearbyBoxes(pos.x, pos.z, radius + 0.65);

      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < boxes.length; i++) {
          this.resolveBoxXZ(pos, prevX, prevZ, radius, minPlayerY, maxPlayerY, boxes[i]);
        }
        for (let i = 0; i < this.doorColliders.length; i++) {
          this.resolveDoorXZ(pos, prevX, prevZ, radius, minPlayerY, maxPlayerY, this.doorColliders[i]);
        }
      }
    }
  }

  private overlapsDoorOBB(
    x: number,
    z: number,
    radius: number,
    minPlayerY: number,
    maxPlayerY: number,
    d: OrientedDoorCollider
  ): boolean {
    if (!d.active) return false;
    if (maxPlayerY <= d.minY || minPlayerY >= d.maxY) return false;

    const cosA = Math.cos(d.angle);
    const sinA = Math.sin(d.angle);
    const rx = x - d.hingeX;
    const rz = z - d.hingeZ;
    const lx = rx * cosA - rz * sinA;
    const lz = rx * sinA + rz * cosA;

    const closestLX = THREE.MathUtils.clamp(lx, d.localMinX, d.localMaxX);
    const closestLZ = THREE.MathUtils.clamp(lz, d.localMinZ, d.localMaxZ);
    const dx = lx - closestLX;
    const dz = lz - closestLZ;
    return dx * dx + dz * dz < radius * radius;
  }

  /**
   * Returns true if a capsule at (x, y, z) overlaps any swung-open door leaf.
   */
  public isBlockedByOpenDoorOBB(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number
  ): boolean {
    const minY = y + 0.24;
    const maxY = y + height;
    for (let i = 0; i < this.doorColliders.length; i++) {
      const d = this.doorColliders[i];
      if (!d.active || Math.abs(d.angle) < Math.PI * 0.42) continue;
      if (this.overlapsDoorOBB(x, z, radius, minY, maxY, d)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns true if a vertical capsule at (x, y, z) is free of solid obstacles.
   */
  public isCapsuleClearXZ(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    checkDoors = true,
    ignoreIds?: Set<string>
  ): boolean {
    const minY = y + 0.24;
    const maxY = y + height;
    const boxes = this.queryNearbyBoxes(x, z, radius + 0.3);

    for (let i = 0; i < boxes.length; i++) {
      const c = boxes[i];
      if (!c.active) continue;
      if (ignoreIds && ignoreIds.has(c.id)) continue;
      const footY = c.id === 'floor_slab' ? y + 0.24 : minY;
      if (maxY <= c.minY || footY >= c.maxY) continue;

      const closestX = THREE.MathUtils.clamp(x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(z, c.minZ, c.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      if (dx * dx + dz * dz < radius * radius) {
        return false;
      }
    }

    if (checkDoors) {
      for (let i = 0; i < this.doorColliders.length; i++) {
        if (this.overlapsDoorOBB(x, z, radius, minY, maxY, this.doorColliders[i])) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Sweeps a full-body capsule along segment (x1, z1) -> (x2, z2) at floor height y.
   * Ensures tables, sofas, chairs, walls, closed doors, and stairwell drops block straight-line chasing.
   */
  public canWalkStraightXZ(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    y: number,
    radius: number,
    height: number
  ): boolean {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    if (dist < 0.05) return true;
    const steps = Math.max(2, Math.ceil(dist / 0.22));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t;
      const pz = z1 + (z2 - z1) * t;
      if (!this.isCapsuleClearXZ(px, y, pz, radius, height, true)) {
        return false;
      }
      const surf = this.sampleWalkableSurface(px, pz, radius * 0.6, y);
      if (!surf.found || Math.abs(surf.y - y) > 0.45) {
        return false;
      }
    }
    return true;
  }

  /**
   * Checks if any ceiling or upper collider restricts upward movement or standing up from crouch.
   * Returns the lowest ceiling Y above the player's feet within the requested vertical span, or null.
   */
  public findCeilingClampY(
    x: number,
    z: number,
    radius: number,
    feetY: number,
    checkHeight: number
  ): number | null {
    const r = radius * 0.72;
    const boxes = this.queryNearbyBoxes(x, z, r + 0.2);
    const minCheckY = feetY + 0.55;
    const maxCheckY = feetY + checkHeight;
    let lowestCeil: number | null = null;

    for (let i = 0; i < boxes.length; i++) {
      const c = boxes[i];
      if (!c.active) continue;
      if (c.minY >= maxCheckY || c.maxY <= minCheckY) continue;
      // Only treat as ceiling/overhead obstacle if box underside is above player's waist
      if (c.minY < feetY + 0.65) continue;

      const closestX = THREE.MathUtils.clamp(x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(z, c.minZ, c.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      if (dx * dx + dz * dz < r * r) {
        if (lowestCeil === null || c.minY < lowestCeil) {
          lowestCeil = c.minY;
        }
      }
    }

    return lowestCeil;
  }

  /**
   * Samples the highest valid walkable surface (floors, staircases, or flat solid prop tops)
   * at (x, z) reachable from refY.
   */
  public sampleWalkableSurface(
    x: number,
    z: number,
    radius: number,
    refY: number
  ): {
    y: number;
    material: FloorMaterial;
    areaName: string;
    found: boolean;
  } {
    let bestY = -999;
    let bestMat: FloorMaterial = 'wood';
    let bestArea = 'Mansion';
    let bestScore = Infinity;
    let found = false;
    let foundStair = false;

    // 1. Evaluate staircase slopes first so overlapping flat room FLOOR_ZONES cannot
    //    hold the player suspended across stairwell openings.
    for (let i = 0; i < FLOOR_ZONES.length; i++) {
      const fz = FLOOR_ZONES[i];
      if (!fz.slopeAxis) continue;
      if (x >= fz.minX && x <= fz.maxX && z >= fz.minZ && z <= fz.maxZ) {
        const t =
          fz.slopeAxis === 'z'
            ? THREE.MathUtils.clamp((z - fz.minZ) / (fz.maxZ - fz.minZ), 0, 1)
            : THREE.MathUtils.clamp((x - fz.minX) / (fz.maxX - fz.minX), 0, 1);
        const fy = THREE.MathUtils.lerp(fz.yStart, fz.yEnd, t);

        if (fy <= refY + 0.52 && Math.abs(fy - refY) <= 1.2) {
          const diff = Math.abs(fy - refY);
          if (diff < bestScore) {
            bestScore = diff;
            bestY = fy;
            bestMat = fz.material;
            bestArea = fz.areaName;
            found = true;
            foundStair = true;
          }
        }
      }
    }

    // 2. Evaluate flat floor zones when not actively standing on a staircase slope
    if (!foundStair) {
      for (let i = 0; i < FLOOR_ZONES.length; i++) {
        const fz = FLOOR_ZONES[i];
        if (fz.slopeAxis) continue;
        if (x >= fz.minX && x <= fz.maxX && z >= fz.minZ && z <= fz.maxZ) {
          const fy = fz.yStart;
          // Strict step-up allowance (0.52m) prevents snapping through ceilings onto upper floors
          if (fy <= refY + 0.52) {
            const diff = Math.abs(fy - refY);
            if (diff < bestScore) {
              bestScore = diff;
              bestY = fy;
              bestMat = fz.material;
              bestArea = fz.areaName;
              found = true;
            }
          }
        }
      }

      // 3. Allow landing smoothly on solid furniture/crate tops if player jumps onto them
      const supportR = radius * 0.65;
      const boxes = this.queryNearbyBoxes(x, z, supportR + 0.1);
      for (let i = 0; i < boxes.length; i++) {
        const c = boxes[i];
        if (!c.active) continue;
        if (
          c.id === 'floor_slab' ||
          c.id.includes('wall') ||
          c.id.includes('rail') ||
          c.id.includes('stair')
        ) {
          continue;
        }
        if (c.maxY > refY + 0.36 || c.maxY < refY - 4.0) continue;
        if (c.maxY - c.minY > 2.2 && c.minY <= refY) continue;

        const closestX = THREE.MathUtils.clamp(x, c.minX, c.maxX);
        const closestZ = THREE.MathUtils.clamp(z, c.minZ, c.maxZ);
        const dx = x - closestX;
        const dz = z - closestZ;
        if (dx * dx + dz * dz < supportR * supportR) {
          if (c.maxY > bestY && c.maxY <= refY + 0.36) {
            bestY = c.maxY;
            found = true;
          }
        }
      }
    }

    return { y: bestY, material: bestMat, areaName: bestArea, found };
  }
}
