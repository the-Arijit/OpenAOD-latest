import * as THREE from 'three';
import { SpatialCollisionWorld } from './CollisionSystem';
import { DoorObject } from './MansionBuilder';
import { BoxCollider, DOOR_DEFS, FLOOR_ZONES, WAYPOINT_GRAPH } from './MansionData';

export const NAV_GRID_STEP = 0.5;
export const NAV_MIN_X = -22.5;
export const NAV_MAX_X = 28.5;
export const NAV_MIN_Z = -18.5;
export const NAV_MAX_Z = 22.5;
export const NAV_RADIUS = 0.36;
export const NAV_HEIGHT = 1.82;

const FLOOR_HEIGHTS = [-3.6, 0.0, 3.6, 7.2] as const;

export interface NavPoint {
  x: number;
  y: number;
  z: number;
  doorId?: string;
  isStair?: boolean;
}

interface NavEdge {
  to: number;
  cost: number;
}

interface NavNode {
  index: number;
  x: number;
  y: number;
  z: number;
  layer: number; // 0..3 for flat floors, 4 for stair ramp nodes
  gx: number;
  gz: number;
  doorId?: string;
  blockerId?: string;
  isStair: boolean;
  edges: NavEdge[];
}

class MinHeap {
  private heap: number[] = [];
  private scores: Float64Array;

  constructor(scores: Float64Array) {
    this.scores = scores;
  }

  public clear(): void {
    this.heap.length = 0;
  }

  public get size(): number {
    return this.heap.length;
  }

  public push(nodeIdx: number): void {
    this.heap.push(nodeIdx);
    this.bubbleUp(this.heap.length - 1);
  }

  public pop(): number {
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    const item = this.heap[idx];
    const itemScore = this.scores[item];
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      const parent = this.heap[parentIdx];
      if (itemScore >= this.scores[parent]) break;
      this.heap[idx] = parent;
      idx = parentIdx;
    }
    this.heap[idx] = item;
  }

  private sinkDown(idx: number): void {
    const len = this.heap.length;
    const item = this.heap[idx];
    const itemScore = this.scores[item];
    while (true) {
      const left = (idx << 1) + 1;
      const right = left + 1;
      let smallest = idx;
      let smallestScore = itemScore;

      if (left < len && this.scores[this.heap[left]] < smallestScore) {
        smallest = left;
        smallestScore = this.scores[this.heap[left]];
      }
      if (right < len && this.scores[this.heap[right]] < smallestScore) {
        smallest = right;
      }
      if (smallest === idx) break;
      this.heap[idx] = this.heap[smallest];
      this.heap[smallest] = item;
      idx = smallest;
    }
  }
}

function insideStairOpening(x: number, z: number, layerY: number): boolean {
  // Exclude flat grid cells inside stairwell shafts so flat floors never bridge over stair openings
  // 1. Grand staircase (GF 0.0 -> FF 3.6)
  if (Math.abs(layerY - 0.0) < 0.2) {
    if (x >= -3.95 && x <= -1.52 && z >= -2.6 && z <= 3.1) return true;
    if (x >= 4.2 && x <= 6.6 && z >= -8.6 && z <= -3.5) return true; // Cellar stair shaft
    if (x >= -10.9 && x <= -8.1 && z >= -8.6 && z <= -4.3) return true; // Secret stair shaft
  }
  if (Math.abs(layerY - 3.6) < 0.2) {
    if (x >= -4.05 && x <= -1.52 && z >= -2.3 && z <= 3.55) return true; // Grand stair opening at FF
    if (x >= 1.32 && x <= 3.68 && z >= -8.5 && z <= -4.2) return true; // Attic stair shaft
  }
  if (Math.abs(layerY - 7.2) < 0.2) {
    if (x >= 1.32 && x <= 3.68 && z >= -8.35 && z <= -3.8) return true; // Attic opening
  }
  if (Math.abs(layerY - -3.6) < 0.2) {
    if (x >= 4.2 && x <= 6.6 && z >= -8.25 && z <= -3.4) return true;
    if (x >= -10.9 && x <= -8.1 && z >= -8.25 && z <= -3.9) return true;
  }
  return false;
}

function hasFlatFloorAt(x: number, z: number, layerY: number): boolean {
  if (insideStairOpening(x, z, layerY)) return false;
  for (let i = 0; i < FLOOR_ZONES.length; i++) {
    const fz = FLOOR_ZONES[i];
    if (fz.slopeAxis) continue;
    if (Math.abs(fz.yStart - layerY) > 0.1) continue;
    if (x >= fz.minX - 0.01 && x <= fz.maxX + 0.01 && z >= fz.minZ - 0.01 && z <= fz.maxZ + 0.01) {
      return true;
    }
  }
  return false;
}

function findDoorIdNear(x: number, y: number, z: number): string | undefined {
  for (let i = 0; i < DOOR_DEFS.length; i++) {
    const d = DOOR_DEFS[i];
    if (Math.abs(d.y - y) > 0.8) continue;
    if (d.axis === 'x') {
      if (Math.abs(z - d.z) <= 0.45 && Math.abs(x - d.x) <= d.width * 0.52) return d.id;
    } else {
      if (Math.abs(x - d.x) <= 0.45 && Math.abs(z - d.z) <= d.width * 0.52) return d.id;
    }
  }
  return undefined;
}

function findDynamicBlockerNear(x: number, y: number, z: number): string | undefined {
  // Secret bookcase at (-9.5, 0, -4.0), width 2.7
  if (Math.abs(y - 0) < 0.8 && x >= -10.9 && x <= -8.1 && z >= -4.5 && z <= -3.5) {
    return 'col_secret_bookcase';
  }
  // Attic planks at (2.5, 3.6, -4.15), width 2.2
  if (Math.abs(y - 3.6) < 0.8 && x >= 1.35 && x <= 3.65 && z >= -4.6 && z <= -3.7) {
    return 'col_attic_planks';
  }
  // Main exit doors at (0, 0, 12.0)
  if (Math.abs(y - 0) < 0.8 && x >= -1.55 && x <= 1.55 && z >= 11.6 && z <= 12.4) {
    return 'col_main_exit';
  }
  return undefined;
}

export class MansionNavMesh {
  private nodes: NavNode[] = [];
  private gridLookup: Int32Array[] = [];
  private cols: number;
  private rows: number;
  private collisionWorld: SpatialCollisionWorld;
  private dynamicBlockers = new Map<string, BoxCollider>();

  // Temporary penalty per node index (expires automatically over time)
  private penalties: Float32Array;
  private penaltyTimers: Float32Array;

  // Pre-allocated A* scratch buffers
  private gScore: Float64Array;
  private fScore: Float64Array;
  private cameFrom: Int32Array;
  private closedStamp: Uint32Array;
  private openStamp: Uint32Array;
  private searchStamp = 1;
  private heap: MinHeap;

  constructor(
    collisionWorld: SpatialCollisionWorld,
    allColliders: BoxCollider[]
  ) {
    this.collisionWorld = collisionWorld;
    this.cols = Math.round((NAV_MAX_X - NAV_MIN_X) / NAV_GRID_STEP) + 1;
    this.rows = Math.round((NAV_MAX_Z - NAV_MIN_Z) / NAV_GRID_STEP) + 1;

    for (const c of allColliders) {
      if (
        c.id === 'col_secret_bookcase' ||
        c.id === 'col_attic_planks' ||
        c.id === 'col_main_exit'
      ) {
        this.dynamicBlockers.set(c.id, c);
      }
    }

    // Ignore all door colliders and dynamic puzzle blockers during static NavMesh baking
    const ignoreDuringBake = new Set<string>([
      'col_secret_bookcase',
      'col_attic_planks',
      'col_main_exit',
    ]);
    for (const d of DOOR_DEFS) {
      ignoreDuringBake.add(`col_${d.id}`);
    }

    for (let l = 0; l < FLOOR_HEIGHTS.length; l++) {
      this.gridLookup.push(new Int32Array(this.cols * this.rows).fill(-1));
    }

    // 1. Bake walkable flat cells across all 4 floor layers
    for (let layer = 0; layer < FLOOR_HEIGHTS.length; layer++) {
      const fy = FLOOR_HEIGHTS[layer];
      const lookup = this.gridLookup[layer];

      for (let gx = 0; gx < this.cols; gx++) {
        const x = NAV_MIN_X + gx * NAV_GRID_STEP;
        for (let gz = 0; gz < this.rows; gz++) {
          const z = NAV_MIN_Z + gz * NAV_GRID_STEP;
          if (!hasFlatFloorAt(x, z, fy)) continue;
          if (!collisionWorld.isCapsuleClearXZ(x, fy, z, NAV_RADIUS, NAV_HEIGHT, false, ignoreDuringBake)) {
            continue;
          }

          const idx = this.nodes.length;
          lookup[gx * this.rows + gz] = idx;
          this.nodes.push({
            index: idx,
            x,
            y: fy,
            z,
            layer,
            gx,
            gz,
            doorId: findDoorIdNear(x, fy, z),
            blockerId: findDynamicBlockerNear(x, fy, z),
            isStair: false,
            edges: [],
          });
        }
      }
    }

    // 2. Connect 8-connected neighbors on each flat floor (strict corner-cutting guard)
    const dirs = [
      [1, 0, NAV_GRID_STEP],
      [-1, 0, NAV_GRID_STEP],
      [0, 1, NAV_GRID_STEP],
      [0, -1, NAV_GRID_STEP],
      [1, 1, NAV_GRID_STEP * Math.SQRT2],
      [1, -1, NAV_GRID_STEP * Math.SQRT2],
      [-1, 1, NAV_GRID_STEP * Math.SQRT2],
      [-1, -1, NAV_GRID_STEP * Math.SQRT2],
    ] as const;

    for (let layer = 0; layer < FLOOR_HEIGHTS.length; layer++) {
      const lookup = this.gridLookup[layer];
      for (let gx = 0; gx < this.cols; gx++) {
        for (let gz = 0; gz < this.rows; gz++) {
          const aIdx = lookup[gx * this.rows + gz];
          if (aIdx === -1) continue;
          const a = this.nodes[aIdx];

          for (const [dx, dz, cost] of dirs) {
            const nx = gx + dx;
            const nz = gz + dz;
            if (nx < 0 || nx >= this.cols || nz < 0 || nz >= this.rows) continue;
            const bIdx = lookup[nx * this.rows + nz];
            if (bIdx === -1) continue;

            // Corner-cutting prevention on diagonal moves: require BOTH cardinal neighbors walkable
            if (dx !== 0 && dz !== 0) {
              const adj1 = lookup[(gx + dx) * this.rows + gz];
              const adj2 = lookup[gx * this.rows + (gz + dz)];
              if (adj1 === -1 || adj2 === -1) continue;
            }

            // Guard against wall-crossing if two walkable nodes lie on opposite sides of a thin wall
            // (e.g. a wall centered on a half-step line)
            const b = this.nodes[bIdx];
            const midX = (a.x + b.x) * 0.5;
            const midZ = (a.z + b.z) * 0.5;
            if (
              !collisionWorld.isCapsuleClearXZ(
                midX,
                a.y,
                midZ,
                0.18,
                NAV_HEIGHT,
                false,
                ignoreDuringBake
              )
            ) {
              continue;
            }

            a.edges.push({ to: bIdx, cost });
          }
        }
      }
    }

    // 3. Build multi-step sloped staircase chains and stitch cleanly into adjacent flat floor nodes
    this.buildStairChain(-2.75, 3.5, 0.0, -2.75, -2.5, 3.6, 12, 1, 2); // Grand Stair: GF -> FF
    this.buildStairChain(5.4, -3.5, 0.0, 5.4, -8.5, -3.6, 10, 1, 0); // Cellar Stair: GF -> Basement
    this.buildStairChain(-9.5, -4.0, 0.0, -9.5, -8.5, -3.6, 10, 1, 0, 'col_secret_bookcase'); // Secret Stair: GF -> Basement
    this.buildStairChain(2.5, -4.0, 3.6, 2.5, -8.5, 7.2, 10, 2, 3, 'col_attic_planks'); // Attic Stair: FF -> Attic

    // Allocate A* arrays
    const n = this.nodes.length;
    this.penalties = new Float32Array(n);
    this.penaltyTimers = new Float32Array(n);
    this.gScore = new Float64Array(n);
    this.fScore = new Float64Array(n);
    this.cameFrom = new Int32Array(n);
    this.closedStamp = new Uint32Array(n);
    this.openStamp = new Uint32Array(n);
    this.heap = new MinHeap(this.fScore);
  }

  private buildStairChain(
    x0: number,
    z0: number,
    y0: number,
    x1: number,
    z1: number,
    y1: number,
    steps: number,
    startLayer: number,
    endLayer: number,
    gateBlockerId?: string
  ): void {
    const chainIndices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = THREE.MathUtils.lerp(x0, x1, t);
      const sy = THREE.MathUtils.lerp(y0, y1, t);
      const sz = THREE.MathUtils.lerp(z0, z1, t);
      const idx = this.nodes.length;
      this.nodes.push({
        index: idx,
        x: sx,
        y: sy,
        z: sz,
        layer: 4,
        gx: -1,
        gz: -1,
        blockerId: i <= 2 ? gateBlockerId : undefined,
        isStair: true,
        edges: [],
      });
      chainIndices.push(idx);
    }

    for (let i = 0; i < chainIndices.length - 1; i++) {
      const a = this.nodes[chainIndices[i]];
      const b = this.nodes[chainIndices[i + 1]];
      const c = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 1.05;
      a.edges.push({ to: b.index, cost: c });
      b.edges.push({ to: a.index, cost: c });
    }

    this.connectStairEndToFloor(chainIndices[0], startLayer);
    this.connectStairEndToFloor(chainIndices[chainIndices.length - 1], endLayer);
  }

  private connectStairEndToFloor(stairNodeIdx: number, layer: number): void {
    const sn = this.nodes[stairNodeIdx];
    const lookup = this.gridLookup[layer];
    const baseGx = Math.round((sn.x - NAV_MIN_X) / NAV_GRID_STEP);
    const baseGz = Math.round((sn.z - NAV_MIN_Z) / NAV_GRID_STEP);

    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const gx = baseGx + dx;
        const gz = baseGz + dz;
        if (gx < 0 || gx >= this.cols || gz < 0 || gz >= this.rows) continue;
        const fIdx = lookup[gx * this.rows + gz];
        if (fIdx === -1) continue;
        const fn = this.nodes[fIdx];
        const dist = Math.hypot(fn.x - sn.x, fn.z - sn.z);
        if (dist <= 1.05) {
          sn.edges.push({ to: fIdx, cost: dist + 0.1 });
          fn.edges.push({ to: stairNodeIdx, cost: dist + 0.1 });
        }
      }
    }
  }

  public get nodeCount(): number {
    return this.nodes.length;
  }

  public decayPenalties(dt: number): void {
    for (let i = 0; i < this.nodes.length; i++) {
      if (this.penaltyTimers[i] > 0) {
        this.penaltyTimers[i] -= dt;
        if (this.penaltyTimers[i] <= 0) {
          this.penalties[i] = 0;
          this.penaltyTimers[i] = 0;
        }
      }
    }
  }

  public penalizeArea(x: number, y: number, z: number, radius = 0.85, penalty = 8.0, duration = 4.5): void {
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (Math.abs(n.y - y) > 1.0) continue;
      if (Math.hypot(n.x - x, n.z - z) <= radius) {
        this.penalties[i] = Math.min(25, this.penalties[i] + penalty);
        this.penaltyTimers[i] = Math.max(this.penaltyTimers[i], duration);
      }
    }
  }

  private isNodePassable(node: NavNode, doors: Map<string, DoorObject>): boolean {
    if (node.doorId) {
      const door = doors.get(node.doorId);
      if (door && !door.unlocked) return false;
    }
    if (node.blockerId) {
      const box = this.dynamicBlockers.get(node.blockerId);
      if (box && box.active) return false;
    }
    if (this.collisionWorld.isBlockedByOpenDoorOBB(node.x, node.y, node.z, NAV_RADIUS * 0.9, NAV_HEIGHT)) {
      return false;
    }
    return true;
  }

  private extraDoorPenalty(node: NavNode, doors: Map<string, DoorObject>): number {
    if (!node.doorId) return 0;
    const door = doors.get(node.doorId);
    if (door && !door.isOpen) return 1.1; // Slight preference for already-open doors
    return 0;
  }

  public findClosestWalkableNode(
    pos: THREE.Vector3,
    doors: Map<string, DoorObject>
  ): number {
    let bestIdx = -1;
    let bestScore = Infinity;

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (!this.isNodePassable(n, doors)) continue;
      const dy = Math.abs(n.y - pos.y);
      if (dy > 1.9) continue;
      const score = Math.hypot(n.x - pos.x, n.z - pos.z) + dy * 2.4;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    return bestIdx;
  }

  public findPath(
    from: THREE.Vector3,
    to: THREE.Vector3,
    doors: Map<string, DoorObject>,
    smooth = true
  ): NavPoint[] {
    const startIdx = this.findClosestWalkableNode(from, doors);
    const goalIdx = this.findClosestWalkableNode(to, doors);
    if (startIdx === -1 || goalIdx === -1) return [];
    if (startIdx === goalIdx) {
      const g = this.nodes[goalIdx];
      return [{ x: g.x, y: g.y, z: g.z, doorId: g.doorId, isStair: g.isStair }];
    }

    this.searchStamp++;
    if (this.searchStamp >= 0xfffffffe) {
      this.closedStamp.fill(0);
      this.openStamp.fill(0);
      this.searchStamp = 1;
    }
    const stamp = this.searchStamp;
    this.heap.clear();

    const goal = this.nodes[goalIdx];
    const start = this.nodes[startIdx];

    this.gScore[startIdx] = 0;
    this.fScore[startIdx] = Math.hypot(goal.x - start.x, goal.z - start.z) + Math.abs(goal.y - start.y) * 1.8;
    this.cameFrom[startIdx] = -1;
    this.openStamp[startIdx] = stamp;
    this.heap.push(startIdx);

    let found = false;
    let bestFallbackIdx = startIdx;
    let bestFallbackH = Infinity;

    while (this.heap.size > 0) {
      const curIdx = this.heap.pop();
      if (curIdx === goalIdx) {
        found = true;
        break;
      }
      if (this.closedStamp[curIdx] === stamp) continue;
      this.closedStamp[curIdx] = stamp;

      const cur = this.nodes[curIdx];
      const curH = Math.hypot(goal.x - cur.x, goal.z - cur.z) + Math.abs(goal.y - cur.y) * 1.8;
      if (curH < bestFallbackH) {
        bestFallbackH = curH;
        bestFallbackIdx = curIdx;
      }

      const edges = cur.edges;
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (this.closedStamp[e.to] === stamp) continue;
        const nb = this.nodes[e.to];
        if (!this.isNodePassable(nb, doors)) continue;

        const stepCost = e.cost + this.extraDoorPenalty(nb, doors) + this.penalties[e.to];
        const tentativeG = this.gScore[curIdx] + stepCost;

        if (this.openStamp[e.to] !== stamp || tentativeG < this.gScore[e.to]) {
          this.cameFrom[e.to] = curIdx;
          this.gScore[e.to] = tentativeG;
          const h = Math.hypot(goal.x - nb.x, goal.z - nb.z) + Math.abs(goal.y - nb.y) * 1.8;
          this.fScore[e.to] = tentativeG + h;
          this.openStamp[e.to] = stamp;
          this.heap.push(e.to);
        }
      }
    }

    const endIdx = found ? goalIdx : bestFallbackIdx;
    if (!found && bestFallbackIdx === startIdx) {
      return [];
    }

    const rawNodes: NavNode[] = [];
    let trace = endIdx;
    while (trace !== -1) {
      rawNodes.push(this.nodes[trace]);
      trace = this.cameFrom[trace];
    }
    rawNodes.reverse();

    if (!smooth || rawNodes.length <= 2) {
      return rawNodes.map((n) => ({
        x: n.x,
        y: n.y,
        z: n.z,
        doorId: n.doorId,
        isStair: n.isStair,
      }));
    }

    // String-pull smoothing on same-floor open segments while preserving stair & door anchor nodes
    const smoothed: NavNode[] = [rawNodes[0]];
    let anchorIdx = 0;
    while (anchorIdx < rawNodes.length - 1) {
      const anchor = rawNodes[anchorIdx];
      let furthest = anchorIdx + 1;

      if (!anchor.isStair && !anchor.doorId) {
        for (let testIdx = rawNodes.length - 1; testIdx > anchorIdx + 1; testIdx--) {
          const cand = rawNodes[testIdx];
          if (cand.isStair || cand.doorId) continue;
          if (Math.abs(cand.y - anchor.y) > 0.15) continue;

          // Ensure no stair or door node was skipped along the raw segment
          let crossesSpecial = false;
          for (let k = anchorIdx + 1; k < testIdx; k++) {
            if (rawNodes[k].isStair || rawNodes[k].doorId || rawNodes[k].blockerId) {
              crossesSpecial = true;
              break;
            }
          }
          if (crossesSpecial) continue;

          if (
            this.collisionWorld.canWalkStraightXZ(
              anchor.x,
              anchor.z,
              cand.x,
              cand.z,
              anchor.y,
              NAV_RADIUS + 0.03,
              NAV_HEIGHT
            )
          ) {
            furthest = testIdx;
            break;
          }
        }
      }

      smoothed.push(rawNodes[furthest]);
      anchorIdx = furthest;
    }

    return smoothed.map((n) => ({
      x: n.x,
      y: n.y,
      z: n.z,
      doorId: n.doorId,
      isStair: n.isStair,
    }));
  }

  public isReachable(from: THREE.Vector3, to: THREE.Vector3, doors: Map<string, DoorObject>): boolean {
    const startIdx = this.findClosestWalkableNode(from, doors);
    const goalIdx = this.findClosestWalkableNode(to, doors);
    if (startIdx === -1 || goalIdx === -1) return false;
    const path = this.findPath(from, to, doors, false);
    if (path.length === 0) return false;
    const last = path[path.length - 1];
    const g = this.nodes[goalIdx];
    return Math.hypot(last.x - g.x, last.z - g.z) < 0.75 && Math.abs(last.y - g.y) < 1.0;
  }

  public pickReachableSearchSpot(from: THREE.Vector3, doors: Map<string, DoorObject>): THREE.Vector3 | null {
    const candidates = WAYPOINT_GRAPH.filter(
      (n) =>
        n.isSearchSpot &&
        Math.abs(n.y - from.y) < 1.5 &&
        Math.hypot(n.x - from.x, n.z - from.z) > 2.5 &&
        Math.hypot(n.x - from.x, n.z - from.z) < 18
    );
    // Shuffle candidates
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const c of candidates) {
      const pt = new THREE.Vector3(c.x, c.y, c.z);
      if (this.isReachable(from, pt, doors)) {
        return pt;
      }
    }
    return null;
  }
}
