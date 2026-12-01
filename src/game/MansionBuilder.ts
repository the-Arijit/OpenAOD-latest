import * as THREE from 'three';
import { OrientedDoorCollider } from './CollisionSystem';
import {
  BoxCollider,
  CONTAINER_DEFS,
  CREAKING_FLOOR_ZONES,
  DOOR_DEFS,
  HIDING_SPOTS,
} from './MansionData';
import { MansionMaterials } from './ProceduralTextures';
import { ItemId } from './types';

export interface InteractiveTarget {
  id: string;
  kind:
    | 'door'
    | 'container'
    | 'hiding'
    | 'pickup'
    | 'switch'
    | 'secret_bookcase'
    | 'attic_planks'
    | 'breaker_box'
    | 'vault_safe'
    | 'exit_planks'
    | 'exit_alarm'
    | 'exit_deadbolt'
    | 'underground_grate'
    | 'gun_cabinet';
  mesh: THREE.Object3D;
  prompt: string;
  secondaryPrompt?: string;
  data?: Record<string, unknown>;
}

export interface DoorObject {
  id: string;
  pivot: THREE.Group;
  collider: BoxCollider;
  obb: OrientedDoorCollider;
  isOpen: boolean;
  targetAngle: number;
  currentAngle: number;
  lockedKey?: 'storage_key' | 'study_key';
  unlocked: boolean;
  label: string;
  swingDir: 1 | -1;
}

export interface ContainerObject {
  id: string;
  label: string;
  drawerMesh: THREE.Object3D;
  isOpen: boolean;
  openProgress: number;
  containedItem: ItemId | null;
  itemMesh: THREE.Group | null;
  tier: 1 | 2 | 3;
}

export interface RoomLight {
  id: string;
  light: THREE.PointLight;
  bulbMat: THREE.MeshStandardMaterial;
  isOn: boolean;
  baseIntensity: number;
  flickerSeed: number;
  requiresPower?: boolean;
}

export interface WorldPickup {
  uid: string;
  itemId: ItemId;
  group: THREE.Group;
  collected: boolean;
  colliderTarget: THREE.Mesh;
}

export interface MansionBuildResult {
  root: THREE.Group;
  colliders: BoxCollider[];
  doorColliders: OrientedDoorCollider[];
  dynamicColliderIds: Set<string>;
  doors: Map<string, DoorObject>;
  containers: Map<string, ContainerObject>;
  pickups: Map<string, WorldPickup>;
  interactables: THREE.Object3D[];
  roomLights: RoomLight[];
  secretBookcaseGroup: THREE.Group;
  secretBookcaseCollider: BoxCollider;
  atticPlanksGroup: THREE.Group;
  atticPlanksCollider: BoxCollider;
  exitPlanksGroup: THREE.Group;
  exitAlarmMesh: THREE.Mesh;
  exitAlarmLedMat: THREE.MeshStandardMaterial;
  exitLeftDoor: THREE.Group;
  exitRightDoor: THREE.Group;
  exitLeftObb: OrientedDoorCollider;
  exitRightObb: OrientedDoorCollider;
  exitDoorCollider: BoxCollider;
  breakerLeverPivot: THREE.Group;
  breakerStatusMat: THREE.MeshStandardMaterial;
  vaultDoorPivot: THREE.Group;
  vaultDoorObb: OrientedDoorCollider;
  vaultMasterKeySpot: THREE.Vector3;
  gunCabinetGroup: THREE.Group;
  gunCabinetDoorPivot: THREE.Group;
  gunCabinetPistolMesh: THREE.Group;
  gunCabinetAmmoMesh: THREE.Group;
  spawnPickupMesh: (itemId: ItemId, pos: THREE.Vector3, uid?: string) => WorldPickup;
  removePickupMesh: (uid: string) => void;
}

function setLayerRecursive(obj: THREE.Object3D, layer: number): void {
  obj.layers.enable(layer);
  obj.traverse((c) => c.layers.enable(layer));
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rad = Math.min(r, hw * 0.48, hh * 0.48);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + rad, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + rad);
  shape.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return shape;
}

function createBeveledBoxGeometry(
  w: number,
  h: number,
  d: number,
  cornerRadius = 0.02,
  bevelSize = 0.008,
  bevelSegments = 2
): THREE.BufferGeometry {
  const bs = Math.min(bevelSize, w * 0.18, h * 0.35, d * 0.18);
  const innerW = Math.max(0.004, w - bs * 2);
  const innerD = Math.max(0.004, d - bs * 2);
  const innerH = Math.max(0.002, h - bs * 2);
  const shape = createRoundedRectShape(innerW, innerD, Math.max(0.002, cornerRadius - bs));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bs,
    bevelSize: bs,
    bevelSegments,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedPistolMesh(steel: THREE.Material, gripMat: THREE.Material): THREE.Group {
  const pg = new THREE.Group();

  // Contoured chamfered frame
  const frameGeo = createBeveledBoxGeometry(0.178, 0.032, 0.026, 0.005, 0.0035, 2);
  const frame = new THREE.Mesh(frameGeo, steel);
  frame.position.set(0.015, 0.034, 0);

  // Chamfered heavy slide with beveled upper rails
  const slideShape = new THREE.Shape();
  slideShape.moveTo(-0.015, -0.02);
  slideShape.lineTo(0.015, -0.02);
  slideShape.lineTo(0.015, 0.014);
  slideShape.lineTo(0.009, 0.021);
  slideShape.lineTo(-0.009, 0.021);
  slideShape.lineTo(-0.015, 0.014);
  slideShape.closePath();
  const slideGeo = new THREE.ExtrudeGeometry(slideShape, {
    depth: 0.205,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  slideGeo.rotateY(Math.PI / 2);
  slideGeo.center();
  slideGeo.computeVertexNormals();
  const slide = new THREE.Mesh(slideGeo, steel);
  slide.position.set(0.024, 0.062, 0);

  // Fluted barrel & muzzle crown
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, 0.222, 16), steel);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0.034, 0.062, 0);

  // Ergonomic angled walnut grip with rounded front/backstraps
  const gripGeo = createBeveledBoxGeometry(0.046, 0.114, 0.029, 0.011, 0.005, 3);
  const grip = new THREE.Mesh(gripGeo, gripMat);
  grip.position.set(-0.056, -0.028, 0);
  grip.rotation.z = 0.26;

  // Curved trigger guard & trigger blade
  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, 0.022, 0),
    new THREE.Vector3(-0.024, 0.002, 0),
    new THREE.Vector3(-0.004, 0.0, 0),
    new THREE.Vector3(0.014, 0.012, 0),
    new THREE.Vector3(0.018, 0.024, 0),
  ]);
  const triggerGuard = new THREE.Mesh(new THREE.TubeGeometry(guardCurve, 12, 0.0032, 8, false), steel);

  const trigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.006, 0.024, 0),
    new THREE.Vector3(-0.01, 0.012, 0),
    new THREE.Vector3(-0.005, 0.006, 0),
  ]);
  const trigger = new THREE.Mesh(new THREE.TubeGeometry(trigCurve, 8, 0.0025, 6, false), steel);

  // Spurred hammer & iron sights
  const hammer = new THREE.Mesh(createBeveledBoxGeometry(0.014, 0.018, 0.008, 0.003, 0.002), steel);
  hammer.position.set(-0.082, 0.07, 0);
  hammer.rotation.z = -0.42;

  const frontSight = new THREE.Mesh(createBeveledBoxGeometry(0.007, 0.008, 0.005, 0.001, 0.001), steel);
  frontSight.position.set(0.122, 0.086, 0);
  const rearSight = new THREE.Mesh(createBeveledBoxGeometry(0.01, 0.008, 0.016, 0.002, 0.0015), steel);
  rearSight.position.set(-0.072, 0.086, 0);

  pg.add(frame, slide, barrel, grip, triggerGuard, trigger, hammer, frontSight, rearSight);
  return pg;
}

export function createItemMesh(itemId: ItemId, mats: MansionMaterials): THREE.Group {
  const g = new THREE.Group();

  if (itemId === 'storage_key') {
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x6b2620, roughness: 0.56, metalness: 0.74 });
    const tagMat = new THREE.MeshStandardMaterial({ color: 0x9e241f, roughness: 0.78, metalness: 0.06 });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0072, 10, 20), ironMat);
    bow.rotation.x = Math.PI / 2;
    bow.position.z = -0.058;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.0035, 8, 14), ironMat);
    collar.position.z = -0.025;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0062, 0.11, 14), ironMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.015;
    const bit = new THREE.Mesh(createBeveledBoxGeometry(0.024, 0.008, 0.022, 0.003, 0.0015), ironMat);
    bit.position.set(0.014, 0, 0.055);
    const fob = new THREE.Mesh(createBeveledBoxGeometry(0.036, 0.009, 0.052, 0.012, 0.002), tagMat);
    fob.position.set(-0.028, 0.002, -0.098);
    fob.rotation.y = 0.35;
    g.add(bow, collar, shaft, bit, fob);
    g.position.y = 0.014;
  } else if (itemId === 'study_key') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9ae43,
      roughness: 0.28,
      metalness: 0.88,
      emissive: 0x2b1d05,
      emissiveIntensity: 0.25,
    });
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: 0x249c54,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      emissive: 0x0d4f27,
      emissiveIntensity: 0.4,
    });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0085, 10, 24), goldMat);
    bow.rotation.x = Math.PI / 2;
    bow.position.z = -0.075;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 1), gemMat);
    gem.scale.set(1, 0.42, 1);
    gem.position.set(0, 0.004, -0.075);
    const guard = new THREE.Mesh(createBeveledBoxGeometry(0.048, 0.012, 0.014, 0.005, 0.003), goldMat);
    guard.position.z = -0.028;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0078, 0.145, 14), goldMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.032;
    const bit1 = new THREE.Mesh(createBeveledBoxGeometry(0.032, 0.01, 0.016, 0.002, 0.0015), goldMat);
    bit1.position.set(0.018, 0, 0.085);
    const bit2 = new THREE.Mesh(createBeveledBoxGeometry(0.022, 0.01, 0.014, 0.002, 0.0015), goldMat);
    bit2.position.set(0.013, 0, 0.056);
    g.add(bow, gem, guard, shaft, bit1, bit2);
    g.position.y = 0.015;
  } else if (itemId === 'master_key') {
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      roughness: 0.2,
      metalness: 0.94,
      emissive: 0x1a222b,
      emissiveIntensity: 0.28,
    });
    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xc92228,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 1.0,
      emissive: 0x5c0a0d,
      emissiveIntensity: 0.5,
    });
    const bowMain = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0105, 12, 26), silverMat);
    bowMain.rotation.x = Math.PI / 2;
    bowMain.position.z = -0.105;
    const lobeL = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0075, 10, 18), silverMat);
    lobeL.rotation.x = Math.PI / 2;
    lobeL.position.set(-0.042, 0, -0.115);
    const lobeR = lobeL.clone();
    lobeR.position.x = 0.042;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.008, 10, 18), rubyMat);
    collar.position.z = -0.045;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.0105, 0.19, 16), silverMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.045;
    const bit1 = new THREE.Mesh(createBeveledBoxGeometry(0.042, 0.012, 0.022, 0.002, 0.0018), silverMat);
    bit1.position.set(0.024, 0, 0.118);
    const bit2 = new THREE.Mesh(createBeveledBoxGeometry(0.03, 0.012, 0.016, 0.002, 0.0018), silverMat);
    bit2.position.set(0.018, 0, 0.084);
    const bitLeft = new THREE.Mesh(createBeveledBoxGeometry(0.026, 0.012, 0.018, 0.002, 0.0018), silverMat);
    bitLeft.position.set(-0.016, 0, 0.118);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), silverMat);
    tip.scale.set(1, 1, 1.45);
    tip.position.z = 0.142;
    g.add(bowMain, lobeL, lobeR, collar, shaft, bit1, bit2, bitLeft, tip);
    g.position.y = 0.018;
  } else if (itemId === 'hammer') {
    const handleProfile = [
      new THREE.Vector2(0.016, -0.17),
      new THREE.Vector2(0.02, -0.155),
      new THREE.Vector2(0.0185, -0.06),
      new THREE.Vector2(0.0135, 0.04),
      new THREE.Vector2(0.0155, 0.15),
    ];
    const handle = new THREE.Mesh(new THREE.LatheGeometry(handleProfile, 16), mats.oakFurniture);
    handle.rotation.z = -Math.PI / 2;
    handle.scale.set(1, 1, 0.72);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.019, 0.125, 16), mats.darkWood);
    grip.rotation.z = Math.PI / 2;
    grip.scale.set(1, 1, 0.75);
    grip.position.x = -0.105;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.018, 0.038, 16), mats.forgedSteel);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = 0.135;
    const poll = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.062, 14), mats.forgedSteel);
    poll.position.set(0.145, 0.032, 0);
    const cheek = new THREE.Mesh(createBeveledBoxGeometry(0.042, 0.052, 0.034, 0.008, 0.004), mats.rustedIron);
    cheek.position.set(0.145, 0, 0);
    // Curved claw prongs via TubeGeometry
    for (const side of [-1, 1]) {
      const clawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.145, -0.015, side * 0.011),
        new THREE.Vector3(0.142, -0.046, side * 0.012),
        new THREE.Vector3(0.118, -0.072, side * 0.013),
      ]);
      const claw = new THREE.Mesh(new THREE.TubeGeometry(clawCurve, 10, 0.0055, 8, false), mats.forgedSteel);
      g.add(claw);
    }
    g.add(handle, grip, collar, poll, cheek);
    g.position.y = 0.024;
  } else if (itemId === 'pliers') {
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x5c1d18, roughness: 0.78, metalness: 0.05 });
    for (const side of [-1, 1]) {
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11, 0, side * 0.026),
        new THREE.Vector3(-0.045, 0, side * 0.024),
        new THREE.Vector3(0.018, 0, side * 0.01),
      ]);
      const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 12, 0.0085, 8, false), gripMat);
      const jawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.032, 0, side * 0.007),
        new THREE.Vector3(0.072, 0, side * 0.004),
        new THREE.Vector3(0.104, 0, side * 0.002),
      ]);
      const jaw = new THREE.Mesh(new THREE.TubeGeometry(jawCurve, 8, 0.0058, 8, false), mats.forgedSteel);
      jaw.scale.y = 0.72;
      g.add(handle, jaw);
    }
    const pivotJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.015, 16), mats.forgedSteel);
    pivotJoint.position.set(0.03, 0, 0);
    g.add(pivotJoint);
    g.position.y = 0.015;
  } else if (itemId === 'copper_wire') {
    const helixPts: THREE.Vector3[] = [];
    const turns = 4.5;
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = t * Math.PI * 2 * turns;
      const rad = 0.052 - t * 0.012;
      helixPts.push(new THREE.Vector3(Math.cos(ang) * rad, t * 0.045, Math.sin(ang) * rad));
    }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 64, 0.0075, 8, false), mats.copperMat);
    g.add(coil);
    g.position.y = 0.01;
  } else if (itemId === 'blown_fuse' || itemId === 'repaired_fuse') {
    const isRepaired = itemId === 'repaired_fuse';
    const ceramic = new THREE.MeshStandardMaterial({
      color: isRepaired ? 0xcac0aa : 0x45413b,
      roughness: 0.55,
      metalness: 0.05,
    });
    const fuseProfile = [
      new THREE.Vector2(0.0, -0.052),
      new THREE.Vector2(0.023, -0.052),
      new THREE.Vector2(0.023, -0.026),
      new THREE.Vector2(0.026, -0.02),
      new THREE.Vector2(0.021, 0.0),
      new THREE.Vector2(0.026, 0.02),
      new THREE.Vector2(0.023, 0.026),
      new THREE.Vector2(0.023, 0.052),
      new THREE.Vector2(0.0, 0.052),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(fuseProfile, 18), ceramic);
    body.rotation.z = Math.PI / 2;
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 18), mats.tarnishedBrass);
    cap1.rotation.z = Math.PI / 2;
    cap1.position.x = 0.058;
    const cap2 = cap1.clone();
    cap2.position.x = -0.058;
    g.add(body, cap1, cap2);
    if (isRepaired) {
      const bridgeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.058, 0.022, 0),
        new THREE.Vector3(-0.025, 0.032, 0.006),
        new THREE.Vector3(0.025, 0.032, -0.006),
        new THREE.Vector3(0.058, 0.022, 0),
      ]);
      const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 16, 0.004, 8, false), mats.copperMat);
      g.add(bridge);
    }
    g.position.y = 0.028;
  } else if (itemId === 'carved_crest') {
    const cover = new THREE.Mesh(createBeveledBoxGeometry(0.172, 0.044, 0.232, 0.012, 0.005), mats.mahoganyFurniture);
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.23, 12), mats.darkWood);
    spine.rotation.x = Math.PI / 2;
    spine.position.x = -0.082;
    const pages = new THREE.Mesh(createBeveledBoxGeometry(0.155, 0.032, 0.214, 0.004, 0.002), mats.paperNote);
    pages.position.x = 0.008;
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 18), mats.tarnishedBrass);
    emblem.rotation.x = Math.PI / 2;
    emblem.position.y = 0.024;
    const crestCenter = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 1), mats.tarnishedBrass);
    crestCenter.scale.y = 0.35;
    crestCenter.position.y = 0.025;
    g.add(cover, spine, pages, emblem, crestCenter);
    g.position.y = 0.022;
  } else if (itemId === 'access_card') {
    const card = new THREE.Mesh(createBeveledBoxGeometry(0.12, 0.006, 0.078, 0.008, 0.0015), mats.porcelain);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.0068, 0.016), mats.rustedIron);
    stripe.position.z = -0.018;
    const chip = new THREE.Mesh(createBeveledBoxGeometry(0.02, 0.0068, 0.016, 0.003, 0.001), mats.tarnishedBrass);
    chip.position.set(-0.035, 0.0005, 0.012);
    g.add(card, stripe, chip);
    g.position.y = 0.008;
  } else if (itemId === 'battery') {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.095, 20), mats.batteryBody);
    const rimT = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.003, 8, 20), mats.forgedSteel);
    rimT.rotation.x = Math.PI / 2;
    rimT.position.y = 0.047;
    const rimB = rimT.clone();
    rimB.position.y = -0.047;
    const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.01, 14), mats.tarnishedBrass);
    nub.position.y = 0.054;
    g.add(cell, rimT, rimB, nub);
    g.position.y = 0.052;
  } else if (itemId === 'gun_key') {
    const gunmetal = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.36, metalness: 0.88 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 12, 26), gunmetal);
    ring.rotation.x = Math.PI / 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0075, 0.14, 14), gunmetal);
    stem.rotation.z = Math.PI / 2;
    stem.position.x = 0.07;
    const bit1 = new THREE.Mesh(createBeveledBoxGeometry(0.024, 0.038, 0.009, 0.002, 0.0015), gunmetal);
    bit1.position.set(0.125, -0.016, 0);
    const bit2 = new THREE.Mesh(createBeveledBoxGeometry(0.012, 0.025, 0.009, 0.002, 0.0015), gunmetal);
    bit2.position.set(0.102, -0.011, 0);
    const brassTag = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 20), mats.tarnishedBrass);
    brassTag.position.set(-0.046, -0.012, 0.01);
    brassTag.rotation.x = Math.PI / 2;
    g.add(ring, stem, bit1, bit2, brassTag);
    g.position.y = 0.012;
  } else if (itemId === 'pistol') {
    const steel = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.3, metalness: 0.86 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x3e2316, roughness: 0.68, metalness: 0.06 });
    const pistol = createSculptedPistolMesh(steel, gripMat);
    pistol.scale.set(0.92, 0.92, 0.92);
    g.add(pistol);
    g.position.y = 0.025;
  } else if (itemId === 'pistol_ammo') {
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x3d432e, roughness: 0.82, metalness: 0.08 });
    const box = new THREE.Mesh(createBeveledBoxGeometry(0.12, 0.058, 0.08, 0.008, 0.004), boxMat);
    const bulletProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.007, 0.0),
      new THREE.Vector2(0.007, 0.016),
      new THREE.Vector2(0.0055, 0.024),
      new THREE.Vector2(0.0, 0.028),
    ];
    const bulletGeo = new THREE.LatheGeometry(bulletProfile, 12);
    for (let i = -1; i <= 1; i++) {
      const round = new THREE.Mesh(bulletGeo, mats.tarnishedBrass);
      round.position.set(i * 0.028, 0.028, 0.01);
      g.add(round);
    }
    g.add(box);
    g.position.y = 0.03;
  } else {
    const pageGeo = new THREE.PlaneGeometry(0.21, 0.27, 8, 8);
    pageGeo.rotateX(-Math.PI / 2);
    const pPos = pageGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const pz = pPos.getZ(i);
      const curl = Math.pow(Math.max(0, px + pz) * 3.2, 2) * 0.012;
      pPos.setY(i, curl);
    }
    pageGeo.computeVertexNormals();
    const page = new THREE.Mesh(pageGeo, mats.paperNote);
    g.add(page);
    g.position.y = 0.006;
  }

  return g;
}

export function buildMansion(
  mats: MansionMaterials,
  castShadows: boolean
): MansionBuildResult {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const doorColliders: OrientedDoorCollider[] = [];
  const dynamicColliderIds = new Set<string>([
    'col_secret_bookcase',
    'col_attic_planks',
    'col_main_exit',
  ]);
  const doors = new Map<string, DoorObject>();
  const containers = new Map<string, ContainerObject>();
  const pickups = new Map<string, WorldPickup>();
  const interactables: THREE.Object3D[] = [];
  const roomLights: RoomLight[] = [];

  const wallHeight = 3.4;
  const wallThick = 0.24;

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    colliderId = 'wall',
    shadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = shadow && castShadows;
    root.add(mesh);

    if (collide) {
      colliders.push({
        id: colliderId,
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        active: true,
      });
    }
    return mesh;
  };

  const addWallSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    floorY: number,
    h: number,
    mat: THREE.Material,
    doorGap?: { center: number; width: number; height: number }
  ) => {
    const alongX = Math.abs(z1 - z2) < 0.01;
    if (alongX) {
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const z = z1;
      if (!doorGap) {
        addBox(maxX - minX, h, wallThick, (minX + maxX) / 2, floorY + h / 2, z, mat);
      } else {
        const gStart = doorGap.center - doorGap.width / 2;
        const gEnd = doorGap.center + doorGap.width / 2;
        if (gStart - minX > 0.05) {
          addBox(gStart - minX, h, wallThick, (minX + gStart) / 2, floorY + h / 2, z, mat);
        }
        if (maxX - gEnd > 0.05) {
          addBox(maxX - gEnd, h, wallThick, (gEnd + maxX) / 2, floorY + h / 2, z, mat);
        }
        const transomH = h - doorGap.height;
        if (transomH > 0.05) {
          addBox(doorGap.width, transomH, wallThick, doorGap.center, floorY + doorGap.height + transomH / 2, z, mat);
        }
        // Wooden door casing jambs
        addBox(0.08, doorGap.height, wallThick + 0.05, gStart, floorY + doorGap.height / 2, z, mats.darkWood, false);
        addBox(0.08, doorGap.height, wallThick + 0.05, gEnd, floorY + doorGap.height / 2, z, mats.darkWood, false);
        addBox(doorGap.width + 0.16, 0.09, wallThick + 0.05, doorGap.center, floorY + doorGap.height + 0.04, z, mats.darkWood, false);
      }
    } else {
      const minZ = Math.min(z1, z2);
      const maxZ = Math.max(z1, z2);
      const x = x1;
      if (!doorGap) {
        addBox(wallThick, h, maxZ - minZ, x, floorY + h / 2, (minZ + maxZ) / 2, mat);
      } else {
        const gStart = doorGap.center - doorGap.width / 2;
        const gEnd = doorGap.center + doorGap.width / 2;
        if (gStart - minZ > 0.05) {
          addBox(wallThick, h, gStart - minZ, x, floorY + h / 2, (minZ + gStart) / 2, mat);
        }
        if (maxZ - gEnd > 0.05) {
          addBox(wallThick, h, maxZ - gEnd, x, floorY + h / 2, (gEnd + maxZ) / 2, mat);
        }
        const transomH = h - doorGap.height;
        if (transomH > 0.05) {
          addBox(wallThick, transomH, doorGap.width, x, floorY + doorGap.height + transomH / 2, doorGap.center, mat);
        }
        addBox(wallThick + 0.05, doorGap.height, 0.08, x, floorY + doorGap.height / 2, gStart, mats.darkWood, false);
        addBox(wallThick + 0.05, doorGap.height, 0.08, x, floorY + doorGap.height / 2, gEnd, mats.darkWood, false);
        addBox(wallThick + 0.05, 0.09, doorGap.width + 0.16, x, floorY + doorGap.height + 0.04, doorGap.center, mats.darkWood, false);
      }
    }
  };

  // Shared sculpted reusable Victorian furniture geometries (smooth curves + low draw overhead)
  const turnedChairLegGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.014, 0.0),
      new THREE.Vector2(0.019, 0.06),
      new THREE.Vector2(0.015, 0.14),
      new THREE.Vector2(0.026, 0.24),
      new THREE.Vector2(0.017, 0.34),
      new THREE.Vector2(0.024, 0.44),
      new THREE.Vector2(0.026, 0.46),
    ],
    14
  );
  const turnedTableLegGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.022, 0.0),
      new THREE.Vector2(0.032, 0.09),
      new THREE.Vector2(0.024, 0.22),
      new THREE.Vector2(0.044, 0.42),
      new THREE.Vector2(0.028, 0.58),
      new THREE.Vector2(0.04, 0.72),
      new THREE.Vector2(0.044, 0.75),
    ],
    16
  );
  const bunFootGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.022, 0.0),
      new THREE.Vector2(0.038, 0.04),
      new THREE.Vector2(0.042, 0.075),
      new THREE.Vector2(0.026, 0.105),
      new THREE.Vector2(0.032, 0.12),
    ],
    14
  );
  const chairSeatGeo = createBeveledBoxGeometry(0.46, 0.05, 0.46, 0.08, 0.012, 3);
  const chairSplatShape = new THREE.Shape();
  chairSplatShape.moveTo(-0.04, 0);
  chairSplatShape.quadraticCurveTo(-0.075, 0.14, -0.045, 0.28);
  chairSplatShape.quadraticCurveTo(-0.08, 0.38, -0.05, 0.46);
  chairSplatShape.lineTo(0.05, 0.46);
  chairSplatShape.quadraticCurveTo(0.08, 0.38, 0.045, 0.28);
  chairSplatShape.quadraticCurveTo(0.075, 0.14, 0.04, 0);
  chairSplatShape.closePath();
  const chairSplatGeo = new THREE.ExtrudeGeometry(chairSplatShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  chairSplatGeo.center();

  const bottleLatheGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.034, 0.0),
      new THREE.Vector2(0.044, 0.02),
      new THREE.Vector2(0.044, 0.17),
      new THREE.Vector2(0.036, 0.21),
      new THREE.Vector2(0.015, 0.235),
      new THREE.Vector2(0.014, 0.28),
      new THREE.Vector2(0.018, 0.288),
      new THREE.Vector2(0.013, 0.292),
    ],
    16
  );

  const lampBaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.105, 0.0),
      new THREE.Vector2(0.095, 0.025),
      new THREE.Vector2(0.055, 0.045),
      new THREE.Vector2(0.022, 0.08),
      new THREE.Vector2(0.042, 0.16),
      new THREE.Vector2(0.02, 0.24),
      new THREE.Vector2(0.026, 0.28),
    ],
    18
  );

  const lampShadeGeo = new THREE.CylinderGeometry(0.085, 0.185, 0.19, 24, 1, true);
  const lsPos = lampShadeGeo.attributes.position;
  for (let i = 0; i < lsPos.count; i++) {
    const px = lsPos.getX(i);
    const pz = lsPos.getZ(i);
    const a = Math.atan2(pz, px);
    const pleat = 1 + Math.sin(a * 16) * 0.035;
    lsPos.setX(i, px * pleat);
    lsPos.setZ(i, pz * pleat);
  }
  lampShadeGeo.computeVertexNormals();

  // Pleated wavy curtain geometry
  const makeCurtainGeo = () => {
    const geo = new THREE.CylinderGeometry(0.11, 0.15, 2.05, 18, 8, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const a = Math.atan2(pz, px);
      const pinch = 1 - Math.exp(-Math.pow((py + 0.15) * 2.2, 2)) * 0.28;
      const pleat = (1 + Math.sin(a * 9) * 0.18) * pinch;
      pos.setX(i, px * pleat);
      pos.setZ(i, pz * pleat * 0.68);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const curtainGeo = makeCurtainGeo();

  const balusterGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.026, 0.0),
      new THREE.Vector2(0.026, 0.08),
      new THREE.Vector2(0.015, 0.16),
      new THREE.Vector2(0.028, 0.34),
      new THREE.Vector2(0.014, 0.54),
      new THREE.Vector2(0.024, 0.72),
      new THREE.Vector2(0.017, 0.82),
      new THREE.Vector2(0.026, 0.88),
    ],
    12
  );

  const bedPostGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.042, 0.0),
      new THREE.Vector2(0.046, 0.14),
      new THREE.Vector2(0.032, 0.24),
      new THREE.Vector2(0.048, 0.44),
      new THREE.Vector2(0.036, 0.62),
      new THREE.Vector2(0.042, 0.85),
      new THREE.Vector2(0.034, 1.0),
    ],
    14
  );

  const addBalustrade = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    colliderId: string
  ) => {
    const alongX = w >= d;
    const length = alongX ? w : d;
    const thick = alongX ? d : w;
    const bg = new THREE.Group();
    bg.position.set(x, y - h / 2, z);

    // Molded shoe rail & top handrail
    const bottomRail = new THREE.Mesh(
      createBeveledBoxGeometry(alongX ? length : thick, 0.07, alongX ? thick : length, 0.015, 0.008),
      mat
    );
    bottomRail.position.y = 0.035;
    const topRail = new THREE.Mesh(
      createBeveledBoxGeometry(alongX ? length : thick * 1.15, 0.08, alongX ? thick * 1.15 : length, 0.025, 0.014),
      mat
    );
    topRail.position.y = h - 0.04;
    topRail.castShadow = castShadows;
    bg.add(bottomRail, topRail);

    // Turned newel posts at ends
    const endOff = Math.max(0.1, length * 0.5 - 0.07);
    [-endOff, endOff].forEach((offset) => {
      const post = new THREE.Mesh(
        createBeveledBoxGeometry(0.11, h + 0.08, 0.11, 0.02, 0.01),
        mat
      );
      post.position.set(alongX ? offset : 0, (h + 0.08) * 0.5, alongX ? 0 : offset);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mat);
      cap.position.set(alongX ? offset : 0, h + 0.11, alongX ? 0 : offset);
      bg.add(post, cap);
    });

    // Turned balusters evenly spaced
    const span = Math.max(0.2, length - 0.28);
    const count = Math.max(2, Math.floor(span / 0.28));
    const bScaleY = Math.max(0.3, (h - 0.12) / 0.88);
    for (let i = 0; i <= count; i++) {
      const t = count === 0 ? 0.5 : i / count;
      const off = -span * 0.5 + span * t;
      const b = new THREE.Mesh(balusterGeo, mat);
      b.scale.set(1, bScaleY, 1);
      b.position.set(alongX ? off : 0, 0.06, alongX ? 0 : off);
      bg.add(b);
    }

    root.add(bg);
    colliders.push({
      id: colliderId,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      active: true,
    });
  };

  const addSculptedTable = (
    x: number,
    floorY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    topMat: THREE.Material,
    colliderId: string
  ) => {
    const tg = new THREE.Group();
    tg.position.set(x, floorY, z);

    const topThick = 0.068;
    const topGeo = createBeveledBoxGeometry(w, topThick, d, 0.045, 0.014, 3);
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.y = h - topThick * 0.5;
    topMesh.castShadow = castShadows;
    topMesh.receiveShadow = true;

    const apron = new THREE.Mesh(
      createBeveledBoxGeometry(w * 0.86, 0.075, d * 0.86, 0.02, 0.008),
      mats.darkWood
    );
    apron.position.y = h - topThick - 0.035;
    tg.add(topMesh, apron);

    const legH = Math.max(0.2, h - topThick);
    const legScaleY = legH / 0.75;
    const insetX = Math.max(0.08, w * 0.5 - 0.12);
    const insetZ = Math.max(0.08, d * 0.5 - 0.12);
    [
      [-insetX, -insetZ],
      [insetX, -insetZ],
      [-insetX, insetZ],
      [insetX, insetZ],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(turnedTableLegGeo, mats.darkWood);
      leg.scale.set(1, legScaleY, 1);
      leg.position.set(lx, 0, lz);
      leg.castShadow = castShadows;
      tg.add(leg);
    });

    root.add(tg);
    colliders.push({
      id: colliderId,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY: floorY,
      maxY: floorY + h,
      active: true,
    });
  };

  const createTaperedBranchGeo = (
    points: THREE.Vector3[],
    rStart: number,
    rEnd: number,
    tubularSegs = 12,
    radialSegs = 8
  ): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
    const pos = geo.attributes.position;
    const ringCount = tubularSegs + 1;
    const vertsPerRing = radialSegs + 1;
    const c = new THREE.Vector3();
    for (let i = 0; i < ringCount; i++) {
      const t = i / tubularSegs;
      curve.getPointAt(t, c);
      const rad = THREE.MathUtils.lerp(rStart, rEnd, t);
      for (let j = 0; j < vertsPerRing; j++) {
        const idx = i * vertsPerRing + j;
        const dx = pos.getX(idx) - c.x;
        const dy = pos.getY(idx) - c.y;
        const dz = pos.getZ(idx) - c.z;
        pos.setXYZ(idx, c.x + dx * rad, c.y + dy * rad, c.z + dz * rad);
      }
    }
    geo.computeVertexNormals();
    return geo;
  };

  const addStaircaseVisuals = (
    xCenter: number,
    width: number,
    zStart: number,
    yStart: number,
    zEnd: number,
    yEnd: number,
    steps: number,
    mat: THREE.Material
  ) => {
    const dz = (zEnd - zStart) / steps;
    const dy = (yEnd - yStart) / steps;
    const stepDepth = Math.abs(dz) * 1.15;
    const stepThick = Math.abs(dy) + 0.06;
    const treadGeo = createBeveledBoxGeometry(width, stepThick, stepDepth, 0.02, 0.012, 2);
    for (let i = 0; i < steps; i++) {
      const sz = zStart + dz * (i + 0.5);
      const sy = yStart + dy * (i + 0.5);
      const tread = new THREE.Mesh(treadGeo, mat);
      tread.position.set(xCenter, sy, sz);
      tread.receiveShadow = true;
      root.add(tread);
    }
  };

  // Helper: Detailed Victorian Window with dirty glass, beveled muntin bars, sill & pleated drapes
  const addWindow = (x: number, y: number, z: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), mats.dirtyGlass);
    glass.position.z = 0.02;
    const sill = new THREE.Mesh(createBeveledBoxGeometry(1.68, 0.08, 0.24, 0.02, 0.012), mats.darkWood);
    sill.position.set(0, -0.94, 0.08);
    const topTrim = new THREE.Mesh(createBeveledBoxGeometry(1.7, 0.11, 0.14, 0.02, 0.014), mats.darkWood);
    topTrim.position.set(0, 0.94, 0.04);
    const frameL = new THREE.Mesh(createBeveledBoxGeometry(0.08, 1.88, 0.1, 0.01, 0.008), mats.darkWood);
    frameL.position.set(-0.74, 0, 0.04);
    const frameR = frameL.clone();
    frameR.position.x = 0.74;
    const muntinV = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.8, 8), mats.darkWood);
    muntinV.position.z = 0.03;
    const muntinH = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.4, 8), mats.darkWood);
    muntinH.rotation.z = Math.PI / 2;
    muntinH.position.z = 0.03;
    const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.95, 10), mats.tarnishedBrass);
    curtainRod.rotation.z = Math.PI / 2;
    curtainRod.position.set(0, 1.03, 0.11);
    const drapeL = new THREE.Mesh(curtainGeo, mats.curtainFabric);
    drapeL.position.set(-0.82, -0.02, 0.1);
    const drapeR = drapeL.clone();
    drapeR.position.x = 0.82;

    wg.add(glass, sill, topTrim, frameL, frameR, muntinV, muntinH, curtainRod, drapeL, drapeR);
    root.add(wg);
  };

  // Helper: Wall Oil Sconce / Curved Brass Fixture
  const addWallSconce = (x: number, y: number, z: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = rotY;
    const backplate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.024, 16), mats.tarnishedBrass);
    backplate.rotation.x = Math.PI / 2;
    backplate.scale.set(0.75, 1.35, 1);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0.01),
      new THREE.Vector3(0, -0.06, 0.09),
      new THREE.Vector3(0, 0.0, 0.16),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.012, 8, false), mats.rustedIron);
    const cup = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.022, -0.02),
          new THREE.Vector2(0.048, 0.015),
          new THREE.Vector2(0.056, 0.032),
        ],
        14
      ),
      mats.tarnishedBrass
    );
    cup.position.set(0, 0.01, 0.16);
    sg.add(backplate, arm, cup);
    root.add(sg);
  };

  // Helper: Sculpted Wooden Chair (turned legs, beveled seat, curved crest & vase splat)
  const addChair = (x: number, y: number, z: number, rotY: number, collide = false) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    cg.rotation.y = rotY;
    const seat = new THREE.Mesh(chairSeatGeo, mats.mahoganyFurniture);
    seat.position.y = 0.46;
    seat.castShadow = castShadows;
    cg.add(seat);

    [
      [-0.18, 0, -0.18],
      [0.18, 0, -0.18],
      [-0.18, 0, 0.18],
      [0.18, 0, 0.18],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(turnedChairLegGeo, mats.darkWood);
      leg.position.set(lx, ly, lz);
      cg.add(leg);
    });

    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.56, 10), mats.darkWood);
    postL.position.set(-0.195, 0.74, -0.2);
    postL.rotation.x = -0.05;
    const postR = postL.clone();
    postR.position.x = 0.195;
    const railTop = new THREE.Mesh(createBeveledBoxGeometry(0.45, 0.075, 0.044, 0.02, 0.01), mats.mahoganyFurniture);
    railTop.position.set(0, 1.0, -0.215);
    const splat = new THREE.Mesh(chairSplatGeo, mats.oakFurniture);
    splat.position.set(0, 0.72, -0.2);
    cg.add(postL, postR, railTop, splat);
    root.add(cg);

    if (collide) {
      colliders.push({
        id: 'chair',
        minX: x - 0.25,
        maxX: x + 0.25,
        minZ: z - 0.25,
        maxZ: z + 0.25,
        minY: y,
        maxY: y + 1.0,
        active: true,
      });
    }
  };

  // Helper: Turned Curved Glass Bottle (wine / apothecary bottle)
  const addBottle = (x: number, y: number, z: number, height = 0.28) => {
    const bg = new THREE.Group();
    bg.position.set(x, y, z);
    const s = height / 0.292;
    const body = new THREE.Mesh(bottleLatheGeo, mats.bottleGlass);
    body.scale.set(s, s, s);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.011 * s, 0.01 * s, 0.024 * s, 10), mats.oakFurniture);
    cork.position.y = 0.295 * s;
    bg.add(body, cork);
    root.add(bg);
  };

  // Helper: Ornate Vintage Table Lamp with Pleated Lampshade
  const addTableLamp = (x: number, y: number, z: number) => {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    const base = new THREE.Mesh(lampBaseGeo, mats.tarnishedBrass);
    const shade = new THREE.Mesh(lampShadeGeo, mats.paperNote);
    shade.position.y = 0.35;
    shade.rotation.z = 0.03;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), mats.tarnishedBrass);
    finial.position.y = 0.455;
    lg.add(base, shade, finial);
    root.add(lg);
  };

  // Helper: Tufted Victorian Sofa with mahogany base, rolled armrests, multi-cushions & solid collider
  const addSofa = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    width = 2.0,
    colliderId = 'sofa'
  ) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = rotY;
    const depth = 0.84;

    const base = new THREE.Mesh(createBeveledBoxGeometry(width, 0.16, depth, 0.04, 0.015), mats.mahoganyFurniture);
    base.position.y = 0.19;
    base.castShadow = castShadows;

    // 3 plump beveled seat cushions
    const cushW = (width - 0.24) / 3;
    for (let i = -1; i <= 1; i++) {
      const cushion = new THREE.Mesh(
        createBeveledBoxGeometry(cushW - 0.012, 0.17, depth - 0.12, 0.06, 0.025, 3),
        mats.curtainFabric
      );
      cushion.position.set(i * cushW, 0.35, 0.04);
      cushion.castShadow = castShadows;
      sg.add(cushion);
    }

    const back = new THREE.Mesh(
      createBeveledBoxGeometry(width - 0.06, 0.62, 0.2, 0.06, 0.03, 3),
      mats.curtainFabric
    );
    back.position.set(0, 0.62, -depth / 2 + 0.1);
    back.castShadow = castShadows;

    const topRail = new THREE.Mesh(
      createBeveledBoxGeometry(width + 0.04, 0.08, 0.18, 0.03, 0.016),
      mats.mahoganyFurniture
    );
    topRail.position.set(0, 0.94, -depth / 2 + 0.09);

    // Rolled padded armrests on curved mahogany supports
    for (const side of [-1, 1]) {
      const armBase = new THREE.Mesh(
        createBeveledBoxGeometry(0.14, 0.28, depth - 0.04, 0.02, 0.012),
        mats.mahoganyFurniture
      );
      armBase.position.set(side * (width / 2 - 0.08), 0.38, 0);
      const armRoll = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.085, depth - 0.16, 6, 14),
        mats.curtainFabric
      );
      armRoll.rotation.x = Math.PI / 2;
      armRoll.position.set(side * (width / 2 - 0.08), 0.56, 0.02);
      armRoll.castShadow = castShadows;
      sg.add(armBase, armRoll);
    }
    sg.add(base, back, topRail);

    [
      [-width / 2 + 0.1, 0, -depth / 2 + 0.1],
      [width / 2 - 0.1, 0, -depth / 2 + 0.1],
      [-width / 2 + 0.1, 0, depth / 2 - 0.1],
      [width / 2 - 0.1, 0, depth / 2 - 0.1],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(bunFootGeo, mats.darkWood);
      leg.position.set(lx, ly, lz);
      sg.add(leg);
    });
    root.add(sg);

    const cosR = Math.abs(Math.cos(rotY));
    const sinR = Math.abs(Math.sin(rotY));
    const halfX = (width * 0.5) * cosR + (depth * 0.5) * sinR;
    const halfZ = (width * 0.5) * sinR + (depth * 0.5) * cosR;
    colliders.push({
      id: colliderId,
      minX: x - halfX,
      maxX: x + halfX,
      minZ: z - halfZ,
      maxZ: z + halfZ,
      minY: y,
      maxY: y + 0.98,
      active: true,
    });
  };

  // =========================================================================
  // 1. FLOOR SLABS & CEILINGS (SOLID COLLIDERS WITH STAIRWELL CUTOUTS)
  // =========================================================================
  addBox(24, 0.2, 22, 0, -3.7, 1, mats.basementFloor, true, 'floor_slab');
  addBox(4.4, 0.2, 9, -2, -3.7, -14.2, mats.basementFloor, true, 'floor_slab');

  // Ground Floor Core + West Wing + Conservatory + Expanded Moonlit Garden
  addBox(8, 0.2, 16, -8, -0.1, 4, mats.woodFloor, true, 'floor_slab');
  addBox(6.4, 0.02, 6.4, -8, 0.01, 0, mats.carpetFloor, false);
  addBox(5.6, 0.02, 7.2, 0, 0.01, 8, mats.carpetFloor, false);
  addBox(1.2, 0.2, 6, -11.4, -0.1, -7, mats.woodFloor, true, 'floor_slab');
  addBox(4.2, 0.2, 6, -6.1, -0.1, -7, mats.woodFloor, true, 'floor_slab');
  addBox(8, 0.2, 22, 0, -0.1, 1, mats.woodFloor, true, 'floor_slab');
  addBox(8, 0.2, 10, 8, -0.1, 7, mats.woodFloor, true, 'floor_slab');
  addBox(8, 0.2, 5.5, 8, -0.1, -0.75, mats.tileFloor, true, 'floor_slab');
  addBox(5.5, 0.2, 6.5, 9.25, -0.1, -6.75, mats.tileFloor, true, 'floor_slab');
  addBox(0.3, 0.2, 6.5, 4.15, -0.1, -6.75, mats.tileFloor, true, 'floor_slab');

  // Ground Floor West Wing (Grand Library & West Parlor)
  addBox(10, 0.2, 12, -17, -0.1, -4, mats.woodFloor, true, 'floor_slab');
  addBox(8.2, 0.02, 9.6, -17, 0.01, -4, mats.carpetFloor, false);
  addBox(10, 0.2, 10, -17, -0.1, 7, mats.woodFloor, true, 'floor_slab');
  addBox(6.4, 0.02, 6.4, -17, 0.01, 7, mats.carpetFloor, false);

  // Ground Floor East Conservatory (x: 12..20, z: -10..-2)
  addBox(8, 0.2, 8, 16, -0.1, -6, mats.tileFloor, true, 'floor_slab');

  // Exterior Gravel & Enlarged Moonlit Garden (x: 12..28, z: -10..14 & front driveway)
  addBox(48, 0.2, 42, 4, -0.12, 8, mats.gardenGravel, false);
  colliders.push(
    { id: 'floor_slab', minX: 12.1, maxX: 28.2, minZ: -2.0, maxZ: 14.5, minY: -0.22, maxY: -0.02, active: true },
    { id: 'floor_slab', minX: 20.0, maxX: 28.2, minZ: -10.2, maxZ: -1.9, minY: -0.22, maxY: -0.02, active: true },
    { id: 'floor_slab', minX: -14.0, maxX: 12.1, minZ: 12.1, maxZ: 27.0, minY: -0.22, maxY: -0.02, active: true }
  );

  // First Floor Slabs (Ground Ceiling) + West Wing FF (x: -22..-12)
  addBox(8, 0.2, 22, -8, 3.5, 1, mats.woodFloor, true, 'floor_slab');
  addBox(6.4, 0.02, 7.2, -8, 3.61, 7, mats.carpetFloor, false);
  addBox(10, 0.2, 22, -17, 3.5, 1, mats.woodFloor, true, 'floor_slab');
  addBox(8.8, 0.02, 2.2, -17, 3.61, -1.0, mats.carpetFloor, false);
  addBox(8, 0.2, 16, 8, 3.5, 4, mats.woodFloor, true, 'floor_slab');
  addBox(8, 0.2, 6, 8, 3.5, -7, mats.tileFloor, true, 'floor_slab');
  addBox(8, 0.2, 8.5, 0, 3.5, 7.75, mats.woodFloor, true, 'floor_slab');
  addBox(8, 0.2, 7.5, 0, 3.5, -6.25, mats.woodFloor, true, 'floor_slab');
  addBox(5.6, 0.2, 6.0, 1.2, 3.5, 0.5, mats.woodFloor, true, 'floor_slab');
  addBox(20, 0.02, 2.2, 0, 3.61, -1.2, mats.carpetFloor, false);
  addBox(8, 0.22, 3.6, 0, 3.49, 13.7, mats.basementFloor, true, 'floor_slab');

  // Attic Floor Slab (First Floor Ceiling — expanded 24m x 14m from x: -12..12, z: -10..4)
  addBox(24, 0.2, 10, 0, 7.1, 7, mats.ceilingPlaster, true, 'floor_slab');
  addBox(10, 0.2, 22, -17, 7.1, 1, mats.ceilingPlaster, true, 'floor_slab');
  addBox(13.4, 0.2, 14, -5.3, 7.1, -3, mats.woodFloor, true, 'floor_slab');
  addBox(8.4, 0.2, 14, 7.8, 7.1, -3, mats.woodFloor, true, 'floor_slab');
  addBox(2.2, 0.2, 8.0, 2.5, 7.1, 0.0, mats.woodFloor, true, 'floor_slab');
  addBox(2.2, 0.2, 1.6, 2.5, 7.1, -9.2, mats.woodFloor, true, 'floor_slab');

  // Flattened Roof visuals across expanded 24m Attic + ceiling clamps with full headroom
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.24, 24), mats.darkWood);
  roofLeft.position.set(-6.3, 9.85, -1);
  roofLeft.rotation.z = 0.20;
  root.add(roofLeft);
  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.24, 24), mats.darkWood);
  roofRight.position.set(6.3, 9.85, -1);
  roofRight.rotation.z = -0.20;
  root.add(roofRight);
  colliders.push({ id: 'ceiling_attic_center', minX: -5.5, maxX: 5.5, minZ: -10, maxZ: 4, minY: 9.45, maxY: 10.1, active: true });
  colliders.push({ id: 'ceiling_attic_west', minX: -12.0, maxX: -5.5, minZ: -10, maxZ: 4, minY: 9.0, maxY: 9.7, active: true });
  colliders.push({ id: 'ceiling_attic_east', minX: 5.5, maxX: 12.0, minZ: -10, maxZ: 4, minY: 9.0, maxY: 9.7, active: true });

  // =========================================================================
  // 2. STAIRCASES, UNDER-STAIR SOLID MASS & BALUSTRADES
  // =========================================================================
  addStaircaseVisuals(-2.75, 2.1, 3.3, 0, -2.4, 3.55, 16, mats.darkWood);
  addStaircaseVisuals(5.4, 2.0, -3.5, 0, -8.4, -3.6, 16, mats.stoneWall);
  addStaircaseVisuals(-9.5, 2.2, -4.0, 0, -8.4, -3.6, 16, mats.stoneWall);
  addStaircaseVisuals(2.5, 2.0, -4.0, 3.6, -8.4, 7.15, 16, mats.darkWood);

  // Solid under-stair stepped masonry/wood colliders (prevent walking under or through stairs)
  const addUnderStairColliders = (
    id: string,
    minX: number,
    maxX: number,
    zStart: number,
    yStart: number,
    zEnd: number,
    yEnd: number,
    floorBaseY: number
  ) => {
    const segs = 12;
    const dz = (zEnd - zStart) / segs;
    const dy = (yEnd - yStart) / segs;
    for (let i = 0; i < segs; i++) {
      const z0 = zStart + dz * i;
      const z1 = zStart + dz * (i + 1);
      const stepTop = Math.min(yStart + dy * i, yStart + dy * (i + 1)) - 0.14;
      if (stepTop > floorBaseY + 0.15) {
        colliders.push({
          id: `${id}_under_${i}`,
          minX,
          maxX,
          minZ: Math.min(z0, z1),
          maxZ: Math.max(z0, z1),
          minY: floorBaseY,
          maxY: stepTop,
          active: true,
        });
      }
    }
  };

  addUnderStairColliders('grand_stair', -3.9, -1.6, 3.3, 0.0, -2.4, 3.6, 0.0);
  addUnderStairColliders('cellar_stair', 4.3, 6.5, -3.5, 0.0, -8.4, -3.6, -3.6);
  addUnderStairColliders('secret_stair', -10.8, -8.2, -4.0, 0.0, -8.4, -3.6, -3.6);
  addUnderStairColliders('attic_stair', 1.4, 3.6, -4.0, 3.6, -8.4, 7.2, 3.6);

  // Grand Staircase: solid side stringer wall (GF -> FF) + sculpted turned FF stairwell balustrades
  addBox(0.18, 3.55, 5.1, -1.55, 1.775, 0.05, mats.wallpaperGreen, true, 'stair_stringer_wall');
  addBalustrade(0.12, 1.0, 6.0, -1.55, 4.1, 0.5, mats.darkWood, 'railing');
  addBalustrade(2.4, 1.0, 0.12, -2.75, 4.1, 3.45, mats.darkWood, 'railing');
  addBalustrade(0.12, 1.0, 4.4, -4.0, 4.1, -0.2, mats.darkWood, 'railing');

  // Cellar Staircase: full-height walls from Basement (-3.6) up through Ground Floor sculpted rails
  addBox(0.18, 6.4, 5.0, 4.2, -0.4, -5.9, mats.wallpaperBrown, true, 'cellar_wall');
  addBox(0.18, 4.7, 5.0, 6.6, -1.25, -5.9, mats.darkWood, true, 'cellar_rail');
  addBalustrade(0.18, 1.1, 1.6, 6.6, 0.55, -9.2, mats.darkWood, 'cellar_rail');
  addBalustrade(2.3, 1.1, 0.16, 5.4, 0.55, -8.45, mats.darkWood, 'cellar_rail');

  // Attic Staircase: full-height enclosure walls (FF -> Attic) + Attic South stairwell guard rail
  addBox(0.16, 4.6, 4.6, 1.35, 5.9, -6.2, mats.darkWood, true, 'attic_rail');
  addBox(0.16, 4.6, 4.6, 3.65, 5.9, -6.2, mats.darkWood, true, 'attic_rail');
  addBalustrade(2.4, 1.0, 0.14, 2.5, 7.7, -3.95, mats.darkWood, 'attic_rail');

  // =========================================================================
  // 3. WALLS (GROUND FLOOR Y = 0 — INCLUDING WEST WING & CONSERVATORY)
  // =========================================================================
  addWallSegment(-22, 12, -12, 12, 0, wallHeight, mats.wallpaperBrown);
  addWallSegment(-12, 12, -4, 12, 0, wallHeight, mats.wallpaperBrown);
  addWallSegment(-4, 12, 4, 12, 0, wallHeight, mats.wallpaperGreen, { center: 0, width: 2.8, height: 2.7 });
  addWallSegment(4, 12, 12, 12, 0, wallHeight, mats.wallpaperBrown);
  addWallSegment(-22, -10, -12, -10, 0, wallHeight, mats.wallpaperBrown);
  addWallSegment(-12, -10, 12, -10, 0, wallHeight, mats.stoneWall);
  addWallSegment(-22, -10, -22, 12, 0, wallHeight, mats.wallpaperBrown);
  addWallSegment(-22, 2, -12, 2, 0, wallHeight, mats.wallpaperBrown, { center: -17, width: 1.4, height: 2.5 });
  // Split West boundary (x = -12) cleanly with Library and West Parlor doors
  addWallSegment(-12, -10, -12, 2, 0, wallHeight, mats.wallpaperBrown, { center: -2.6, width: 1.4, height: 2.5 });
  addWallSegment(-12, 2, -12, 12, 0, wallHeight, mats.wallpaperBrown, { center: 8.4, width: 1.4, height: 2.5 });
  // Split East boundary (x = 12) cleanly with Conservatory and Garden doors
  addWallSegment(12, -10, 12, 2, 0, wallHeight, mats.wallpaperGreen, { center: -3.6, width: 1.4, height: 2.5 });
  addWallSegment(12, 2, 12, 12, 0, wallHeight, mats.wallpaperGreen, { center: 6, width: 1.5, height: 2.6 });

  // East Conservatory perimeter (x: 12..20, z: -10..-2) with greenhouse glass panels
  addWallSegment(12, -10, 20, -10, 0, wallHeight, mats.stoneWall);
  addWallSegment(20, -10, 20, -2, 0, wallHeight, mats.stoneWall);
  addWallSegment(12, -2, 20, -2, 0, wallHeight, mats.stoneWall, { center: 16, width: 1.5, height: 2.5 });
  addBox(8.2, 0.16, 8.2, 16, 3.45, -6, mats.dirtyGlass, true, 'conservatory_roof');

  addWallSegment(-4, 4, -4, 12, 0, wallHeight, mats.wallpaperGreen, { center: 8, width: 1.4, height: 2.5 });
  addWallSegment(-4, -4, -4, 4, 0, wallHeight, mats.wallpaperGreen);
  addWallSegment(-4, -10, -4, -4, 0, wallHeight, mats.stoneWall);
  addWallSegment(4, 4, 4, 12, 0, wallHeight, mats.wallpaperGreen, { center: 8, width: 1.4, height: 2.5 });
  addWallSegment(4, -4, 4, 4, 0, wallHeight, mats.wallpaperGreen, { center: -1.5, width: 1.4, height: 2.5 });
  addWallSegment(4, -10, 4, -4, 0, wallHeight, mats.stoneWall);
  addWallSegment(-12, 4, -4, 4, 0, wallHeight, mats.wallpaperBrown, { center: -8, width: 1.4, height: 2.5 });
  addWallSegment(-4, 4, 4, 4, 0, wallHeight, mats.wallpaperGreen, { center: 0.4, width: 3.2, height: 2.8 });
  addWallSegment(4, 2, 12, 2, 0, wallHeight, mats.wallpaperBrown, { center: 8, width: 2.2, height: 2.6 });
  addWallSegment(-4, -4, 4, -4, 0, wallHeight, mats.stoneWall, { center: -0.2, width: 1.4, height: 2.5 });
  addWallSegment(-12, -4, -4, -4, 0, wallHeight, mats.wallpaperBrown, { center: -9.5, width: 2.6, height: 2.6 });
  // Secret stairwell walls extending from Basement (-3.6) through Ground Floor (+3.4)
  addBox(0.2, 7.0, 4.4, -10.9, -0.1, -6.2, mats.stoneWall, true, 'secret_stair_wall');
  addBox(0.2, 7.0, 4.4, -8.1, -0.1, -6.2, mats.stoneWall, true, 'secret_stair_wall');

  // =========================================================================
  // 4. WALLS (FIRST FLOOR Y = 3.6 — INCLUDING WEST WING GALLERY, SUITE, ARCHIVES)
  // =========================================================================
  addWallSegment(-22, 12, -12, 12, 3.6, wallHeight, mats.wallpaperBrown);
  addWallSegment(-12, 12, 12, 12, 3.6, wallHeight, mats.wallpaperBrown, { center: 0.5, width: 1.5, height: 2.5 });
  addWallSegment(-22, -10, 12, -10, 3.6, wallHeight, mats.wallpaperGreen);
  addWallSegment(-22, -10, -22, 12, 3.6, wallHeight, mats.wallpaperBrown);
  // Split FF x = -12 wall with West Wing Gallery door
  addWallSegment(-12, -10, -12, -4, 3.6, wallHeight, mats.wallpaperBrown);
  addWallSegment(-12, -4, -12, 2, 3.6, wallHeight, mats.wallpaperBrown, { center: -1.0, width: 1.4, height: 2.5 });
  addWallSegment(-12, 2, -12, 12, 3.6, wallHeight, mats.wallpaperBrown);
  addWallSegment(12, -10, 12, 12, 3.6, wallHeight, mats.wallpaperBrown);

  addWallSegment(-22, 2, -12, 2, 3.6, wallHeight, mats.wallpaperBrown, { center: -17, width: 1.4, height: 2.5 });
  addWallSegment(-22, -4, -12, -4, 3.6, wallHeight, mats.wallpaperGreen, { center: -17, width: 1.4, height: 2.5 });
  addWallSegment(-12, 2, -4, 2, 3.6, wallHeight, mats.wallpaperBrown, { center: -8, width: 1.4, height: 2.5 });
  addWallSegment(4, 2, 12, 2, 3.6, wallHeight, mats.wallpaperBrown, { center: 8, width: 1.4, height: 2.5 });
  addWallSegment(-12, -4, -4, -4, 3.6, wallHeight, mats.wallpaperGreen, { center: -8, width: 1.4, height: 2.5 });
  addWallSegment(4, -4, 12, -4, 3.6, wallHeight, mats.wallpaperGreen, { center: 8, width: 1.4, height: 2.5 });
  addWallSegment(-4, 2, -4, 12, 3.6, wallHeight, mats.wallpaperGreen);
  addWallSegment(4, 2, 4, 12, 3.6, wallHeight, mats.wallpaperGreen);
  addWallSegment(-4, -10, -4, -4, 3.6, wallHeight, mats.wallpaperGreen);
  addWallSegment(4, -10, 4, -4, 3.6, wallHeight, mats.wallpaperGreen);

  addBox(8.2, 1.0, 0.2, 0, 4.1, 15.4, mats.stoneWall, true, 'balcony_rail');
  addBox(0.2, 1.0, 3.5, -4, 4.1, 13.7, mats.stoneWall, true, 'balcony_rail');
  addBox(0.2, 1.0, 3.5, 4, 4.1, 13.7, mats.stoneWall, true, 'balcony_rail');

  // Dirty Windows with Curtains across Mansion Rooms
  addWindow(-8, 1.65, 11.86, Math.PI); // Guest Quarters South
  addWindow(-17, 1.65, 11.86, Math.PI); // West Parlor South
  addWindow(-21.86, 1.65, -4.0, Math.PI / 2); // Grand Library West
  addWindow(8, 1.65, 11.86, Math.PI); // Dining South
  addWindow(19.86, 1.65, -6.0, -Math.PI / 2); // Conservatory East
  addWindow(-8, 5.25, 11.86, Math.PI); // Master Bedroom
  addWindow(-17, 5.25, 11.86, Math.PI); // West Guest Suite
  addWindow(8, 5.25, 11.86, Math.PI); // East Bedroom
  addWindow(11.86, 5.25, -7, -Math.PI / 2); // Bathroom

  // =========================================================================
  // 5. EXPANDED ATTIC (24m x 14m) & BASEMENT WALLS (INCLUDING BOILER ROOM)
  // =========================================================================
  addBox(0.25, 2.8, 14, -12, 8.6, -3, mats.darkWood, true, 'attic_wall');
  addBox(0.25, 2.8, 14, 12, 8.6, -3, mats.darkWood, true, 'attic_wall');
  addBox(24, 2.8, 0.25, 0, 8.6, 4, mats.darkWood, true, 'attic_wall');
  addBox(24, 2.8, 0.25, 0, 8.6, -10, mats.darkWood, true, 'attic_wall');
  // Attic interior timber divider with open passage at z = -2.0
  addWallSegment(-3.5, -10, -3.5, 4, 7.2, 2.6, mats.darkWood, { center: -2.0, width: 1.8, height: 2.3 });
  addBox(24, 0.25, 0.25, 0, 9.25, -2.5, mats.darkWood, false);
  addBox(24, 0.25, 0.25, 0, 9.25, -6.5, mats.darkWood, false);

  addWallSegment(0, -10, 12, -10, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(12, -10, 12, 11.5, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(-12, 11.5, 12, 11.5, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(0, -10, 0, 4, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(0, 4, 0, 11.5, -3.6, wallHeight, mats.stoneWall, { center: 8.0, width: 1.5, height: 2.5 });
  addWallSegment(0, 2, 12, 2, -3.6, wallHeight, mats.stoneWall, { center: 8.5, width: 1.5, height: 2.5 });

  // Basement Boiler & Wine Cellar (x: -12..0, z: 4..11.5)
  addWallSegment(-12, 4, 0, 4, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(-12, 4, -12, 11.5, -3.6, wallHeight, mats.stoneWall);

  // Basement Secret Vault Room (x: -12..-1, z: -10..4)
  addWallSegment(-12, -10, -1, -10, -3.6, wallHeight, mats.stoneWall, { center: -2.2, width: 2.0, height: 2.5 });
  addWallSegment(-12, -10, -12, 4, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(-1, -10, -1, 4, -3.6, wallHeight, mats.stoneWall);

  // Underground Exit Tunnel (x: -4..0, z: -18..-10)
  addWallSegment(-4, -18, -4, -10, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(0, -18, 0, -10, -3.6, wallHeight, mats.stoneWall);
  addWallSegment(-4, -18, 0, -18, -3.6, wallHeight, mats.stoneWall);

  // =========================================================================
  // 6. ENLARGED GARDEN FENCE, GAZEBO, TREES & MOONLIT NIGHT EXTERIOR
  // =========================================================================
  const addIronFence = (w: number, h: number, d: number, x: number, y: number, z: number, colliderId: string) => {
    const alongX = w >= d;
    const len = alongX ? w : d;
    const fg = new THREE.Group();
    fg.position.set(x, 0, z);

    const railBot = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? len : 0.05, 0.05, alongX ? 0.05 : len),
      mats.rustedIron
    );
    railBot.position.y = 0.22;
    const railTop = railBot.clone();
    railTop.position.y = h - 0.18;
    fg.add(railBot, railTop);

    const picketGeo = new THREE.CylinderGeometry(0.016, 0.018, h - 0.14, 8);
    const spearGeo = new THREE.ConeGeometry(0.026, 0.11, 6);
    const picketCount = Math.max(4, Math.floor(len / 0.34));
    for (let i = 0; i <= picketCount; i++) {
      const off = -len * 0.5 + (len * i) / picketCount;
      const p = new THREE.Mesh(picketGeo, mats.rustedIron);
      p.position.set(alongX ? off : 0, (h - 0.14) * 0.5, alongX ? 0 : off);
      const spear = new THREE.Mesh(spearGeo, mats.rustedIron);
      spear.position.set(alongX ? off : 0, h - 0.02, alongX ? 0 : off);
      fg.add(p, spear);
    }
    root.add(fg);
    colliders.push({
      id: colliderId,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      active: true,
    });
  };

  addIronFence(8.2, 1.8, 0.2, 24, 0.9, -10, 'garden_fence');
  addIronFence(16.2, 1.8, 0.2, 20, 0.9, 14, 'garden_fence');
  addIronFence(0.2, 1.8, 24.2, 28, 0.9, 2, 'garden_fence');

  addBox(0.6, 2.2, 0.6, -4.2, 1.1, 21.5, mats.stoneWall, true, 'driveway_pillar');
  addBox(0.6, 2.2, 0.6, 4.2, 1.1, 21.5, mats.stoneWall, true, 'driveway_pillar');
  [-4.2, 4.2].forEach((px) => {
    const cap = new THREE.Mesh(createBeveledBoxGeometry(0.74, 0.12, 0.74, 0.03, 0.015), mats.stoneWall);
    cap.position.set(px, 2.24, 21.5);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), mats.stoneWall);
    finial.position.set(px, 2.44, 21.5);
    root.add(cap, finial);
  });
  addIronFence(0.2, 1.4, 9.5, -4.2, 0.7, 16.8, 'driveway_fence');
  addIronFence(0.2, 1.4, 9.5, 4.2, 0.7, 16.8, 'driveway_fence');

  const wellGroup = new THREE.Group();
  wellGroup.position.set(18.5, 0, 1.5);
  const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.85, 20), mats.stoneWall);
  wellBase.position.y = 0.425;
  const wellRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 10, 24), mats.stoneWall);
  wellRim.rotation.x = Math.PI / 2;
  wellRim.position.y = 0.84;
  const wellCover = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 20), mats.darkWood);
  wellCover.position.y = 0.875;
  const wellPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.5, 12), mats.darkWood);
  wellPostL.position.set(-0.85, 1.2, 0);
  const wellPostR = wellPostL.clone();
  wellPostR.position.x = 0.85;
  const wellWinch = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.78, 12), mats.oakFurniture);
  wellWinch.rotation.z = Math.PI / 2;
  wellWinch.position.set(0, 1.55, 0);
  const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.78, 8), mats.darkWood);
  wellRoof.position.y = 2.18;
  wellGroup.add(wellBase, wellRim, wellCover, wellPostL, wellPostR, wellWinch, wellRoof);
  root.add(wellGroup);
  colliders.push({ id: 'well', minX: 17.5, maxX: 19.5, minZ: 0.5, maxZ: 2.5, minY: -0.2, maxY: 2.5, active: true });

  // Garden Gazebo with turned stone pedestal table (item spawn at 24.5, 0.86, 5.5)
  const gazGroup = new THREE.Group();
  gazGroup.position.set(24.5, 0, 5.5);
  const gazFloor = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.42, 0.14, 12), mats.stoneWall);
  gazFloor.position.y = 0.07;
  const gazPedestal = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.48, 0.0),
        new THREE.Vector2(0.45, 0.08),
        new THREE.Vector2(0.24, 0.2),
        new THREE.Vector2(0.18, 0.42),
        new THREE.Vector2(0.26, 0.6),
        new THREE.Vector2(0.58, 0.68),
        new THREE.Vector2(0.58, 0.73),
        new THREE.Vector2(0.0, 0.73),
      ],
      20
    ),
    mats.stoneWall
  );
  gazPedestal.position.y = 0.13;
  const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(2.58, 1.15, 12), mats.darkWood);
  gazRoof.position.y = 3.15;
  const gazFinial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mats.tarnishedBrass);
  gazFinial.position.y = 3.74;
  gazGroup.add(gazFloor, gazPedestal, gazRoof, gazFinial);
  [
    [-1.65, -1.65],
    [1.65, -1.65],
    [-1.65, 1.65],
    [1.65, 1.65],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.092, 2.55, 12), mats.darkWood);
    p.position.set(px, 1.38, pz);
    const pCap = new THREE.Mesh(createBeveledBoxGeometry(0.24, 0.1, 0.24, 0.03, 0.012), mats.stoneWall);
    pCap.position.set(px, 2.6, pz);
    gazGroup.add(p, pCap);
    colliders.push({
      id: 'gazebo_post',
      minX: 24.5 + px - 0.12,
      maxX: 24.5 + px + 0.12,
      minZ: 5.5 + pz - 0.12,
      maxZ: 5.5 + pz + 0.12,
      minY: 0,
      maxY: 2.6,
      active: true,
    });
  });
  root.add(gazGroup);
  colliders.push({ id: 'gazebo_table', minX: 23.85, maxX: 25.15, minZ: 4.85, maxZ: 6.15, minY: 0, maxY: 0.9, active: true });

  const addDeadTree = (x: number, z: number, scale = 1) => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    t.rotation.y = (x * 1.3 + z * 0.7) % (Math.PI * 2);

    const trunkGeo = createTaperedBranchGeo(
      [
        new THREE.Vector3(0, -0.05, 0),
        new THREE.Vector3(0.08 * scale, 1.1 * scale, -0.05 * scale),
        new THREE.Vector3(-0.09 * scale, 2.3 * scale, 0.08 * scale),
        new THREE.Vector3(0.04 * scale, 3.6 * scale, 0.02 * scale),
      ],
      0.34 * scale,
      0.11 * scale,
      14,
      10
    );
    const trunk = new THREE.Mesh(trunkGeo, mats.darkWood);
    trunk.castShadow = castShadows;
    t.add(trunk);

    const branches: Array<[THREE.Vector3[], number, number]> = [
      [
        [
          new THREE.Vector3(-0.04 * scale, 2.0 * scale, 0.05 * scale),
          new THREE.Vector3(0.45 * scale, 2.65 * scale, 0.25 * scale),
          new THREE.Vector3(0.98 * scale, 3.35 * scale, 0.42 * scale),
          new THREE.Vector3(1.32 * scale, 3.85 * scale, 0.18 * scale),
        ],
        0.13 * scale,
        0.022 * scale,
      ],
      [
        [
          new THREE.Vector3(-0.06 * scale, 2.3 * scale, 0.02 * scale),
          new THREE.Vector3(-0.48 * scale, 2.9 * scale, -0.26 * scale),
          new THREE.Vector3(-0.95 * scale, 3.5 * scale, -0.45 * scale),
          new THREE.Vector3(-1.18 * scale, 4.05 * scale, -0.28 * scale),
        ],
        0.11 * scale,
        0.02 * scale,
      ],
      [
        [
          new THREE.Vector3(0.02 * scale, 2.9 * scale, 0.04 * scale),
          new THREE.Vector3(0.18 * scale, 3.55 * scale, -0.38 * scale),
          new THREE.Vector3(0.32 * scale, 4.25 * scale, -0.68 * scale),
        ],
        0.08 * scale,
        0.016 * scale,
      ],
      [
        [
          new THREE.Vector3(0.55 * scale, 2.8 * scale, 0.28 * scale),
          new THREE.Vector3(0.85 * scale, 3.15 * scale, 0.72 * scale),
        ],
        0.055 * scale,
        0.014 * scale,
      ],
    ];
    for (const [pts, r0, r1] of branches) {
      const bm = new THREE.Mesh(createTaperedBranchGeo(pts, r0, r1, 10, 7), mats.darkWood);
      bm.castShadow = castShadows;
      t.add(bm);
    }
    // Twisted root flares
    for (let ri = 0; ri < 4; ri++) {
      const ra = (ri / 4) * Math.PI * 2 + 0.4;
      const rootFlare = new THREE.Mesh(
        createTaperedBranchGeo(
          [
            new THREE.Vector3(Math.cos(ra) * 0.12 * scale, 0.35 * scale, Math.sin(ra) * 0.12 * scale),
            new THREE.Vector3(Math.cos(ra) * 0.36 * scale, 0.04 * scale, Math.sin(ra) * 0.36 * scale),
            new THREE.Vector3(Math.cos(ra) * 0.56 * scale, -0.04 * scale, Math.sin(ra) * 0.56 * scale),
          ],
          0.11 * scale,
          0.025 * scale,
          6,
          6
        ),
        mats.darkWood
      );
      t.add(rootFlare);
    }

    root.add(t);
    colliders.push({ id: 'tree', minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4, minY: -0.2, maxY: 3.5, active: true });
  };
  addDeadTree(25.2, -7.2, 1.1);
  addDeadTree(19.6, 10.6, 0.95);
  addDeadTree(-7.5, 16.5, 1.2);
  addDeadTree(7.8, 17.2, 1.15);

  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x9eb2bf })
  );
  moonMesh.position.set(22, 26, 38);
  root.add(moonMesh);

  // Subtle weathered creaking floorboard patches (blends naturally into wood floors)
  const creakPlankMat = mats.darkWood.clone();
  creakPlankMat.polygonOffset = true;
  creakPlankMat.polygonOffsetFactor = -2;
  creakPlankMat.polygonOffsetUnits = -2;
  for (let zi = 0; zi < CREAKING_FLOOR_ZONES.length; zi++) {
    const cz = CREAKING_FLOOR_ZONES[zi];
    const w = cz.maxX - cz.minX;
    const d = cz.maxZ - cz.minZ;
    const czMid = (cz.minZ + cz.maxZ) * 0.5;
    const plankCount = 5;
    const plankW = w / plankCount;
    for (let pi = 0; pi < plankCount; pi++) {
      const px = cz.minX + plankW * (pi + 0.5);
      const tilt = ((zi * 7 + pi * 3) % 5 - 2) * 0.004;
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(plankW * 0.92, 0.016, d * 0.94),
        creakPlankMat
      );
      plank.position.set(px, cz.y + 0.012 + (pi % 2) * 0.002, czMid);
      plank.rotation.z = tilt;
      plank.receiveShadow = true;
      root.add(plank);
    }
  }

  // Backyard Garden Shed at (22.0, 0, -7.0) with South doorway facing -4.4
  const shedGroup = new THREE.Group();
  shedGroup.position.set(22.0, 0, -7.0);
  const shedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 2.4), mats.darkWood);
  shedFloor.position.y = 0.04;
  const shedRoofL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 2.7), mats.rustedIron);
  shedRoofL.position.set(-0.68, 2.42, 0);
  shedRoofL.rotation.z = 0.34;
  const shedRoofR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 2.7), mats.rustedIron);
  shedRoofR.position.set(0.68, 2.42, 0);
  shedRoofR.rotation.z = -0.34;
  const shedShelf = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.45), mats.oakFurniture);
  shedShelf.position.set(0, 0.95, -0.82);
  shedGroup.add(shedFloor, shedRoofL, shedRoofR, shedShelf);
  root.add(shedGroup);
  // Shed walls (North back, West, East, South doorway jambs)
  addBox(2.6, 2.3, 0.14, 22.0, 1.15, -8.13, mats.darkWood, true, 'shed_wall_n', true);
  addBox(0.14, 2.3, 2.4, 20.77, 1.15, -7.0, mats.darkWood, true, 'shed_wall_w', true);
  addBox(0.14, 2.3, 2.4, 23.23, 1.15, -7.0, mats.darkWood, true, 'shed_wall_e', true);
  addBox(0.65, 2.3, 0.14, 21.02, 1.15, -5.87, mats.darkWood, true, 'shed_wall_sw', true);
  addBox(0.65, 2.3, 0.14, 22.98, 1.15, -5.87, mats.darkWood, true, 'shed_wall_se', true);
  addBox(1.3, 0.45, 0.14, 22.0, 2.08, -5.87, mats.darkWood, false);

  // Backyard Child's Playhouse at (14.6, 0, 10.5) with North doorway facing +7.8
  const playGroup = new THREE.Group();
  playGroup.position.set(14.6, 0, 10.5);
  const playFloor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 2.1), mats.oakFurniture);
  playFloor.position.y = 0.04;
  const playRoofL = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 2.35), mats.planksBarricade);
  playRoofL.position.set(-0.62, 2.12, 0);
  playRoofL.rotation.z = 0.36;
  const playRoofR = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 2.35), mats.planksBarricade);
  playRoofR.position.set(0.62, 2.12, 0);
  playRoofR.rotation.z = -0.36;
  const playCrate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), mats.oakFurniture);
  playCrate.position.set(-0.55, 0.3, 0.55);
  playGroup.add(playFloor, playRoofL, playRoofR, playCrate);
  root.add(playGroup);
  // Playhouse walls (South back, West, East, North doorway jambs)
  addBox(2.3, 1.95, 0.14, 14.6, 0.98, 11.48, mats.planksBarricade, true, 'playhouse_wall_s', true);
  addBox(0.14, 1.95, 2.1, 13.52, 0.98, 10.5, mats.planksBarricade, true, 'playhouse_wall_w', true);
  addBox(0.14, 1.95, 2.1, 15.68, 0.98, 10.5, mats.planksBarricade, true, 'playhouse_wall_e', true);
  addBox(0.55, 1.95, 0.14, 13.73, 0.98, 9.52, mats.planksBarricade, true, 'playhouse_wall_nw', true);
  addBox(0.55, 1.95, 0.14, 15.47, 0.98, 9.52, mats.planksBarricade, true, 'playhouse_wall_ne', true);
  addBox(1.2, 0.35, 0.14, 14.6, 1.78, 9.52, mats.planksBarricade, false);

  // =========================================================================
  // 7. REALISTIC PANELED DOORS WITH HANDLES & PADLOCKS
  // =========================================================================
  for (const def of DOOR_DEFS) {
    const pivot = new THREE.Group();
    const hingeOffset = -def.width / 2;
    if (def.axis === 'x') {
      pivot.position.set(def.x + hingeOffset, def.y, def.z);
    } else {
      pivot.position.set(def.x, def.y, def.z + hingeOffset);
    }

    const panel = new THREE.Mesh(
      createBeveledBoxGeometry(
        def.axis === 'x' ? def.width : 0.08,
        def.height,
        def.axis === 'x' ? 0.08 : def.width,
        0.015,
        0.008,
        2
      ),
      def.lockedKey ? mats.darkWood : mats.mahoganyFurniture
    );
    panel.castShadow = castShadows;
    panel.receiveShadow = true;
    if (def.axis === 'x') {
      panel.position.set(def.width / 2, def.height / 2, 0);
    } else {
      panel.position.set(0, def.height / 2, def.width / 2);
    }

    // Recessed decorative beveled Victorian door panels
    const moldingMat = def.lockedKey ? mats.oakFurniture : mats.darkWood;
    [0.68, 1.78].forEach((py, idx) => {
      const mH = idx === 0 ? 0.72 : 0.95;
      const inset = new THREE.Mesh(
        createBeveledBoxGeometry(
          def.axis === 'x' ? def.width * 0.66 : 0.1,
          mH,
          def.axis === 'x' ? 0.1 : def.width * 0.66,
          0.02,
          0.01,
          2
        ),
        moldingMat
      );
      if (def.axis === 'x') inset.position.set(def.width / 2, py, 0);
      else inset.position.set(0, py, def.width / 2);
      pivot.add(inset);
    });

    // Brass backplate & sculpted curved lever handles on both sides
    const lockPlate = new THREE.Mesh(
      createBeveledBoxGeometry(
        def.axis === 'x' ? 0.065 : 0.095,
        0.22,
        def.axis === 'x' ? 0.095 : 0.065,
        0.02,
        0.006
      ),
      def.lockedKey ? mats.rustedIron : mats.tarnishedBrass
    );
    const leverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0.055),
      new THREE.Vector3(-0.085, -0.005, 0.062),
      new THREE.Vector3(-0.115, -0.014, 0.056),
    ]);
    const leverGeo = new THREE.TubeGeometry(leverCurve, 12, 0.01, 8, false);
    const leverFront = new THREE.Mesh(leverGeo, mats.tarnishedBrass);
    const leverBack = new THREE.Mesh(leverGeo, mats.tarnishedBrass);
    leverBack.scale.z = -1;
    if (def.axis === 'x') {
      lockPlate.position.set(def.width - 0.16, 1.02, 0);
      leverFront.position.set(def.width - 0.16, 1.05, 0.02);
      leverBack.position.set(def.width - 0.16, 1.05, -0.02);
    } else {
      lockPlate.position.set(0, 1.02, def.width - 0.16);
      leverFront.rotation.y = -Math.PI / 2;
      leverBack.rotation.y = -Math.PI / 2;
      leverFront.position.set(0.02, 1.05, def.width - 0.16);
      leverBack.position.set(-0.02, 1.05, def.width - 0.16);
    }

    panel.userData = {
      interactive: {
        id: def.id,
        kind: 'door',
        mesh: panel,
        prompt: def.lockedKey ? `Locked: ${def.label}` : `Open ${def.label}`,
      } satisfies InteractiveTarget,
    };
    setLayerRecursive(panel, 1);
    interactables.push(panel);

    pivot.add(panel, lockPlate, leverFront, leverBack);
    root.add(pivot);

    const collider: BoxCollider = {
      id: `col_${def.id}`,
      minX: def.axis === 'x' ? def.x - def.width / 2 : def.x - 0.12,
      maxX: def.axis === 'x' ? def.x + def.width / 2 : def.x + 0.12,
      minZ: def.axis === 'x' ? def.z - 0.12 : def.z - def.width / 2,
      maxZ: def.axis === 'x' ? def.z + 0.12 : def.z + def.width / 2,
      minY: def.y,
      maxY: def.y + def.height,
      active: true,
    };
    colliders.push(collider);

    const obb: OrientedDoorCollider = {
      id: `obb_${def.id}`,
      hingeX: pivot.position.x,
      hingeZ: pivot.position.z,
      minY: def.y,
      maxY: def.y + def.height,
      localMinX: def.axis === 'x' ? 0 : -0.06,
      localMaxX: def.axis === 'x' ? def.width : 0.06,
      localMinZ: def.axis === 'x' ? -0.06 : 0,
      localMaxZ: def.axis === 'x' ? 0.06 : def.width,
      angle: 0,
      active: true,
    };
    doorColliders.push(obb);

    doors.set(def.id, {
      id: def.id,
      pivot,
      collider,
      obb,
      isOpen: false,
      targetAngle: 0,
      currentAngle: 0,
      lockedKey: def.lockedKey,
      unlocked: !def.lockedKey,
      label: def.label,
      swingDir: def.swingDir,
    });
  }

  // =========================================================================
  // 8. DETAILED HIDING SPOTS (Wardrobes, Four-Poster Beds, Dark Crate Alcoves)
  // =========================================================================
  for (const h of HIDING_SPOTS) {
    const g = new THREE.Group();
    g.position.set(h.x, h.y, h.z);
    g.rotation.y = h.rotY;

    if (h.type === 'wardrobe') {
      const plinth = new THREE.Mesh(createBeveledBoxGeometry(1.24, 0.13, 0.85, 0.03, 0.012), mats.darkWood);
      plinth.position.y = 0.065;
      const body = new THREE.Mesh(createBeveledBoxGeometry(1.16, 2.08, 0.78, 0.03, 0.012), mats.mahoganyFurniture);
      body.position.y = 1.14;
      body.castShadow = castShadows;
      const crown = new THREE.Mesh(createBeveledBoxGeometry(1.3, 0.15, 0.9, 0.04, 0.018), mats.darkWood);
      crown.position.y = 2.24;
      const doorLeft = new THREE.Mesh(createBeveledBoxGeometry(0.52, 1.9, 0.05, 0.02, 0.01), mats.oakFurniture);
      doorLeft.position.set(-0.27, 1.14, 0.4);
      const doorRight = doorLeft.clone();
      doorRight.position.x = 0.27;
      const brassKnobL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), mats.tarnishedBrass);
      brassKnobL.position.set(-0.07, 1.12, 0.44);
      const brassKnobR = brassKnobL.clone();
      brassKnobR.position.x = 0.07;
      g.add(plinth, body, crown, doorLeft, doorRight, brassKnobL, brassKnobR);

      body.userData = {
        interactive: {
          id: h.id,
          kind: 'hiding',
          mesh: body,
          prompt: `Hide in ${h.label}`,
          data: { spot: h },
        } satisfies InteractiveTarget,
      };
      setLayerRecursive(body, 1);
      interactables.push(body);
      const wCos = Math.abs(Math.cos(h.rotY));
      const wSin = Math.abs(Math.sin(h.rotY));
      const wHalfX = 0.61 * wCos + 0.42 * wSin;
      const wHalfZ = 0.61 * wSin + 0.42 * wCos;
      colliders.push({
        id: `col_${h.id}`,
        minX: h.x - wHalfX,
        maxX: h.x + wHalfX,
        minZ: h.z - wHalfZ,
        maxZ: h.z + wHalfZ,
        minY: h.y,
        maxY: h.y + 2.35,
        active: true,
      });
    } else if (h.type === 'bed') {
      // 4 turned wooden bedposts + spring frame + rounded quilted mattress + draped blanket + soft pillows
      [
        [-0.66, -0.98, 1.25],
        [0.66, -0.98, 1.25],
        [-0.66, 0.98, 0.82],
        [0.66, 0.98, 0.82],
      ].forEach(([px, pz, ph]) => {
        const post = new THREE.Mesh(bedPostGeo, mats.darkWood);
        post.scale.set(1, ph, 1);
        post.position.set(px, 0, pz);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), mats.tarnishedBrass);
        finial.position.set(px, ph + 0.03, pz);
        g.add(post, finial);
      });
      const frame = new THREE.Mesh(createBeveledBoxGeometry(1.38, 0.1, 2.04, 0.03, 0.012), mats.darkWood);
      frame.position.y = 0.48;
      const mattress = new THREE.Mesh(createBeveledBoxGeometry(1.3, 0.21, 1.94, 0.1, 0.03, 3), mats.porcelain);
      mattress.position.y = 0.62;
      const blanket = new THREE.Mesh(createBeveledBoxGeometry(1.34, 0.15, 1.28, 0.09, 0.025, 3), mats.fabricBed);
      blanket.position.set(0, 0.68, 0.34);
      const headboard = new THREE.Mesh(createBeveledBoxGeometry(1.32, 0.66, 0.08, 0.14, 0.018, 3), mats.mahoganyFurniture);
      headboard.position.set(0, 0.82, -0.98);
      const pillow1 = new THREE.Mesh(createBeveledBoxGeometry(0.52, 0.11, 0.34, 0.11, 0.032, 3), mats.paperNote);
      pillow1.position.set(-0.32, 0.76, -0.74);
      pillow1.rotation.x = 0.12;
      const pillow2 = pillow1.clone();
      pillow2.position.x = 0.32;
      g.add(frame, mattress, blanket, headboard, pillow1, pillow2);

      mattress.userData = {
        interactive: {
          id: h.id,
          kind: 'hiding',
          mesh: mattress,
          prompt: `Hide ${h.label}`,
          data: { spot: h },
        } satisfies InteractiveTarget,
      };
      setLayerRecursive(mattress, 1);
      interactables.push(mattress);
      const bCos = Math.abs(Math.cos(h.rotY));
      const bSin = Math.abs(Math.sin(h.rotY));
      const bHalfX = 0.72 * bCos + 1.04 * bSin;
      const bHalfZ = 0.72 * bSin + 1.04 * bCos;
      colliders.push({
        id: `col_${h.id}`,
        minX: h.x - bHalfX,
        maxX: h.x + bHalfX,
        minZ: h.z - bHalfZ,
        maxZ: h.z + bHalfZ,
        minY: h.y,
        maxY: h.y + 1.25,
        active: true,
      });
    } else {
      // Dark Wooden Crate Alcove
      const c1 = new THREE.Mesh(createBeveledBoxGeometry(0.92, 1.18, 0.92, 0.025, 0.014), mats.planksBarricade);
      c1.position.set(-0.92, 0.59, 0.22);
      const c2 = new THREE.Mesh(createBeveledBoxGeometry(0.84, 0.96, 0.84, 0.025, 0.014), mats.oakFurniture);
      c2.position.set(0.95, 0.48, 0.3);
      const hidePad = new THREE.Mesh(createBeveledBoxGeometry(0.9, 0.06, 0.9, 0.04, 0.01), mats.basementFloor);
      hidePad.position.set(0, 0.03, 0);
      g.add(c1, c2, hidePad);

      colliders.push({
        id: `col_${h.id}_c1`,
        minX: h.x - 0.92 - 0.46,
        maxX: h.x - 0.92 + 0.46,
        minZ: h.z + 0.22 - 0.46,
        maxZ: h.z + 0.22 + 0.46,
        minY: h.y,
        maxY: h.y + 1.18,
        active: true,
      });
      colliders.push({
        id: `col_${h.id}_c2`,
        minX: h.x + 0.95 - 0.42,
        maxX: h.x + 0.95 + 0.42,
        minZ: h.z + 0.3 - 0.42,
        maxZ: h.z + 0.3 + 0.42,
        minY: h.y,
        maxY: h.y + 0.96,
        active: true,
      });

      hidePad.userData = {
        interactive: {
          id: h.id,
          kind: 'hiding',
          mesh: hidePad,
          prompt: `Crouch in ${h.label}`,
          data: { spot: h },
        } satisfies InteractiveTarget,
      };
      setLayerRecursive(hidePad, 1);
      interactables.push(hidePad);
    }

    root.add(g);
  }

  // =========================================================================
  // 9. REALISTIC INTERACTIVE DRAWERS, DESKS, CABINETS & TRUNKS
  // =========================================================================
  for (const c of CONTAINER_DEFS) {
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = c.rotY;

    // 4 turned bun legs + beveled cabinet body + beveled countertop + brass ring pull
    const body = new THREE.Mesh(createBeveledBoxGeometry(1.12, 0.72, 0.6, 0.03, 0.012), mats.oakFurniture);
    body.position.y = 0.44;
    body.castShadow = castShadows;
    body.receiveShadow = true;

    const topSlab = new THREE.Mesh(createBeveledBoxGeometry(1.2, 0.065, 0.68, 0.035, 0.015), mats.mahoganyFurniture);
    topSlab.position.y = 0.83;

    [
      [-0.48, 0, -0.23],
      [0.48, 0, -0.23],
      [-0.48, 0, 0.23],
      [0.48, 0, 0.23],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(bunFootGeo, mats.darkWood);
      leg.position.set(lx, ly, lz);
      g.add(leg);
    });

    const drawer = new THREE.Mesh(createBeveledBoxGeometry(0.94, 0.16, 0.52, 0.02, 0.008), mats.darkWood);
    drawer.position.set(0, 0.61, 0.08);
    const pullPlate = new THREE.Mesh(createBeveledBoxGeometry(0.1, 0.048, 0.018, 0.015, 0.004), mats.tarnishedBrass);
    pullPlate.position.set(0, 0, 0.27);
    const pullRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0055, 8, 16), mats.tarnishedBrass);
    pullRing.position.set(0, -0.02, 0.285);
    drawer.add(pullPlate, pullRing);

    drawer.userData = {
      interactive: {
        id: c.id,
        kind: 'container',
        mesh: drawer,
        prompt: `Open ${c.label}`,
      } satisfies InteractiveTarget,
    };
    setLayerRecursive(drawer, 1);
    interactables.push(drawer);

    g.add(body, topSlab, drawer);
    root.add(g);

    const cCos = Math.abs(Math.cos(c.rotY));
    const cSin = Math.abs(Math.sin(c.rotY));
    const cHalfX = 0.60 * cCos + 0.38 * cSin;
    const cHalfZ = 0.60 * cSin + 0.38 * cCos;
    colliders.push({
      id: `col_${c.id}`,
      minX: c.x - cHalfX,
      maxX: c.x + cHalfX,
      minZ: c.z - cHalfZ,
      maxZ: c.z + cHalfZ,
      minY: c.y,
      maxY: c.y + 0.90,
      active: true,
    });

    containers.set(c.id, {
      id: c.id,
      label: c.label,
      drawerMesh: drawer,
      isOpen: false,
      openProgress: 0,
      containedItem: null,
      itemMesh: null,
      tier: c.tier,
    });
  }

  // =========================================================================
  // 10. REALISTIC HOUSEHOLD OBJECTS & ROOM IDENTITIES
  // =========================================================================

  // --- Guest Quarters: Table lamp on desk ---
  addTableLamp(-5.8, 0.86, 10.85);

  // --- Foyer: Hanging Wrought-Iron Chandelier with Curved Scroll Arms ---
  const chand = new THREE.Group();
  chand.position.set(0, 3.0, 8.0);
  for (let li = 0; li < 6; li++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12), mats.rustedIron);
    link.position.y = 0.06 + li * 0.042;
    if (li % 2 === 1) link.rotation.y = Math.PI / 2;
    chand.add(link);
  }
  const chandHub = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.08),
        new THREE.Vector2(0.075, -0.04),
        new THREE.Vector2(0.055, 0.02),
        new THREE.Vector2(0.08, 0.08),
        new THREE.Vector2(0.025, 0.14),
      ],
      14
    ),
    mats.rustedIron
  );
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.028, 10, 28), mats.rustedIron);
  ring.rotation.x = Math.PI / 2;
  chand.add(chandHub, ring);
  const scrollArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, -0.02, 0),
    new THREE.Vector3(0.28, -0.1, 0),
    new THREE.Vector3(0.54, 0.0, 0),
  ]);
  const scrollArmGeo = new THREE.TubeGeometry(scrollArmCurve, 12, 0.012, 8, false);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arm = new THREE.Mesh(scrollArmGeo, mats.rustedIron);
    arm.rotation.y = a;
    const bobeche = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.025, 0.022, 12), mats.tarnishedBrass);
    bobeche.position.set(Math.cos(a) * 0.55, 0.01, Math.sin(a) * 0.55);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.14, 12), mats.porcelain);
    candle.position.set(Math.cos(a) * 0.55, 0.085, Math.sin(a) * 0.55);
    chand.add(arm, bobeche, candle);
  }
  root.add(chand);

  // --- Living Room: Beveled Stone Fireplace, Carved Mantel, Split Logs & Embers ---
  const fp = new THREE.Group();
  fp.position.set(-11.45, 0, -0.5);
  const fpHearth = new THREE.Mesh(createBeveledBoxGeometry(1.02, 0.1, 2.55, 0.03, 0.015), mats.stoneWall);
  fpHearth.position.set(0.06, 0.05, 0);
  const fpMantel = new THREE.Mesh(createBeveledBoxGeometry(0.85, 1.45, 2.25, 0.03, 0.016), mats.stoneWall);
  fpMantel.position.y = 0.725;
  const fpShelf = new THREE.Mesh(createBeveledBoxGeometry(0.98, 0.12, 2.48, 0.04, 0.018), mats.darkWood);
  fpShelf.position.y = 1.48;
  const fpChimney = new THREE.Mesh(createBeveledBoxGeometry(0.68, 1.95, 1.4, 0.03, 0.015), mats.stoneWall);
  fpChimney.position.y = 2.45;
  const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.092, 0.72, 12), mats.darkWood);
  log1.rotation.x = Math.PI / 2;
  log1.position.set(0.32, 0.14, 0);
  const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.64, 12), mats.darkWood);
  log2.rotation.x = Math.PI / 2 - 0.18;
  log2.rotation.z = 0.22;
  log2.position.set(0.34, 0.21, 0.08);
  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x3a1408, emissive: 0x8a2408, emissiveIntensity: 0.85 })
  );
  ember.scale.set(0.8, 0.5, 1.25);
  ember.position.set(0.34, 0.14, 0.02);
  fp.add(fpHearth, fpMantel, fpShelf, fpChimney, log1, log2, ember);
  root.add(fp);
  colliders.push({ id: 'fireplace', minX: -11.9, maxX: -10.8, minZ: -1.7, maxZ: 0.7, minY: 0, maxY: 2.5, active: true });

  // Living room sculpted coffee table + full Victorian Sofa with 360-degree walkable aisles
  addSculptedTable(-8.0, 0, -1.5, 1.15, 0.76, 2.0, mats.mahoganyFurniture, 'living_table');
  addBottle(-8.2, 0.76, -1.95, 0.28);
  addTableLamp(-7.6, 0.76, -1.05);
  addSofa(-5.9, 0, -1.5, -Math.PI / 2, 2.0, 'living_sofa');

  // --- Grand Library (West Wing GF: x: -22..-12, z: -10..2) ---
  addBox(0.55, 2.5, 4.6, -21.55, 1.25, -3.2, mats.mahoganyFurniture, true, 'lib_bookshelf_w');
  addBox(4.2, 2.5, 0.55, -16.5, 1.25, -9.55, mats.mahoganyFurniture, true, 'lib_bookshelf_n');
  addSculptedTable(-17.0, 0, -4.2, 1.8, 0.815, 1.05, mats.mahoganyFurniture, 'library_table');
  addTableLamp(-16.4, 0.815, -4.2);
  addChair(-17.0, 0, -5.05, 0.1, true);
  addChair(-17.0, 0, -3.35, Math.PI - 0.1, true);

  // --- West Parlor (West Wing GF: x: -22..-12, z: 2..12) ---
  addSculptedTable(-17.0, 0, 4.6, 1.3, 0.59, 0.9, mats.mahoganyFurniture, 'parlor_table');
  addSofa(-17.0, 0, 6.8, 0, 2.1, 'parlor_sofa');

  // --- Storage Room Oak Shelf (item spawn at -2.6, 0.88, -8.8) ---
  addBox(1.4, 0.88, 0.65, -2.6, 0.44, -8.8, mats.oakFurniture, true, 'storage_shelf');

  // --- Dining Room: Sculpted Banquet Table, 6 Sculpted Chairs, Lathe Plates, Bottles & Candelabra ---
  addSculptedTable(8.0, 0, 6.2, 1.8, 0.815, 4.2, mats.mahoganyFurniture, 'dining_table');

  const plateGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.005),
      new THREE.Vector2(0.09, 0.005),
      new THREE.Vector2(0.115, 0.012),
      new THREE.Vector2(0.165, 0.026),
      new THREE.Vector2(0.17, 0.022),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.0, 0.0),
    ],
    22
  );
  [5.0, 6.2, 7.4].forEach((pz) => {
    const plateL = new THREE.Mesh(plateGeo, mats.porcelain);
    plateL.position.set(7.48, 0.816, pz);
    const plateR = plateL.clone();
    plateR.position.x = 8.52;
    root.add(plateL, plateR);
  });
  addBottle(8.05, 0.815, 5.6, 0.3);
  addBottle(7.92, 0.815, 6.85, 0.27);

  const candelabra = new THREE.Group();
  candelabra.position.set(8.0, 0.815, 6.2);
  const candStem = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.09, 0.0),
        new THREE.Vector2(0.075, 0.025),
        new THREE.Vector2(0.022, 0.08),
        new THREE.Vector2(0.036, 0.16),
        new THREE.Vector2(0.02, 0.24),
        new THREE.Vector2(0.038, 0.28),
        new THREE.Vector2(0.0, 0.28),
      ],
      16
    ),
    mats.tarnishedBrass
  );
  candelabra.add(candStem);
  [-0.12, 0, 0.12].forEach((ox, idx) => {
    const cY = idx === 1 ? 0.28 : 0.24;
    if (ox !== 0) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.18, 0),
        new THREE.Vector3(ox * 0.65, 0.16, 0),
        new THREE.Vector3(ox, cY, 0),
      ]);
      candelabra.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.009, 8, false), mats.tarnishedBrass));
    }
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.015, 0.022, 12), mats.tarnishedBrass);
    cup.position.set(ox, cY, 0);
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.12, 10), mats.porcelain);
    wax.position.set(ox, cY + 0.07, 0);
    candelabra.add(cup, wax);
  });
  root.add(candelabra);

  // 6 dining chairs tucked realistically with full physical collision
  addChair(6.85, 0, 5.0, Math.PI / 2 + 0.08, true);
  addChair(6.85, 0, 6.2, Math.PI / 2 - 0.12, true);
  addChair(6.85, 0, 7.4, Math.PI / 2 + 0.04, true);
  addChair(9.15, 0, 5.0, -Math.PI / 2 - 0.1, true);
  addChair(9.15, 0, 6.2, -Math.PI / 2 + 0.05, true);
  addChair(9.15, 0, 7.4, -Math.PI / 2 - 0.18, true);

  // --- Kitchen: Counters, Sculpted Porcelain Basin & Gooseneck Faucet, Cast-Iron Stove & Kettle ---
  addBox(0.85, 0.86, 3.0, 11.4, 0.43, -6.5, mats.oakFurniture, true, 'kitchen_counter');
  const kTop = new THREE.Mesh(createBeveledBoxGeometry(0.92, 0.055, 3.08, 0.025, 0.014), mats.stoneWall);
  kTop.position.set(11.4, 0.885, -6.5);
  const sinkBasin = new THREE.Mesh(createBeveledBoxGeometry(0.56, 0.18, 0.74, 0.12, 0.025, 3), mats.porcelain);
  sinkBasin.position.set(11.38, 0.84, -6.0);
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(11.65, 0.91, -6.0),
    new THREE.Vector3(11.65, 1.09, -6.0),
    new THREE.Vector3(11.55, 1.15, -6.0),
    new THREE.Vector3(11.46, 1.07, -6.0),
  ]);
  const faucet = new THREE.Mesh(new THREE.TubeGeometry(faucetCurve, 14, 0.013, 8, false), mats.tarnishedBrass);
  root.add(kTop, sinkBasin, faucet);
  addBottle(11.4, 0.91, -7.1, 0.26);
  addBottle(11.25, 0.91, -7.35, 0.22);

  addBox(0.9, 0.9, 1.1, 11.4, 0.45, 0.6, mats.rustedIron, true, 'kitchen_stove');
  [
    [11.22, 0.91, 0.35],
    [11.55, 0.91, 0.35],
    [11.22, 0.91, 0.85],
    [11.55, 0.91, 0.85],
  ].forEach(([bx, by, bz]) => {
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), mats.forgedSteel);
    burner.position.set(bx, by, bz);
    root.add(burner);
  });
  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(11.22, 0.92, 0.35);
  const kettleBody = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.115, 0.0),
        new THREE.Vector2(0.135, 0.055),
        new THREE.Vector2(0.11, 0.12),
        new THREE.Vector2(0.068, 0.145),
        new THREE.Vector2(0.072, 0.16),
        new THREE.Vector2(0.02, 0.175),
        new THREE.Vector2(0.0, 0.19),
      ],
      18
    ),
    mats.copperMat
  );
  const kettleHandle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.011, 8, 16, Math.PI), mats.forgedSteel);
  kettleHandle.position.y = 0.12;
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.1, 0.06, 0),
    new THREE.Vector3(-0.16, 0.1, 0),
    new THREE.Vector3(-0.19, 0.16, 0),
  ]);
  const kettleSpout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 10, 0.014, 8, false), mats.copperMat);
  kettleGroup.add(kettleBody, kettleHandle, kettleSpout);
  root.add(kettleGroup);
  addBox(0.85, 1.85, 0.95, 11.35, 0.925, -8.8, mats.darkWood, true, 'kitchen_icebox', true);

  // --- Glass Conservatory Potting Bench (item spawn at 16.0, 0.88, -6.8) ---
  addSculptedTable(16.0, 0, -6.8, 1.8, 0.88, 0.9, mats.oakFurniture, 'conservatory_bench');
  addBox(0.75, 0.65, 0.75, 13.4, 0.325, -8.6, mats.stoneWall, true, 'conservatory_planter');

  // --- First Floor Study: Writing Desk (item spawn at -8.2, 4.415, -7.2) + Study Chair + Lamp ---
  addSculptedTable(-8.2, 3.6, -7.2, 1.75, 0.815, 0.95, mats.mahoganyFurniture, 'study_desk_prop');
  addTableLamp(-8.8, 4.42, -7.45);
  addChair(-8.2, 3.6, -6.4, Math.PI + 0.18, true);

  // --- FF West Wing: Archives Table (-17.0, 4.4, -7.0) & Nursery Table (-18.5, 4.38, 5.5) ---
  addSculptedTable(-17.0, 3.6, -7.0, 1.6, 0.8, 0.9, mats.mahoganyFurniture, 'archives_table');
  addSculptedTable(-18.5, 3.6, 5.5, 1.1, 0.78, 0.8, mats.oakFurniture, 'nursery_table');
  addSofa(-15.5, 3.6, 7.2, -Math.PI / 2, 1.8, 'nursery_sofa');

  // --- Bathroom: Rounded Clawfoot Tub, Fluted Pedestal Sink & Beveled Tarnished Mirror ---
  const tub = new THREE.Mesh(createBeveledBoxGeometry(0.92, 0.5, 1.85, 0.36, 0.04, 3), mats.porcelain);
  tub.position.set(5.2, 3.94, -8.2);
  const tubRim = new THREE.Mesh(createBeveledBoxGeometry(1.0, 0.075, 1.93, 0.4, 0.024, 3), mats.porcelain);
  tubRim.position.set(5.2, 4.18, -8.2);
  const tapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.2, 4.2, -9.04),
    new THREE.Vector3(5.2, 4.38, -9.02),
    new THREE.Vector3(5.2, 4.4, -8.88),
  ]);
  const tubTap = new THREE.Mesh(new THREE.TubeGeometry(tapCurve, 10, 0.018, 8, false), mats.tarnishedBrass);
  root.add(tub, tubRim, tubTap);
  [
    [4.84, 3.66, -8.92],
    [5.56, 3.66, -8.92],
    [4.84, 3.66, -7.48],
    [5.56, 3.66, -7.48],
  ].forEach(([cx, cy, cz]) => {
    const claw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), mats.tarnishedBrass);
    claw.position.set(cx, cy, cz);
    root.add(claw);
  });
  colliders.push({ id: 'bathtub', minX: 4.7, maxX: 5.7, minZ: -9.15, maxZ: -7.25, minY: 3.6, maxY: 4.3, active: true });

  const pedSink = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.22, 0.0),
        new THREE.Vector2(0.18, 0.08),
        new THREE.Vector2(0.11, 0.25),
        new THREE.Vector2(0.14, 0.48),
        new THREE.Vector2(0.1, 0.65),
        new THREE.Vector2(0.18, 0.72),
      ],
      18
    ),
    mats.porcelain
  );
  pedSink.position.set(11.35, 3.6, -5.2);
  const basin = new THREE.Mesh(createBeveledBoxGeometry(0.54, 0.15, 0.7, 0.2, 0.025, 3), mats.porcelain);
  basin.position.set(11.35, 4.36, -5.2);
  const mirrorFrame = new THREE.Mesh(createBeveledBoxGeometry(0.06, 0.9, 0.7, 0.04, 0.015), mats.darkWood);
  mirrorFrame.position.set(11.84, 5.1, -5.2);
  const mirrorPane = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.74, 0.54), mats.mirrorGlass);
  mirrorPane.position.set(11.81, 5.1, -5.2);
  root.add(pedSink, basin, mirrorFrame, mirrorPane);
  colliders.push({ id: 'sink', minX: 11.0, maxX: 11.7, minZ: -5.6, maxZ: -4.8, minY: 3.6, maxY: 4.6, active: true });

  // --- Basement: Crates, Ribbed Steel Drum, Wine Cellar Boiler Furnace & Attic Crate ---
  addBox(1.08, 1.12, 1.08, 8.8, -3.04, -7.2, mats.planksBarricade, true, 'bm_crate_1');
  addBox(0.88, 0.88, 0.88, 9.8, -3.16, -6.1, mats.oakFurniture, true, 'bm_crate_2');
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.96, 20), mats.rustedIron);
  drum.position.set(7.6, -3.12, -7.4);
  const drumRibTop = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.016, 8, 22), mats.rustedIron);
  drumRibTop.rotation.x = Math.PI / 2;
  drumRibTop.position.set(7.6, -2.85, -7.4);
  const drumRibBot = drumRibTop.clone();
  drumRibBot.position.y = -3.39;
  root.add(drum, drumRibTop, drumRibBot);
  colliders.push({ id: 'bm_drum', minX: 7.2, maxX: 8.0, minZ: -7.8, maxZ: -7.0, minY: -3.6, maxY: -2.6, active: true });
  addBox(0.52, 3.4, 0.52, 4.2, -1.9, -1.5, mats.stoneWall, true, 'bm_pillar');

  // Wine Cellar & Boiler props (item spawn at -5.5, -2.68, 6.2)
  addBox(1.05, 0.92, 1.05, -5.5, -3.14, 6.2, mats.planksBarricade, true, 'boiler_crate');
  addBox(1.6, 2.2, 1.4, -10.8, -2.5, 9.8, mats.rustedIron, true, 'boiler_furnace');
  addBox(2.2, 1.4, 0.7, -6.5, -2.9, 10.7, mats.oakFurniture, true, 'wine_rack');

  // Attic East Crate (item spawn at 8.8, 8.02, -4.6)
  addBox(1.0, 0.82, 1.0, 8.8, 7.61, -4.6, mats.planksBarricade, true, 'attic_east_crate');

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 18, 12), mats.rustedIron);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(1.2, -0.38, 0.5);
  root.add(pipe);

  // Wall sconces near switches
  addWallSconce(-3.84, 2.05, 9.2, Math.PI / 2);
  addWallSconce(-4.2, 2.05, 1.6, -Math.PI / 2);
  addWallSconce(4.2, 2.05, -2.8, Math.PI / 2);

  // =========================================================================
  // 11. INTERCONNECTED PUZZLE MECHANISMS
  // =========================================================================
  const secretBookcaseGroup = new THREE.Group();
  secretBookcaseGroup.position.set(-9.5, 0, -4.0);
  const bcFrame = new THREE.Mesh(createBeveledBoxGeometry(2.65, 2.65, 0.45, 0.03, 0.015), mats.mahoganyFurniture);
  bcFrame.position.y = 1.325;
  [0.55, 1.15, 1.75, 2.3].forEach((sy) => {
    const shelf = new THREE.Mesh(createBeveledBoxGeometry(2.42, 0.06, 0.48, 0.015, 0.008), mats.darkWood);
    shelf.position.set(0, sy, 0.02);
    secretBookcaseGroup.add(shelf);
  });
  const bookTones = [0x4c1f1a, 0x223828, 0x262f42, 0x4b3822, 0x3b2434];
  const bookMats = bookTones.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 }));
  [1.78, 1.18].forEach((rowY, rowIdx) => {
    for (let bi = 0; bi < 22; bi++) {
      const bx = -1.06 + bi * 0.1;
      if (rowIdx === 1 && Math.abs(bx - 0.65) < 0.24) continue;
      const bh = 0.22 + ((bi * 7 + rowIdx * 3) % 5) * 0.022;
      const book = new THREE.Mesh(
        createBeveledBoxGeometry(0.072, bh, 0.26, 0.008, 0.004),
        bookMats[(bi + rowIdx * 2) % bookMats.length]
      );
      book.position.set(bx, rowY + bh * 0.5, 0.11);
      secretBookcaseGroup.add(book);
    }
  });
  const bcSlot = new THREE.Mesh(createBeveledBoxGeometry(0.28, 0.3, 0.14, 0.02, 0.008), mats.tarnishedBrass);
  bcSlot.position.set(0.65, 1.32, 0.22);
  secretBookcaseGroup.add(bcFrame, bcSlot);

  bcFrame.userData = {
    interactive: {
      id: 'secret_bookcase',
      kind: 'secret_bookcase',
      mesh: bcFrame,
      prompt: 'Inspect Bookcase Recess (Needs Hollow Book Crest)',
    } satisfies InteractiveTarget,
  };
  setLayerRecursive(bcFrame, 1);
  interactables.push(bcFrame);
  root.add(secretBookcaseGroup);

  const secretBookcaseCollider: BoxCollider = {
    id: 'col_secret_bookcase',
    minX: -10.85,
    maxX: -8.15,
    minZ: -4.28,
    maxZ: -3.72,
    minY: 0,
    maxY: 2.7,
    active: true,
  };
  colliders.push(secretBookcaseCollider);

  const atticPlanksGroup = new THREE.Group();
  atticPlanksGroup.position.set(2.5, 4.6, -4.15);
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.08), mats.planksBarricade);
  p1.position.y = 0.25;
  p1.rotation.z = 0.08;
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.08), mats.planksBarricade);
  p2.position.y = -0.22;
  p2.rotation.z = -0.07;
  atticPlanksGroup.add(p1, p2);
  p1.userData = {
    interactive: {
      id: 'attic_planks',
      kind: 'attic_planks',
      mesh: p1,
      prompt: 'Barricaded Attic Stairs (Requires Claw Hammer)',
    } satisfies InteractiveTarget,
  };
  p2.userData = p1.userData;
  setLayerRecursive(atticPlanksGroup, 1);
  interactables.push(p1, p2);
  root.add(atticPlanksGroup);

  const atticPlanksCollider: BoxCollider = {
    id: 'col_attic_planks',
    minX: 1.4,
    maxX: 3.6,
    minZ: -4.4,
    maxZ: -3.9,
    minY: 3.6,
    maxY: 6.2,
    active: true,
  };
  colliders.push(atticPlanksCollider);

  const breakerGroup = new THREE.Group();
  breakerGroup.position.set(6.0, -2.2, 11.25);
  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.22), mats.rustedIron);
  const breakerStatusMat = new THREE.MeshStandardMaterial({
    color: 0x7a1c16,
    emissive: 0x7a1c16,
    emissiveIntensity: 0.9,
  });
  const statusLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), breakerStatusMat);
  statusLamp.position.set(0.24, 0.35, 0.13);
  const breakerLeverPivot = new THREE.Group();
  breakerLeverPivot.position.set(-0.22, 0.0, 0.12);
  const leverArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.06), mats.tarnishedBrass);
  leverArm.position.y = 0.18;
  breakerLeverPivot.rotation.x = 0.7;
  breakerLeverPivot.add(leverArm);
  breakerGroup.add(boxBody, statusLamp, breakerLeverPivot);

  boxBody.userData = {
    interactive: {
      id: 'breaker_box',
      kind: 'breaker_box',
      mesh: boxBody,
      prompt: 'Circuit Breaker (Needs Repaired Main Fuse)',
    } satisfies InteractiveTarget,
  };
  setLayerRecursive(boxBody, 1);
  interactables.push(boxBody);
  root.add(breakerGroup);
  colliders.push({ id: 'col_breaker_box', minX: 5.5, maxX: 6.5, minZ: 11.1, maxZ: 11.4, minY: -2.8, maxY: -1.6, active: true });

  const vaultGroup = new THREE.Group();
  vaultGroup.position.set(-9.5, -3.6, 2.8);
  const vBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 0.12), mats.rustedIron);
  vBack.position.set(0, 0.9, 0.49);
  const vLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 1.1), mats.rustedIron);
  vLeft.position.set(-0.69, 0.9, 0);
  const vRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 1.1), mats.rustedIron);
  vRight.position.set(0.69, 0.9, 0);
  const vTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.1), mats.rustedIron);
  vTop.position.set(0, 1.74, 0);
  const vBottom = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.1), mats.rustedIron);
  vBottom.position.set(0, 0.07, 0);
  const vShelf = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.85), mats.forgedSteel);
  vShelf.position.set(0, 0.625, 0.02);

  const vaultDoorPivot = new THREE.Group();
  vaultDoorPivot.position.set(-0.65, 0.9, -0.56);
  const vaultDoor = new THREE.Mesh(createBeveledBoxGeometry(1.3, 1.55, 0.1, 0.02, 0.01), mats.forgedSteel);
  vaultDoor.position.x = 0.65;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 10, 22), mats.tarnishedBrass);
  wheel.position.set(0.65, 0.05, -0.08);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 14), mats.tarnishedBrass);
  wheelHub.rotation.x = Math.PI / 2;
  wheelHub.position.set(0.65, 0.05, -0.08);
  for (let si = 0; si < 3; si++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), mats.tarnishedBrass);
    spoke.position.set(0.65, 0.05, -0.08);
    spoke.rotation.z = (si * Math.PI) / 3;
    vaultDoorPivot.add(spoke);
  }
  const reader = new THREE.Mesh(createBeveledBoxGeometry(0.18, 0.24, 0.08, 0.02, 0.008), mats.tarnishedBrass);
  reader.position.set(1.1, 0.1, -0.06);
  vaultDoorPivot.add(vaultDoor, wheel, wheelHub, reader);
  vaultGroup.add(vBack, vLeft, vRight, vTop, vBottom, vShelf, vaultDoorPivot);

  vaultDoor.userData = {
    interactive: {
      id: 'vault_safe',
      kind: 'vault_safe',
      mesh: vaultDoor,
      prompt: 'Security Vault (Requires Access Card)',
    } satisfies InteractiveTarget,
  };
  setLayerRecursive(vaultDoor, 1);
  interactables.push(vaultDoor);
  root.add(vaultGroup);
  colliders.push({ id: 'vault_safe', minX: -10.3, maxX: -8.7, minZ: 2.2, maxZ: 3.4, minY: -3.6, maxY: -1.8, active: true });
  const vaultDoorObb: OrientedDoorCollider = {
    id: 'obb_vault_door',
    hingeX: -10.15,
    hingeZ: 2.24,
    minY: -3.6,
    maxY: -1.8,
    localMinX: 0,
    localMaxX: 1.3,
    localMinZ: -0.06,
    localMaxZ: 0.06,
    angle: 0,
    active: true,
  };
  doorColliders.push(vaultDoorObb);
  const vaultMasterKeySpot = new THREE.Vector3(-9.5, -2.95, 2.55);

  const grateGroup = new THREE.Group();
  grateGroup.position.set(-2.0, -2.5, -17.6);
  const grateHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.2, 0.14),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  const grateTopBar = new THREE.Mesh(createBeveledBoxGeometry(2.2, 0.12, 0.14, 0.015, 0.008), mats.rustedIron);
  grateTopBar.position.y = 1.04;
  const grateBotBar = grateTopBar.clone();
  grateBotBar.position.y = -1.04;
  const grateMidBar = new THREE.Mesh(createBeveledBoxGeometry(2.14, 0.08, 0.1, 0.01, 0.006), mats.rustedIron);
  grateGroup.add(grateHitBox, grateTopBar, grateBotBar, grateMidBar);
  for (let gi = -4; gi <= 4; gi++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.12, 10), mats.rustedIron);
    bar.position.x = gi * 0.24;
    grateGroup.add(bar);
  }
  grateGroup.userData = {
    interactive: {
      id: 'underground_grate',
      kind: 'underground_grate',
      mesh: grateHitBox,
      prompt: 'Rusted Sewer Grate — Welded Shut from Outside',
    } satisfies InteractiveTarget,
  };
  grateHitBox.userData = grateGroup.userData;
  setLayerRecursive(grateGroup, 1);
  interactables.push(grateHitBox);
  root.add(grateGroup);
  colliders.push({ id: 'col_underground_grate', minX: -3.2, maxX: -0.8, minZ: -17.8, maxZ: -17.4, minY: -3.6, maxY: -1.4, active: true });

  // Wall-mounted Gun Cabinet in Storage Room (x: 2.2, y: 1.45, z: -9.85)
  const gunCabinetGroup = new THREE.Group();
  gunCabinetGroup.position.set(2.2, 1.45, -9.85);

  const cabBackMat = new THREE.MeshStandardMaterial({ color: 0x4a1215, roughness: 0.82 });
  const cabCase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.18, 0.20), mats.mahoganyFurniture);
  const cabVelvet = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.10, 0.02), cabBackMat);
  cabVelvet.position.z = -0.08;

  // Gun rests / cradles
  const cradleMat = mats.tarnishedBrass;
  const cradleL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 8), cradleMat);
  cradleL.rotation.x = Math.PI / 2;
  cradleL.position.set(-0.08, 0.12, -0.04);
  const cradleR = cradleL.clone();
  cradleR.position.x = 0.08;

  // Shelf divider
  const cabShelf = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.024, 0.16), mats.mahoganyFurniture);
  cabShelf.position.set(0, -0.16, -0.01);

  // Pistol resting in cabinet
  const gunCabinetPistolMesh = createItemMesh('pistol', mats);
  gunCabinetPistolMesh.position.set(0, 0.14, -0.02);
  gunCabinetPistolMesh.rotation.y = 0;

  // Ammo box resting on lower shelf
  const gunCabinetAmmoMesh = createItemMesh('pistol_ammo', mats);
  gunCabinetAmmoMesh.position.set(0.18, -0.11, -0.02);

  gunCabinetGroup.add(cabCase, cabVelvet, cradleL, cradleR, cabShelf, gunCabinetPistolMesh, gunCabinetAmmoMesh);

  // Hinged glass door pivot (hinges on left: local x = -0.42)
  const gunCabinetDoorPivot = new THREE.Group();
  gunCabinetDoorPivot.position.set(-0.42, 0, 0.10);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7fa4b8,
    transparent: true,
    opacity: 0.36,
    roughness: 0.12,
    metalness: 0.15,
  });
  const cabRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 0.025), mats.mahoganyFurniture);
  cabRailTop.position.set(0.42, 0.552, 0);
  const cabRailBot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 0.025), mats.mahoganyFurniture);
  cabRailBot.position.set(0.42, -0.552, 0);
  const cabRailLeft = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.05, 0.025), mats.mahoganyFurniture);
  cabRailLeft.position.set(0.0275, 0, 0);
  const cabRailRight = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.05, 0.025), mats.mahoganyFurniture);
  cabRailRight.position.set(0.8125, 0, 0);

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.73, 1.05, 0.012), glassMat);
  cabGlass.position.set(0.42, 0, 0);

  // Brass padlock on the right edge of cabinet
  const padLockBody = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 0.02), mats.tarnishedBrass);
  padLockBody.position.set(0.80, 0, 0.02);
  const padLockShackle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16, Math.PI), mats.tarnishedBrass);
  padLockShackle.position.set(0.80, 0.038, 0.02);
  gunCabinetDoorPivot.add(cabRailTop, cabRailBot, cabRailLeft, cabRailRight, cabGlass, padLockBody, padLockShackle);

  gunCabinetGroup.add(gunCabinetDoorPivot);
  root.add(gunCabinetGroup);

  const cabinetHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.25, 0.35),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  cabinetHitBox.position.set(2.2, 1.45, -9.75);
  cabinetHitBox.userData = {
    interactive: {
      id: 'gun_cabinet',
      kind: 'gun_cabinet',
      mesh: cabinetHitBox,
      prompt: 'Gun Cabinet (Locked — Needs Gun Cabinet Key)',
    } satisfies InteractiveTarget,
  };
  setLayerRecursive(cabinetHitBox, 1);
  interactables.push(cabinetHitBox);
  root.add(cabinetHitBox);

  colliders.push({
    id: 'col_gun_cabinet',
    minX: 1.72,
    maxX: 2.68,
    minZ: -9.98,
    maxZ: -9.70,
    minY: 0.8,
    maxY: 2.1,
    active: true,
  });

  // Main Exit Double Doors (beveled raised-panel Victorian leaves + brass ring handles)
  const exitLeftDoor = new THREE.Group();
  exitLeftDoor.position.set(-1.38, 0, 12.0);
  const leftLeaf = new THREE.Mesh(createBeveledBoxGeometry(1.36, 2.68, 0.14, 0.02, 0.012), mats.mahoganyFurniture);
  leftLeaf.position.set(0.68, 1.34, 0);
  const leftPanelLow = new THREE.Mesh(createBeveledBoxGeometry(0.92, 0.85, 0.16, 0.02, 0.01), mats.darkWood);
  leftPanelLow.position.set(0.68, 0.72, 0);
  const leftPanelHigh = leftPanelLow.clone();
  leftPanelHigh.position.y = 1.88;
  const leftRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 8, 16), mats.tarnishedBrass);
  leftRing.position.set(1.16, 1.15, -0.09);
  exitLeftDoor.add(leftLeaf, leftPanelLow, leftPanelHigh, leftRing);

  const exitRightDoor = new THREE.Group();
  exitRightDoor.position.set(1.38, 0, 12.0);
  const rightLeaf = new THREE.Mesh(createBeveledBoxGeometry(1.36, 2.68, 0.14, 0.02, 0.012), mats.mahoganyFurniture);
  rightLeaf.position.set(-0.68, 1.34, 0);
  const rightPanelLow = leftPanelLow.clone();
  rightPanelLow.position.set(-0.68, 0.72, 0);
  const rightPanelHigh = leftPanelLow.clone();
  rightPanelHigh.position.set(-0.68, 1.88, 0);
  const rightRing = leftRing.clone();
  rightRing.position.set(-1.16, 1.15, -0.09);
  exitRightDoor.add(rightLeaf, rightPanelLow, rightPanelHigh, rightRing);
  root.add(exitLeftDoor, exitRightDoor);

  const exitLeftObb: OrientedDoorCollider = {
    id: 'obb_exit_left',
    hingeX: -1.38,
    hingeZ: 12.0,
    minY: 0,
    maxY: 2.8,
    localMinX: 0,
    localMaxX: 1.36,
    localMinZ: -0.08,
    localMaxZ: 0.08,
    angle: 0,
    active: true,
  };
  const exitRightObb: OrientedDoorCollider = {
    id: 'obb_exit_right',
    hingeX: 1.38,
    hingeZ: 12.0,
    minY: 0,
    maxY: 2.8,
    localMinX: -1.36,
    localMaxX: 0,
    localMinZ: -0.08,
    localMaxZ: 0.08,
    angle: 0,
    active: true,
  };
  doorColliders.push(exitLeftObb, exitRightObb);

  const exitPlanksGroup = new THREE.Group();
  exitPlanksGroup.position.set(0, 1.35, 11.86);
  const ep1 = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, 0.08), mats.planksBarricade);
  ep1.position.y = 0.28;
  ep1.rotation.z = 0.05;
  const ep2 = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, 0.08), mats.planksBarricade);
  ep2.position.y = -0.26;
  ep2.rotation.z = -0.04;
  exitPlanksGroup.add(ep1, ep2);
  ep1.userData = {
    interactive: {
      id: 'exit_planks',
      kind: 'exit_planks',
      mesh: ep1,
      prompt: 'Exit Barricade (Remove with Claw Hammer)',
    } satisfies InteractiveTarget,
  };
  ep2.userData = ep1.userData;
  setLayerRecursive(exitPlanksGroup, 1);
  interactables.push(ep1, ep2);
  root.add(exitPlanksGroup);

  const exitAlarmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.14), mats.rustedIron);
  exitAlarmMesh.position.set(1.05, 1.35, 11.82);
  const exitAlarmLedMat = new THREE.MeshStandardMaterial({
    color: 0x2a1414,
    emissive: 0x000000,
    emissiveIntensity: 0.9,
  });
  const alarmLed = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), exitAlarmLedMat);
  alarmLed.position.set(0, 0.1, -0.07);
  exitAlarmMesh.add(alarmLed);
  exitAlarmMesh.userData = {
    interactive: {
      id: 'exit_alarm',
      kind: 'exit_alarm',
      mesh: exitAlarmMesh,
      prompt: 'Security Lock Terminal (Restore Basement Power First)',
    } satisfies InteractiveTarget,
  };
  setLayerRecursive(exitAlarmMesh, 1);
  interactables.push(exitAlarmMesh);
  root.add(exitAlarmMesh);

  const deadboltMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.12), mats.tarnishedBrass);
  deadboltMesh.position.set(0, 1.02, 11.86);
  deadboltMesh.userData = {
    interactive: {
      id: 'exit_deadbolt',
      kind: 'exit_deadbolt',
      mesh: deadboltMesh,
      prompt: 'Master Deadbolt (Requires Master Exit Key)',
    } satisfies InteractiveTarget,
  };
  setLayerRecursive(deadboltMesh, 1);
  interactables.push(deadboltMesh);
  root.add(deadboltMesh);

  const exitDoorCollider: BoxCollider = {
    id: 'col_main_exit',
    minX: -1.45,
    maxX: 1.45,
    minZ: 11.8,
    maxZ: 12.2,
    minY: 0,
    maxY: 2.8,
    active: true,
  };
  colliders.push(exitDoorCollider);

  // =========================================================================
  // 12. BALANCED HORROR LIGHTING & WALL SWITCHES
  // =========================================================================
  const addRoomLight = (
    id: string,
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
    switchPos?: { x: number; y: number; z: number },
    requiresPower = false,
    initiallyOn = true
  ) => {
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe0a8,
      emissive: color,
      emissiveIntensity: initiallyOn ? 1.2 : 0.04,
    });
    const fixture = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bulbMat);
    fixture.position.set(x, y + 0.16, z);
    root.add(fixture);

    const light = new THREE.PointLight(color, initiallyOn ? intensity : 0, distance, 1.7);
    light.position.set(x, y, z);
    root.add(light);

    const rl: RoomLight = {
      id,
      light,
      bulbMat,
      isOn: initiallyOn,
      baseIntensity: intensity,
      flickerSeed: Math.random() * 100,
      requiresPower,
    };
    roomLights.push(rl);

    if (switchPos) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.05), mats.tarnishedBrass);
      sw.position.set(switchPos.x, switchPos.y, switchPos.z);
      sw.userData = {
        interactive: {
          id: `sw_${id}`,
          kind: 'switch',
          mesh: sw,
          prompt: 'Toggle Light Switch',
          data: { lightId: id },
        } satisfies InteractiveTarget,
      };
      setLayerRecursive(sw, 1);
      interactables.push(sw);
      root.add(sw);
    }
  };

  addRoomLight('foyer', 0, 2.95, 8.0, 0xffb262, 2.6, 12.5, { x: -3.82, y: 1.35, z: 9.2 }, false, true);
  addRoomLight('living', -8.0, 2.95, 0.0, 0xff9f50, 2.3, 11.5, { x: -4.18, y: 1.35, z: 1.6 }, false, true);
  addRoomLight('library', -17.0, 2.95, -4.0, 0xffa65a, 2.2, 12.5, undefined, false, true);
  addRoomLight('parlor', -17.0, 2.95, 7.0, 0xffaa62, 2.0, 12.0, undefined, false, true);
  addRoomLight('kitchen', 8.0, 2.95, -0.5, 0xc8d4bb, 2.2, 11.5, { x: 4.18, y: 1.35, z: -2.8 }, false, true);
  addRoomLight('conservatory', 16.0, 2.95, -6.0, 0x9eb8b2, 1.9, 12.0, undefined, false, true);
  addRoomLight('upper_corr', 0.0, 6.5, -1.0, 0xffb86f, 2.4, 13.5, { x: -3.8, y: 4.95, z: -3.85 }, false, true);
  addRoomLight('upper_west', -17.0, 6.5, -1.0, 0xffaa60, 2.1, 13.5, undefined, false, true);
  addRoomLight('basement_work', 6.5, -0.6, 6.5, 0x8fb096, 2.8, 12.5, { x: 6.8, y: -2.2, z: 2.18 }, true, false);
  addRoomLight('basement_boiler', -6.0, -0.6, 8.0, 0xb87648, 2.0, 12.0, undefined, false, true);
  addRoomLight('basement_secret', -6.5, -0.6, -2.5, 0xb88b52, 2.1, 11.0, undefined, false, true);
  addRoomLight('attic', 0.0, 9.1, -3.5, 0xffaa5c, 2.2, 14.5, undefined, false, true);

  // Subtle moonlight shadow-casting directional light + dimmer cool sky/warm ground fill
  const moonDir = new THREE.DirectionalLight(0x6c86a3, 0.50);
  moonDir.position.set(16, 22, 26);
  moonDir.castShadow = castShadows;
  moonDir.shadow.mapSize.set(1024, 1024);
  moonDir.shadow.camera.near = 2;
  moonDir.shadow.camera.far = 65;
  moonDir.shadow.camera.left = -22;
  moonDir.shadow.camera.right = 22;
  moonDir.shadow.camera.top = 22;
  moonDir.shadow.camera.bottom = -22;
  moonDir.shadow.bias = -0.0005;
  root.add(moonDir);

  const hemi = new THREE.HemisphereLight(0x28333d, 0x0b0807, 0.25);
  root.add(hemi);

  const spawnPickupMesh = (itemId: ItemId, pos: THREE.Vector3, uid?: string): WorldPickup => {
    const id = uid ?? `pk_${itemId}_${Math.random().toString(36).slice(2, 7)}`;
    const group = createItemMesh(itemId, mats);
    group.position.set(pos.x, pos.y + group.position.y, pos.z);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.34, 0.42),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.userData = {
      interactive: {
        id,
        kind: 'pickup',
        mesh: hitBox,
        prompt: `Pick up Item`,
        data: { uid: id, itemId },
      } satisfies InteractiveTarget,
    };
    setLayerRecursive(hitBox, 1);
    group.add(hitBox);
    root.add(group);
    interactables.push(hitBox);

    const wp: WorldPickup = {
      uid: id,
      itemId,
      group,
      collected: false,
      colliderTarget: hitBox,
    };
    pickups.set(id, wp);
    return wp;
  };

  const removePickupMesh = (uid: string) => {
    const pk = pickups.get(uid);
    if (!pk) return;
    pk.collected = true;
    pk.group.visible = false;
    const idx = interactables.indexOf(pk.colliderTarget);
    if (idx >= 0) interactables.splice(idx, 1);
  };

  return {
    root,
    colliders,
    doorColliders,
    dynamicColliderIds,
    doors,
    containers,
    pickups,
    interactables,
    roomLights,
    secretBookcaseGroup,
    secretBookcaseCollider,
    atticPlanksGroup,
    atticPlanksCollider,
    exitPlanksGroup,
    exitAlarmMesh,
    exitAlarmLedMat,
    exitLeftDoor,
    exitRightDoor,
    exitLeftObb,
    exitRightObb,
    exitDoorCollider,
    breakerLeverPivot,
    breakerStatusMat,
    vaultDoorPivot,
    vaultDoorObb,
    vaultMasterKeySpot,
    gunCabinetGroup,
    gunCabinetDoorPivot,
    gunCabinetPistolMesh,
    gunCabinetAmmoMesh,
    spawnPickupMesh,
    removePickupMesh,
  };
}
