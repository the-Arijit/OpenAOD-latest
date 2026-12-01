import React, { useState } from 'react';
import { Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DifficultyLevel, GameSettings, SavedRunState } from '../game/types';

interface MainMenuProps {
  savedRun: SavedRunState | null;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onNewGame: () => void;
  onTestGame: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  savedRun,
  settings,
  onUpdateSettings,
  onNewGame,
  onTestGame,
  onContinue,
  onOpenSettings,
}) => {
  const [subModal, setSubModal] = useState<'howto' | 'credits' | 'ios_install' | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const activeInputMode: 'pc' | 'mobile' =
    settings.touchControls === 'always'
      ? 'mobile'
      : settings.touchControls === 'off'
      ? 'pc'
      : isTouchDevice
      ? 'mobile'
      : 'pc';

  const setInputMode = (mode: 'pc' | 'mobile') => {
    onUpdateSettings({
      ...settings,
      touchControls: mode === 'mobile' ? 'always' : 'off',
    });
  };

  const setDifficulty = (difficulty: DifficultyLevel) => {
    onUpdateSettings({ ...settings, difficulty });
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else if (isIOS) {
      setSubModal('ios_install');
    }
  };

  const difficulties: { id: DifficultyLevel; label: string }[] = [
    { id: 'easy', label: 'Easy' },
    { id: 'medium', label: 'Medium' },
    { id: 'hard', label: 'Hard' },
    { id: 'extreme', label: 'Extreme' },
  ];

  return (
    <div
      className="scroll-touch fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#070807]/94 via-[#070807]/72 to-[#070807]/35 overflow-y-auto"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      {/* Top atmospheric story line */}
      <div className="flex items-center justify-between text-[11px] sm:text-xs tracking-[0.18em] text-[#9b968a] shrink-0">
        <span>ABANDONED BLACKWOOD MANOR</span>
        <span className="hidden xs:inline sm:inline">SURVIVE FIVE DAYS</span>
      </div>

      {/* Responsive 2-column menu layout (fits both desktop and Android landscape without clipping) */}
      <div className="my-auto mx-auto w-full max-w-5xl py-3 grid gap-5 md:grid-cols-12 md:items-center">
        {/* Left: Title, Story, Input Mode & Difficulty */}
        <div className="md:col-span-7 space-y-3 sm:space-y-4">
          <div>
            <p className="font-editorial italic text-base sm:text-lg text-[#b49a6a] tracking-wide">
              He hears every footstep.
            </p>
            <h1 className="font-display title-flicker mt-1 text-3xl sm:text-5xl lg:text-6xl font-bold tracking-[0.12em] text-[#ede7dc] leading-tight">
              THE LAST NIGHT
            </h1>
            <p className="mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-[#a8a295]">
              Awakened inside a locked Victorian estate, uncover hidden passages, restore the dead security grid, and unbolt the front entrance before The Caretaker claims you.
            </p>
          </div>

          {/* Control Mode + Difficulty Quick Selectors */}
          <div className="flex flex-col gap-3 pt-1 max-w-md">
            <div>
              <div className="text-[10px] tracking-[0.16em] text-[#9b968a] mb-1.5">
                CONTROL MODE
              </div>
              <div className="grid grid-cols-2 gap-1.5 bg-[#0a0c0a]/90 p-1 border border-[#e6e1d8]/14">
                <button
                  type="button"
                  onClick={() => setInputMode('pc')}
                  className={`flex min-h-[40px] items-center justify-center gap-2 px-3 text-xs font-medium tracking-wider transition-colors whitespace-nowrap ${
                    activeInputMode === 'pc'
                      ? 'bg-[#2a312a] text-[#f5efe6] border border-[#b49a6a]/45'
                      : 'text-[#8c877c] hover:text-[#e6e1d8]'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5 shrink-0" />
                  <span>PC MODE</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('mobile')}
                  className={`flex min-h-[40px] items-center justify-center gap-2 px-3 text-xs font-medium tracking-wider transition-colors whitespace-nowrap ${
                    activeInputMode === 'mobile'
                      ? 'bg-[#2a312a] text-[#f5efe6] border border-[#b49a6a]/45'
                      : 'text-[#8c877c] hover:text-[#e6e1d8]'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  <span>MOBILE MODE</span>
                </button>
              </div>
            </div>

            <div>
              <div className="text-[10px] tracking-[0.16em] text-[#9b968a] mb-1.5">
                DIFFICULTY
              </div>
              <div className="grid grid-cols-4 gap-1 bg-[#0a0c0a]/90 p-1 border border-[#e6e1d8]/14">
                {difficulties.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDifficulty(d.id)}
                    className={`min-h-[38px] px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.difficulty === d.id
                        ? 'bg-[#6b211a] text-[#f5efe6]'
                        : 'text-[#8c877c] hover:text-[#e6e1d8]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Primary Navigation Actions */}
        <nav className="md:col-span-5 flex flex-col gap-2 w-full max-w-xs md:ml-auto">
          <button
            type="button"
            onClick={onNewGame}
            className="min-h-[44px] w-full border border-[#e6e1d8]/35 bg-[#161a16]/95 px-5 py-2.5 text-left text-sm font-semibold tracking-[0.16em] text-[#f0ece3] transition-colors hover:border-[#b49a6a] hover:bg-[#1e221e] flex items-center justify-between whitespace-nowrap"
          >
            <span>PLAY — NEW GAME</span>
            <span className="text-[10px] tracking-wider text-[#b49a6a]">SURVIVAL</span>
          </button>

          <button
            type="button"
            disabled={!savedRun}
            onClick={onContinue}
            className={`min-h-[44px] w-full border px-5 py-2.5 text-left text-sm font-medium tracking-[0.16em] transition-colors whitespace-nowrap ${
              savedRun
                ? 'border-[#e6e1d8]/25 bg-[#121512]/90 text-[#e6e1d8] hover:border-[#b49a6a] hover:bg-[#1b1f1b]'
                : 'cursor-not-allowed border-[#e6e1d8]/10 bg-[#0d0f0d]/55 text-[#5e5b54]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span>CONTINUE</span>
              {savedRun && (
                <span className="font-mono-nums text-[11px] text-[#b49a6a]">
                  Day {savedRun.day}/5
                </span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={onTestGame}
            className="min-h-[44px] w-full border border-[#7ea880]/35 bg-[#101611]/90 px-5 py-2.5 text-left transition-colors hover:border-[#98c79a] hover:bg-[#162017] whitespace-nowrap"
          >
            <div className="flex items-center justify-between text-xs font-medium tracking-[0.14em] text-[#cde0ce]">
              <span>TEST GAME</span>
              <span className="text-[10px] tracking-wider text-[#7ea880]">NO ENEMY</span>
            </div>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[42px] border border-[#e6e1d8]/16 bg-[#0f110f]/85 px-4 py-2 text-center text-xs tracking-[0.14em] text-[#c9c3b6] transition-colors hover:border-[#e6e1d8]/40 hover:text-white whitespace-nowrap"
            >
              SETTINGS
            </button>

            <button
              type="button"
              onClick={() => setSubModal('howto')}
              className="min-h-[42px] border border-[#e6e1d8]/16 bg-[#0f110f]/85 px-4 py-2 text-center text-xs tracking-[0.14em] text-[#c9c3b6] transition-colors hover:border-[#e6e1d8]/40 hover:text-white whitespace-nowrap"
            >
              HOW TO PLAY
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSubModal('credits')}
              className="min-h-[40px] flex-1 border border-[#e6e1d8]/14 bg-[#0f110f]/80 px-4 py-2 text-center text-xs tracking-[0.14em] text-[#9b968a] transition-colors hover:border-[#e6e1d8]/35 hover:text-white whitespace-nowrap"
            >
              CREDITS
            </button>

            {!isInstalled && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="min-h-[40px] flex-1 border border-[#b49a6a]/45 bg-[#1a1610]/88 px-3 py-2 text-xs font-medium tracking-[0.12em] text-[#e6d5b2] transition-colors hover:border-[#d4ba85] hover:bg-[#262016] flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#b49a6a] shrink-0" />
                <span>INSTALL</span>
              </button>
            )}
          </div>
        </nav>
      </div>

      {/* Footer guidance */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#7d796f] shrink-0">
        {activeInputMode === 'mobile' ? (
          <>
            <span>Left pad to move · Drag right screen to look</span>
            <span aria-hidden="true">·</span>
            <span>Landscape orientation recommended</span>
          </>
        ) : (
          <>
            <span>Click viewport in-game to lock mouse cursor</span>
            <span aria-hidden="true">·</span>
            <span>Press Esc anytime to pause</span>
          </>
        )}
      </div>

      {/* How To Play Modal */}
      {subModal === 'howto' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="scroll-touch w-full max-w-2xl border border-[#e6e1d8]/15 bg-[#111311] p-5 sm:p-8 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e6e1d8]/10 pb-3">
              <h2 className="font-display text-lg sm:text-xl tracking-[0.14em] text-[#e6e1d8]">
                How To Play
              </h2>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="flex h-10 w-10 items-center justify-center border border-[#e6e1d8]/15 text-[#b5afa3] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-5 sm:grid-cols-2 text-sm text-[#c2bcb0]">
              <div>
                <h3 className="text-xs font-semibold tracking-[0.14em] text-[#b49a6a] uppercase">
                  PC & Mobile Controls
                </h3>
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Move</span><span className="font-mono-nums text-[#ede7dc]">WASD / Left Stick</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Look Around</span><span className="font-mono-nums text-[#ede7dc]">Mouse / Right Drag</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Run (Loud)</span><span className="font-mono-nums text-[#ede7dc]">Shift / RUN Btn</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Crouch (Stealth)</span><span className="font-mono-nums text-[#ede7dc]">Ctrl / C / CROUCH</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Interact / Hide</span><span className="font-mono-nums text-[#ede7dc]">E / INTERACT</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Flashlight</span><span className="font-mono-nums text-[#ede7dc]">F / Flash Icon</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Drop Held Item</span><span className="font-mono-nums text-[#ede7dc]">G / DROP</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Inspect / Use</span><span className="font-mono-nums text-[#ede7dc]">Q / USE</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Fire Pistol</span><span className="font-mono-nums text-[#ede7dc]">Left Click / FIRE</span></li>
                  <li className="flex justify-between border-b border-white/5 pb-1"><span>Combine Items</span><span className="font-mono-nums text-[#ede7dc]">R / COMBINE</span></li>
                  <li className="flex justify-between"><span>Slot / Pause</span><span className="font-mono-nums text-[#ede7dc]">1–5 / Esc / Pause</span></li>
                </ul>
              </div>

              <div className="space-y-3.5 text-xs leading-relaxed">
                <div>
                  <h3 className="text-xs font-semibold tracking-[0.14em] text-[#b49a6a] uppercase">
                    Survival, Traps & Pistol
                  </h3>
                  <p className="mt-1.5">
                    The Caretaker patrols all floors, places bear traps, and listens for sprinting or dropped objects. Unlock the Storage Room Gun Cabinet with the Gun Cabinet Key to claim the Pistol—a direct shot incapacitates her for 90 seconds or triggers traps from afar.
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold tracking-[0.14em] text-[#b49a6a] uppercase">
                    Escaping the Mansion
                  </h3>
                  <p className="mt-1.5">
                    The Main Entrance in the Foyer is held by three mechanisms: wooden planks, a powered security wire terminal, and a Master Deadbolt. Search drawers, the attic, the garden, and the basement to repair the breaker fuse, open the secret bookcase, and claim the Master Exit Key.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="min-h-[40px] bg-[#e6e1d8] px-6 py-2 text-xs font-semibold tracking-wider text-[#080908] hover:bg-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credits Modal */}
      {subModal === 'credits' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="scroll-touch w-full max-w-md border border-[#e6e1d8]/15 bg-[#111311] p-6 sm:p-8 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e6e1d8]/10 pb-3">
              <h2 className="font-display text-xl tracking-[0.14em] text-[#e6e1d8]">
                Credits
              </h2>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="flex h-10 w-10 items-center justify-center border border-[#e6e1d8]/15 text-[#b5afa3] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-[#c2bcb0]">
              <p className="font-display text-base text-[#ede7dc]">THE LAST NIGHT</p>
              <p className="text-xs leading-relaxed text-[#9b968a]">
                Original first-person 3D survival horror built with Three.js, procedural PBR textures, A* multi-floor enemy AI, and real-time Web Audio synthesis.
              </p>
              <div className="border-t border-[#e6e1d8]/10 pt-3 text-xs space-y-1.5 text-[#a8a295]">
                <p>3D Engine & Lighting: Three.js WebGL PBR</p>
                <p>Procedural Audio: Web Audio API Synthesizer</p>
                <p>Controls: Desktop Pointer Lock & Mobile Multitouch</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="min-h-[40px] bg-[#e6e1d8] px-6 py-2 text-xs font-semibold tracking-wider text-[#080908] hover:bg-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS Install Instructions Modal */}
      {subModal === 'ios_install' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-[#e6e1d8]/15 bg-[#111311] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e6e1d8]/10 pb-3">
              <h2 className="font-display text-lg tracking-[0.14em] text-[#e6e1d8]">
                Install App
              </h2>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="flex h-10 w-10 items-center justify-center border border-[#e6e1d8]/15 text-[#b5afa3] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#c2bcb0]">
              To install <span className="text-[#ede7dc] font-medium">THE LAST NIGHT</span> on your device, tap the browser <span className="text-[#e6d5b2]">Share</span> button and choose <span className="text-[#e6d5b2]">Add to Home Screen</span>.
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="min-h-[40px] bg-[#e6e1d8] px-5 py-2 text-xs font-semibold tracking-wider text-[#080908] hover:bg-white"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
