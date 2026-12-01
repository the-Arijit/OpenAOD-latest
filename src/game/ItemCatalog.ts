import {
  DEFAULT_SETTINGS,
  GameSettings,
  ItemDefinition,
  ItemId,
  PuzzleProgress,
  SavedRunState,
} from './types';

export const ITEM_CATALOG: Record<ItemId, ItemDefinition> = {
  storage_key: {
    id: 'storage_key',
    name: 'Rusty Iron Storage Key',
    description: 'A small, heavy rust-red iron key with a crimson tag and round ring bow. Opens the Storage Room.',
    category: 'key',
  },
  study_key: {
    id: 'study_key',
    name: 'Gold Emerald Study Key',
    description: 'A medium antique-gold key set with a green emerald clover bow. Opens the upstairs Study.',
    category: 'key',
  },
  master_key: {
    id: 'master_key',
    name: 'Silver Skeleton Master Key',
    description: 'A large, gleaming moonlight-silver skeleton key with a ruby collar. Unlocks the Main Exit deadbolt.',
    category: 'key',
  },
  gun_key: {
    id: 'gun_key',
    name: 'Gun Cabinet Key',
    description: 'A heavy oxidized gunmetal key with a cross-slotted bit. Unlocks the Wall Gun Cabinet.',
    category: 'key',
  },
  pistol: {
    id: 'pistol',
    name: 'Vintage Service Pistol',
    description: 'A heavy-steel semi-automatic pistol with checkered walnut grips. Aim and fire to incapacitate The Caretaker or spring bear traps from safety.',
    category: 'weapon',
  },
  pistol_ammo: {
    id: 'pistol_ammo',
    name: 'Pistol Ammunition Box',
    description: 'A box of cartridges. Tap [Use] or [Q] to reload +3 rounds into your Pistol.',
    category: 'consumable',
    consumable: true,
  },
  pliers: {
    id: 'pliers',
    name: 'Insulated Wire Pliers',
    description: 'Heavy-duty rusted cutters with rubber grips. Can sever alarm wiring.',
    category: 'tool',
  },
  hammer: {
    id: 'hammer',
    name: 'Claw Hammer',
    description: 'Balanced carpenter hammer. Useful for prying nailed planks and barricades.',
    category: 'tool',
  },
  copper_wire: {
    id: 'copper_wire',
    name: 'Copper Filament Coil',
    description: 'Clean copper winding salvaged from old machinery. Could bridge a blown fuse.',
    category: 'component',
    combineWith: 'blown_fuse',
    combineResult: 'repaired_fuse',
  },
  blown_fuse: {
    id: 'blown_fuse',
    name: 'Blown Main Fuse',
    description: 'A scorched ceramic cartridge fuse. Combine with Copper Filament Coil to repair.',
    category: 'component',
    combineWith: 'copper_wire',
    combineResult: 'repaired_fuse',
  },
  repaired_fuse: {
    id: 'repaired_fuse',
    name: 'Repaired Main Fuse',
    description: 'A re-wound heavy ceramic fuse ready for the Basement Circuit Breaker.',
    category: 'component',
  },
  carved_crest: {
    id: 'carved_crest',
    name: 'Hollow Book Crest',
    description: 'A weighted stone-and-brass emblem shaped to slot into the Living Room bookcase.',
    category: 'component',
  },
  access_card: {
    id: 'access_card',
    name: 'Security Access Card',
    description: 'Magnetic brass-trimmed passcard for the Basement Secret Vault.',
    category: 'key',
  },
  battery: {
    id: 'battery',
    name: 'Heavy-Duty Battery',
    description: 'Restores +45% charge to your flashlight when used.',
    category: 'consumable',
    consumable: true,
  },
  note_welcome: {
    id: 'note_welcome',
    name: 'Torn Diary Page',
    description: 'A hurried warning scribbled in charcoal.',
    category: 'note',
    noteContent:
      'Day 1 — The doors are bolted from within. He walks the halls listening for every heavy step or dropped tool. Keep low, use the wardrobes or crawl beneath the beds when his lantern draws near. Three locks hold the front foyer: timber planks, the wired alarm latch, and the Master Deadbolt.',
  },
  note_fuse: {
    id: 'note_fuse',
    name: 'Caretaker Maintenance Log',
    description: 'Oil-stained workshop instructions.',
    category: 'note',
    noteContent:
      'WORKSHOP LOG: Main security breaker tripped again. Cartridge fuse blew clean through. Keep a spare ceramic housing and copper coil separate so intruders cannot restore power. Once the repaired fuse is seated in the Basement Breaker, throw the lever to energize the foyer alarm terminal—then cut its line with insulated pliers.',
  },
  note_passage: {
    id: 'note_passage',
    name: 'Architect Sketch',
    description: 'Faded blueprint of the Living Room hearth.',
    category: 'note',
    noteContent:
      'PRIVATE ARCHIVE NOTE: Behind the western bookshelf in the Living Room lies the old service stair to the Secret Vault. Place the Hollow Book Crest into the vacant shelf recess to release the counterweights. The Master Key is locked inside the Basement Vault.',
  },
  note_exit: {
    id: 'note_exit',
    name: 'Guard Shift Memo',
    description: 'Stamped memorandum from the upstairs Study.',
    category: 'note',
    noteContent:
      'SECURITY PROTOCOL: 1. Hammer removes front exit timber barricade (and attic hatch planks). 2. Restore Basement power, then sever the energized exit alarm wire with Pliers. 3. Unlock the Vault in the Secret Basement Room with the Access Card to claim the Master Exit Key.',
  },
};

export const INITIAL_PUZZLE_PROGRESS: PuzzleProgress = {
  storageUnlocked: false,
  studyUnlocked: false,
  secretPassageOpen: false,
  atticUnbarred: false,
  breakerFuseInstalled: false,
  powerRestored: false,
  vaultUnlocked: false,
  exitPlanksRemoved: false,
  exitAlarmCut: false,
  exitDeadboltUnlocked: false,
  gunCabinetUnlocked: false,
  gunCabinetPistolTaken: false,
  gunCabinetAmmoTaken: false,
  pistolAmmo: 3,
  caretakerKnockedOut: false,
  caretakerKnockoutTimer: 0,
};

const SETTINGS_KEY = 'the_last_night_settings_v1';
const RUN_SAVE_KEY = 'the_last_night_save_v1';
const LAST_MATCH_KEY = 'the_last_night_last_match_v1';

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    if ((merged.difficulty as string) === 'normal') {
      merged.difficulty = 'medium';
    }
    if (!merged.touchControls) {
      merged.touchControls = 'auto';
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedRun(): SavedRunState | null {
  try {
    const raw = localStorage.getItem(RUN_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedRunState;
    if (!parsed || typeof parsed.day !== 'number') return null;
    if ((parsed.difficulty as string) === 'normal') {
      parsed.difficulty = 'medium';
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveRunState(state: SavedRunState): void {
  try {
    localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearSavedRun(): void {
  try {
    localStorage.removeItem(RUN_SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function loadLastMatchPlacements(): Record<string, ItemId> {
  try {
    const raw = localStorage.getItem(LAST_MATCH_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLastMatchPlacements(placements: Record<string, ItemId>): void {
  try {
    localStorage.setItem(LAST_MATCH_KEY, JSON.stringify(placements));
  } catch {
    // Ignore
  }
}
