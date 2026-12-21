"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BannerLine, SideTab } from "@/lib/dashboard";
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
import { PlacePanel } from "./PlacePanel";

interface WorkshopWorldProps {
  requests: readonly IntakeRequest[];
  look: VisitorLook;
  /** A dialog is open over the page (receipt, name): the visitor stands still. */
  paused: boolean;
  /** The small live preview on the dashboard: no controls, no walking. */
  preview?: boolean;
  /** The live line for the banner over the world. */
  banner: BannerLine;
  /** Opens the docked panel on a tab: every request, or the form. */
  onOpenSide: (tab: SideTab) => void;
  onDashboard: () => void;
  /** From the dashboard preview: go into the workshop. */
  onEnter: () => void;
  onChangeLook: () => void;
  /** The engine could not start or WebGL stopped: the page falls back to the flat scene. */
  onFailure: () => void;
  /** The owner's place mode for furniture (?edit=1). */
  editMode?: boolean;
}

/**
 * The walkable 3D workshop, filling the space it is given. three.js and the engine are downloaded only when this
 * mounts. The HUD floats over the canvas: the way back to the dashboard, the live banner, camera controls and
 * tool chips; the request list and form live in the docked panel beside it, reachable without walking.
 */
export function WorkshopWorld({
  requests,
  look,
  paused,
  preview = false,
  banner,
  onOpenSide,
  onDashboard,
  onEnter,
  onChangeLook,
  onFailure,
  editMode = false,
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
  const latest = useRef({ requests, awake, onFailure, preview });
  useEffect(() => {
    latest.current = { requests, awake, onFailure, preview };
  }, [requests, awake, onFailure, preview]);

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
        created.setPreview(latest.current.preview);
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
    // the dialogue box is hidden in the preview (no HUD) and comes back on entering the workshop
    engine.current?.setPreview(preview);
  }, [preview, ready]);

  useEffect(() => {
    engine.current?.setPaused(paused || preview || talking !== null);
  }, [paused, preview, talking, ready]);

  const stacks = useMemo(() => cardsByStation(requests), [requests]);
  const dialogue = talking === null ? null : buildDialogue(talking, { stacks, creatorAwake: awake }, t);

  const choose = useCallback(
    (choice: ChoiceId) => {
      setTalking(null);
      if (choice === "leave") {
        stage.current?.focus({ preventScroll: true });
      } else {
        onOpenSide(choice === "send" ? "send" : "requests");
      }
    },
    [onOpenSide],
  );

  const move = useCallback((x: number, y: number) => engine.current?.setStick(x, y), []);
  const hud = !preview;

  return (
    <section className={`world${preview ? " is-preview" : ""}`} aria-labelledby="world-title">
      <h2 id="world-title" className="visually-hidden">
        {t("worldTitle")}
      </h2>
      {/* role="application" is ARIA's role for a focusable, keyboard-driven canvas: it takes the arrow keys */}
      <div
        ref={stage}
        className="world-stage"
        role="application"
        tabIndex={preview ? -1 : 0} // NOSONAR typescript:S6845 - the application role is interactive (keys walk the visitor)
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
        hidden={near === null || talking !== null || paused || preview}
        onClick={() => engine.current?.talk()}
      >
        {t("talkPrompt")}
        {!touch && <kbd>E</kbd>}
      </button>
      {hud && (
        <>
          <button type="button" className="chip chip-button world-back" onClick={onDashboard}>
            <span aria-hidden="true">← </span>
            {t("worldBackDashboard")}
          </button>
          <div className="world-banner" role="status">
            <span className="world-banner-text">{banner.text}</span>
            <button type="button" className="button button-cta button-small" onClick={() => onOpenSide(banner.action)}>
              {banner.cta}
            </button>
          </div>
          <div className="world-cam" role="group" aria-label={t("camLabel")}>
            <button type="button" className="cam-button" aria-label={t("camZoomOut")} onClick={() => engine.current?.zoomBy(1.25)}>
              −
            </button>
            <button type="button" className="cam-button" aria-label={t("camZoomIn")} onClick={() => engine.current?.zoomBy(0.8)}>
              +
            </button>
            <button type="button" className="cam-button" aria-label={t("camRecentre")} onClick={() => engine.current?.recentre()}>
              ⤢
            </button>
          </div>
          <div className="world-tools">
            <button
              type="button"
              className="chip chip-button"
              aria-label={t("worldListButtonLabel")}
              onClick={() => onOpenSide("requests")}
            >
              {t("worldListButton")}
            </button>
            <button type="button" className="chip chip-button" onClick={() => onOpenSide("send")}>
              {t("sideTabSend")}
            </button>
            <button type="button" className="chip chip-button" onClick={onChangeLook}>
              {t("lookChange")}
            </button>
          </div>
          {!touch && <p className="world-hint">{t("worldHint")}</p>}
          {/* shown on touch screens and narrow windows (CSS hides it on wide screens with a mouse) */}
          {ready && talking === null && <Joystick onMove={move} />}
        </>
      )}
      {hud && editMode && <PlacePanel engine={engine} ready={ready} />}
      {preview && (
        <div className="world-preview-bar">
          <p className="caps">{t("dashPreviewTitle")}</p>
          <button type="button" className="button button-cta button-small" onClick={onEnter}>
            {t("worldEnter")}
          </button>
        </div>
      )}
      {hud && talking && dialogue && <DialogueBox key={targetKey(talking)} dialogue={dialogue} onChoose={choose} />}
    </section>
  );
}
