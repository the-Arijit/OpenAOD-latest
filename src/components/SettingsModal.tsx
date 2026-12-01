import React, { useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { DifficultyLevel, GameSettings, GraphicsQuality, TouchControlSetting } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onClose,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  const setField = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onUpdate({ ...settings, [key]: val });
  };

  const graphicsOptions: GraphicsQuality[] = ['low', 'medium', 'high'];
  const controlOptions: { id: TouchControlSetting; label: string }[] = [
    { id: 'auto', label: 'Auto' },
    { id: 'always', label: 'Mobile Mode' },
    { id: 'off', label: 'PC Mode' },
  ];
  const difficultyOptions: { id: DifficultyLevel; label: string; hint: string }[] = [
    { id: 'easy', label: 'Easy', hint: '65% Walk Speed' },
    { id: 'medium', label: 'Medium', hint: '85% Walk Speed' },
    { id: 'hard', label: 'Hard', hint: '100% Walk Speed' },
    { id: 'extreme', label: 'Extreme Hard', hint: '130% Walk Speed' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
    >
      <div className="scroll-touch w-full max-w-xl border border-[#e6e1d8]/15 bg-[#111311] p-5 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#e6e1d8]/10 pb-4">
          <div>
            <h2 className="font-display text-xl tracking-[0.14em] text-[#e6e1d8]">
              Settings
            </h2>
            <p className="mt-1 text-xs text-[#9b968a]">
              Preferences are saved automatically to this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center border border-[#e6e1d8]/15 text-[#b5afa3] transition-colors hover:border-[#e6e1d8]/40 hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Graphics Quality */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-[#d4cfc4]">Graphics Quality</span>
            <div className="flex gap-1 bg-[#0a0b0a] p-1 border border-[#e6e1d8]/10">
              {graphicsOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setField('graphics', g)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs capitalize transition-colors whitespace-nowrap ${
                    settings.graphics === g
                      ? 'bg-[#2c332c] text-[#f0ece3]'
                      : 'text-[#8c877c] hover:text-[#e6e1d8]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Control Mode */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-[#d4cfc4]">Control Mode</span>
            <div className="flex flex-wrap gap-1 bg-[#0a0b0a] p-1 border border-[#e6e1d8]/10">
              {controlOptions.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setField('touchControls', tc.id)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    settings.touchControls === tc.id
                      ? 'bg-[#2c332c] text-[#f0ece3]'
                      : 'text-[#8c877c] hover:text-[#e6e1d8]'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-[#d4cfc4]">Difficulty</span>
              <div className="flex flex-wrap gap-1 bg-[#0a0b0a] p-1 border border-[#e6e1d8]/10">
                {difficultyOptions.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setField('difficulty', d.id)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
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
            <div className="text-right text-[11px] text-[#8c877c]">
              Enemy Chase Speed:{' '}
              <span className="text-[#c9bca6]">
                {difficultyOptions.find((o) => o.id === settings.difficulty)?.hint}
              </span>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-4 pt-2 border-t border-[#e6e1d8]/10">
            <label className="flex items-center justify-between gap-4">
              <span className="text-sm text-[#d4cfc4]">Look Sensitivity</span>
              <div className="flex items-center gap-3 w-48 sm:w-56">
                <input
                  type="range"
                  min={0.3}
                  max={2.0}
                  step={0.05}
                  value={settings.mouseSensitivity}
                  onChange={(e) => setField('mouseSensitivity', Number(e.target.value))}
                  className="horror-slider w-full"
                />
                <span className="font-mono-nums w-11 text-right text-xs text-[#9b968a]">
                  {settings.mouseSensitivity.toFixed(2)}
                </span>
              </div>
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-sm text-[#d4cfc4]">Brightness</span>
              <div className="flex items-center gap-3 w-48 sm:w-56">
                <input
                  type="range"
                  min={0.65}
                  max={1.65}
                  step={0.05}
                  value={settings.brightness}
                  onChange={(e) => setField('brightness', Number(e.target.value))}
                  className="horror-slider w-full"
                />
                <span className="font-mono-nums w-11 text-right text-xs text-[#9b968a]">
                  {Math.round(settings.brightness * 100)}%
                </span>
              </div>
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-sm text-[#d4cfc4]">Master Volume</span>
              <div className="flex items-center gap-3 w-48 sm:w-56">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => setField('masterVolume', Number(e.target.value))}
                  className="horror-slider w-full"
                />
                <span className="font-mono-nums w-11 text-right text-xs text-[#9b968a]">
                  {Math.round(settings.masterVolume * 100)}%
                </span>
              </div>
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-sm text-[#d4cfc4]">Music Volume</span>
              <div className="flex items-center gap-3 w-48 sm:w-56">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => setField('musicVolume', Number(e.target.value))}
                  className="horror-slider w-full"
                />
                <span className="font-mono-nums w-11 text-right text-xs text-[#9b968a]">
                  {Math.round(settings.musicVolume * 100)}%
                </span>
              </div>
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-sm text-[#d4cfc4]">Sound Effects Volume</span>
              <div className="flex items-center gap-3 w-48 sm:w-56">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => setField('sfxVolume', Number(e.target.value))}
                  className="horror-slider w-full"
                />
                <span className="font-mono-nums w-11 text-right text-xs text-[#9b968a]">
                  {Math.round(settings.sfxVolume * 100)}%
                </span>
              </div>
            </label>
          </div>

          {/* Fullscreen */}
          <div className="flex items-center justify-between pt-3 border-t border-[#e6e1d8]/10">
            <span className="text-sm text-[#d4cfc4]">Display Mode</span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="flex min-h-[40px] items-center gap-2 border border-[#e6e1d8]/20 bg-[#181b18] px-4 py-2 text-xs text-[#e6e1d8] transition-colors hover:border-[#e6e1d8]/45"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] bg-[#e6e1d8] px-6 py-2.5 text-xs font-semibold tracking-wider text-[#080908] transition-colors hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
