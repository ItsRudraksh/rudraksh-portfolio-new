import React, { useRef, useState } from 'react';

interface CitadelJoystickProps {
  onPan: (dx: number, dy: number) => void;
  onZoom: (delta: number) => void;
  onResetView: () => void;
}

/**
 * Glassmorphism bottom-left spring-return joystick + bottom-right zoom pad,
 * matching why.zero.university's tactile isometric map navigation.
 */
export const CitadelJoystick: React.FC<CitadelJoystickProps> = ({
  onPan,
  onZoom,
  onResetView,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const rafRef = useRef<number | null>(null);
  const velRef = useRef({ x: 0, y: 0 });

  const startLoop = () => {
    if (rafRef.current !== null) return;
    const step = () => {
      if (!dragging.current) {
        rafRef.current = null;
        return;
      }
      onPan(velRef.current.x, velRef.current.y);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    velRef.current = { x: (dx / maxR) * 0.045, y: (-dy / maxR) * 0.045 };
  };

  const release = () => {
    dragging.current = false;
    setKnob({ x: 0, y: 0 });
    velRef.current = { x: 0, y: 0 };
  };

  return (
    <>
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          updateFromPointer(e.clientX, e.clientY);
          startLoop();
        }}
        onPointerMove={(e) => {
          if (dragging.current) updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        aria-label="Pan Citadel Map"
        className="pointer-events-auto fixed bottom-6 left-6 z-30 flex h-24 w-24 touch-none select-none items-center justify-center rounded-full border border-white/15 bg-neutral-900/30 backdrop-blur-md"
      >
        <div
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            transition: dragging.current ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="h-9 w-9 rounded-full border border-white/30 bg-white/20 shadow-lg"
        />
      </div>

      <div className="pointer-events-auto fixed bottom-6 right-6 z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-neutral-900/35 p-1.5 backdrop-blur-md">
        <button
          type="button"
          onClick={() => onZoom(-0.15)}
          aria-label="Zoom out"
          className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium text-white/85 transition hover:bg-white/15"
        >
          −
        </button>
        <button
          type="button"
          onClick={onResetView}
          aria-label="Reset camera"
          className="px-2.5 text-xs font-medium tracking-wide text-white/80 transition hover:text-white"
        >
          CENTER
        </button>
        <button
          type="button"
          onClick={() => onZoom(0.15)}
          aria-label="Zoom in"
          className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium text-white/85 transition hover:bg-white/15"
        >
          +
        </button>
      </div>
    </>
  );
};
