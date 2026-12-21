"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { myRequests, type BannerLine, type SideTab } from "@/lib/dashboard";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest } from "@/lib/types";
import type { LookColors } from "@/lib/world/appearance";
import type { TalkTarget } from "@/lib/world/dialogue";
import { featureForSpot, type FeaturePanel } from "@/lib/world/features";
import { HINT_SEEN_KEY, helpLine, hintSeen } from "@/lib/world/help";
import type { VisitorLook } from "@/lib/world/manifest";
import { buildTalk, talkFor, type TalkChoice, type TalkContext } from "@/lib/world/talk";
import { verbFor } from "@/lib/world/verbs";
import type { TalkState } from "@/lib/world/talk";
import { isTouchDevice, prefersReducedMotion } from "@/lib/world3d/support";
import type { Workshop } from "@/lib/world3d/engine";
import { useLanguage } from "../LanguageProvider";
import { useCreatorAwake } from "../useCreatorAwake";
import { Joystick } from "./Joystick";
import { FeaturePanels } from "./FeaturePanels";
import { HoverCard } from "./HoverCard";
import { PlacePanel } from "./PlacePanel";
import { TalkView } from "./TalkView";

interface WorkshopWorldProps {
  requests: readonly IntakeRequest[];
  look: VisitorLook;
  /** The colours picked in the avatar editor (null: the sheet's own). */
  lookColors?: LookColors | null;
  /** The visitor's name, or null before they gave one. */
  name: string | null;
  /** The signed-in account, whose requests are "mine" (null: name-only mode). */
  userId?: string | null;
  /** A dialog is open over the page (receipt, name): the visitor stands still. */
  paused: boolean;
  /** The dashboard: panels lie over the world's edges; the world keeps its size and zoom but takes no input. */
  preview?: boolean;
  /** The live line for the banner over the world. */
  banner: BannerLine;
  /** Opens the docked panel on a tab. */
  onOpenSide: (tab: SideTab) => void;
  /** The request desk (/desk), the one way in for anything new; "message" to leave 好大壮 a message. */
  onOpenDesk: (topic?: "message") => void;
  /** My requests (/mine). */
  onOpenMine: () => void;
  onDashboard: () => void;
  onViewReceipt: (request: IntakeRequest) => void;
  /** The engine could not start or WebGL stopped: the page falls back to the flat scene. */
  onFailure: () => void;
  /** The owner's place mode for furniture (?edit=1). */
  editMode?: boolean;
}

/**
 * The walkable 3D workshop, filling the space it is given. three.js and the engine are downloaded only when this
 * mounts. The HUD floats over the canvas: the way to the dashboard, the live banner and the camera controls.
 * Talking to the reception elf (or using the mail slot) opens the request desk; the crew and the creatures talk in a
 * drago-style dialogue box; the props open their one panel each.
 */
export function WorkshopWorld({
  requests,
  look,
  lookColors = null,
  name,
  userId = null,
  paused,
  preview = false,
  banner,
  onOpenSide,
  onOpenDesk,
  onOpenMine,
  onDashboard,
  onViewReceipt,
  onFailure,
  editMode = false,
}: Readonly<WorkshopWorldProps>) {
  const { t, locale } = useLanguage();
  const awake = useCreatorAwake();
  const stage = useRef<HTMLDivElement>(null);
  const prompt = useRef<HTMLButtonElement>(null);
  const engine = useRef<Workshop | null>(null);
  const [ready, setReady] = useState(false);
  const [touch] = useState(isTouchDevice);
  const [near, setNear] = useState<TalkTarget | null>(null);
  const [talk, setTalk] = useState<TalkState | null>(null);
  const latest = useRef({ requests, awake, onFailure, onOpenDesk, preview, look, locale });
  useEffect(() => {
    latest.current = { requests, awake, onFailure, onOpenDesk, preview, look, locale };
  }, [requests, awake, onFailure, onOpenDesk, preview, look, locale]);

  /** The panel a prop opened (board, press, archive, analysis wall, check rack), and the hover hint. */
  const [panel, setPanel] = useState<Exclude<FeaturePanel, "desk"> | null>(null);
  const [hover, setHover] = useState<{ target: TalkTarget; x: number; y: number } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  // the controls hint shows once, on the first visit; afterwards the ⓘ button opens the help card
  const seenHint = useSyncExternalStore(
    subscribeToDeviceValues,
    () => hintSeen(readDeviceValue(HINT_SEEN_KEY)),
    () => true,
  );

  const arrive = useCallback((target: TalkTarget) => {
    // the mail slot and the reception elf both lead to the desk; every other prop opens its one panel
    const feature = target.kind === "spot" ? featureForSpot(target.id) : null;
    if (feature) {
      setHover(null);
      if (feature.panel === "desk") latest.current.onOpenDesk();
      else setPanel(feature.panel);
      return;
    }
    const next = talkFor(target);
    if (next.npc === "reception") {
      latest.current.onOpenDesk();
      return;
    }
    setTalk(next);
  }, []);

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
            onInteract: arrive,
            onFailure: () => latest.current.onFailure(),
            onHover: (target, at) => setHover(target && at ? { target, ...at } : null),
          },
          {
            mobile: isTouchDevice(),
            reducedMotion: prefersReducedMotion(),
            look: latest.current.look,
            locale: latest.current.locale,
          },
        );
        engine.current = created;
        created.setCreatorAwake(latest.current.awake);
        created.setPreview(latest.current.preview);
        await created.start();
        created.setRequests(latest.current.requests);
        if (active) setReady(true);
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
      setTalk(null);
    };
  }, [arrive]);

  useEffect(() => {
    if (ready) engine.current?.setRequests(requests);
  }, [requests, ready]);

  useEffect(() => {
    engine.current?.setLook(look, lookColors);
  }, [look, lookColors, ready]);

  useEffect(() => {
    engine.current?.setCreatorAwake(awake);
  }, [awake, ready]);

  useEffect(() => {
    engine.current?.setLocale(locale);
  }, [locale, ready]);

  useEffect(() => {
    // the dashboard keeps the world as it is (same size and zoom) and only stops input
    engine.current?.setPreview(preview);
  }, [preview, ready]);

  useEffect(() => {
    engine.current?.setPaused(paused || preview || talk !== null || panel !== null);
  }, [paused, preview, talk, panel, ready]);

  const stacks = useMemo(() => cardsByStation(requests), [requests]);
  const context: TalkContext = useMemo(
    () => ({ locale, t, stacks, all: requests, mine: myRequests(requests, name, userId), name, creatorAwake: awake }),
    [locale, t, stacks, requests, name, userId, awake],
  );
  const node = talk === null ? null : buildTalk(talk, context);

  const close = useCallback(() => {
    setTalk(null);
    stage.current?.focus({ preventScroll: true });
  }, []);

  function choose(choice: TalkChoice) {
    const action = choice.action;
    switch (action.kind) {
      case "node":
        setTalk((current) => (current ? { ...current, node: action.node } : current));
        break;
      case "desk":
        close();
        onOpenDesk(action.topic);
        break;
      case "list":
        close();
        onOpenSide("requests");
        break;
      case "mine":
        close();
        onOpenMine();
        break;
      case "panel":
        // "看分析墙", "看晨报", …: the conversation hands over to the panel
        close();
        setPanel(action.panel);
        break;
      default:
        close();
    }
  }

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
        hidden={near === null || talk !== null || paused || preview}
        onClick={() => engine.current?.talk()}
      >
        {near && verbFor(near, { creatorAwake: awake, editMode })[locale]}
        {!touch && <kbd>E</kbd>}
      </button>
      {hud && talk === null && (
        <>
          <button type="button" className="chip chip-button world-back" onClick={onDashboard}>
            <span aria-hidden="true">← </span>
            {t("worldBackDashboard")}
          </button>
          <div className="world-banner" role="status">
            <span className="world-banner-text">{banner.text}</span>
            <button
              type="button"
              className="button button-cta button-small"
              onClick={() => (banner.action === "send" ? onOpenDesk() : onOpenSide(banner.action))}
            >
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
            <button
              type="button"
              className="cam-button"
              aria-label={t("helpButton")}
              aria-expanded={helpOpen}
              onClick={() => setHelpOpen((open) => !open)}
            >
              ⓘ
            </button>
          </div>
          {helpOpen && (
            <section className="world-help" aria-label={t("helpTitle")}>
              <h3 className="caps">{t("helpTitle")}</h3>
              <ul>
                {(["helpMove", "helpTalk", "helpUse", "helpZoom", "helpViews"] as const).map((key) => (
                  <li key={key}>{helpLine(t(key), locale)}</li>
                ))}
              </ul>
              <button type="button" className="button button-small" onClick={() => setHelpOpen(false)}>
                {t("panelClose")}
              </button>
            </section>
          )}
          {!seenHint && (
            <div className="world-hint" role="note">
              <p>{t(touch ? "worldHintTouch" : "worldHint")}</p>
              <button type="button" className="button button-small" onClick={() => writeDeviceValue(HINT_SEEN_KEY, "1")}>
                {t("hintDismiss")}
              </button>
            </div>
          )}
          {/* shown on touch screens and narrow windows (CSS hides it on wide screens with a mouse) */}
          {ready && <Joystick onMove={move} />}
        </>
      )}
      {hud && editMode && <PlacePanel engine={engine} ready={ready} />}
      {hud && hover && talk === null && panel === null && <HoverCard hover={hover} context={context} />}
      {hud && panel && (
        <FeaturePanels
          panel={panel}
          requests={requests}
          onClose={() => setPanel(null)}
          onViewReceipt={onViewReceipt}
          onOpenDesk={() => {
            setPanel(null);
            onOpenDesk();
          }}
        />
      )}
      {hud && node && talk && (
        <TalkView key={`${talk.npc}:${node.node}`} talk={node} inputOpen={false} nextLabel={t("talkNext")} onChoose={choose} onClose={close} />
      )}
    </section>
  );
}
