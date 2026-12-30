import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeJoystickVector,
  DEFAULT_SETTINGS,
  getJoystickDimensions,
  sanitizeSettings,
  shouldShowTouchControls,
} from './settings';

test('sanitizeSettings preserves valid values and falls back safely for invalid input', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(
    sanitizeSettings({
      touchVisibility: 'always',
      controlStyle: 'dpad',
      joystickSize: 'large',
      handedness: 'right-stick',
      orientationPreference: 'landscape',
      muted: true,
    }),
    {
      touchVisibility: 'always',
      controlStyle: 'dpad',
      joystickSize: 'large',
      handedness: 'right-stick',
      orientationPreference: 'landscape',
      muted: true,
    },
  );
  assert.equal(sanitizeSettings({ controlStyle: 'invalid' }).controlStyle, 'joystick');
});

test('shouldShowTouchControls handles auto, always, off, and landscape phones', () => {
  assert.equal(shouldShowTouchControls('always', false, 1440, 900), true);
  assert.equal(shouldShowTouchControls('off', true, 390, 844), false);
  assert.equal(shouldShowTouchControls('auto', false, 1440, 900), false);
  assert.equal(shouldShowTouchControls('auto', true, 1280, 800), true);
  // Android landscape phone (844x390) triggers auto touch controls even without coarse pointer emulation
  assert.equal(shouldShowTouchControls('auto', false, 844, 390), true);
});

test('computeJoystickVector applies deadzone and clamps magnitude cleanly to unit circle', () => {
  const insideDeadzone = computeJoystickVector(3, 2, 50, 0.15);
  assert.equal(insideDeadzone.x, 0);
  assert.equal(insideDeadzone.z, 0);
  assert.equal(insideDeadzone.magnitude, 0);

  const fullRight = computeJoystickVector(120, 0, 50, 0.12);
  assert.ok(Math.abs(fullRight.x - 1) < 1e-6);
  assert.ok(Math.abs(fullRight.z) < 1e-6);
  assert.equal(fullRight.knobX, 50);
  assert.equal(fullRight.knobY, 0);

  const diagonal = computeJoystickVector(80, 80, 50, 0.12);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 1) < 1e-6);
  assert.ok(Math.abs(Math.hypot(diagonal.knobX, diagonal.knobY) - 50) < 1e-6);
});

test('getJoystickDimensions scales down cleanly in compact landscape mode', () => {
  const portraitStd = getJoystickDimensions('standard', false);
  const landscapeStd = getJoystickDimensions('standard', true);
  assert.ok(landscapeStd.basePx < portraitStd.basePx);
  assert.ok(landscapeStd.maxTravelPx > 20);
});
