"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest } from "@/lib/types";
import { buildDialogue, targetKey, type ChoiceId, type TalkTarget } from "@/lib/world/dialogue";
import type { VisitorLook } from "@/lib/world/manifest";
import { isTouchDevice, prefersReducedMotion } from "@/lib/world3d/support";
import type { Workshop } from "@/lib/world3d/engine";
import { useLanguage } from "../LanguageProvider";
import { useCreatorAwake } from "../useCreatorAwake";
import { DialogueBox } from "./DialogueBox";
import { Joystick } from "./Joystick";

interface WorkshopWorldProps {
  requests: readonly IntakeRequest[];
  look: VisitorLook;
  /** A panel (form or list) is open over the page: the visitor stands still. */
  paused: boolean;
  /** "send": the request form; "list": every request and its receipt; "both": the List button. */
  onOpenPanel: (panel: "send" | "list" | "both") => void;
  onChangeLook: () => void;
  /** The engine could not start or WebGL stopped: the page falls back to the flat scene. */
  onFailure: () => void;
}

/**
 * The walkable 3D workshop. three.js and the engine are downloaded only when this mounts, so the page itself
 * stays light; the request form and list stay in the page below for keyboards and screen readers.
 */
export function WorkshopWorld({
  requests,
  look,
  paused,
  onOpenPanel,
  onChangeLook,
  onFailure,
}: Readonly<WorkshopWorldProps>) {
  const { t } = useLanguage();
  const awake = useCreatorAwake();
  const stage = useRef<HTMLDivElement>(null);
  const prompt = useRef<HTMLButtonElement>(null);
  const engine = useRef<Workshop | null>(null);
  const [ready, setReady] = useState(false);
  const [touch] = useState(isTouchDevice);
  const [near, setNear] = useState<TalkTarget | null>(null);
  const [talking, setTalking] = useState<TalkTarget | null>(null);
  const latest = useRef({ requests, awake, onFailure });
  useEffect(() => {
    latest.current = { requests, awake, onFailure };
  }, [requests, awake, onFailure]);

  useEffect(() => {
    const element = stage.current;
    const promptElement = prompt.current;
    if (!element || !promptElement) {
      return;
    }
    let active = true;
    let created: Workshop | null = null;
    import("@/lib/world3d/engine")
      .then(async ({ Workshop }) => {
        if (!active) {
          return;
        }
        created = new Workshop(
          element,
          promptElement,
          {
            onNear: setNear,
            onInteract: setTalking,
            onFailure: () => latest.current.onFailure(),
          },
          { mobile: isTouchDevice(), reducedMotion: prefersReducedMotion(), look },
        );
        engine.current = created;
        created.setCreatorAwake(latest.current.awake);
        await created.start();
        created.setRequests(latest.current.requests);
        if (active) {
          setReady(true);
        }
      })
      .catch(() => {
        if (active) {
          latest.current.onFailure();
        }
      });
    return () => {
      active = false;
      created?.dispose();
      engine.current = null;
      setReady(false);
      setNear(null);
      setTalking(null);
    };
  }, [look]);

  useEffect(() => {
    if (ready) {
      engine.current?.setRequests(requests);
    }
  }, [requests, ready]);

  useEffect(() => {
    engine.current?.setCreatorAwake(awake);
  }, [awake, ready]);

  useEffect(() => {
    engine.current?.setPaused(paused || talking !== null);
  }, [paused, talking, ready]);

  const stacks = useMemo(() => cardsByStation(requests), [requests]);
  const dialogue = talking === null ? null : buildDialogue(talking, { stacks, creatorAwake: awake }, t);

  const choose = useCallback(
    (choice: ChoiceId) => {
      setTalking(null);
      if (choice === "leave") {
        stage.current?.focus({ preventScroll: true });
      } else {
        onOpenPanel(choice);
      }
    },
    [onOpenPanel],
  );

  const move = useCallback((x: number, y: number) => engine.current?.setStick(x, y), []);

  return (
    <section className="world" aria-labelledby="world-title">
      <h2 id="world-title" className="visually-hidden">
        {t("worldTitle")}
      </h2>
      <div className="world-frame">
        {/* role="application" is ARIA's role for a focusable, keyboard-driven canvas: it takes the arrow keys */}
        <div
          ref={stage}
          className="world-stage"
          role="application"
          tabIndex={0} // NOSONAR typescript:S6845 - the application role is interactive (keys walk the visitor)
          aria-label={t("worldCanvasLabel")}
        />
        {!ready && (
          <p className="world-loading" role="status">
            {t("worldLoading")}
          </p>
        )}
        <button
          ref={prompt}
          type="button"
          className="world-talk"
          hidden={near === null || talking !== null || paused}
          onClick={() => engine.current?.talk()}
        >
          {t("talkPrompt")}
          {!touch && <kbd>E</kbd>}
        </button>
        <div className="world-toolbar">
          <button
            type="button"
            className="button button-small world-list-button"
            aria-label={t("worldListButtonLabel")}
            onClick={() => onOpenPanel("both")}
          >
            {t("worldListButton")}
          </button>
          <button type="button" className="button button-small" onClick={onChangeLook}>
            {t("lookChange")}
          </button>
        </div>
        {touch && ready && talking === null && <Joystick onMove={move} />}
        {talking && dialogue && <DialogueBox key={targetKey(talking)} dialogue={dialogue} onChoose={choose} />}
      </div>
      <p className="world-under">
        <span>{t(touch ? "worldHintTouch" : "worldHint")}</span>{" "}
        <button type="button" className="button button-link" onClick={() => onOpenPanel("send")}>
          {t("worldSkip")}
        </button>
      </p>
    </section>
  );
}
