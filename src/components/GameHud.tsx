import React from 'react';
import { Flashlight, Pause, RotateCw, Volume2, WifiOff } from 'lucide-react';
import { ITEM_CATALOG } from '../game/ItemCatalog';
import { GamePhase, HudState, InventoryItem } from '../game/types';
import { ItemIcon } from './ItemIcon';
import { TouchActionType, TouchController } from './TouchController';

interface GameHudProps {
  phase: GamePhase;
  hud: HudState;
  toast: string | null;
  inspectedItem: InventoryItem | null;
  isPortrait?: boolean;
  showRotatePrompt?: boolean;
  isOnline?: boolean;
  onDismissRotatePrompt?: () => void;
  onSwitchToPCMode?: () => void;
  onResume: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onCloseInspect: () => void;
  onWakeNextDay: () => void;
  onSelectSlot: (slot: number) => void;
  onLockPointer: () => void;
  onMove?: (x: number, y: number, isRunning: boolean) => void;
  onLook?: (dx: number, dy: number) => void;
  onAction?: (action: TouchActionType) => void;
  onTrapHold?: (held: boolean) => void;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  phase,
  hud,
  toast,
  inspectedItem,
  showRotatePrompt = false,
  isOnline = true,
  onDismissRotatePrompt,
  onSwitchToPCMode,
  onResume,
  onOpenSettings,
  onRestart,
  onMainMenu,
  onCloseInspect,
  onWakeNextDay,
  onSelectSlot,
  onLockPointer,
  onMove,
  onLook,
  onAction,
  onTrapHold,
}) => {
  const selectedItem = hud.inventory[hud.selectedSlot] ?? null;
  const selectedDef = selectedItem ? ITEM_CATALOG[selectedItem.id] : null;

  const canCombine =
    hud.inventory.some((i) => i?.id === 'copper_wire') &&
    hud.inventory.some((i) => i?.id === 'blown_fuse');

  const isPractice = hud.gameMode === 'practice';
  const isTouch = hud.touchControlsActive;

  const chaseTint =
    isPractice
      ? 0
      : hud.caretakerState === 'CHASE'
      ? 0.48
      : hud.caretakerDistance < 9
      ? Math.max(0, (9 - hud.caretakerDistance) / 9) * 0.25
      : 0;

  const renderVitalsBlock = (compact: boolean) => (
    <div
      className={`bg-[#0b0d0b]/82 border border-[#e6e1d8]/12 ${
        compact ? 'px-2.5 py-2 w-40 space-y-1.5' : 'px-3.5 py-2.5 w-48 space-y-2'
      }`}
    >
      {!isPractice && (
        <div>
          <div className="flex justify-between text-[10px] sm:text-[11px] text-[#a8a295]">
            <span>HEALTH</span>
            <span
              className={`font-mono-nums ${
                hud.health <= 35 ? 'text-[#e07b72]' : 'text-[#a8a295]'
              }`}
            >
              {Math.round(hud.health)}/{hud.maxHealth}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full bg-[#1d201d]">
            <div
              className={`h-full transition-all duration-100 ${
                hud.health <= 35
                  ? 'bg-[#a6342a]'
                  : hud.health <= 68
                  ? 'bg-[#b5563b]'
                  : 'bg-[#7e9b79]'
              }`}
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}
      <div>
        <div className="flex justify-between text-[10px] sm:text-[11px] text-[#a8a295]">
          <span>STAMINA</span>
          <span className="font-mono-nums">{Math.round(hud.stamina)}%</span>
        </div>
        <div className="mt-1 h-1.5 w-full bg-[#1d201d]">
          <div
            className="h-full bg-[#c9bca6] transition-all duration-100"
            style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Volume2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#8c877c] shrink-0" />
        <div className="h-1 flex-1 bg-[#1d201d]">
          <div
            className={`h-full transition-all duration-100 ${
              hud.noiseLevel > 0.6 ? 'bg-[#a6342a]' : 'bg-[#7d917e]'
            }`}
            style={{ width: `${Math.round(hud.noiseLevel * 100)}%` }}
          />
        </div>
        <span className="text-[9px] sm:text-[10px] tracking-wider text-[#8c877c]">
          {hud.isCrouching ? 'STEALTH' : 'NOISE'}
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Dynamic Danger & Hiding Screen Vignette */}
      {phase === 'playing' && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200"
          style={{
            background: `radial-gradient(ellipse at center, transparent 42%, rgba(110, 18, 12, ${Math.max(
              chaseTint,
              hud.health < 45 ? ((45 - hud.health) / 45) * 0.42 : 0
            )}) 100%)`,
          }}
        />
      )}

      {/* Crimson Bat Hit Impact Screen Flash */}
      {phase === 'playing' && hud.damageFlash > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            background: `radial-gradient(ellipse at center, rgba(155, 16, 12, ${
              hud.damageFlash * 0.28
            }) 18%, rgba(125, 10, 8, ${hud.damageFlash * 0.68}) 100%)`,
          }}
        />
      )}

      {/* Subtle Dark Slats Overlay when Hiding */}
      {phase === 'playing' && hud.isHiding && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.18) 28%, rgba(0,0,0,0.18) 72%, rgba(0,0,0,0.88) 100%)',
          }}
        />
      )}

      {/* Touch Controller for Android/Mobile */}
      {phase === 'playing' && isTouch && !showRotatePrompt && (
        <TouchController
          hud={hud}
          onMove={onMove ?? (() => {})}
          onLook={onLook ?? (() => {})}
          onAction={onAction ?? (() => {})}
          onTrapHold={onTrapHold ?? (() => {})}
        />
      )}

      {/* Active HUD */}
      {(phase === 'playing' || phase === 'paused' || phase === 'inspecting') && (
        <div
          className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
          }}
        >
          {/* Knockout Banner */}
          {hud.caretakerKnockedOut && (
            <div className="absolute top-14 sm:top-6 left-1/2 -translate-x-1/2 bg-[#140b09]/95 border border-[#c5a970]/70 px-3 sm:px-4 py-1 text-[10px] sm:text-xs tracking-[0.12em] text-[#f5efe6] shadow-2xl flex items-center gap-2 z-30 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-[#c5a970] animate-ping" />
              <span>CARETAKER OUT — {formatTime(hud.caretakerKnockoutRemaining)}</span>
            </div>
          )}

          {/* Top Bar: Day / Timer / Location (+ Mobile Vitals) & Battery + Ammo */}
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <div className="flex flex-col gap-1.5 items-start">
              <div className="flex items-center gap-2">
                {isTouch && phase === 'playing' && (
                  <button
                    type="button"
                    onClick={() => onAction?.('pause')}
                    className="pointer-events-auto flex h-11 w-11 items-center justify-center border border-[#e6e1d8]/25 bg-[#0b0d0b]/85 text-[#ede7dc] hover:border-[#b49a6a] active:scale-95 touch-none"
                    aria-label="Pause Game"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                )}

                <div className="bg-[#0b0d0b]/82 border border-[#e6e1d8]/12 px-3 sm:px-4 py-2">
                  <div className="flex items-center gap-2 text-[11px] sm:text-xs tracking-[0.12em] text-[#e6e1d8]">
                    {isPractice ? (
                      <>
                        <span className="font-display font-semibold text-[#8ab587]">
                          TEST MODE
                        </span>
                        <span className="text-[#78746a]" aria-hidden="true">·</span>
                        <span className="text-[#9b968a] truncate max-w-[120px] sm:max-w-none">{hud.currentAreaName}</span>
                      </>
                    ) : (
                      <>
                        <span className="font-display font-semibold">
                          DAY {hud.day}/{hud.maxDays}
                        </span>
                        <span className="text-[#78746a]" aria-hidden="true">·</span>
                        <span className="font-mono-nums text-[#c9bca6]">
                          {formatTime(hud.dayTimeRemaining)}
                        </span>
                        <span className="text-[#78746a] hidden md:inline" aria-hidden="true">·</span>
                        <span className="text-[#9b968a] hidden md:inline">{hud.currentAreaName}</span>
                      </>
                    )}
                  </div>
                </div>

                {!isOnline && (
                  <div className="hidden sm:flex items-center gap-1.5 border border-[#b49a6a]/30 bg-[#0b0d0b]/85 px-2.5 py-2 text-[10px] tracking-wider text-[#b49a6a]">
                    <WifiOff className="h-3 w-3" />
                    <span>OFFLINE</span>
                  </div>
                )}
              </div>

              {/* In Mobile/Touch Mode, place Vitals top-left so bottom-left stays clear for the joystick */}
              {isTouch && renderVitalsBlock(true)}
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <div className="bg-[#0b0d0b]/82 border border-[#e6e1d8]/12 px-3 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-2.5 sm:gap-3">
                <Flashlight
                  className={`h-4 w-4 ${
                    hud.flashlightOn ? 'text-[#e3c68a]' : 'text-[#6c6961]'
                  }`}
                />
                <div className="w-16 sm:w-24">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-[#a8a295]">
                    <span>{hud.flashlightOn ? 'ON' : 'OFF'}</span>
                    <span className="font-mono-nums">{Math.round(hud.battery)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-[#1d201d]">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hud.battery < 20 ? 'bg-[#9b2c23]' : 'bg-[#c5a970]'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.battery))}%` }}
                    />
                  </div>
                </div>
              </div>

              {hud.pistolEquipped && (
                <div className="bg-[#0b0d0b]/90 border border-[#d33b30]/60 px-3 py-1 text-[11px] sm:text-xs font-mono text-[#f5efe6] flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#d33b30]" />
                  <span>AMMO: {hud.ammoCount} / 6</span>
                </div>
              )}
            </div>
          </div>

          {/* Center Crosshair, Interaction Prompt & Toast */}
          {phase === 'playing' && (
            <div className="relative flex flex-col items-center justify-center px-4">
              {!hud.pointerLocked && !isTouch && (
                <button
                  type="button"
                  onClick={onLockPointer}
                  className="pointer-events-auto mb-6 border border-[#b49a6a]/50 bg-[#0e100e]/90 px-5 py-2 text-xs tracking-[0.16em] text-[#ede7dc] hover:bg-[#191d19]"
                >
                  CLICK TO LOOK AROUND
                </button>
              )}

              {/* Minimal Crosshair */}
              <div
                className={`h-1.5 w-1.5 rounded-full transition-transform duration-100 ${
                  hud.interactionPrompt
                    ? 'scale-150 bg-[#e6d5b2]'
                    : 'bg-[#e6e1d8]/75'
                }`}
              />

              {hud.trappedByTrap && (
                <div className="mt-4 flex flex-col items-center gap-2 bg-[#140909]/92 border border-[#cf2c25]/55 px-4 sm:px-5 py-2.5 sm:py-3 shadow-lg max-w-xs sm:max-w-sm text-center">
                  <div className="text-[11px] sm:text-xs font-semibold tracking-[0.12em] text-[#f2b3ae]">
                    {hud.isLookingAtTrap
                      ? isTouch
                        ? 'HOLD REMOVE BUTTON TO FREE YOURSELF'
                        : 'HOLD [E] TO REMOVE BEAR TRAP'
                      : 'CAUGHT IN BEAR TRAP — LOOK DOWN AT THE TRAP'}
                  </div>
                  <div className="h-2.5 sm:h-3 w-48 sm:w-60 border border-[#cf2c25]/50 bg-[#1c0c0c] p-0.5">
                    <div
                      className="h-full bg-[#cf2c25] transition-all duration-75"
                      style={{
                        width: `${Math.max(0, Math.min(100, Math.round(hud.trapEscapeProgress * 100)))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {!hud.trappedByTrap && hud.interactionPrompt && (
                <div className="mt-3 sm:mt-4 bg-[#0b0d0b]/85 border border-[#e6e1d8]/20 px-3.5 py-1.5 text-[11px] sm:text-xs tracking-wide text-[#ede7dc] text-center max-w-xs sm:max-w-md">
                  {hud.interactionPrompt}
                </div>
              )}

              {hud.isHiding && (
                <div className="mt-2 text-[10px] sm:text-[11px] tracking-[0.16em] text-[#b49a6a]">
                  HIDING IN {hud.hidingLabel.toUpperCase()}
                </div>
              )}

              {toast && (
                <div className="mt-3 sm:mt-5 max-w-xs sm:max-w-md bg-[#111311]/92 border border-[#b49a6a]/35 px-3.5 py-1.5 sm:px-4 sm:py-2 text-center text-[11px] sm:text-xs text-[#ede7dc] shadow-lg">
                  {toast}
                </div>
              )}
            </div>
          )}

          {/* Bottom Bar: Vitals (PC only, Left) + Inventory (Center) + Exit Checklist (Desktop Right) */}
          <div className="flex items-end justify-between gap-2">
            {/* Desktop Vitals on Bottom-Left */}
            {!isTouch ? renderVitalsBlock(false) : <div className="w-1 shrink-0" />}

            {/* 5-Slot Inventory (centered, compact on mobile so it clears joystick & action buttons) */}
            <div className="pointer-events-auto flex flex-col items-center gap-1 mx-auto">
              {selectedDef && !isTouch && (
                <div className="bg-[#0b0d0b]/85 border border-[#e6e1d8]/12 px-3 py-1 text-[11px] text-[#d4cfc4] flex items-center gap-3">
                  <span className="font-medium text-[#ede7dc]">{selectedDef.name}</span>
                  <span className="text-[#78746a]">·</span>
                  <span className="text-[#9b968a]">[Q] {selectedDef.consumable ? 'Use' : 'Inspect'}</span>
                  <span className="text-[#9b968a]">[G] Throw / Drop</span>
                  {canCombine && (
                    <span className="text-[#b49a6a] font-medium">[R] Combine Fuse</span>
                  )}
                </div>
              )}

              {selectedDef && isTouch && (
                <div className="bg-[#0b0d0b]/85 border border-[#e6e1d8]/15 px-2.5 py-0.5 text-[10px] text-[#ede7dc] truncate max-w-[210px]">
                  {selectedDef.name}
                </div>
              )}

              <div className="flex items-center gap-1 sm:gap-1.5 bg-[#0b0d0b]/88 border border-[#e6e1d8]/15 p-1 sm:p-1.5">
                {hud.inventory.map((item, idx) => {
                  const active = idx === hud.selectedSlot;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectSlot(idx)}
                      className={`relative flex items-center justify-center border transition-colors touch-none ${
                        isTouch ? 'h-10 w-10 sm:h-11 sm:w-11' : 'h-12 w-12'
                      } ${
                        active
                          ? 'border-[#b49a6a] bg-[#1e211d]'
                          : 'border-[#e6e1d8]/10 bg-[#121412] hover:border-[#e6e1d8]/30'
                      }`}
                      aria-label={`Inventory slot ${idx + 1}${item ? ` (${ITEM_CATALOG[item.id].name})` : ''}`}
                    >
                      <span className="font-mono-nums absolute top-0.5 left-1 text-[8px] sm:text-[9px] text-[#78746a]">
                        {idx + 1}
                      </span>
                      {item && <ItemIcon itemId={item.id} className={isTouch ? 'h-5 w-5' : 'h-6 w-6'} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Exit Locks Status (Desktop Right) */}
            {!isTouch ? (
              <div className="hidden md:block bg-[#0b0d0b]/80 border border-[#e6e1d8]/12 px-3.5 py-2.5 text-[11px] text-[#9b968a] w-52">
                <div className="text-[10px] tracking-[0.14em] text-[#b49a6a] mb-1.5">
                  MAIN EXIT LOCKS
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Timber Barricade</span>
                    <span className={hud.puzzleProgress.exitPlanksRemoved ? 'text-[#7ea880]' : 'text-[#8c877c]'}>
                      {hud.puzzleProgress.exitPlanksRemoved ? 'Cleared' : 'Locked'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Security Wire</span>
                    <span className={hud.puzzleProgress.exitAlarmCut ? 'text-[#7ea880]' : 'text-[#8c877c]'}>
                      {hud.puzzleProgress.exitAlarmCut ? 'Cut' : hud.puzzleProgress.powerRestored ? 'Powered' : 'Dead'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Master Deadbolt</span>
                    <span className={hud.puzzleProgress.exitDeadboltUnlocked ? 'text-[#7ea880]' : 'text-[#8c877c]'}>
                      {hud.puzzleProgress.exitDeadboltUnlocked ? 'Open' : 'Locked'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-1 shrink-0" />
            )}
          </div>
        </div>
      )}

      {/* Rotate Device Prompt when Mobile Mode is in Portrait */}
      {showRotatePrompt && (phase === 'playing' || phase === 'paused') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060706]/95 p-6 text-center">
          <div className="w-full max-w-sm border border-[#b49a6a]/40 bg-[#101210] p-6 shadow-2xl space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#b49a6a]/40 bg-[#171916] text-[#c5a970]">
              <RotateCw className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg tracking-[0.16em] text-[#ede7dc]">
              ROTATE TO LANDSCAPE
            </h2>
            <p className="text-xs leading-relaxed text-[#a8a295]">
              Turn your phone sideways for full dual-thumb joystick, camera look, and action button controls. Gameplay is safely paused.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              {onDismissRotatePrompt && (
                <button
                  type="button"
                  onClick={onDismissRotatePrompt}
                  className="min-h-[44px] w-full bg-[#e6e1d8] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#080908] hover:bg-white"
                >
                  PLAY IN PORTRAIT ANYWAY
                </button>
              )}
              {onSwitchToPCMode && (
                <button
                  type="button"
                  onClick={onSwitchToPCMode}
                  className="min-h-[44px] w-full border border-[#e6e1d8]/25 bg-[#171a17] px-4 py-2 text-xs tracking-[0.14em] text-[#e6e1d8]"
                >
                  SWITCH TO PC MODE
                </button>
              )}
              <button
                type="button"
                onClick={onMainMenu}
                className="min-h-[44px] w-full border border-[#8f251e]/45 bg-[#1b1110] px-4 py-2 text-xs tracking-[0.14em] text-[#e3b2ad]"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Item / Note Overlay */}
      {phase === 'inspecting' && inspectedItem && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="scroll-touch w-full max-w-md border border-[#e6e1d8]/20 bg-[#141310] p-5 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-4 border-b border-[#e6e1d8]/10 pb-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#b49a6a]/30 bg-[#0d0e0c]">
                <ItemIcon itemId={inspectedItem.id} className="h-7 w-7" />
              </div>
              <div>
                <h3 className="font-display text-lg tracking-wider text-[#ede7dc]">
                  {ITEM_CATALOG[inspectedItem.id].name}
                </h3>
                <p className="text-xs text-[#9b968a]">
                  {ITEM_CATALOG[inspectedItem.id].description}
                </p>
              </div>
            </div>

            {ITEM_CATALOG[inspectedItem.id].noteContent && (
              <div className="mt-4 border border-[#c9bca2]/20 bg-[#1b1914] p-4 font-editorial text-base leading-relaxed text-[#dfd5c1]">
                “{ITEM_CATALOG[inspectedItem.id].noteContent}”
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onCloseInspect}
                className="min-h-[44px] bg-[#e6e1d8] px-5 py-2 text-xs font-semibold tracking-wider text-[#080908] hover:bg-white"
              >
                {isTouch ? 'Resume' : 'Resume [Esc]'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Menu */}
      {phase === 'paused' && !showRotatePrompt && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="scroll-touch w-full max-w-sm border border-[#e6e1d8]/18 bg-[#101210] p-5 sm:p-7 text-center shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="font-display text-2xl tracking-[0.18em] text-[#ede7dc]">
              PAUSED
            </h2>
            <p className="mt-1 text-xs text-[#8c877c]">
              {isPractice ? 'Test Mode' : `Day ${hud.day} of ${hud.maxDays}`} · {hud.currentAreaName}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="min-h-[44px] w-full bg-[#e6e1d8] py-2.5 text-xs font-semibold tracking-[0.16em] text-[#080908] hover:bg-white"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[44px] w-full border border-[#e6e1d8]/20 bg-[#171a17] py-2.5 text-xs tracking-[0.14em] text-[#e6e1d8] hover:border-[#e6e1d8]/45"
              >
                SETTINGS
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[44px] w-full border border-[#e6e1d8]/20 bg-[#171a17] py-2.5 text-xs tracking-[0.14em] text-[#e6e1d8] hover:border-[#e6e1d8]/45"
              >
                RESTART RUN
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="min-h-[44px] w-full border border-[#8f251e]/45 bg-[#1b1110] py-2.5 text-xs tracking-[0.14em] text-[#e3b2ad] hover:bg-[#2b1715]"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Caught / Next Day Transition */}
      {phase === 'caught' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050303] p-6 overflow-y-auto">
          <div className="max-w-md text-center my-auto">
            <p className="text-xs tracking-[0.25em] text-[#a6342a]">
              YOU WERE FOUND
            </p>
            <h2 className="font-display mt-3 text-4xl sm:text-5xl tracking-[0.18em] text-[#ede7dc]">
              DAY {hud.day}
            </h2>
            <p className="font-editorial mt-4 text-lg italic text-[#a8a295]">
              “You awaken back in the guest quarters with a dull ache in your skull. Your unlocked doors remain open—but he is listening closer now.”
            </p>
            <button
              type="button"
              onClick={onWakeNextDay}
              className="mt-7 min-h-[44px] border border-[#e6e1d8]/35 bg-[#161816] px-8 py-3 text-xs font-semibold tracking-[0.18em] text-[#ede7dc] hover:border-[#b49a6a] hover:bg-[#202420]"
            >
              WAKE UP
            </button>
          </div>
        </div>
      )}

      {/* Game Over (Day 5 Failed) */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060303] p-4 sm:p-6 overflow-y-auto">
          <div className="scroll-touch max-w-md text-center border border-[#8f251e]/35 bg-[#110a0a] p-6 sm:p-8 max-h-[90vh] overflow-y-auto my-auto">
            <p className="text-xs tracking-[0.24em] text-[#a6342a]">
              FIVE DAYS HAVE PASSED
            </p>
            <h2 className="font-display mt-3 text-3xl sm:text-4xl tracking-[0.16em] text-[#ede7dc]">
              THE LAST NIGHT
            </h2>
            <p className="font-editorial mt-4 text-base text-[#b5afa3]">
              No one ever leaves Blackwood Manor after the fifth nightfall. The Caretaker locks the guest room behind you for good.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[44px] bg-[#8f251e] px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-white hover:bg-[#a62e26]"
              >
                TRY AGAIN
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="min-h-[44px] border border-[#e6e1d8]/20 bg-[#171917] px-6 py-2.5 text-xs tracking-[0.16em] text-[#e6e1d8] hover:border-[#e6e1d8]/45"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Screen */}
      {phase === 'victory' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060807]/95 p-4 sm:p-6 overflow-y-auto">
          <div className="scroll-touch max-w-lg text-center border border-[#b49a6a]/40 bg-[#101310] p-6 sm:p-10 shadow-2xl max-h-[90vh] overflow-y-auto my-auto">
            <p className="text-xs tracking-[0.24em] text-[#b49a6a]">
              ESCAPED BLACKWOOD MANOR
            </p>
            <h2 className="font-display mt-3 text-3xl sm:text-4xl tracking-[0.16em] text-[#ede7dc]">
              FREEDOM AT DAWN
            </h2>
            <p className="font-editorial mt-4 text-base sm:text-lg text-[#cfc8ba]">
              {isPractice
                ? 'As the heavy foyer doors swing wide behind you, you step into the night air having completed the full mansion escape route in Test Mode.'
                : 'As the heavy foyer doors swing wide behind you, the cold night air breaks the silence of the estate. You outsmarted The Caretaker and survived the last night.'}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-4 border-y border-[#e6e1d8]/12 py-4 text-xs">
              <div>
                <div className="text-[#8c877c]">DAYS USED</div>
                <div className="font-mono-nums mt-1 text-base text-[#ede7dc]">
                  {hud.day} / {hud.maxDays}
                </div>
              </div>
              <div>
                <div className="text-[#8c877c]">ESCAPE TIME</div>
                <div className="font-mono-nums mt-1 text-base text-[#ede7dc]">
                  {formatTime(hud.elapsedRunSeconds)}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[44px] bg-[#e6e1d8] px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#080908] hover:bg-white"
              >
                PLAY AGAIN
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="min-h-[44px] border border-[#e6e1d8]/25 bg-[#171917] px-6 py-2.5 text-xs tracking-[0.16em] text-[#e6e1d8] hover:border-[#e6e1d8]/50"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
