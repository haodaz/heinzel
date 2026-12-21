"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ChoiceId, Dialogue } from "@/lib/world/dialogue";
import { portraitUrl } from "@/lib/world/manifest";
import { typedText } from "@/lib/world/typewriter";
import { prefersReducedMotion } from "@/lib/world3d/support";

interface DialogueBoxProps {
  dialogue: Dialogue;
  onChoose: (choice: ChoiceId) => void;
}

const SKIP_KEYS = new Set(["e", "E", " ", "Enter"]);

/**
 * The RPG dialogue box along the bottom of the workshop: a name plate, the line typed out quickly (click, E or
 * Space shows it all), the choices on the right, and the speaker's portrait standing beside the box.
 */
export function DialogueBox({ dialogue, onChoose }: Readonly<DialogueBoxProps>) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const [elapsed, setElapsed] = useState(() => (prefersReducedMotion() ? Infinity : 0));
  const shown = typedText(dialogue.line, elapsed);
  const done = shown.length === dialogue.line.length;

  // type the line out, one animation frame at a time, until it is all there (or skipped)
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    if (done) {
      return;
    }
    let frame = requestAnimationFrame(function tick(now) {
      startedAt.current ??= now;
      setElapsed(now - startedAt.current);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [done]);

  // while typing the box holds focus (so E / Space skip); once the line is out, the first choice does
  useEffect(() => {
    (done ? first.current : box.current)?.focus({ preventScroll: true });
  }, [done]);

  function skip() {
    if (!done) {
      setElapsed(Infinity);
    }
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onChoose("leave");
    } else if (!done && SKIP_KEYS.has(event.key)) {
      event.preventDefault();
      skip();
    }
  }

  const portrait = dialogue.portrait;
  return (
    <div
      ref={box}
      className={`world-dialogue${portrait === null ? "" : " has-portrait"}`}
      role="dialog"
      aria-labelledby="world-dialogue-name"
      aria-describedby="world-dialogue-said"
      tabIndex={-1}
      onKeyDown={handleKey}
      onClick={skip}
    >
      {portrait !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- a cut-out PNG from the art manifest, shown as is
        <img className="world-dialogue-portrait" src={portraitUrl(portrait)} alt="" />
      )}
      <div className="world-dialogue-box">
        <p id="world-dialogue-name" className="world-dialogue-name">
          {dialogue.name}
        </p>
        <p className="world-dialogue-line" aria-hidden="true">
          {shown}
          {!done && <span className="world-dialogue-caret" />}
        </p>
        {/* the whole line at once for screen readers, not a character at a time */}
        <p id="world-dialogue-said" className="visually-hidden" aria-live="polite">
          {dialogue.line}
        </p>
        <div className="world-dialogue-choices">
          {dialogue.choices.map((choice, i) => (
            <button
              key={choice.id}
              ref={i === 0 ? first : undefined}
              type="button"
              className={`button button-small${choice.id === "leave" ? "" : " button-primary"}`}
              onClick={(event) => {
                event.stopPropagation();
                onChoose(choice.id);
              }}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
