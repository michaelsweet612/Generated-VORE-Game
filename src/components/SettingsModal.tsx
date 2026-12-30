import React, { useState } from 'react';
import {
  ControlHandedness,
  GameSettings,
  JoystickSize,
  OrientationPreference,
  TouchControlStyle,
  TouchVisibilityMode,
} from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  isFullscreen: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onEnterLandscapeFullscreen: () => Promise<string | null>;
  onInstallApp: () => Promise<boolean>;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  isFullscreen,
  isInstallable,
  isInstalled,
  onUpdate,
  onEnterLandscapeFullscreen,
  onInstallApp,
  onClose,
}) => {
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [showPrivacy, setShowPrivacy] = useState(false);

  const handleLandscapeAction = async () => {
    const note = await onEnterLandscapeFullscreen();
    setStatusNote(note);
  };

  const handleInstallAction = async () => {
    const accepted = await onInstallApp();
    if (accepted) {
      setStatusNote('App installation started!');
    }
  };

  const optionBtnClass = (selected: boolean) =>
    `cursor-pointer px-2 py-2 rounded-lg text-xs sm:text-sm font-extrabold border transition-colors ${
      selected
        ? 'bg-[#e89d2c] text-[#1f1409] border-[#fff0c2] shadow-[0_2px_0_#7d4b12]'
        : 'bg-[#1e1710] hover:bg-[#33271b] text-[#e5d2ad] border-[#5e472d]'
    }`;

  return (
    <div className="fixed inset-0 z-30 bg-[rgba(14,19,14,0.72)] flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#2a2117] border-2 border-[#d4a353] p-4 sm:p-6 text-left shadow-[0_16px_42px_rgba(0,0,0,0.68)]"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#5e472d]">
          <div>
            <h2 id="settings-title" className="font-display text-2xl sm:text-3xl font-bold text-[#fff1cc] leading-tight">
              SETTINGS
            </h2>
            <p className="text-xs font-bold text-[#cbb389]">
              Android touch controls, joystick layout &amp; landscape mode
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cursor-pointer w-10 h-10 rounded-xl bg-[#3d3022] hover:bg-[#4e3e2c] border border-[#8c6b43] text-[#fff1cc] font-bold text-lg flex items-center justify-center shrink-0"
          >
            ✕
          </button>
        </div>

        {/* 2-column grid in landscape / wider screens, 1-column on narrow portrait */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-4">
          {/* 1. Touch Controls Visibility */}
          <div className="rounded-xl bg-[#211911] border border-[#543f27] p-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d9be8c] mb-2">
              On-Screen Touch Controls
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['auto', 'Auto'],
                  ['always', 'Always On'],
                  ['off', 'Off'],
                ] as Array<[TouchVisibilityMode, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={settings.touchVisibility === val}
                  onClick={() => onUpdate({ touchVisibility: val })}
                  className={optionBtnClass(settings.touchVisibility === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Movement Control Style (Joystick vs D-Pad) */}
          <div className="rounded-xl bg-[#211911] border border-[#543f27] p-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d9be8c] mb-2">
              Touch Control Style
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['joystick', 'Virtual Joystick'],
                  ['dpad', 'D-Pad Buttons'],
                ] as Array<[TouchControlStyle, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={settings.controlStyle === val}
                  onClick={() => onUpdate({ controlStyle: val })}
                  className={optionBtnClass(settings.controlStyle === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Joystick Size */}
          <div className="rounded-xl bg-[#211911] border border-[#543f27] p-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d9be8c] mb-2">
              Joystick Size
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['compact', 'Compact'],
                  ['standard', 'Standard'],
                  ['large', 'Large'],
                ] as Array<[JoystickSize, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={settings.joystickSize === val}
                  onClick={() => onUpdate({ joystickSize: val })}
                  className={optionBtnClass(settings.joystickSize === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Handedness / Layout Side */}
          <div className="rounded-xl bg-[#211911] border border-[#543f27] p-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d9be8c] mb-2">
              Thumbstick Side
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['left-stick', 'Left Stick'],
                  ['right-stick', 'Right Stick'],
                ] as Array<[ControlHandedness, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={settings.handedness === val}
                  onClick={() => onUpdate({ handedness: val })}
                  className={optionBtnClass(settings.handedness === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Landscape Mode & Android Fullscreen */}
          <div className="rounded-xl bg-[#211911] border border-[#543f27] p-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d9be8c] mb-2">
              Screen Orientation
            </div>
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              {(
                [
                  ['auto', 'Auto Rotate'],
                  ['landscape', 'Landscape Hint'],
                ] as Array<[OrientationPreference, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={settings.orientationPreference === val}
                  onClick={() => onUpdate({ orientationPreference: val })}
                  className={optionBtnClass(settings.orientationPreference === val)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleLandscapeAction}
              className="cursor-pointer w-full py-2 px-3 rounded-lg bg-[#345939] hover:bg-[#3f6d45] text-[#e6ffe8] border border-[#72c47d] text-xs font-extrabold tracking-wide"
            >
              {isFullscreen ? 'Exit Fullscreen' : 'Enter Landscape Fullscreen'}
            </button>
          </div>

          {/* 6. Sound & Android Home Screen Install */}
          <div className="rounded-xl bg-[#211911] border border-[#543f27] p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d9be8c] mb-2">
                Sound &amp; Android App
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-pressed={!settings.muted}
                  onClick={() => onUpdate({ muted: false })}
                  className={optionBtnClass(!settings.muted)}
                >
                  Sound On
                </button>
                <button
                  type="button"
                  aria-pressed={settings.muted}
                  onClick={() => onUpdate({ muted: true })}
                  className={optionBtnClass(settings.muted)}
                >
                  Muted
                </button>
              </div>
            </div>

            {isInstallable && !isInstalled ? (
              <button
                type="button"
                onClick={handleInstallAction}
                className="cursor-pointer w-full py-2 px-3 rounded-lg bg-[#e89d2c] hover:bg-[#f2ad41] text-[#1f1409] border border-[#fff0c2] text-xs font-extrabold"
              >
                Install on Android Home Screen
              </button>
            ) : (
              <div className="text-[11px] font-semibold text-[#bca276] leading-snug">
                {isInstalled
                  ? 'Installed in app mode on this device.'
                  : 'Android tip: Use Chrome menu → Add to Home screen for fullscreen play.'}
              </div>
            )}
          </div>
        </div>

        {statusNote && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-[#1d2e1e] border border-[#5c9963] text-[#c8facc] text-xs font-bold">
            {statusNote}
          </div>
        )}

        {showPrivacy && (
          <div className="mt-3 p-3 rounded-xl bg-[#1e1710] border border-[#5e472d] text-xs text-[#dfd0b2] leading-relaxed">
            <div className="font-extrabold text-[#ffe08a] mb-1">
              Privacy Policy (Play Store Family-Safe)
            </div>
            Emberwood Run stores your best scores and control preferences locally on your device only. It collects no personal data, uses no analytics or tracking, and contains zero ads or in-app purchases.
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowPrivacy((v) => !v)}
            className="cursor-pointer text-xs font-extrabold text-[#d9be8c] hover:text-[#ffe08a] underline underline-offset-2"
          >
            {showPrivacy ? 'Hide Privacy Policy' : 'Privacy Policy'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer font-display px-7 py-2.5 rounded-xl bg-[#e89d2c] hover:bg-[#f2ad41] text-[#1f1409] font-bold text-base border-2 border-[#fff0c2] shadow-[0_3px_0_#7d4b12]"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
