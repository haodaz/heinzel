"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { myRequests, type BannerLine, type SideTab } from "@/lib/dashboard";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest } from "@/lib/types";
import type { LookColors } from "@/lib/world/appearance";
import type { TalkTarget } from "@/lib/world/dialogue";
import { FEATURE_PAGES, featureForSpot } from "@/lib/world/features";
import { navigateTo } from "@/lib/navigate";
import { HINT_SEEN_KEY, helpLine, hintSeen } from "@/lib/world/help";
import type { AvatarSheet } from "@/lib/world/manifest";
import { formatRequestNumber } from "@/lib/receipt";
import { loadReturnSpot, saveReturnSpot } from "@/lib/world/returnSpot";
import { buildTalk, talkFor, type TalkChoice, type TalkContext } from "@/lib/world/talk";
import { verbFor } from "@/lib/world/verbs";
import type { TalkState } from "@/lib/world/talk";
import { reportClientError } from "@/lib/clientLog";
import { isTouchDevice, prefersReducedMotion } from "@/lib/world3d/support";
import type { Workshop } from "@/lib/world3d/engine";
import { ENGINE_TIMEOUT_MS, LOAD_STEPS, loadEngine, type LoadStep } from "@/lib/world3d/loadEngine";
import { useLanguage } from "../LanguageProvider";
import { useCreatorAwake } from "../useCreatorAwake";
import { Joystick } from "./Joystick";
import { HoverCard } from "./HoverCard";
import { MessageCard } from "./MessageCard";
import { PlacePanel } from "./PlacePanel";
import { TalkView } from "./TalkView";

interface WorkshopWorldProps {
  requests: readonly IntakeRequest[];
  /** What the visitor walks as: their look, or 好大壮's own sheet for the owner. */
  look: AvatarSheet;
  /** The owner walks the workshop herself: her NPC (desk or bed) is hidden. */
  owner?: boolean;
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
  /** The engine could not start or WebGL stopped: the page falls back to the flat scene. */
  onFailure: () => void;
  /** The owner's place mode for furniture (?edit=1). */
  editMode?: boolean;
}

/**
 * The walkable 3D workshop, filling the space it is given. three.js and the engine are downloaded only when this
 * mounts, and the engine is created once per mount: the effect that builds it depends on nothing that changes with the
 * UI (panels, tabs, dialogs, the language), which reaches the engine through setters and refs instead. The HUD floats
 * over the canvas: the way to the dashboard, the live banner and the camera controls. Everyone talks in a drago-style
 * dialogue box (the reception elf hands requests over to the 需求精灵 at /desk); the props open their page each.
 * Leaving the page remembers where the visitor stood (session storage), and the next visit starts there.
 */
export const WorkshopWorld = memo(function WorkshopWorld({
  requests,
  look,
  owner = false,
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
  onFailure,
  editMode = false,
}: Readonly<WorkshopWorldProps>) {
  const { t, locale } = useLanguage();
  const awake = useCreatorAwake();
  const stage = useRef<HTMLDivElement>(null);
  const prompt = useRef<HTMLButtonElement>(null);
  const engine = useRef<Workshop | null>(null);
  const [ready, setReady] = useState(false);
  /** How many loading steps are done (the line "正在点灯… 2/5" while the world loads). */
  const [stepsDone, setStepsDone] = useState(0);
  const [touch] = useState(isTouchDevice);
  const [near, setNear] = useState<TalkTarget | null>(null);
  const [talk, setTalk] = useState<TalkState | null>(null);
  /** The receptionist's message card is open above the dialogue box. */
  const [messageOpen, setMessageOpen] = useState(false);
  const [lastNumber, setLastNumber] = useState<string | null>(null);
  const latest = useRef({ requests, awake, onFailure, onOpenDesk, preview, look, locale });
  useEffect(() => {
    latest.current = { requests, awake, onFailure, onOpenDesk, preview, look, locale };
  }, [requests, awake, onFailure, onOpenDesk, preview, look, locale]);

  /** The hover hint over a person or a thing. */
  const [hover, setHover] = useState<{ target: TalkTarget; x: number; y: number } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  // the controls hint shows once, on the first visit; afterwards the ⓘ button opens the help card
  const seenHint = useSyncExternalStore(
    subscribeToDeviceValues,
    () => hintSeen(readDeviceValue(HINT_SEEN_KEY)),
    () => true,
  );

  const arrive = useCallback((target: TalkTarget) => {
    // every prop opens its one full page (the mail slot: feedback on Heinzel); people talk in the dialogue box
    const feature = target.kind === "spot" ? featureForSpot(target.id) : null;
    if (feature) {
      setHover(null);
      navigateTo(FEATURE_PAGES[feature.panel]);
      return;
    }
    setTalk(talkFor(target));
  }, []);

  useEffect(() => {
    const element = stage.current;
    const promptElement = prompt.current;
    if (!element || !promptElement) {
      return;
    }
    let active = true;
    let settled = false;
    let created: Workshop | null = null;
    const began = Date.now();
    const done = (step: LoadStep) => {
      if (active) setStepsDone(LOAD_STEPS.indexOf(step) + 1);
    };
    // whatever stops the world (a throw, the timeout, WebGL lost): one beacon to the server log, then the flat page
    const fail = (where: string, error: unknown) => {
      if (!active || settled) return;
      settled = true;
      window.clearTimeout(timer);
      reportClientError(where, error, Date.now() - began);
      latest.current.onFailure();
    };
    const timer = window.setTimeout(
      () => fail("world.timeout", `not ready after ${ENGINE_TIMEOUT_MS} ms`),
      ENGINE_TIMEOUT_MS,
    );
    loadEngine()
      .then(async ({ Workshop }) => {
        if (!active) {
          return;
        }
        done("engine");
        created = new Workshop(
          element,
          promptElement,
          {
            onNear: setNear,
            onInteract: arrive,
            onFailure: () => {
              if (settled) {
                // after the world was up (the GPU dropped it): log it and fall back all the same
                reportClientError("world.lost", "WebGL context lost", Date.now() - began);
                latest.current.onFailure();
                return;
              }
              fail("world.engine", "engine failure");
            },
            onHover: (target, at) => setHover(target && at ? { target, ...at } : null),
          },
          {
            mobile: isTouchDevice(),
            reducedMotion: prefersReducedMotion(),
            look: latest.current.look,
            locale: latest.current.locale,
            returnSpot: loadReturnSpot(),
          },
        );
        engine.current = created;
        created.setCreatorAwake(latest.current.awake);
        created.setPreview(latest.current.preview);
        await created.start(done);
        created.setRequests(latest.current.requests);
        done("cards");
        if (!active || settled) return;
        settled = true;
        window.clearTimeout(timer);
        setReady(true);
      })
      .catch((error: unknown) => fail("world.load", error));
    // leaving for a page (/desk, /mine, …) or closing the tab: remember where the visitor stood
    const remember = () => {
      if (created && engine.current === created) saveReturnSpot(created.snapshot());
    };
    window.addEventListener("pagehide", remember);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", remember);
      remember();
      created?.dispose();
      engine.current = null;
      setReady(false);
      setNear(null);
      setTalk(null);
      setMessageOpen(false);
    };
  }, [arrive]);

  useEffect(() => {
    engine.current?.setOwnerPresent(owner);
  }, [owner, ready]);

  // the canvas is wider than the visible world when a panel is docked over it: tell the camera how much is covered
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = section.current;
    const canvasHost = stage.current;
    if (!ready || !element || !canvasHost) return;
    const measure = () => engine.current?.setInsetRight(Math.max(0, canvasHost.clientWidth - element.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready]);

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
    engine.current?.setPaused(paused || preview || talk !== null);
  }, [paused, preview, talk, ready]);

  const stacks = useMemo(() => cardsByStation(requests), [requests]);
  const context: TalkContext = useMemo(
    () => ({ locale, t, stacks, all: requests, mine: myRequests(requests, name, userId), name, creatorAwake: awake, lastNumber }),
    [locale, t, stacks, requests, name, userId, awake, lastNumber],
  );
  const node = talk === null ? null : buildTalk(talk, context);

  const close = useCallback(() => {
    setTalk(null);
    setMessageOpen(false);
    stage.current?.focus({ preventScroll: true });
  }, []);

  function choose(choice: TalkChoice) {
    const action = choice.action;
    switch (action.kind) {
      case "node":
        setMessageOpen(false);
        setTalk((current) => (current ? { ...current, node: action.node } : current));
        break;
      case "message":
        // "给好大壮留言": a card above the box, she waits while the visitor writes
        setTalk({ npc: "reception", node: "message" });
        setMessageOpen(true);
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
        // "看分析墙", "看晨报", …: the conversation hands over to the page
        close();
        navigateTo(FEATURE_PAGES[action.panel]);
        break;
      default:
        close();
    }
  }

  const messageSent = useCallback((request: IntakeRequest | null) => {
    setLastNumber(request ? formatRequestNumber(request.requestNumber) : null);
    setMessageOpen(false);
    setTalk({ npc: "reception", node: "messageSent" });
  }, []);
  const messageCancel = useCallback(() => {
    setMessageOpen(false);
    setTalk({ npc: "reception", node: "root" });
  }, []);

  const move = useCallback((x: number, y: number) => engine.current?.setStick(x, y), []);
  const hud = !preview;

  return (
    <section ref={section} className={`world${preview ? " is-preview" : ""}`} aria-labelledby="world-title">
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
        <div className="world-loading" role="status">
          <p>
            {t("worldLoading")} {stepsDone}/{LOAD_STEPS.length}
          </p>
          <p className="world-loading-step">{t(`worldStep_${LOAD_STEPS[Math.min(stepsDone, LOAD_STEPS.length - 1)]}`)}</p>
          <span className="world-loading-bar" aria-hidden="true">
            <span style={{ width: `${(stepsDone / LOAD_STEPS.length) * 100}%` }} />
          </span>
        </div>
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
              onClick={() => (banner.action === "reception" ? setTalk({ npc: "reception", node: "root" }) : onOpenSide("requests"))}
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
      {hud && hover && talk === null && <HoverCard hover={hover} context={context} />}
      {hud && node && talk && (
        <TalkView
          key={`${talk.npc}:${node.node}`}
          talk={node}
          inputOpen={messageOpen}
          nextLabel={t("talkNext")}
          creatorAwake={awake}
          onChoose={choose}
          onClose={close}
        />
      )}
      {hud && talk && messageOpen && <MessageCard locale={locale} name={name} onSent={messageSent} onCancel={messageCancel} />}
    </section>
  );
});
