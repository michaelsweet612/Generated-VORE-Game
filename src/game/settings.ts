export type TouchVisibilityMode = 'auto' | 'always' | 'off';
export type TouchControlStyle = 'joystick' | 'dpad';
export type JoystickSize = 'compact' | 'standard' | 'large';
export type ControlHandedness = 'left-stick' | 'right-stick';
export type OrientationPreference = 'auto' | 'landscape';

export interface GameSettings {
  touchVisibility: TouchVisibilityMode;
  controlStyle: TouchControlStyle;
  joystickSize: JoystickSize;
  handedness: ControlHandedness;
  orientationPreference: OrientationPreference;
  muted: boolean;
}

export const SETTINGS_STORAGE_KEY = 'emberwood_run_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  touchVisibility: 'auto',
  controlStyle: 'joystick',
  joystickSize: 'standard',
  handedness: 'left-stick',
  orientationPreference: 'auto',
  muted: false,
};

export function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;

  const touchVisibility: TouchVisibilityMode =
    obj.touchVisibility === 'auto' ||
    obj.touchVisibility === 'always' ||
    obj.touchVisibility === 'off'
      ? obj.touchVisibility
      : DEFAULT_SETTINGS.touchVisibility;

  const controlStyle: TouchControlStyle =
    obj.controlStyle === 'joystick' || obj.controlStyle === 'dpad'
      ? obj.controlStyle
      : DEFAULT_SETTINGS.controlStyle;

  const joystickSize: JoystickSize =
    obj.joystickSize === 'compact' ||
    obj.joystickSize === 'standard' ||
    obj.joystickSize === 'large'
      ? obj.joystickSize
      : DEFAULT_SETTINGS.joystickSize;

  const handedness: ControlHandedness =
    obj.handedness === 'left-stick' || obj.handedness === 'right-stick'
      ? obj.handedness
      : DEFAULT_SETTINGS.handedness;

  const orientationPreference: OrientationPreference =
    obj.orientationPreference === 'auto' || obj.orientationPreference === 'landscape'
      ? obj.orientationPreference
      : DEFAULT_SETTINGS.orientationPreference;

  const muted = typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_SETTINGS.muted;

  return {
    touchVisibility,
    controlStyle,
    joystickSize,
    handedness,
    orientationPreference,
    muted,
  };
}

export function loadSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage failures
  }
}

export function shouldShowTouchControls(
  mode: TouchVisibilityMode,
  isTouchDevice: boolean,
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  if (mode === 'always') return true;
  if (mode === 'off') return false;
  // Auto: show on touch/coarse-pointer devices or mobile/tablet dimensions (both portrait and landscape)
  const shortestEdge = Math.min(viewportWidth, viewportHeight);
  return isTouchDevice || viewportWidth <= 900 || shortestEdge <= 520;
}

export interface JoystickVector {
  /** Normalized movement X in [-1, 1] */
  x: number;
  /** Normalized movement Z in [-1, 1] */
  z: number;
  /** Clamped visual knob offset X in pixels */
  knobX: number;
  /** Clamped visual knob offset Y in pixels */
  knobY: number;
  /** Magnitude in [0, 1] after deadzone */
  magnitude: number;
}

export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.12,
): JoystickVector {
  const safeRadius = Math.max(1, maxRadius);
  const dist = Math.hypot(dx, dy);

  if (dist < 0.0001) {
    return { x: 0, z: 0, knobX: 0, knobY: 0, magnitude: 0 };
  }

  const clampedDist = Math.min(dist, safeRadius);
  const dirX = dx / dist;
  const dirY = dy / dist;
  const knobX = dirX * clampedDist;
  const knobY = dirY * clampedDist;
  const rawNorm = clampedDist / safeRadius;

  if (rawNorm <= deadzone) {
    return { x: 0, z: 0, knobX, knobY, magnitude: 0 };
  }

  const scaledMag = Math.min(1, (rawNorm - deadzone) / (1 - deadzone));
  return {
    x: dirX * scaledMag,
    z: dirY * scaledMag,
    knobX,
    knobY,
    magnitude: scaledMag,
  };
}

export function getJoystickDimensions(size: JoystickSize, isCompactLandscape: boolean): {
  basePx: number;
  knobPx: number;
  maxTravelPx: number;
} {
  const landscapeScale = isCompactLandscape ? 0.88 : 1.0;
  const baseRaw = size === 'compact' ? 104 : size === 'large' ? 148 : 126;
  const basePx = Math.round(baseRaw * landscapeScale);
  const knobPx = Math.round(basePx * 0.44);
  const maxTravelPx = Math.round((basePx - knobPx) * 0.52);
  return { basePx, knobPx, maxTravelPx };
}
