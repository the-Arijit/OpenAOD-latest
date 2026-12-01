import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Eye, Flashlight, Hand, PackageOpen, Wrench } from 'lucide-react';
import { HudState } from '../game/types';

export type TouchActionType =
  | 'interact'
  | 'drop'
  | 'inspect'
  | 'crouch'
  | 'flashlight'
  | 'shoot'
  | 'trap'
  | 'combine'
  | 'pause';

interface TouchControllerProps {
  hud: HudState;
  onMove: (x: number, y: number, isRunning: boolean) => void;
  onLook: (dx: number, dy: number) => void;
  onAction: (action: TouchActionType) => void;
  onTrapHold: (held: boolean) => void;
}

function getContextualInteractLabel(hud: HudState): string {
  if (hud.isHiding) return 'UNHIDE';
  if (!hud.interactionPrompt) return 'INTERACT';
  switch (hud.interactionKind) {
    case 'hiding':
      return 'HIDE';
    case 'pickup':
      return 'PICK UP';
    case 'door':
      if (hud.interactionPrompt.includes('Unlock')) return 'UNLOCK';
      if (hud.interactionPrompt.includes('Close')) return 'CLOSE';
      return 'OPEN';
    case 'container':
      if (hud.interactionPrompt.includes('Take')) return 'TAKE';
      if (hud.interactionPrompt.includes('Close')) return 'CLOSE';
      return 'OPEN';
    default:
      return 'INTERACT';
  }
}

export const TouchController: React.FC<TouchControllerProps> = React.memo(({
  hud,
  onMove,
  onLook,
  onAction,
  onTrapHold,
}) => {
  const joyPadRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const joyCenterRef = useRef<{ x: number; y: number; maxRadius: number }>({
    x: 0,
    y: 0,
    maxRadius: 44,
  });
  const lastJoyVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookPosRef = useRef<{ x: number; y: number } | null>(null);

  const trapPointerIdRef = useRef<number | null>(null);

  // Keep latest callbacks/state in refs so active pointer captures never reset on HUD re-renders
  const onMoveRef = useRef(onMove);
  const onLookRef = useRef(onLook);
  const onActionRef = useRef(onAction);
  const onTrapHoldRef = useRef(onTrapHold);
  const isRunningRef = useRef(isRunning);

  onMoveRef.current = onMove;
  onLookRef.current = onLook;
  onActionRef.current = onAction;
  onTrapHoldRef.current = onTrapHold;
  isRunningRef.current = isRunning;

  const canCombine =
    hud.inventory.some((i) => i?.id === 'copper_wire') &&
    hud.inventory.some((i) => i?.id === 'blown_fuse');

  const hasSelectedItem = Boolean(hud.selectedItemName);
  const interactEnabled = Boolean(hud.interactionPrompt || hud.isHiding);
  const interactLabel = getContextualInteractLabel(hud);

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    lastJoyVecRef.current = { x: 0, y: 0 };
    setJoyActive(false);
    setJoystickPos({ x: 0, y: 0 });
    onMoveRef.current(0, 0, false);
  };

  const resetLook = () => {
    lookPointerIdRef.current = null;
    lastLookPosRef.current = null;
  };

  const releaseTrap = () => {
    trapPointerIdRef.current = null;
    onTrapHoldRef.current(false);
  };

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const { x: cx, y: cy, maxRadius } = joyCenterRef.current;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const nx = dist > 2 ? (dx / dist) * (clampedDist / maxRadius) : 0;
    const ny = dist > 2 ? -(dy / dist) * (clampedDist / maxRadius) : 0;

    lastJoyVecRef.current = { x: nx, y: ny };
    setJoystickPos({
      x: dist > 0.5 ? (dx / dist) * clampedDist : 0,
      y: dist > 0.5 ? (dy / dist) * clampedDist : 0,
    });
    onMoveRef.current(nx, ny, isRunningRef.current);
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;

    const pad = joyPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    joyCenterRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
      maxRadius: Math.max(36, rect.width * 0.36),
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic pointers
    }
    joyPointerIdRef.current = e.pointerId;
    setJoyActive(true);
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.preventDefault();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    resetJoystick();
  };

  const handleLookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (lookPointerIdRef.current !== null) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    lookPointerIdRef.current = e.pointerId;
    lastLookPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current || !lastLookPosRef.current) return;
    e.preventDefault();
    const dx = e.clientX - lastLookPosRef.current.x;
    const dy = e.clientY - lastLookPosRef.current.y;
    lastLookPosRef.current = { x: e.clientX, y: e.clientY };
    onLookRef.current(dx, dy);
  };

  const handleLookPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    resetLook();
  };

  const handleTrapPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    trapPointerIdRef.current = e.pointerId;
    onTrapHoldRef.current(true);
  };

  const handleTrapPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (trapPointerIdRef.current !== null && e.pointerId !== trapPointerIdRef.current) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    releaseTrap();
  };

  // Clear stuck inputs on blur, visibility loss, or unmount
  useEffect(() => {
    const clearAll = () => {
      resetJoystick();
      resetLook();
      releaseTrap();
    };
    const onVisibility = () => {
      if (document.hidden) clearAll();
    };
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', clearAll);
      document.removeEventListener('visibilitychange', onVisibility);
      clearAll();
    };
  }, []);

  useEffect(() => {
    if (!hud.trappedByTrap) {
      releaseTrap();
    }
  }, [hud.trappedByTrap]);

  const toggleRun = () => {
    const next = !isRunningRef.current;
    isRunningRef.current = next;
    setIsRunning(next);
    if (joyPointerIdRef.current !== null) {
      onMoveRef.current(lastJoyVecRef.current.x, lastJoyVecRef.current.y, next);
    }
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden touch-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Right-half Dedicated Camera Touch-Look Area (does not intercept buttons) */}
      <div
        className="pointer-events-auto absolute inset-y-0 right-0 w-[56%] touch-none"
        onPointerDown={handleLookPointerDown}
        onPointerMove={handleLookPointerMove}
        onPointerUp={handleLookPointerEnd}
        onPointerCancel={handleLookPointerEnd}
        onLostPointerCapture={resetLook}
        aria-label="Camera Look Area"
      />

      {/* Left Virtual Analog Movement Joystick */}
      <div
        ref={joyPadRef}
        className="pointer-events-auto absolute flex items-center justify-center rounded-full border border-[#e6e1d8]/25 bg-[#0b0d0b]/55 touch-none z-10 h-28 w-28 sm:h-34 sm:w-34"
        style={{
          bottom: 'max(1rem, env(safe-area-inset-bottom))',
          left: 'max(1rem, env(safe-area-inset-left))',
        }}
        onPointerDown={handleJoyPointerDown}
        onPointerMove={handleJoyPointerMove}
        onPointerUp={handleJoyPointerEnd}
        onPointerCancel={handleJoyPointerEnd}
        onLostPointerCapture={resetJoystick}
        aria-label="Movement Joystick"
      >
        <div className="pointer-events-none h-16 w-16 rounded-full border border-white/10" />
        <div
          className={`pointer-events-none absolute h-12 w-12 sm:h-13 sm:w-13 rounded-full border border-[#e6e1d8]/75 shadow-lg ${
            joyActive ? 'bg-[#c5a970]/65' : 'bg-[#e6e1d8]/35 transition-transform duration-100'
          }`}
          style={{ transform: `translate(${joystickPos.x}px, ${joystickPos.y}px)` }}
        />
        <span className="pointer-events-none text-[9px] tracking-[0.16em] text-[#e6e1d8]/55 absolute bottom-2">
          MOVE
        </span>
      </div>

      {/* Right Action Button Cluster */}
      <div
        className="pointer-events-auto absolute flex flex-col items-end gap-2 z-20 touch-none"
        style={{
          bottom: 'max(1rem, env(safe-area-inset-bottom))',
          right: 'max(1rem, env(safe-area-inset-right))',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Mobility & Light Toggles */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onActionRef.current('flashlight')}
            className={`flex h-11 min-w-[44px] px-2.5 items-center justify-center rounded-xl border shadow-lg transition-colors touch-none ${
              hud.flashlightOn
                ? 'bg-[#c5a970]/30 border-[#c5a970] text-[#f5efe6]'
                : 'bg-[#0b0d0b]/75 border-white/15 text-white/75'
            }`}
            aria-label="Toggle Flashlight"
          >
            <Flashlight className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onActionRef.current('crouch')}
            className={`flex h-11 min-w-[44px] px-2.5 items-center justify-center gap-1 rounded-xl border text-[11px] font-medium shadow-lg transition-colors touch-none whitespace-nowrap ${
              hud.isCrouching
                ? 'bg-[#4a7c59]/45 border-[#6b9e78] text-[#f5efe6]'
                : 'bg-[#0b0d0b]/75 border-white/15 text-white/75'
            }`}
            aria-label="Toggle Crouch"
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">{hud.isCrouching ? 'CROUCHED' : 'CROUCH'}</span>
          </button>

          <button
            type="button"
            onClick={toggleRun}
            className={`flex h-11 min-w-[56px] px-3 items-center justify-center rounded-xl border text-xs font-semibold tracking-wider shadow-lg transition-colors touch-none whitespace-nowrap ${
              isRunning
                ? 'bg-[#9b2c23]/65 border-[#d33b30] text-[#f5efe6]'
                : 'bg-[#0b0d0b]/75 border-white/15 text-white/75'
            }`}
          >
            {isRunning ? 'RUN' : 'WALK'}
          </button>
        </div>

        {/* Primary Combat & World Interaction Row */}
        <div className="flex items-center gap-2">
          {hud.pistolEquipped && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onActionRef.current('shoot');
              }}
              className="flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-2xl border-2 border-[#d33b30] bg-[#9b2c23]/88 text-white shadow-2xl active:scale-95 transition-transform touch-none"
              aria-label="Fire Pistol"
            >
              <Crosshair className="h-5 w-5 sm:h-6 sm:w-6" />
              <span className="mt-0.5 text-[9px] font-bold tracking-wider">FIRE</span>
            </button>
          )}

          {hud.trappedByTrap ? (
            <button
              type="button"
              onPointerDown={handleTrapPointerDown}
              onPointerUp={handleTrapPointerEnd}
              onPointerCancel={handleTrapPointerEnd}
              onLostPointerCapture={releaseTrap}
              className={`flex h-14 sm:h-16 min-w-[140px] px-4 items-center justify-center rounded-2xl border-2 text-white shadow-2xl text-xs font-bold tracking-wider select-none touch-none whitespace-nowrap ${
                hud.isLookingAtTrap
                  ? 'border-[#d33b30] bg-[#8f1a14] active:scale-95'
                  : 'border-[#d33b30]/50 bg-[#40110e]/85 opacity-85'
              }`}
            >
              {hud.isLookingAtTrap
                ? `HOLD REMOVE (${Math.round(hud.trapEscapeProgress * 100)}%)`
                : 'LOOK DOWN FIRST'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onActionRef.current('interact')}
              disabled={!interactEnabled}
              className={`flex h-14 sm:h-16 min-w-[116px] px-4 items-center justify-center rounded-2xl border-2 shadow-2xl font-display font-bold tracking-wider text-xs sm:text-sm transition-all touch-none whitespace-nowrap ${
                interactEnabled
                  ? 'border-[#c5a970] bg-[#3a301e]/92 text-[#f5efe6] active:scale-95'
                  : 'border-white/10 bg-[#0b0d0b]/55 text-white/30 cursor-not-allowed'
              }`}
            >
              <Hand className="mr-1.5 h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
              <span>{interactLabel}</span>
            </button>
          )}
        </div>

        {/* Item Management Row (Only active when holding an item or combinable pair) */}
        {(hasSelectedItem || canCombine) && (
          <div className="flex items-center gap-1.5">
            {canCombine && (
              <button
                type="button"
                onClick={() => onActionRef.current('combine')}
                className="flex h-11 px-3 items-center justify-center rounded-xl border border-[#c5a970]/65 bg-[#2e2616]/90 text-xs font-medium text-[#f5efe6] touch-none whitespace-nowrap"
              >
                <Wrench className="mr-1.5 h-3.5 w-3.5 text-[#c5a970]" />
                COMBINE
              </button>
            )}
            {hasSelectedItem && (
              <>
                <button
                  type="button"
                  onClick={() => onActionRef.current('drop')}
                  className="flex h-11 px-3 items-center justify-center rounded-xl border border-white/20 bg-[#0b0d0b]/80 text-xs text-white/90 touch-none whitespace-nowrap"
                >
                  <PackageOpen className="mr-1.5 h-3.5 w-3.5" />
                  DROP
                </button>
                <button
                  type="button"
                  onClick={() => onActionRef.current('inspect')}
                  className="flex h-11 px-3 items-center justify-center rounded-xl border border-[#e6e1d8]/25 bg-[#161916]/85 text-xs font-medium text-[#ede7dc] touch-none whitespace-nowrap"
                >
                  {hud.selectedItemConsumable ? 'USE' : 'INSPECT'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
TouchController.displayName = 'TouchController';
