import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeJoystickVector,
  getJoystickDimensions,
  JoystickSize,
} from '../game/settings';

interface VirtualJoystickProps {
  size: JoystickSize;
  isCompactLandscape: boolean;
  onMove: (x: number, z: number) => void;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  size,
  isCompactLandscape,
  onMove,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const { basePx, knobPx, maxTravelPx } = getJoystickDimensions(size, isCompactLandscape);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      const centerY = rect.top + rect.height * 0.5;
      const vec = computeJoystickVector(
        clientX - centerX,
        clientY - centerY,
        maxTravelPx,
        0.12,
      );
      setKnobPos({ x: vec.knobX, y: vec.knobY });
      onMove(vec.x, vec.z);
    },
    [maxTravelPx, onMove],
  );

  const releaseStick = useCallback(() => {
    activePointerIdRef.current = null;
    setActive(false);
    setKnobPos({ x: 0, y: 0 });
    onMove(0, 0);
  }, [onMove]);

  useEffect(() => {
    const handleWindowBlur = () => {
      if (activePointerIdRef.current !== null) {
        releaseStick();
      }
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      onMove(0, 0);
    };
  }, [onMove, releaseStick]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    releaseStick();
  };

  return (
    <div
      ref={baseRef}
      data-testid="virtual-joystick"
      role="application"
      aria-label="Virtual movement joystick"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      style={{ width: `${basePx}px`, height: `${basePx}px` }}
      className={`relative rounded-full touch-none select-none flex items-center justify-center border-2 transition-colors ${
        active
          ? 'bg-[rgba(35,26,18,0.72)] border-[#f2be5c]'
          : 'bg-[rgba(35,26,18,0.56)] border-[#9c7848]'
      } shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_0_16px_rgba(0,0,0,0.45)]`}
    >
      {/* Subtle 4-way compass notch pips inside joystick ring */}
      <span className="absolute top-2.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#e5cfa3]/55 pointer-events-none" />
      <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#e5cfa3]/55 pointer-events-none" />
      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#e5cfa3]/55 pointer-events-none" />
      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#e5cfa3]/55 pointer-events-none" />

      {/* Draggable analog thumbstick knob */}
      <div
        data-testid="virtual-joystick-knob"
        style={{
          width: `${knobPx}px`,
          height: `${knobPx}px`,
          transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0)`,
        }}
        className={`rounded-full pointer-events-none border-2 flex items-center justify-center ${
          active
            ? 'bg-[#f0a938] border-[#fff3cc] shadow-[0_4px_12px_rgba(0,0,0,0.55)]'
            : 'bg-[#d98e26] border-[#f5d999] shadow-[0_4px_10px_rgba(0,0,0,0.45)]'
        }`}
      >
        <div className="w-1/2 h-1/2 rounded-full bg-[#fff3cc]/35 border border-[#7d4b12]/35" />
      </div>
    </div>
  );
};
