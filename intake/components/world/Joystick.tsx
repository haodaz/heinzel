"use client";

import { useRef, useState, type PointerEvent } from "react";

const RADIUS = 38;

interface JoystickProps {
  /** x to the right, y up the screen, each -1..1; (0, 0) when let go. */
  onMove: (x: number, y: number) => void;
}

/** A small on-screen stick for phones: drag the knob to walk (pointer only; keyboards use WASD or arrows). */
export function Joystick({ onMove }: Readonly<JoystickProps>) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  function track(event: PointerEvent<HTMLDivElement>) {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > RADIUS) {
      dx = (dx / length) * RADIUS;
      dy = (dy / length) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / RADIUS, -dy / RADIUS);
  }

  function release() {
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  }

  return (
    <div
      ref={base}
      className="world-joystick"
      aria-hidden="true"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        track(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          track(event);
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="world-joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
