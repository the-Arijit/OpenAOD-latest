import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { MainMenu } from './components/MainMenu';
import { SettingsModal } from './components/SettingsModal';
import { TouchActionType } from './components/TouchController';
import { checkWebGLSupport, preloadGameAssets } from './game/AssetPreloader';
import { GameEngine } from './game/GameEngine';
import {
  INITIAL_PUZZLE_PROGRESS,
  loadSavedRun,
  loadSettings,
  saveSettings,
} from './game/ItemCatalog';
import {
  GamePhase,
  GameSettings,
  HudState,
  InventoryItem,
  SavedRunState,
} from './game/types';

const INITIAL_HUD: HudState = {
  day: 1,
  maxDays: 5,
  dayTimeRemaining: 180,
  health: 100,
  maxHealth: 100,
  damageFlash: 0,
  stamina: 100,
  battery: 100,
  flashlightOn: true,
  isCrouching: false,
  isHiding: false,
  hidingLabel: '',
  noiseLevel: 0,
  visibilityLevel: 0.5,
  caretakerState: 'PATROL',
  caretakerDistance: 20,
  interactionPrompt: null,
  interactionKind: null,
  secondaryPrompt: null,
  inventory: [null, null, null, null, null],
  selectedSlot: 0,
  selectedItemName: null,
  selectedItemConsumable: false,
  selectedItemCategory: null,
  puzzleProgress: { ...INITIAL_PUZZLE_PROGRESS },
  elapsedRunSeconds: 0,
  currentAreaName: 'Guest Quarters',
  pointerLocked: false,
  gameMode: 'survival',
  trappedByTrap: false,
  trapEscapeProgress: 0,
  isLookingAtTrap: false,
  pistolEquipped: false,
  ammoCount: 3,
  caretakerKnockedOut: false,
  caretakerKnockoutRemaining: 0,
  touchControlsActive: false,
};

function detectMobilePortrait(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth && window.innerWidth < 768;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<GamePhase>('menu');
  const settingsOpenRef = useRef(false);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [inspectedItem, setInspectedItem] = useState<InventoryItem | null>(null);
  const [savedRun, setSavedRun] = useState<SavedRunState | null>(() => loadSavedRun());

  // Loading, WebGL Error, and Context Recovery States
  const [loadProgress, setLoadProgress] = useState(5);
  const [loadStage, setLoadStage] = useState('Initializing engine...');
  const [isLoaded, setIsLoaded] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // Mobile Orientation & Network Status
  const [isPortrait, setIsPortrait] = useState<boolean>(() => detectMobilePortrait());
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  phaseRef.current = phase;
  settingsOpenRef.current = settingsOpen;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Orientation / Resize detection + safe pause when Mobile Mode enters portrait
  useEffect(() => {
    const checkOrientation = () => {
      const portrait = detectMobilePortrait();
      setIsPortrait(portrait);
      if (!portrait) {
        setPortraitDismissed(false);
      }
    };
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const showRotatePrompt =
    isPortrait && hud.touchControlsActive && !portraitDismissed;

  useEffect(() => {
    if (showRotatePrompt && phase === 'playing') {
      engineRef.current?.pauseGame();
    }
  }, [showRotatePrompt, phase]);

  // Android Hardware Back Button (popstate) handling
  useEffect(() => {
    if (phase === 'playing' || settingsOpen) {
      try {
        window.history.pushState({ tlnView: phase }, '');
      } catch {
        // Ignore restricted history APIs
      }
    }
  }, [phase, settingsOpen]);

  useEffect(() => {
    const onPopState = () => {
      if (settingsOpenRef.current) {
        setSettingsOpen(false);
        return;
      }
      if (phaseRef.current === 'inspecting') {
        engineRef.current?.closeInspect();
        return;
      }
      if (phaseRef.current === 'playing') {
        engineRef.current?.pauseGame();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Staged Asset Preloader & Engine Initialization
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let localEngine: GameEngine | null = null;

    setIsLoaded(false);
    setFatalError(null);
    setContextLost(false);
    setLoadProgress(5);
    setLoadStage('Checking 3D graphics capabilities...');

    const boot = async () => {
      const glCheck = checkWebGLSupport();
      if (!glCheck.ok) {
        if (!cancelled) {
          setFatalError(glCheck.reason ?? 'WebGL is unavailable in this browser.');
        }
        return;
      }

      const preloaded = await preloadGameAssets((pct, stage) => {
        if (!cancelled) {
          setLoadProgress(pct);
          setLoadStage(stage);
        }
      });

      if (cancelled) return;

      try {
        setLoadProgress(85);
        setLoadStage('Compiling shaders & mansion geometry...');
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        if (cancelled) return;

        localEngine = new GameEngine(
          container,
          loadSettings(),
          {
            onPhaseChange: (nextPhase) => {
              setPhase(nextPhase);
              if (nextPhase === 'menu' || nextPhase === 'gameover' || nextPhase === 'victory') {
                setSavedRun(loadSavedRun());
              }
            },
            onHudUpdate: (nextHud) => setHud(nextHud),
            onToast: showToast,
            onInspectItem: (item) => setInspectedItem(item),
            onContextLostChange: (lost) => setContextLost(lost),
          },
          preloaded.jumpscareAudioBytes
        );

        engineRef.current = localEngine;
        setLoadProgress(100);
        setLoadStage('Ready');
        setIsLoaded(true);

        if (preloaded.warnings.length > 0) {
          showToast(preloaded.warnings[0]);
        }
      } catch (err) {
        console.error('GameEngine initialization failed:', err);
        if (!cancelled) {
          setFatalError(
            err instanceof Error
              ? err.message
              : 'Failed to initialize 3D WebGL mansion renderer.'
          );
        }
      }
    };

    void boot();

    return () => {
      cancelled = true;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (localEngine) {
        localEngine.dispose();
      }
      engineRef.current = null;
    };
  }, [showToast, retryKey]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleNewGame = useCallback(() => {
    engineRef.current?.startNewGame('survival');
  }, []);

  const handleTestGame = useCallback(() => {
    engineRef.current?.startNewGame('practice');
  }, []);

  const handleContinue = useCallback(() => {
    const currentSave = loadSavedRun();
    if (currentSave) {
      engineRef.current?.continueSavedGame(currentSave);
    }
  }, []);

  const handleOpenSettingsFromMenu = useCallback(() => {
    engineRef.current?.audio.init();
    setSettingsOpen(true);
  }, []);

  // Stable touch & HUD callbacks so TouchController pointer captures never reset mid-drag
  const handleTouchMove = useCallback((x: number, y: number, run: boolean) => {
    engineRef.current?.setTouchMove(x, y, run);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.applyTouchLook(dx, dy);
  }, []);

  const handleTouchAction = useCallback((act: TouchActionType) => {
    engineRef.current?.triggerTouchAction(act);
  }, []);

  const handleTrapHold = useCallback((held: boolean) => {
    engineRef.current?.setTrapHold(held);
  }, []);

  const handleResume = useCallback(() => engineRef.current?.resumeGame(), []);
  const handleOpenSettings = useCallback(() => setSettingsOpen(true), []);
  const handleRestart = useCallback(() => engineRef.current?.startNewGame(hud.gameMode), [hud.gameMode]);
  const handleMainMenu = useCallback(() => engineRef.current?.returnToMenu(), []);
  const handleCloseInspect = useCallback(() => engineRef.current?.closeInspect(), []);
  const handleWakeNextDay = useCallback(() => engineRef.current?.wakeUpNextDay(), []);
  const handleSelectSlot = useCallback((slot: number) => engineRef.current?.selectSlot(slot), []);
  const handleLockPointer = useCallback(() => engineRef.current?.requestPointerLock(), []);

  const handleDismissRotatePrompt = useCallback(() => {
    setPortraitDismissed(true);
    engineRef.current?.resumeGame();
  }, []);

  const handleSwitchToPCMode = useCallback(() => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, touchControls: 'off' };
      saveSettings(next);
      engineRef.current?.updateSettings(next);
      return next;
    });
    engineRef.current?.resumeGame();
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080908] select-none touch-none">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle atmospheric vignette */}
      <div className="horror-vignette pointer-events-none fixed inset-0 z-10" />

      {/* Loading Screen */}
      {!isLoaded && !fatalError && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060706] p-6 text-center">
          <p className="font-editorial italic text-sm sm:text-base text-[#b49a6a] tracking-wide">
            Blackwood Manor
          </p>
          <h1 className="font-display mt-1 text-3xl sm:text-5xl font-bold tracking-[0.16em] text-[#ede7dc]">
            THE LAST NIGHT
          </h1>
          <div className="mt-8 w-full max-w-xs space-y-2.5">
            <div className="h-1.5 w-full bg-[#191c19] border border-[#e6e1d8]/12 overflow-hidden">
              <div
                className="h-full bg-[#c5a970] transition-all duration-200"
                style={{ width: `${Math.max(4, Math.min(100, loadProgress))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#9b968a]">
              <span className="truncate pr-2">{loadStage}</span>
              <span className="font-mono-nums text-[#c9bca6]">{loadProgress}%</span>
            </div>
          </div>
        </div>
      )}

      {/* WebGL / Asset Initialization Failure Screen */}
      {fatalError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070505] p-6 text-center">
          <div className="w-full max-w-md border border-[#8f251e]/45 bg-[#120b0a] p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#8f251e]/50 bg-[#1e100f] text-[#e07b72]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl tracking-[0.14em] text-[#ede7dc]">
              3D RENDERER UNAVAILABLE
            </h2>
            <p className="text-xs leading-relaxed text-[#b5afa3]">
              {fatalError} Try closing other heavy browser tabs or enabling hardware acceleration in Chrome settings.
            </p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#e6e1d8] px-6 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#080908] hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>RETRY LOADING</span>
            </button>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Recovery Banner */}
      {contextLost && !fatalError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6 text-center">
          <div className="w-full max-w-sm border border-[#b49a6a]/40 bg-[#111311] p-6 space-y-4">
            <h2 className="font-display text-lg tracking-[0.14em] text-[#ede7dc]">
              GRAPHICS CONTEXT INTERRUPTED
            </h2>
            <p className="text-xs leading-relaxed text-[#9b968a]">
              The device temporarily reclaimed 3D graphics memory. Reload if rendering does not resume automatically.
            </p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="min-h-[44px] w-full bg-[#e6e1d8] px-5 py-2 text-xs font-semibold tracking-[0.14em] text-[#080908]"
            >
              REBUILD SCENE
            </button>
          </div>
        </div>
      )}

      {isLoaded && !fatalError && phase === 'menu' && (
        <MainMenu
          savedRun={savedRun}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onNewGame={handleNewGame}
          onTestGame={handleTestGame}
          onContinue={handleContinue}
          onOpenSettings={handleOpenSettingsFromMenu}
        />
      )}

      {isLoaded && !fatalError && phase !== 'menu' && (
        <GameHud
          phase={phase}
          hud={hud}
          toast={toast}
          inspectedItem={inspectedItem}
          isPortrait={isPortrait}
          showRotatePrompt={showRotatePrompt}
          isOnline={isOnline}
          onDismissRotatePrompt={handleDismissRotatePrompt}
          onSwitchToPCMode={handleSwitchToPCMode}
          onResume={handleResume}
          onOpenSettings={handleOpenSettings}
          onRestart={handleRestart}
          onMainMenu={handleMainMenu}
          onCloseInspect={handleCloseInspect}
          onWakeNextDay={handleWakeNextDay}
          onSelectSlot={handleSelectSlot}
          onLockPointer={handleLockPointer}
          onMove={handleTouchMove}
          onLook={handleTouchLook}
          onAction={handleTouchAction}
          onTrapHold={handleTrapHold}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdate={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
