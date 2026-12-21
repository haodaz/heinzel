"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { portraitFor } from "@/lib/world/manifest";
import type { TalkChoice, TalkNode } from "@/lib/world/talk";
import { typedText } from "@/lib/world/typewriter";
import { prefersReducedMotion } from "@/lib/world3d/support";

interface TalkViewProps {
  talk: TalkNode;
  onChoose: (choice: TalkChoice) => void;
  /** Escape or the last "leave": end the conversation. */
  onClose: () => void;
  /**
   * A system card for typed input is open above the box (the page renders it, so it survives topic changes): the
   * choices and number keys wait until it closes.
   */
  inputOpen?: boolean;
  /** The accessible name of the box's "next line" button. */
  nextLabel?: string;
  /** 好大壮's portrait follows her state (asleep / working). */
  creatorAwake?: boolean;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);
}

/**
 * A conversation, after the owner's game drago: the world dims behind a veil, the speaker's portrait stands large in
 * the middle, a wide dark box at the bottom types each line (click, Enter or Space shows it all, then the next; a
 * blinking ▼ says there is more). After the last line the choices stand at the box's top-right, numbered (keys 1–9
 * or a click). Typed input never goes in the box: it opens as a system card above it.
 * Give it a new `key` for every topic so it starts again from the first line.
 */
export function TalkView({ talk, onChoose, onClose, inputOpen = false, nextLabel = "Next", creatorAwake = false }: Readonly<TalkViewProps>) {
  const card = inputOpen;
  const box = useRef<HTMLDivElement>(null);
  const firstChoice = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(() => (prefersReducedMotion() ? Infinity : 0));
  const line = talk.lines[Math.min(index, talk.lines.length - 1)] ?? "";
  const shown = typedText(line, elapsed);
  const lineDone = shown.length === line.length;
  const atEnd = index >= talk.lines.length - 1 && lineDone;

  // type the current line out, one animation frame at a time
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    if (lineDone) return;
    startedAt.current = null;
    let frame = requestAnimationFrame(function tick(now) {
      startedAt.current ??= now;
      setElapsed(now - startedAt.current);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [lineDone, index]);

  useEffect(() => {
    if (card) return;
    (atEnd ? firstChoice.current : box.current)?.focus({ preventScroll: true });
  }, [atEnd, card]);

  function advance() {
    if (!lineDone) {
      setElapsed(Infinity);
    } else if (index < talk.lines.length - 1) {
      setIndex(index + 1);
      setElapsed(prefersReducedMotion() ? Infinity : 0);
    }
  }

  // keys work wherever focus is, except while typing in the system card
  const latest = useRef({ advance, atEnd, onChoose, onClose, talk, card });
  latest.current = { advance, atEnd, onChoose, onClose, talk, card };
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const now = latest.current;
      if (isTyping(event.target)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        now.onClose();
      } else if (now.card) {
        return;
      } else if (now.atEnd && /^[1-9]$/.test(event.key)) {
        const picked = now.talk.choices[Number(event.key) - 1];
        if (picked) {
          event.preventDefault();
          now.onChoose(picked);
        }
      } else if (!now.atEnd && (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E")) {
        event.preventDefault();
        now.advance();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const style = { "--talk-color": talk.color } as CSSProperties;
  return (
    <div className="talk" role="dialog" aria-labelledby="talk-name" aria-describedby="talk-said" style={style}>
      <div className="talk-veil" aria-hidden="true" />
      {talk.portrait !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- a cut-out PNG from the art manifest, shown as is
        <img className="talk-portrait" src={portraitFor(talk.portrait, creatorAwake)} alt="" />
      )}
      <div ref={box} className="talk-box" tabIndex={-1}>
        {/* the whole box is one native button for "next" (Enter, Space and E also work from the keyboard) */}
        <button type="button" className="talk-advance" aria-label={nextLabel} tabIndex={-1} onClick={advance} />
        <p className="talk-head">{talk.heading}</p>
        <p id="talk-name" className="talk-name">
          {talk.name}
        </p>
        <p className="talk-line" aria-hidden="true">
          {shown}
        </p>
        {/* each whole line once for screen readers, not a character at a time */}
        <p id="talk-said" className="visually-hidden" aria-live="polite">
          {line}
        </p>
        {!atEnd && (
          <span className="talk-next" aria-hidden="true">
            ▼
          </span>
        )}
        {atEnd && !card && (
          <div className="talk-choices">
            {talk.choices.map((choice, i) => (
              <button
                key={`${i}:${choice.label}`}
                ref={i === 0 ? firstChoice : undefined}
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onChoose(choice);
                }}
              >
                <i aria-hidden="true">{i + 1}</i>
                {choice.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
