import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { SettingsModal } from './components/SettingsModal';
import { EmberwoodEngine } from './game/engine';
import {
  GameSettings,
  loadSettings,
  saveSettings,
  shouldShowTouchControls,
} from './game/settings';
import { GAME_CONSTANTS, HudSnapshot } from './game/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  outcome: 'none',
  hp: GAME_CONSTANTS.PLAYER_MAX_HP,
  maxHp: GAME_CONSTANTS.PLAYER_MAX_HP,
  dragonHp: GAME_CONSTANTS.DRAGON_MAX_HP,
  dragonMaxHp: GAME_CONSTANTS.DRAGON_MAX_HP,
  dragonSpotted: false,
  swallowed: false,
  escapeProgress: 0,
  berriesCollected: 0,
  berriesTarget: GAME_CONSTANTS.BERRIES_TARGET,
  score: 0,
  elapsedSeconds: 0,
  threatTier: 'curious',
  hiddenInFern: false,
  alertText: '',
  bestBerries: 0,
  bestTimeSeconds: null,
  bestScore: 0,
  muted: false,
  dragonDistance: 24,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EmberwoodEngine | null>(null);
  const staminaFillRef = useRef<HTMLDivElement | null>(null);
  const pausedBySettingsRef = useRef(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
    isTouch:
      typeof window !== 'undefined'
        ? window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
        : false,
  }));

  useEffect(() => {
    const updateViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
        isTouch:
          window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0,
      });
    };
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      updateViewport();
    };
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredInstallPrompt(null);
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Android TWA hardware/gesture Back button handling: close Settings or pause instead of abruptly exiting
  const phaseRef = useRef(hud.phase);
  phaseRef.current = hud.phase;
  const settingsOpenRef = useRef(settingsOpen);
  settingsOpenRef.current = settingsOpen;

  useEffect(() => {
    const handlePopState = () => {
      if (settingsOpenRef.current) {
        setSettingsOpen(false);
        engineRef.current?.setInputBlocked(false);
        if (pausedBySettingsRef.current) {
          pausedBySettingsRef.current = false;
          engineRef.current?.resumeGame();
        }
        return;
      }
      if (phaseRef.current === 'playing') {
        engineRef.current?.pauseGame();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new EmberwoodEngine(
      container,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onStaminaUpdate: (ratio) => {
          if (staminaFillRef.current) {
            staminaFillRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
          }
        },
      },
      autostart,
    );
    engine.setMuted(loadSettings().muted);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      if (typeof patch.muted === 'boolean') {
        engineRef.current?.setMuted(patch.muted);
      }
      return next;
    });
  }, []);

  const handleOpenSettings = useCallback(() => {
    if (hud.phase === 'playing') {
      pausedBySettingsRef.current = true;
      engineRef.current?.pauseGame();
    } else {
      pausedBySettingsRef.current = false;
    }
    engineRef.current?.setInputBlocked(true);
    setSettingsOpen(true);
    try {
      window.history.pushState({ emberwood: 'settings' }, '');
    } catch {
      // Ignore history restrictions
    }
  }, [hud.phase]);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    engineRef.current?.setInputBlocked(false);
    if (pausedBySettingsRef.current) {
      pausedBySettingsRef.current = false;
      engineRef.current?.resumeGame();
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleEnterLandscapeFullscreen = useCallback(async (): Promise<string | null> => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        try {
          (screen.orientation as unknown as { unlock?: () => void })?.unlock?.();
        } catch {
          // Ignore unlock errors
        }
        return 'Exited fullscreen mode.';
      }

      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      try {
        const orientation = screen.orientation as unknown as {
          lock?: (mode: string) => Promise<void>;
        };
        if (orientation?.lock) {
          await orientation.lock('landscape');
          return 'Landscape fullscreen active!';
        }
      } catch {
        // Orientation lock may be restricted on desktop or embedded iframes
      }
      return 'Fullscreen active! Rotate your phone sideways for landscape.';
    } catch {
      return 'Rotate your phone sideways for full widescreen landscape mode.';
    }
  }, []);

  const handleInstallApp = useCallback(async (): Promise<boolean> => {
    if (!deferredInstallPrompt) return false;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredInstallPrompt(null);
      return true;
    }
    return false;
  }, [deferredInstallPrompt]);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
    try {
      window.history.pushState({ emberwood: 'playing' }, '');
    } catch {
      // Ignore history restrictions
    }
  }, []);
  const handlePause = useCallback(() => engineRef.current?.pauseGame(), []);
  const handleResume = useCallback(() => engineRef.current?.resumeGame(), []);
  const handleRestart = useCallback(() => engineRef.current?.startGame(), []);
  const handleReturnTitle = useCallback(() => engineRef.current?.returnToTitle(), []);
  const handleTouchMove = useCallback((x: number, z: number) => {
    engineRef.current?.setVirtualMove(x, z);
  }, []);
  const handleTouchDash = useCallback(() => engineRef.current?.triggerDash(), []);
  const handlePunch = useCallback(() => engineRef.current?.triggerPunch(), []);
  const handleKick = useCallback(() => engineRef.current?.triggerKick(), []);

  const isCompactLandscape = viewport.width > viewport.height && viewport.height <= 500;
  const isPortrait = viewport.height > viewport.width;
  const showTouchControls = shouldShowTouchControls(
    settings.touchVisibility,
    viewport.isTouch,
    viewport.width,
    viewport.height,
  );

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#1c2a1f]">
      {/* Isolated WebGL canvas container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* World-matched SVG HUD, Virtual Joystick & Modals */}
      <GameHud
        hud={hud}
        settings={settings}
        showTouchControls={showTouchControls}
        isCompactLandscape={isCompactLandscape}
        isPortrait={isPortrait}
        staminaFillRef={staminaFillRef}
        onStart={handleStart}
        onPause={handlePause}
        onResume={handleResume}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
        onToggleMute={handleToggleMute}
        onOpenSettings={handleOpenSettings}
        onTouchMove={handleTouchMove}
        onTouchDash={handleTouchDash}
        onPunch={handlePunch}
        onKick={handleKick}
      />

      {/* Non-intrusive offline indicator (only shown when network disconnects) */}
      {!isOnline && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-lg bg-[#2a2117] border border-[#e6b252] text-[#ffe28a] text-xs font-extrabold shadow-lg pointer-events-none">
          Offline Mode · Playing from device cache
        </div>
      )}

      {/* Settings Modal (Joystick, Handedness, Landscape Mode, Sound, Android Install & Privacy) */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          isFullscreen={isFullscreen}
          isInstallable={Boolean(deferredInstallPrompt)}
          isInstalled={isInstalled}
          onUpdate={handleUpdateSettings}
          onEnterLandscapeFullscreen={handleEnterLandscapeFullscreen}
          onInstallApp={handleInstallApp}
          onClose={handleCloseSettings}
        />
      )}
    </main>
  );
}
