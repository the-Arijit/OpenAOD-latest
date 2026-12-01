import { FloorMaterial } from './types';

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  active: boolean;
}

export interface FloorZone {
  id: string;
  areaName: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number; // height at zMin or xMin
  yEnd: number;   // height at zMax or xMax
  slopeAxis?: 'z' | 'x'; // if undefined, flat at yStart
  material: FloorMaterial;
}

export interface DoorDef {
  id: string;
  x: number;
  y: number;
  z: number;
  axis: 'x' | 'z'; // 'x' means wall runs along X (door faces Z), 'z' means wall runs along Z (door faces X)
  width: number;
  height: number;
  lockedKey?: 'storage_key' | 'study_key';
  label: string;
  swingDir: 1 | -1;
}

export interface HidingSpotDef {
  id: string;
  type: 'wardrobe' | 'bed' | 'alcove';
  label: string;
  x: number;
  y: number;
  z: number;
  lookYaw: number; // direction player looks when inside
  exitX: number;
  exitZ: number;
  rotY: number;
}

export interface ContainerDef {
  id: string;
  type: 'drawer_desk' | 'cabinet' | 'trunk';
  label: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  tier: 1 | 2 | 3;
}

export interface WaypointNode {
  id: string;
  x: number;
  y: number;
  z: number;
  neighbors: string[];
  doorId?: string;
  isSearchSpot?: boolean;
}

export interface CreakingFloorZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export const CREAKING_FLOOR_ZONES: CreakingFloorZone[] = [
  { id: 'creak_hall_center', minX: -1.1, maxX: 1.3, minZ: -1.4, maxZ: 0.5, y: 0 },
  { id: 'creak_living_aisle', minX: -10.4, maxX: -9.0, minZ: -2.2, maxZ: -0.4, y: 0 },
  { id: 'creak_dining_west', minX: 4.8, maxX: 6.2, minZ: 3.1, maxZ: 4.9, y: 0 },
  { id: 'creak_parlor_south', minX: -18.3, maxX: -15.7, minZ: 8.3, maxZ: 9.9, y: 0 },
  { id: 'creak_ff_corridor', minX: 1.8, maxX: 3.8, minZ: -2.0, maxZ: -0.2, y: 3.6 },
  { id: 'creak_ff_west_hall', minX: -16.8, maxX: -14.8, minZ: -1.9, maxZ: -0.1, y: 3.6 },
  { id: 'creak_attic_mid', minX: -1.3, maxX: 1.1, minZ: -3.2, maxZ: -1.4, y: 7.2 },
];

export const BACKYARD_ZONE_IDS = new Set([
  'gf_garden_south',
  'gf_garden_east',
  'gf_escape_porch',
]);

export const BACKYARD_TRAP_ALLOWED_ANCHORS = [
  { id: 'shed', x: 22.0, z: -7.0, radius: 4.2 },
  { id: 'playhouse', x: 14.6, z: 10.5, radius: 4.2 },
] as const;

// Floor heights:
// Basement: -3.6
// Ground Floor: 0.0
// First Floor: 3.6
// Attic: 7.2

export const FLOOR_ZONES: FloorZone[] = [
  // === STAIRCASES (evaluated first because higher priority) ===
  // Grand Staircase: Ground (0.0) at Z=3.4 -> First Floor (3.6) at Z=-2.4
  {
    id: 'stair_ground_first',
    areaName: 'Grand Staircase',
    minX: -3.9,
    maxX: -1.6,
    minZ: -2.5,
    maxZ: 3.5,
    yStart: 3.6,
    yEnd: 0.0,
    slopeAxis: 'z',
    material: 'wood',
  },
  // Cellar Staircase: Ground (0.0) at Z=-3.5 -> Basement (-3.6) at Z=-8.4
  {
    id: 'stair_ground_basement',
    areaName: 'Cellar Stairs',
    minX: 4.3,
    maxX: 6.5,
    minZ: -8.5,
    maxZ: -3.4,
    yStart: -3.6,
    yEnd: 0.0,
    slopeAxis: 'z',
    material: 'stone',
  },
  // Secret Staircase: Living Room (0.0) at Z=-4.0 -> Basement Secret Room (-3.6) at Z=-8.4
  {
    id: 'stair_secret_basement',
    areaName: 'Secret Passage',
    minX: -10.8,
    maxX: -8.2,
    minZ: -8.5,
    maxZ: -3.9,
    yStart: -3.6,
    yEnd: 0.0,
    slopeAxis: 'z',
    material: 'stone',
  },
  // Attic Staircase: First Floor (3.6) at Z=-4.0 -> Attic (7.2) at Z=-8.4
  {
    id: 'stair_first_attic',
    areaName: 'Attic Stairs',
    minX: 1.4,
    maxX: 3.6,
    minZ: -8.5,
    maxZ: -3.9,
    yStart: 7.2,
    yEnd: 3.6,
    slopeAxis: 'z',
    material: 'wood',
  },

  // === GROUND FLOOR (Y = 0.0) ===
  {
    id: 'gf_foyer',
    areaName: 'Main Entrance Foyer',
    minX: -4,
    maxX: 4,
    minZ: 4,
    maxZ: 12.5,
    yStart: 0,
    yEnd: 0,
    material: 'carpet',
  },
  {
    id: 'gf_starting_room',
    areaName: 'Guest Quarters',
    minX: -12,
    maxX: -4,
    minZ: 4,
    maxZ: 12,
    yStart: 0,
    yEnd: 0,
    material: 'wood',
  },
  {
    id: 'gf_living_room',
    areaName: 'Living Room',
    minX: -12,
    maxX: -4,
    minZ: -4,
    maxZ: 4,
    yStart: 0,
    yEnd: 0,
    material: 'carpet',
  },
  {
    id: 'gf_hallway',
    areaName: 'Central Hallway',
    minX: -4,
    maxX: 4,
    minZ: -4,
    maxZ: 4,
    yStart: 0,
    yEnd: 0,
    material: 'wood',
  },
  {
    id: 'gf_storage',
    areaName: 'Storage Room',
    minX: -4,
    maxX: 4,
    minZ: -10,
    maxZ: -4,
    yStart: 0,
    yEnd: 0,
    material: 'wood',
  },
  {
    id: 'gf_dining',
    areaName: 'Dining Room',
    minX: 4,
    maxX: 12,
    minZ: 2,
    maxZ: 12,
    yStart: 0,
    yEnd: 0,
    material: 'wood',
  },
  {
    id: 'gf_kitchen',
    areaName: 'Kitchen',
    minX: 4,
    maxX: 12,
    minZ: -10,
    maxZ: 2,
    yStart: 0,
    yEnd: 0,
    material: 'tile',
  },
  {
    id: 'gf_library',
    areaName: 'Grand Library',
    minX: -22,
    maxX: -12,
    minZ: -10,
    maxZ: 2,
    yStart: 0,
    yEnd: 0,
    material: 'carpet',
  },
  {
    id: 'gf_parlor',
    areaName: 'West Parlor',
    minX: -22,
    maxX: -12,
    minZ: 2,
    maxZ: 12,
    yStart: 0,
    yEnd: 0,
    material: 'wood',
  },
  {
    id: 'gf_conservatory',
    areaName: 'Glass Conservatory',
    minX: 12,
    maxX: 20,
    minZ: -10,
    maxZ: -2,
    yStart: 0,
    yEnd: 0,
    material: 'tile',
  },
  {
    id: 'gf_garden_south',
    areaName: 'Moonlit Garden',
    minX: 12,
    maxX: 28,
    minZ: -2,
    maxZ: 14,
    yStart: 0,
    yEnd: 0,
    material: 'gravel',
  },
  {
    id: 'gf_garden_east',
    areaName: 'Moonlit Garden',
    minX: 20,
    maxX: 28,
    minZ: -10,
    maxZ: -2,
    yStart: 0,
    yEnd: 0,
    material: 'gravel',
  },
  {
    id: 'gf_escape_porch',
    areaName: 'Front Driveway',
    minX: -4,
    maxX: 4,
    minZ: 12.5,
    maxZ: 22,
    yStart: 0,
    yEnd: 0,
    material: 'gravel',
  },

  // === FIRST FLOOR (Y = 3.6) ===
  {
    id: 'ff_corridor',
    areaName: 'Upper Corridor',
    minX: -12,
    maxX: 12,
    minZ: -4,
    maxZ: 2,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'carpet',
  },
  {
    id: 'ff_gallery',
    areaName: 'Upper Gallery',
    minX: -4,
    maxX: 4,
    minZ: 2,
    maxZ: 12,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'wood',
  },
  {
    id: 'ff_balcony',
    areaName: 'Moonlit Balcony',
    minX: -4,
    maxX: 4,
    minZ: 12,
    maxZ: 15.5,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'stone',
  },
  {
    id: 'ff_master_bed',
    areaName: 'Master Bedroom',
    minX: -12,
    maxX: -4,
    minZ: 2,
    maxZ: 12,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'carpet',
  },
  {
    id: 'ff_study',
    areaName: 'Locked Study',
    minX: -12,
    maxX: -4,
    minZ: -10,
    maxZ: -4,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'wood',
  },
  {
    id: 'ff_east_bed',
    areaName: 'East Bedroom',
    minX: 4,
    maxX: 12,
    minZ: 2,
    maxZ: 12,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'wood',
  },
  {
    id: 'ff_bathroom',
    areaName: 'Bathroom',
    minX: 4,
    maxX: 12,
    minZ: -10,
    maxZ: -4,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'tile',
  },
  {
    id: 'ff_attic_landing',
    areaName: 'Upper North Landing',
    minX: -4,
    maxX: 4,
    minZ: -10,
    maxZ: -4,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'wood',
  },

  {
    id: 'ff_west_hall',
    areaName: 'West Wing Gallery',
    minX: -22,
    maxX: -12,
    minZ: -4,
    maxZ: 2,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'carpet',
  },
  {
    id: 'ff_nursery',
    areaName: 'West Guest Suite',
    minX: -22,
    maxX: -12,
    minZ: 2,
    maxZ: 12,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'wood',
  },
  {
    id: 'ff_archives',
    areaName: 'West Archives',
    minX: -22,
    maxX: -12,
    minZ: -10,
    maxZ: -4,
    yStart: 3.6,
    yEnd: 3.6,
    material: 'wood',
  },

  // === ATTIC (Y = 7.2) ===
  {
    id: 'attic_main',
    areaName: 'Dusty Attic',
    minX: -12,
    maxX: 12,
    minZ: -10,
    maxZ: 4,
    yStart: 7.2,
    yEnd: 7.2,
    material: 'wood',
  },

  // === BASEMENT (Y = -3.6) ===
  {
    id: 'bm_storage',
    areaName: 'Basement Storage',
    minX: 0,
    maxX: 12,
    minZ: -10,
    maxZ: 2,
    yStart: -3.6,
    yEnd: -3.6,
    material: 'stone',
  },
  {
    id: 'bm_workshop',
    areaName: 'Basement Workshop',
    minX: 0,
    maxX: 12,
    minZ: 2,
    maxZ: 11.5,
    yStart: -3.6,
    yEnd: -3.6,
    material: 'stone',
  },
  {
    id: 'bm_boiler',
    areaName: 'Wine Cellar & Boiler',
    minX: -12,
    maxX: 0,
    minZ: 4,
    maxZ: 11.5,
    yStart: -3.6,
    yEnd: -3.6,
    material: 'stone',
  },
  {
    id: 'bm_secret',
    areaName: 'Secret Vault Room',
    minX: -12,
    maxX: -1,
    minZ: -10,
    maxZ: 4,
    yStart: -3.6,
    yEnd: -3.6,
    material: 'stone',
  },
  {
    id: 'bm_tunnel',
    areaName: 'Underground Exit Tunnel',
    minX: -4,
    maxX: 0,
    minZ: -18,
    maxZ: -10,
    yStart: -3.6,
    yEnd: -3.6,
    material: 'stone',
  },
];

export const DOOR_DEFS: DoorDef[] = [
  {
    id: 'door_start_foyer',
    x: -4,
    y: 0,
    z: 8,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'Guest Room Door',
    swingDir: 1,
  },
  {
    id: 'door_start_living',
    x: -8,
    y: 0,
    z: 4,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'Living Room Door',
    swingDir: -1,
  },
  {
    id: 'door_foyer_dining',
    x: 4,
    y: 0,
    z: 8,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'Dining Room Door',
    swingDir: 1,
  },
  {
    id: 'door_hall_kitchen',
    x: 4,
    y: 0,
    z: -1.5,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'Kitchen Door',
    swingDir: 1,
  },
  {
    id: 'door_storage_locked',
    x: -0.2,
    y: 0,
    z: -4,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    lockedKey: 'storage_key',
    label: 'Storage Room Door',
    swingDir: 1,
  },
  {
    id: 'door_garden',
    x: 12,
    y: 0,
    z: 6,
    axis: 'z',
    width: 1.5,
    height: 2.6,
    label: 'Garden Door',
    swingDir: 1,
  },
  {
    id: 'door_ff_master',
    x: -8,
    y: 3.6,
    z: 2,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'Master Bedroom Door',
    swingDir: 1,
  },
  {
    id: 'door_ff_study_locked',
    x: -8,
    y: 3.6,
    z: -4,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    lockedKey: 'study_key',
    label: 'Study Door',
    swingDir: -1,
  },
  {
    id: 'door_ff_east_bed',
    x: 8,
    y: 3.6,
    z: 2,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'East Bedroom Door',
    swingDir: 1,
  },
  {
    id: 'door_ff_bathroom',
    x: 8,
    y: 3.6,
    z: -4,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'Bathroom Door',
    swingDir: -1,
  },
  {
    id: 'door_ff_balcony',
    x: 0.5,
    y: 3.6,
    z: 12,
    axis: 'x',
    width: 1.5,
    height: 2.5,
    label: 'Balcony Door',
    swingDir: 1,
  },
  {
    id: 'door_bm_workshop',
    x: 8.5,
    y: -3.6,
    z: 2,
    axis: 'x',
    width: 1.5,
    height: 2.5,
    label: 'Workshop Door',
    swingDir: 1,
  },
  // Expanded Mansion Doors
  {
    id: 'door_living_library',
    x: -12,
    y: 0,
    z: -2.6,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'Library Door',
    swingDir: -1,
  },
  {
    id: 'door_library_parlor',
    x: -17,
    y: 0,
    z: 2,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'Parlor Arch Door',
    swingDir: 1,
  },
  {
    id: 'door_guest_parlor',
    x: -12,
    y: 0,
    z: 8.4,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'West Parlor Door',
    swingDir: -1,
  },
  {
    id: 'door_kitchen_conservatory',
    x: 12,
    y: 0,
    z: -3.6,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'Conservatory Door',
    swingDir: 1,
  },
  {
    id: 'door_conservatory_garden',
    x: 16,
    y: 0,
    z: -2,
    axis: 'x',
    width: 1.5,
    height: 2.5,
    label: 'Garden Glass Door',
    swingDir: 1,
  },
  {
    id: 'door_ff_west_wing',
    x: -12,
    y: 3.6,
    z: -1.0,
    axis: 'z',
    width: 1.4,
    height: 2.5,
    label: 'West Wing Door',
    swingDir: -1,
  },
  {
    id: 'door_ff_nursery',
    x: -17,
    y: 3.6,
    z: 2,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'West Suite Door',
    swingDir: 1,
  },
  {
    id: 'door_ff_archives',
    x: -17,
    y: 3.6,
    z: -4,
    axis: 'x',
    width: 1.4,
    height: 2.5,
    label: 'Archives Door',
    swingDir: -1,
  },
  {
    id: 'door_bm_boiler',
    x: 0,
    y: -3.6,
    z: 8.0,
    axis: 'z',
    width: 1.5,
    height: 2.5,
    label: 'Boiler Cellar Door',
    swingDir: -1,
  },
];

export const HIDING_SPOTS: HidingSpotDef[] = [
  {
    id: 'hide_start_wardrobe',
    type: 'wardrobe',
    label: 'Wardrobe',
    x: -11.0,
    y: 0,
    z: 10.6,
    lookYaw: -Math.PI / 2,
    exitX: -9.6,
    exitZ: 10.6,
    rotY: Math.PI / 2,
  },
  {
    id: 'hide_start_bed',
    type: 'bed',
    label: 'Under Bed',
    x: -10.3,
    y: 0,
    z: 6.2,
    lookYaw: -Math.PI / 2,
    exitX: -8.4,
    exitZ: 6.2,
    rotY: Math.PI / 2,
  },
  {
    id: 'hide_parlor_wardrobe',
    type: 'wardrobe',
    label: 'Parlor Wardrobe',
    x: -21.0,
    y: 0,
    z: 4.2,
    lookYaw: -Math.PI / 2,
    exitX: -19.5,
    exitZ: 4.2,
    rotY: Math.PI / 2,
  },
  {
    id: 'hide_master_wardrobe',
    type: 'wardrobe',
    label: 'Master Wardrobe',
    x: -11.0,
    y: 3.6,
    z: 9.8,
    lookYaw: -Math.PI / 2,
    exitX: -9.6,
    exitZ: 9.8,
    rotY: Math.PI / 2,
  },
  {
    id: 'hide_master_bed',
    type: 'bed',
    label: 'Under Canopy Bed',
    x: -6.0,
    y: 3.6,
    z: 9.5,
    lookYaw: Math.PI / 2,
    exitX: -8.0,
    exitZ: 9.5,
    rotY: -Math.PI / 2,
  },
  {
    id: 'hide_west_bed',
    type: 'bed',
    label: 'Under West Suite Bed',
    x: -20.0,
    y: 3.6,
    z: 9.2,
    lookYaw: -Math.PI / 2,
    exitX: -18.0,
    exitZ: 9.2,
    rotY: Math.PI / 2,
  },
  {
    id: 'hide_east_wardrobe',
    type: 'wardrobe',
    label: 'East Wardrobe',
    x: 11.0,
    y: 3.6,
    z: 9.8,
    lookYaw: Math.PI / 2,
    exitX: 9.6,
    exitZ: 9.8,
    rotY: -Math.PI / 2,
  },
  {
    id: 'hide_bm_alcove',
    type: 'alcove',
    label: 'Dark Crate Alcove',
    x: 1.4,
    y: -3.6,
    z: -8.6,
    lookYaw: Math.PI,
    exitX: 2.5,
    exitZ: -7.2,
    rotY: 0,
  },
  {
    id: 'hide_boiler_alcove',
    type: 'alcove',
    label: 'Boiler Crate Alcove',
    x: -10.2,
    y: -3.6,
    z: 5.4,
    lookYaw: 0,
    exitX: -8.8,
    exitZ: 6.6,
    rotY: 0,
  },
];

export const CONTAINER_DEFS: ContainerDef[] = [
  { id: 'c_start_desk', type: 'drawer_desk', label: 'Guest Desk Drawer', x: -6.2, y: 0, z: 10.9, rotY: Math.PI, tier: 1 },
  { id: 'c_living_cabinet', type: 'cabinet', label: 'Living Room Sideboard', x: -11.0, y: 0, z: 2.5, rotY: Math.PI / 2, tier: 1 },
  { id: 'c_library_desk', type: 'drawer_desk', label: 'Library Reading Desk', x: -20.6, y: 0, z: -8.2, rotY: 0, tier: 1 },
  { id: 'c_parlor_cabinet', type: 'cabinet', label: 'Parlor Tea Cabinet', x: -21.0, y: 0, z: 9.5, rotY: Math.PI / 2, tier: 1 },
  { id: 'c_dining_cabinet', type: 'cabinet', label: 'Dining Hutch', x: 11.0, y: 0, z: 9.5, rotY: -Math.PI / 2, tier: 1 },
  { id: 'c_kitchen_drawer', type: 'drawer_desk', label: 'Kitchen Counter Drawer', x: 11.0, y: 0, z: -2.0, rotY: -Math.PI / 2, tier: 1 },
  { id: 'c_conservatory_trunk', type: 'trunk', label: 'Conservatory Planter Chest', x: 18.8, y: 0, z: -8.6, rotY: -Math.PI / 4, tier: 1 },
  { id: 'c_master_vanity', type: 'drawer_desk', label: 'Master Vanity Drawer', x: -11.0, y: 3.6, z: 5.5, rotY: Math.PI / 2, tier: 1 },
  { id: 'c_nursery_chest', type: 'trunk', label: 'West Suite Trunk', x: -14.2, y: 3.6, z: 10.8, rotY: Math.PI, tier: 1 },
  { id: 'c_archives_cabinet', type: 'cabinet', label: 'Archives Record Cabinet', x: -20.8, y: 3.6, z: -8.6, rotY: Math.PI / 2, tier: 1 },
  { id: 'c_east_desk', type: 'drawer_desk', label: 'Bedside Drawer', x: 11.0, y: 3.6, z: 6.2, rotY: -Math.PI / 2, tier: 1 },
  { id: 'c_bath_cabinet', type: 'cabinet', label: 'Medicine Cabinet', x: 11.1, y: 3.6, z: -7.2, rotY: -Math.PI / 2, tier: 1 },
  { id: 'c_bm_workbench', type: 'drawer_desk', label: 'Workshop Tool Drawer', x: 2.2, y: -3.6, z: 9.8, rotY: Math.PI, tier: 1 },
  { id: 'c_boiler_drawer', type: 'drawer_desk', label: 'Boiler Cellar Cabinet', x: -2.2, y: -3.6, z: 10.4, rotY: Math.PI, tier: 1 },
  { id: 'c_storage_trunk', type: 'trunk', label: 'Storage Chest', x: 0.2, y: 0, z: -8.5, rotY: 0, tier: 2 },
  { id: 'c_attic_trunk', type: 'trunk', label: 'Dusty Steamer Trunk', x: -5.2, y: 7.2, z: -6.8, rotY: Math.PI / 4, tier: 2 },
  { id: 'c_attic_east_chest', type: 'trunk', label: 'East Attic Lockbox', x: 9.5, y: 7.2, z: -8.2, rotY: -Math.PI / 4, tier: 2 },
  { id: 'c_study_desk', type: 'drawer_desk', label: 'Study Archive Drawer', x: -8.2, y: 3.6, z: -8.5, rotY: 0, tier: 3 },
];

export interface OpenItemSpotDef {
  id: string;
  x: number;
  y: number;
  z: number;
  tier: 1 | 2 | 3;
}

export const OPEN_ITEM_SPOTS: OpenItemSpotDef[] = [
  { id: 'spot_living_table', x: -8.0, y: 0.76, z: -1.5, tier: 1 },
  { id: 'spot_dining_table', x: 8.0, y: 0.815, z: 5.2, tier: 1 },
  { id: 'spot_library_table', x: -17.0, y: 0.815, z: -4.2, tier: 1 },
  { id: 'spot_parlor_table', x: -17.0, y: 0.59, z: 4.6, tier: 1 },
  { id: 'spot_conservatory_bench', x: 16.0, y: 0.88, z: -6.8, tier: 1 },
  { id: 'spot_garden_well', x: 18.5, y: 0.9, z: 1.05, tier: 1 },
  { id: 'spot_garden_gazebo', x: 24.5, y: 0.86, z: 5.5, tier: 1 },
  { id: 'spot_balcony_floor', x: 2.4, y: 3.6, z: 14.2, tier: 1 },
  { id: 'spot_archives_table', x: -17.0, y: 4.4, z: -7.0, tier: 1 },
  { id: 'spot_nursery_table', x: -18.5, y: 4.38, z: 5.5, tier: 1 },
  { id: 'spot_boiler_crate', x: -5.5, y: -2.68, z: 6.2, tier: 1 },
  { id: 'spot_storage_shelf', x: -2.6, y: 0.88, z: -8.8, tier: 2 },
  { id: 'spot_attic_crate', x: 8.8, y: 8.02, z: -4.6, tier: 2 },
  { id: 'spot_study_desk', x: -8.2, y: 4.415, z: -7.2, tier: 3 },
];

// Connected 3D Waypoint Graph for Search Spots & Fallback Patrol Targets across all Expanded Floors
export const WAYPOINT_GRAPH: WaypointNode[] = [
  // Ground Floor
  { id: 'wp_foyer', x: 0, y: 0, z: 8, neighbors: ['wp_hall_s', 'wp_start_door', 'wp_dining_door'], isSearchSpot: true },
  { id: 'wp_start_door', x: -3.0, y: 0, z: 8, neighbors: ['wp_foyer', 'wp_start_room'], doorId: 'door_start_foyer' },
  { id: 'wp_start_room', x: -7.5, y: 0, z: 8, neighbors: ['wp_start_door', 'wp_living_door', 'wp_parlor_door'], isSearchSpot: true },
  { id: 'wp_parlor_door', x: -13.5, y: 0, z: 8.4, neighbors: ['wp_start_room', 'wp_parlor'], doorId: 'door_guest_parlor' },
  { id: 'wp_parlor', x: -17.0, y: 0, z: 9.0, neighbors: ['wp_parlor_door', 'wp_library_door'], isSearchSpot: true },
  { id: 'wp_living_door', x: -8, y: 0, z: 3.0, neighbors: ['wp_start_room', 'wp_living'], doorId: 'door_start_living' },
  { id: 'wp_living', x: -9.5, y: 0, z: -1.5, neighbors: ['wp_living_door', 'wp_library_living_door'], isSearchSpot: true },
  { id: 'wp_library_living_door', x: -13.2, y: 0, z: -2.6, neighbors: ['wp_living', 'wp_library'], doorId: 'door_living_library' },
  { id: 'wp_library_door', x: -17.0, y: 0, z: 0.8, neighbors: ['wp_parlor', 'wp_library'], doorId: 'door_library_parlor' },
  { id: 'wp_library', x: -14.8, y: 0, z: -4.2, neighbors: ['wp_library_living_door', 'wp_library_door'], isSearchSpot: true },
  { id: 'wp_hall_s', x: 0.2, y: 0, z: 3.8, neighbors: ['wp_foyer', 'wp_hall_c', 'wp_stair_gf_bot'] },
  { id: 'wp_hall_c', x: 0.2, y: 0, z: -1.5, neighbors: ['wp_hall_s', 'wp_kitchen_door', 'wp_storage_door'] },
  { id: 'wp_storage_door', x: -0.2, y: 0, z: -5.2, neighbors: ['wp_hall_c'], doorId: 'door_storage_locked', isSearchSpot: true },
  { id: 'wp_dining_door', x: 5.0, y: 0, z: 8, neighbors: ['wp_foyer', 'wp_dining'], doorId: 'door_foyer_dining' },
  { id: 'wp_dining', x: 6.2, y: 0, z: 6.0, neighbors: ['wp_dining_door', 'wp_kitchen'], isSearchSpot: true },
  { id: 'wp_kitchen_door', x: 5.0, y: 0, z: -1.5, neighbors: ['wp_hall_c', 'wp_kitchen'], doorId: 'door_hall_kitchen' },
  { id: 'wp_kitchen', x: 8, y: 0, z: -1.5, neighbors: ['wp_dining', 'wp_kitchen_door', 'wp_cellar_top', 'wp_conservatory'], isSearchSpot: true },
  { id: 'wp_conservatory', x: 14.5, y: 0, z: -4.0, neighbors: ['wp_kitchen', 'wp_garden_shed'], doorId: 'door_kitchen_conservatory', isSearchSpot: true },
  { id: 'wp_garden_shed', x: 22.0, y: 0, z: -4.4, neighbors: ['wp_conservatory', 'wp_garden_playhouse'], isSearchSpot: true },
  { id: 'wp_garden_playhouse', x: 14.6, y: 0, z: 7.8, neighbors: ['wp_dining', 'wp_garden_shed'], doorId: 'door_garden', isSearchSpot: true },

  // Grand Staircase GF <-> FF
  { id: 'wp_stair_gf_bot', x: -2.7, y: 0.2, z: 3.2, neighbors: ['wp_hall_s', 'wp_stair_gf_mid'] },
  { id: 'wp_stair_gf_mid', x: -2.7, y: 1.8, z: 0.5, neighbors: ['wp_stair_gf_bot', 'wp_stair_ff_top'] },
  { id: 'wp_stair_ff_top', x: -2.7, y: 3.6, z: -2.9, neighbors: ['wp_stair_gf_mid', 'wp_ff_corr_w', 'wp_ff_corr_e'] },

  // First Floor
  { id: 'wp_ff_corr_w', x: -8, y: 3.6, z: -1.2, neighbors: ['wp_stair_ff_top', 'wp_ff_master', 'wp_ff_west_hall'], isSearchSpot: true },
  { id: 'wp_ff_west_hall', x: -16.0, y: 3.6, z: -1.0, neighbors: ['wp_ff_corr_w', 'wp_ff_nursery', 'wp_ff_archives'], doorId: 'door_ff_west_wing', isSearchSpot: true },
  { id: 'wp_ff_nursery', x: -17.0, y: 3.6, z: 4.0, neighbors: ['wp_ff_west_hall'], doorId: 'door_ff_nursery', isSearchSpot: true },
  { id: 'wp_ff_archives', x: -17.0, y: 3.6, z: -5.2, neighbors: ['wp_ff_west_hall'], doorId: 'door_ff_archives', isSearchSpot: true },
  { id: 'wp_ff_master', x: -8, y: 3.6, z: 5.5, neighbors: ['wp_ff_corr_w'], doorId: 'door_ff_master', isSearchSpot: true },
  { id: 'wp_ff_corr_e', x: 2.5, y: 3.6, z: -1.2, neighbors: ['wp_stair_ff_top', 'wp_ff_gallery', 'wp_ff_east_c'] },
  { id: 'wp_ff_gallery', x: 0.5, y: 3.6, z: 6.5, neighbors: ['wp_ff_corr_e'], isSearchSpot: true },
  { id: 'wp_ff_east_c', x: 8, y: 3.6, z: -1.2, neighbors: ['wp_ff_corr_e', 'wp_ff_east_bed', 'wp_ff_bath'], isSearchSpot: true },
  { id: 'wp_ff_east_bed', x: 8, y: 3.6, z: 5.5, neighbors: ['wp_ff_east_c'], doorId: 'door_ff_east_bed', isSearchSpot: true },
  { id: 'wp_ff_bath', x: 8, y: 3.6, z: -6.5, neighbors: ['wp_ff_east_c'], doorId: 'door_ff_bathroom', isSearchSpot: true },

  // Cellar Staircase GF <-> Basement
  { id: 'wp_cellar_top', x: 5.4, y: 0.0, z: -3.2, neighbors: ['wp_kitchen', 'wp_cellar_mid'] },
  { id: 'wp_cellar_mid', x: 5.4, y: -1.8, z: -6.0, neighbors: ['wp_cellar_top', 'wp_bm_storage'] },
  { id: 'wp_bm_storage', x: 5.4, y: -3.6, z: -8.8, neighbors: ['wp_cellar_mid', 'wp_bm_center'], isSearchSpot: true },
  { id: 'wp_bm_center', x: 8.5, y: -3.6, z: -2.0, neighbors: ['wp_bm_storage', 'wp_bm_workshop'], isSearchSpot: true },
  { id: 'wp_bm_workshop', x: 8.5, y: -3.6, z: 6.0, neighbors: ['wp_bm_center', 'wp_bm_boiler'], doorId: 'door_bm_workshop', isSearchSpot: true },
  { id: 'wp_bm_boiler', x: -4.0, y: -3.6, z: 8.0, neighbors: ['wp_bm_workshop'], doorId: 'door_bm_boiler', isSearchSpot: true },
];
