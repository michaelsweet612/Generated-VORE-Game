import React from 'react';
import { formatSurvivalTime } from '../game/rules';
import { GameSettings } from '../game/settings';
import { HudSnapshot } from '../game/types';
import { VirtualJoystick } from './VirtualJoystick';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  showTouchControls: boolean;
  isCompactLandscape: boolean;
  isPortrait: boolean;
  staminaFillRef: React.RefObject<HTMLDivElement | null>;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onTouchMove: (x: number, z: number) => void;
  onTouchDash: () => void;
  onPunch: () => void;
  onKick: () => void;
}

function HeartSocketIcon({ state, compact }: { state: 'full' | 'empty'; compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={`${compact ? 'w-6 h-6' : 'w-7 h-7 sm:w-8 sm:h-8'} drop-shadow-[0_2px_3px_rgba(12,10,8,0.7)]`}
      aria-hidden="true"
    >
      <path
        d="M14 24.5C13.3 24.5 4 18.2 4 10.7C4 6.8 7 4 10.4 4C12.2 4 13.4 4.9 14 6.1C14.6 4.9 15.8 4 17.6 4C21 4 24 6.8 24 10.7C24 18.2 14.7 24.5 14 24.5Z"
        fill={state === 'full' ? '#e63946' : '#261e18'}
        stroke="#1c140e"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {state === 'full' ? (
        <>
          <path
            d="M14 22C13.5 22 6.2 16.9 6.2 10.8C6.2 8.2 8.2 6.2 10.4 6.2C11.9 6.2 13 7 14 8.5"
            fill="none"
            stroke="#ff858d"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          <ellipse cx="9.6" cy="9.4" rx="1.6" ry="1.1" transform="rotate(-24 9.6 9.4)" fill="#ffd6da" />
        </>
      ) : (
        <path
          d="M10.2 9.5L13.6 13.2L11.8 16.5L15.4 19.6"
          fill="none"
          stroke="#59473a"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function SunberryIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <path
        d="M14 5L10.5 8.8L14 10.2L17.5 8.8L14 5Z"
        fill="#52b788"
        stroke="#1a2417"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="10.2" cy="17.2" r="5.3" fill="#f59e0b" stroke="#241709" strokeWidth="2.1" />
      <circle cx="17.8" cy="17.2" r="5.3" fill="#f59e0b" stroke="#241709" strokeWidth="2.1" />
      <circle cx="14" cy="13.4" r="5.6" fill="#fbbf24" stroke="#241709" strokeWidth="2.1" />
      <circle cx="12.2" cy="11.6" r="1.5" fill="#fff7cc" />
      <circle cx="9.0" cy="15.8" r="1.1" fill="#fde68a" />
    </svg>
  );
}

function LeafStealthIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M4 19C5 10 11 5 20 4C19 13 14 19 4 19Z"
        fill="#74e386"
        stroke="#142918"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M5 18L14 9" stroke="#142918" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function GearIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.08a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.08a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"
      />
    </svg>
  );
}

function TitleCrestSvg({ compact }: { compact: boolean }) {
  return (
    <svg
      viewBox="0 0 460 156"
      className={`${
        compact ? 'w-[min(275px,44vw)]' : 'w-[min(430px,84vw)]'
      } h-auto drop-shadow-[0_6px_14px_rgba(16,20,14,0.65)]`}
      role="img"
      aria-label="Emberwood Run"
    >
      <path
        d="M28 42 L68 24 L230 14 L392 24 L432 42 L420 116 L372 132 L230 142 L88 132 L40 116 Z"
        fill="#2a2117"
        stroke="#e6b252"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M42 48 L76 33 L230 24 L384 33 L418 48 L408 109 L364 122 L230 131 L96 122 L52 109 Z"
        fill="#392c1e"
        stroke="#6f5335"
        strokeWidth="2"
      />
      <polygon points="74,95 88,52 102,95" fill="#4f9959" stroke="#1b2919" strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points="358,95 372,52 386,95" fill="#4f9959" stroke="#1b2919" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="230" cy="22" r="10" fill="#fbbf24" stroke="#241709" strokeWidth="3" />
      <circle cx="227" cy="19" r="3" fill="#fff7cc" />
      <text
        x="230"
        y="79"
        textAnchor="middle"
        fontFamily="Fredoka, Nunito, sans-serif"
        fontWeight="700"
        fontSize="44"
        letterSpacing="2"
        fill="#fff3d1"
        stroke="#1b120b"
        strokeWidth="7"
        paintOrder="stroke fill"
      >
        EMBERWOOD
      </text>
      <text
        x="230"
        y="116"
        textAnchor="middle"
        fontFamily="Fredoka, Nunito, sans-serif"
        fontWeight="700"
        fontSize="29"
        letterSpacing="9"
        fill="#f6bd54"
        stroke="#1b120b"
        strokeWidth="5.5"
        paintOrder="stroke fill"
      >
        RUN
      </text>
    </svg>
  );
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  showTouchControls,
  isCompactLandscape,
  isPortrait,
  staminaFillRef,
  onStart,
  onPause,
  onResume,
  onRestart,
  onReturnTitle,
  onToggleMute,
  onOpenSettings,
  onTouchMove,
  onTouchDash,
  onPunch,
  onKick,
}) => {
  const threatLabel =
    hud.threatTier === 'frenzied'
      ? 'Dragon Frenzied'
      : hud.threatTier === 'hungry'
        ? 'Dragon Hungry'
        : 'Dragon Curious';

  const stickOnRight = settings.handedness === 'right-stick';
  const hpRatio = hud.maxHp > 0 ? Math.max(0, Math.min(1, hud.hp / hud.maxHp)) : 0;
  const dragonHpRatio =
    hud.dragonMaxHp > 0 ? Math.max(0, Math.min(1, hud.dragonHp / hud.dragonMaxHp)) : 0;
  const escapeRatio = Math.max(0, Math.min(1, hud.escapeProgress / 100));

  return (
    <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden safe-area-hud">
      {/* Subtle crimson edge vignette when scout health is low */}
      {hud.phase === 'playing' && hud.hp <= 45 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(185, 38, 38, 0.45)',
          }}
        />
      )}

      {/* TITLE SCREEN OVERLAY (adapts cleanly for desktop, Android portrait, and Android landscape) */}
      {hud.phase === 'title' && (
        <div
          className={`fixed inset-0 flex flex-col justify-between safe-area-hud pointer-events-none ${
            isCompactLandscape ? 'px-5 py-3' : 'p-6 sm:p-10'
          }`}
        >
          <div
            className={`flex flex-col items-start pointer-events-auto ${
              isCompactLandscape ? 'gap-2.5 mt-1 max-w-sm' : 'gap-5 mt-2 sm:mt-6 max-w-md'
            }`}
          >
            <TitleCrestSvg compact={isCompactLandscape} />

            <p
              className={`text-[#f7eedc] font-bold leading-snug hud-text-stroke-sm ${
                isCompactLandscape ? 'text-xs max-w-xs' : 'text-base sm:text-lg max-w-sm'
              }`}
            >
              Explore the sprawling looping forest trails from your cottage—stay outside the dragon&apos;s sight cone, duck behind pines or ferns, and gather 12 golden sunberries!
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className={`font-display cursor-pointer rounded-xl bg-[#e89d2c] hover:bg-[#f2ad41] active:translate-y-0.5 text-[#1f1409] font-bold tracking-wide border-2 border-[#fff0c2] shadow-[0_5px_0_#7d4b12,0_10px_24px_rgba(0,0,0,0.45)] transition-transform ${
                  isCompactLandscape ? 'px-5 py-2.5 text-base' : 'px-8 py-3.5 text-xl'
                }`}
              >
                ENTER THE WOODS
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSettings();
                }}
                aria-label="Open settings"
                title="Settings (Joystick & Landscape)"
                className={`cursor-pointer rounded-xl bg-[rgba(36,28,20,0.9)] hover:bg-[rgba(54,42,29,0.96)] text-[#f7e7c4] border-2 border-[#8c6b43] flex items-center gap-1.5 font-display font-bold shadow-[0_4px_0_#1a130c] ${
                  isCompactLandscape ? 'h-10 px-3 text-sm' : 'h-12 px-4 text-base'
                }`}
              >
                <GearIcon className="w-5 h-5" />
                <span>SETTINGS</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className={`cursor-pointer rounded-xl bg-[rgba(36,28,20,0.9)] hover:bg-[rgba(54,42,29,0.96)] text-[#f7e7c4] border-2 border-[#8c6b43] flex items-center justify-center shadow-[0_4px_0_#1a130c] ${
                  isCompactLandscape ? 'w-10 h-10' : 'w-12 h-12'
                }`}
              >
                {hud.muted ? (
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.3">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M22 9l-6 6M16 9l6 6" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.3">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" />
                  </svg>
                )}
              </button>
            </div>

            {hud.bestBerries > 0 && !isCompactLandscape && (
              <div className="text-sm font-extrabold text-[#fde6a8] hud-text-stroke-sm tabular-nums">
                Best Run: {hud.bestBerries}/12 Berries
                {hud.bestTimeSeconds !== null
                  ? ` · Fastest Dawn ${formatSurvivalTime(hud.bestTimeSeconds)}`
                  : ''}
              </div>
            )}
          </div>

          <div className="w-full text-center pb-0.5">
            <p className="text-[11px] sm:text-sm font-extrabold tracking-wide text-[#f7eedc] hud-text-stroke-sm">
              {showTouchControls
                ? 'Drag Joystick to Move · Tap Dash · Punch & Kick if Gulped · Tap Gear for Settings'
                : 'WASD / Arrows Move · Space Dash · J/K Punch & Kick if Gulped · P Pause · M Mute'}
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD (>= 85% clear viewport, zero overlap in portrait, landscape, or desktop) */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          <div className="fixed top-2.5 inset-x-3 sm:top-3.5 sm:inset-x-4 flex flex-col gap-1.5 pointer-events-none safe-area-hud">
            <div className="flex items-start justify-between gap-2">
              {/* Top-Left: 200 HP Vitality Bar + Dash Stamina */}
              <div className="flex flex-col gap-1.5 pointer-events-none">
                <div
                  className={`flex items-center gap-2 rounded-xl bg-[rgba(35,26,18,0.88)] border-2 border-[#7b5d3b] shadow-[0_3px_0_rgba(18,13,8,0.85)] ${
                    isCompactLandscape ? 'px-2.5 py-1' : 'px-2.5 sm:px-3 py-1.5 sm:py-2'
                  }`}
                >
                  <div
                    className="flex items-center gap-1.5"
                    aria-label={`Health ${hud.hp} of ${hud.maxHp}`}
                  >
                    <HeartSocketIcon
                      state={hud.hp > 0 ? 'full' : 'empty'}
                      compact={isCompactLandscape}
                    />
                    <div
                      className={`flex flex-col gap-1 ${
                        isCompactLandscape ? 'min-w-[84px]' : 'min-w-[86px] sm:min-w-[122px]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-1.5 leading-none">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5cfa3]">
                          HP
                        </span>
                        <span className="font-display text-xs sm:text-sm font-bold text-[#fff1d6] tabular-nums">
                          {hud.hp}/{hud.maxHp}
                        </span>
                      </div>
                      <div className="relative h-2.5 w-full rounded-full bg-[#1a130c] border border-[#5c442a] overflow-hidden">
                        {/* Trailing damage ghost bar */}
                        <div
                          className="absolute inset-0 bg-[#ffd166] origin-left transition-transform duration-300 ease-out"
                          style={{ transform: `scaleX(${hpRatio})` }}
                        />
                        {/* Crisp live health bar */}
                        <div
                          className={`relative h-full origin-left transition-transform duration-100 ${
                            hud.hp <= 45 ? 'bg-[#ff4d4d]' : 'bg-[#e63946]'
                          }`}
                          style={{ transform: `scaleX(${hpRatio})` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="h-5 w-px bg-[#6e5235] mx-0.5 sm:mx-1" />
                  <div
                    className={`flex flex-col gap-1 ${
                      isCompactLandscape ? 'min-w-[52px]' : 'min-w-[52px] sm:min-w-[82px]'
                    }`}
                  >
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5cfa3] leading-none">
                      Dash
                    </span>
                    <div className="h-2.5 w-full rounded-full bg-[#1a130c] border border-[#5c442a] overflow-hidden">
                      <div
                        ref={staminaFillRef}
                        className="h-full bg-[#68d379] origin-left"
                        style={{ transform: 'scaleX(1)' }}
                      />
                    </div>
                  </div>
                </div>

                {hud.hiddenInFern && !hud.swallowed && (
                  <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg bg-[rgba(25,58,32,0.92)] border border-[#74e386] text-[#c8facc] text-xs font-extrabold tracking-wide shadow">
                    <LeafStealthIcon />
                    <span>HIDDEN IN FERNS</span>
                  </div>
                )}

                {hud.dragonSpotted && !hud.swallowed && (
                  <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg bg-[rgba(148,30,22,0.94)] border border-[#ffd166] text-[#fff4d6] text-xs font-extrabold tracking-wide shadow">
                    <span>SPOTTED! BREAK SIGHTLINE</span>
                  </div>
                )}
              </div>

              {/* Top-Center (Desktop & Landscape inline on Row 1) */}
              <div
                className={`hidden sm:flex items-center rounded-xl bg-[rgba(35,26,18,0.86)] border-2 border-[#8c6b43] shadow-[0_3px_0_rgba(18,13,8,0.85)] pointer-events-none ${
                  isCompactLandscape ? 'gap-3 px-3 py-1' : 'gap-4 px-4 py-2'
                }`}
              >
                <div className="flex items-center gap-2">
                  <SunberryIcon className={isCompactLandscape ? 'w-6 h-6' : 'w-7 h-7'} />
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5cfa3]">
                      Sunberries
                    </span>
                    <span
                      className={`font-display font-bold text-[#ffe28a] tabular-nums ${
                        isCompactLandscape ? 'text-lg' : 'text-2xl'
                      }`}
                    >
                      {hud.berriesCollected}/{hud.berriesTarget}
                    </span>
                  </div>
                </div>

                <div className="h-6 w-px bg-[#6e5235]" />

                <div className="flex flex-col leading-none">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5cfa3]">
                    Time
                  </span>
                  <span
                    className={`font-display font-bold text-[#f7eedc] tabular-nums ${
                      isCompactLandscape ? 'text-lg' : 'text-2xl'
                    }`}
                  >
                    {formatSurvivalTime(hud.elapsedSeconds)}
                  </span>
                </div>

                {!isCompactLandscape && (
                  <>
                    <div className="h-6 w-px bg-[#6e5235]" />
                    <div className="flex flex-col leading-none">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5cfa3]">
                        Mood
                      </span>
                      <span
                        className={`text-xs font-extrabold uppercase tracking-wide mt-0.5 ${
                          hud.threatTier === 'frenzied'
                            ? 'text-[#ff7b6b]'
                            : hud.threatTier === 'hungry'
                              ? 'text-[#ffb74d]'
                              : 'text-[#9ae68f]'
                        }`}
                      >
                        {threatLabel}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Top-Right: Utility Icon Buttons (Mute [M], Settings, Restart [R], Pause [P]) */}
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  aria-label={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                  title="Mute (M)"
                  className="cursor-pointer w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[rgba(35,26,18,0.88)] hover:bg-[rgba(58,43,29,0.95)] border-2 border-[#7b5d3b] text-[#f7e7c4] flex items-center justify-center shadow-[0_3px_0_rgba(18,13,8,0.85)]"
                >
                  {hud.muted ? (
                    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M11 5L6 9H2v6h4l5 4V5z" />
                      <path d="M22 9l-6 6M16 9l6 6" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M11 5L6 9H2v6h4l5 4V5z" />
                      <path d="M15.5 8.5a5 5 0 010 7" />
                    </svg>
                  )}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenSettings();
                  }}
                  aria-label="Open settings"
                  title="Settings"
                  className="cursor-pointer w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[rgba(35,26,18,0.88)] hover:bg-[rgba(58,43,29,0.95)] border-2 border-[#7b5d3b] text-[#f7e7c4] flex items-center justify-center shadow-[0_3px_0_rgba(18,13,8,0.85)]"
                >
                  <GearIcon className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  aria-label="Restart run (R)"
                  title="Restart (R)"
                  className="cursor-pointer w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[rgba(35,26,18,0.88)] hover:bg-[rgba(58,43,29,0.95)] border-2 border-[#7b5d3b] text-[#f7e7c4] flex items-center justify-center shadow-[0_3px_0_rgba(18,13,8,0.85)]"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.3">
                    <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (hud.phase === 'paused') onResume();
                    else onPause();
                  }}
                  aria-label="Pause game (P)"
                  title="Pause (P)"
                  className="cursor-pointer w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[rgba(35,26,18,0.88)] hover:bg-[rgba(58,43,29,0.95)] border-2 border-[#7b5d3b] text-[#f7e7c4] flex items-center justify-center shadow-[0_3px_0_rgba(18,13,8,0.85)]"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Mobile Portrait Row 2: Compact centered Sunberries + Time bar */}
            <div className="flex sm:hidden items-center self-center gap-3.5 px-3.5 py-1.5 rounded-xl bg-[rgba(35,26,18,0.86)] border-2 border-[#8c6b43] shadow-[0_3px_0_rgba(18,13,8,0.85)] pointer-events-none">
              <div className="flex items-center gap-1.5">
                <SunberryIcon className="w-6 h-6" />
                <span className="font-display text-lg font-bold text-[#ffe28a] tabular-nums">
                  {hud.berriesCollected}/{hud.berriesTarget}
                </span>
              </div>
              <div className="h-5 w-px bg-[#6e5235]" />
              <span className="font-display text-lg font-bold text-[#f7eedc] tabular-nums">
                {formatSurvivalTime(hud.elapsedSeconds)}
              </span>
            </div>

            {/* Optional gentle landscape rotate hint if user picked Landscape Hint while in portrait */}
            {settings.orientationPreference === 'landscape' && isPortrait && hud.phase === 'playing' && (
              <div className="self-center px-3 py-1 rounded-lg bg-[rgba(42,33,23,0.9)] border border-[#d4a353] text-[#fde6a8] text-[11px] font-bold">
                Rotate phone sideways for widescreen landscape play
              </div>
            )}
          </div>

          {/* Dragon Attack Telegraph Banner (only during windup and not swallowed) */}
          {hud.phase === 'playing' && !hud.swallowed && hud.alertText && (
            <div
              className={`fixed left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl bg-[rgba(148,34,20,0.92)] border-2 border-[#ffd166] shadow-[0_4px_12px_rgba(0,0,0,0.45)] pointer-events-none ${
                isCompactLandscape ? 'bottom-3' : showTouchControls ? 'bottom-36 sm:bottom-8' : 'bottom-8'
              }`}
            >
              <span className="font-display text-sm sm:text-base font-bold tracking-wider text-[#fff5d6]">
                {hud.alertText}
              </span>
            </div>
          )}

          {/* SWALLOWED ESCAPE OVERLAY (Mash Punch & Kick to Pop Free; -5 Dragon HP/hit, -5 HP/s) */}
          {hud.phase === 'playing' && hud.swallowed && (
            <div
              data-testid="swallow-escape-overlay"
              className={`fixed inset-x-3 sm:inset-x-6 flex flex-col items-center gap-2.5 sm:flex-row sm:items-end sm:justify-between pointer-events-none safe-area-hud ${
                isCompactLandscape ? 'bottom-2.5' : 'bottom-3.5 sm:bottom-6'
              }`}
            >
              {/* Escape Status & Dragon HP Meter (top on mobile portrait, centered on landscape/desktop) */}
              <div
                className={`order-1 sm:order-2 w-full max-w-sm rounded-2xl bg-[rgba(36,27,19,0.94)] border-2 border-[#f2b84b] shadow-[0_6px_22px_rgba(0,0,0,0.55)] pointer-events-none ${
                  isCompactLandscape ? 'px-3 py-2' : 'px-4 py-3'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-display font-bold tracking-wide text-[#ffe066] ${
                      isCompactLandscape ? 'text-xs' : 'text-sm sm:text-base'
                    }`}
                  >
                    GULPED! PUNCH &amp; KICK OUT!
                  </span>
                  <span className="font-display text-xs sm:text-sm font-bold text-[#80ed99] tabular-nums">
                    {hud.escapeProgress}%
                  </span>
                </div>

                {/* Escape Progress Bar */}
                <div className="mt-1.5 h-3.5 w-full rounded-full bg-[#19120b] border border-[#6e5235] overflow-hidden">
                  <div
                    className="h-full bg-[#68d379] origin-left transition-transform duration-75"
                    style={{ transform: `scaleX(${escapeRatio})` }}
                  />
                </div>

                {/* Dragon HP Bar (-5 DMG per Punch/Kick) */}
                <div className="mt-2 flex items-center justify-between text-[11px] font-extrabold text-[#e8d5b0] tabular-nums">
                  <span>Dragon HP {hud.dragonHp}/{hud.dragonMaxHp}</span>
                  <span className="text-[#ffb74d]">-5 DMG/hit · -5 HP/s</span>
                </div>
                <div className="mt-1 h-2 w-full rounded-full bg-[#19120b] border border-[#5c442a] overflow-hidden">
                  <div
                    className="h-full bg-[#f97316] origin-left transition-transform duration-100"
                    style={{ transform: `scaleX(${dragonHpRatio})` }}
                  />
                </div>
              </div>

              {/* Action Buttons: PUNCH (left) & KICK (right) on sm+, side-by-side row below meter on mobile portrait */}
              <div className="order-2 sm:contents flex w-full max-w-sm items-center justify-between gap-3">
                <button
                  type="button"
                  aria-label="Punch dragon to escape"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onPunch();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onPunch();
                    }
                  }}
                  className={`sm:order-1 pointer-events-auto cursor-pointer font-display rounded-2xl bg-[#e85d35] hover:bg-[#f26e46] active:scale-95 border-2 border-[#ffe5b4] text-[#fff8e7] font-bold shadow-[0_5px_0_#7c2610,0_8px_18px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center leading-tight transition-transform ${
                    isCompactLandscape
                      ? 'w-28 h-16 text-base'
                      : 'flex-1 sm:flex-none sm:w-32 h-16 sm:h-24 text-lg sm:text-xl'
                  }`}
                >
                  <span>PUNCH</span>
                  <span className="text-[10px] font-sans font-extrabold tracking-wide text-[#ffdfad]">
                    J / SPACE
                  </span>
                </button>

                <button
                  type="button"
                  aria-label="Kick dragon to escape"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onKick();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onKick();
                    }
                  }}
                  className={`sm:order-3 pointer-events-auto cursor-pointer font-display rounded-2xl bg-[#e89d2c] hover:bg-[#f5ad42] active:scale-95 border-2 border-[#fff0c2] text-[#1f1409] font-bold shadow-[0_5px_0_#7d4b12,0_8px_18px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center leading-tight transition-transform ${
                    isCompactLandscape
                      ? 'w-28 h-16 text-base'
                      : 'flex-1 sm:flex-none sm:w-32 h-16 sm:h-24 text-lg sm:text-xl'
                  }`}
                >
                  <span>KICK</span>
                  <span className="text-[10px] font-sans font-extrabold tracking-wide text-[#472a08]">
                    K / X
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ON-SCREEN TOUCH CONTROLS (Virtual Analog Joystick or D-Pad + Ergonomic Dash Button) */}
          {hud.phase === 'playing' && !hud.swallowed && showTouchControls && (
            <div
              className={`fixed bottom-3 inset-x-4 sm:bottom-5 sm:inset-x-6 flex items-end justify-between pointer-events-none safe-area-hud ${
                stickOnRight ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              {/* Movement Control (360° Virtual Joystick or 4-Way D-Pad) */}
              <div className="pointer-events-auto">
                {settings.controlStyle === 'joystick' ? (
                  <VirtualJoystick
                    size={settings.joystickSize}
                    isCompactLandscape={isCompactLandscape}
                    onMove={onTouchMove}
                  />
                ) : (
                  <div
                    data-testid="virtual-dpad"
                    className="grid grid-cols-3 gap-1.5"
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <div />
                    <button
                      type="button"
                      aria-label="Move North"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        onTouchMove(0, -1);
                      }}
                      onPointerUp={() => onTouchMove(0, 0)}
                      onPointerCancel={() => onTouchMove(0, 0)}
                      className="w-12 h-12 rounded-xl bg-[rgba(35,26,18,0.8)] border-2 border-[#8c6b43] text-[#f7eedc] font-bold text-lg active:bg-[#5c452c]"
                    >
                      ▲
                    </button>
                    <div />
                    <button
                      type="button"
                      aria-label="Move West"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        onTouchMove(-1, 0);
                      }}
                      onPointerUp={() => onTouchMove(0, 0)}
                      onPointerCancel={() => onTouchMove(0, 0)}
                      className="w-12 h-12 rounded-xl bg-[rgba(35,26,18,0.8)] border-2 border-[#8c6b43] text-[#f7eedc] font-bold text-lg active:bg-[#5c452c]"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      aria-label="Move South"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        onTouchMove(0, 1);
                      }}
                      onPointerUp={() => onTouchMove(0, 0)}
                      onPointerCancel={() => onTouchMove(0, 0)}
                      className="w-12 h-12 rounded-xl bg-[rgba(35,26,18,0.8)] border-2 border-[#8c6b43] text-[#f7eedc] font-bold text-lg active:bg-[#5c452c]"
                    >
                      ▼
                    </button>
                    <button
                      type="button"
                      aria-label="Move East"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        onTouchMove(1, 0);
                      }}
                      onPointerUp={() => onTouchMove(0, 0)}
                      onPointerCancel={() => onTouchMove(0, 0)}
                      className="w-12 h-12 rounded-xl bg-[rgba(35,26,18,0.8)] border-2 border-[#8c6b43] text-[#f7eedc] font-bold text-lg active:bg-[#5c452c]"
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>

              {/* Tactile Circular Multi-Touch DASH Button */}
              <button
                type="button"
                aria-label="Tumble Dash"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onTouchDash();
                }}
                className={`pointer-events-auto cursor-pointer font-display rounded-full bg-[#e89d2c] active:bg-[#f5b94c] active:scale-95 border-3 border-[#fff0c2] text-[#1f1409] font-bold shadow-[0_5px_0_#7d4b12,0_8px_18px_rgba(0,0,0,0.45)] flex items-center justify-center transition-transform ${
                  isCompactLandscape ? 'w-20 h-20 text-base' : 'w-24 h-24 text-lg'
                }`}
              >
                DASH
              </button>
            </div>
          )}
        </>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 bg-[rgba(14,19,14,0.62)] flex items-center justify-center p-4 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#2a2117] border-2 border-[#c89a4d] p-5 sm:p-6 text-center shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
          >
            <h2 id="pause-title" className="font-display text-2xl sm:text-3xl font-bold text-[#fff1cc] tracking-wide">
              WOODS PAUSED
            </h2>
            <p className="mt-1 text-xs sm:text-sm font-semibold text-[#d9c49c]">
              Catch your breath beside the campfire.
            </p>

            <div className="grid grid-cols-2 gap-3 my-4">
              <div className="rounded-xl bg-[#1e1710] border border-[#5e472d] py-2 px-3">
                <div className="text-[11px] font-extrabold uppercase text-[#bca276]">Sunberries</div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#ffe28a] tabular-nums">
                  {hud.berriesCollected}/{hud.berriesTarget}
                </div>
              </div>
              <div className="rounded-xl bg-[#1e1710] border border-[#5e472d] py-2 px-3">
                <div className="text-[11px] font-extrabold uppercase text-[#bca276]">Time</div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#f7eedc] tabular-nums">
                  {formatSurvivalTime(hud.elapsedSeconds)}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onResume}
                className="cursor-pointer font-display w-full py-2.5 sm:py-3 rounded-xl bg-[#e89d2c] hover:bg-[#f2ad41] text-[#1f1409] font-bold text-lg border-2 border-[#fff0c2] shadow-[0_4px_0_#7d4b12]"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="cursor-pointer font-display w-full py-2.5 rounded-xl bg-[#3d3022] hover:bg-[#4e3e2c] text-[#f7eedc] font-bold text-base border border-[#8c6b43]"
              >
                SETTINGS
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="cursor-pointer font-display w-full py-2.5 rounded-xl bg-[#3d3022] hover:bg-[#4e3e2c] text-[#f7eedc] font-bold text-base border border-[#8c6b43]"
              >
                RESTART RUN
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="cursor-pointer font-display w-full py-2 rounded-xl bg-[#221a12] hover:bg-[#33271b] text-[#d6be96] font-bold text-sm border border-[#5c442a]"
              >
                BACK TO TITLE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER / VICTORY MODAL */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 bg-[rgba(14,19,14,0.68)] flex items-center justify-center p-4 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="outcome-title"
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#2a2117] border-2 border-[#e0ae56] p-5 sm:p-7 text-center shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
          >
            <h2
              id="outcome-title"
              className={`font-display text-2xl sm:text-4xl font-bold tracking-wide ${
                hud.outcome === 'victory' ? 'text-[#ffe066]' : 'text-[#ff8a7a]'
              }`}
            >
              {hud.outcome === 'victory' ? 'SAFE BY DAWN!' : 'CHOMPED & BONKED!'}
            </h2>
            <p className="mt-1.5 text-xs sm:text-base font-bold text-[#e5d2ad]">
              {hud.outcome === 'victory'
                ? 'You gathered every golden sunberry and outsmarted the big forest dragon!'
                : 'The hungry dragon caught up—tumble dash and hide in the ferns to slip away!'}
            </p>

            <div className="grid grid-cols-3 gap-2 my-4">
              <div className="rounded-xl bg-[#1e1710] border border-[#5e472d] py-2.5 px-2">
                <div className="text-[10px] font-extrabold uppercase text-[#bca276]">Sunberries</div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#ffe28a] tabular-nums">
                  {hud.berriesCollected}/{hud.berriesTarget}
                </div>
              </div>
              <div className="rounded-xl bg-[#1e1710] border border-[#5e472d] py-2.5 px-2">
                <div className="text-[10px] font-extrabold uppercase text-[#bca276]">Time</div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#f7eedc] tabular-nums">
                  {formatSurvivalTime(hud.elapsedSeconds)}
                </div>
              </div>
              <div className="rounded-xl bg-[#1e1710] border border-[#5e472d] py-2.5 px-2">
                <div className="text-[10px] font-extrabold uppercase text-[#bca276]">Score</div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#8ae69a] tabular-nums">
                  {hud.score}
                </div>
              </div>
            </div>

            <div className="text-xs font-extrabold text-[#d6be96] mb-4 tabular-nums">
              Best Berries: {hud.bestBerries}/12 · Best Score: {hud.bestScore}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="cursor-pointer flex-1 font-display py-3 rounded-xl bg-[#e89d2c] hover:bg-[#f2ad41] text-[#1f1409] font-bold text-lg border-2 border-[#fff0c2] shadow-[0_4px_0_#7d4b12]"
              >
                {hud.outcome === 'victory' ? 'PLAY AGAIN' : 'TRY AGAIN'}
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="cursor-pointer sm:w-36 font-display py-3 rounded-xl bg-[#3d3022] hover:bg-[#4e3e2c] text-[#f7eedc] font-bold text-base border border-[#8c6b43]"
              >
                TITLE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
