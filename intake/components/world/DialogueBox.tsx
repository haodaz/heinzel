"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ChoiceId, Dialogue } from "@/lib/world/dialogue";
import { portraitUrl } from "@/lib/world/manifest";

interface DialogueBoxProps {
  dialogue: Dialogue;
  onChoose: (choice: ChoiceId) => void;
}

/** The RPG dialogue box at the bottom of the workshop: portrait, name, a live line and two or three choices. */
export function DialogueBox({ dialogue, onChoose }: Readonly<DialogueBoxProps>) {
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onChoose("leave");
    }
  }

  const portrait = dialogue.portrait;
  return (
    <div className="world-dialogue" role="dialog" aria-labelledby="world-dialogue-name" onKeyDown={handleKey}>
      {portrait !== null && (
        <div className="world-dialogue-portrait">
          {/* eslint-disable-next-line @next/next/no-img-element -- a cut-out PNG from the art manifest, shown as is */}
          <img src={portraitUrl(portrait)} alt="" />
        </div>
      )}
      <div className="world-dialogue-body">
        <p id="world-dialogue-name" className="world-dialogue-name">
          {dialogue.name}
        </p>
        <p className="world-dialogue-line" aria-live="polite">
          {dialogue.line}
        </p>
        <div className="world-dialogue-choices">
          {dialogue.choices.map((choice, i) => (
            <button
              key={choice.id}
              ref={i === 0 ? first : undefined}
              type="button"
              className={`button${choice.id === "leave" ? "" : " button-primary"}`}
              onClick={() => onChoose(choice.id)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
