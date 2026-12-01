export type GraphicsQuality = 'low' | 'medium' | 'high';
export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'extreme';
export type FloorMaterial = 'wood' | 'stone' | 'tile' | 'carpet' | 'gravel';
export type GameMode = 'survival' | 'practice';

export type GamePhase =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'inspecting'
  | 'caught'
  | 'gameover'
  | 'victory';

export type CaretakerState =
  | 'PATROL'
  | 'INVESTIGATE'
  | 'SEARCH'
  | 'CHASE'
  | 'LOST_TARGET';

export type TouchControlSetting = 'auto' | 'always' | 'off';

export interface GameSettings {
  graphics: GraphicsQuality;
  mouseSensitivity: number; // 0.3 to 2.0
  masterVolume: number; // 0 to 1
  musicVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  brightness: number; // 0.6 to 1.6
  difficulty: DifficultyLevel;
  touchControls: TouchControlSetting;
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'medium',
  mouseSensitivity: 1.0,
  masterVolume: 0.8,
  musicVolume: 0.65,
  sfxVolume: 0.85,
  brightness: 1.0,
  difficulty: 'medium',
  touchControls: 'auto',
};

export type ItemId =
  | 'storage_key'
  | 'study_key'
  | 'master_key'
  | 'gun_key'
  | 'pistol'
  | 'pistol_ammo'
  | 'pliers'
  | 'hammer'
  | 'copper_wire'
  | 'blown_fuse'
  | 'repaired_fuse'
  | 'carved_crest'
  | 'access_card'
  | 'battery'
  | 'note_welcome'
  | 'note_fuse'
  | 'note_passage'
  | 'note_exit';

export interface ItemDefinition {
  id: ItemId;
  name: string;
  description: string;
  category: 'key' | 'tool' | 'component' | 'consumable' | 'note' | 'weapon';
  consumable?: boolean;
  combineWith?: ItemId;
  combineResult?: ItemId;
  noteContent?: string;
}

export interface InventoryItem {
  uid: string;
  id: ItemId;
}

export interface PuzzleProgress {
  storageUnlocked: boolean;
  studyUnlocked: boolean;
  secretPassageOpen: boolean;
  atticUnbarred: boolean;
  breakerFuseInstalled: boolean;
  powerRestored: boolean;
  vaultUnlocked: boolean;
  exitPlanksRemoved: boolean;
  exitAlarmCut: boolean;
  exitDeadboltUnlocked: boolean;
  gunCabinetUnlocked: boolean;
  gunCabinetPistolTaken: boolean;
  gunCabinetAmmoTaken: boolean;
  pistolAmmo: number;
  caretakerKnockedOut: boolean;
  caretakerKnockoutTimer: number;
}

export type InteractiveTargetKind =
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

export interface HudState {
  day: number;
  maxDays: number;
  dayTimeRemaining: number; // seconds
  health: number; // 0..100
  maxHealth: number;
  damageFlash: number; // 0..1
  stamina: number; // 0..100
  battery: number; // 0..100
  flashlightOn: boolean;
  isCrouching: boolean;
  isHiding: boolean;
  hidingLabel: string;
  noiseLevel: number; // 0..1
  visibilityLevel: number; // 0..1
  caretakerState: CaretakerState;
  caretakerDistance: number;
  interactionPrompt: string | null;
  interactionKind: InteractiveTargetKind | null;
  secondaryPrompt: string | null;
  inventory: (InventoryItem | null)[];
  selectedSlot: number;
  selectedItemName: string | null;
  selectedItemConsumable: boolean;
  selectedItemCategory: ItemDefinition['category'] | null;
  puzzleProgress: PuzzleProgress;
  elapsedRunSeconds: number;
  currentAreaName: string;
  pointerLocked: boolean;
  gameMode: GameMode;
  trappedByTrap: boolean;
  trapEscapeProgress: number;
  isLookingAtTrap: boolean;
  pistolEquipped: boolean;
  ammoCount: number;
  caretakerKnockedOut: boolean;
  caretakerKnockoutRemaining: number;
  touchControlsActive: boolean;
}

export interface SavedRunState {
  day: number;
  dayTimeRemaining: number;
  health?: number;
  battery: number;
  inventory: (InventoryItem | null)[];
  puzzleProgress: PuzzleProgress;
  unlockedDoors: string[];
  openedContainers: string[];
  collectedWorldItems: string[];
  itemPlacements: Record<string, ItemId>;
  elapsedRunSeconds: number;
  difficulty: DifficultyLevel;
  gameMode?: GameMode;
}
