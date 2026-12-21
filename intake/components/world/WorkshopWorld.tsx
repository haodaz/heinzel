"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { myRequests, type BannerLine, type SideTab } from "@/lib/dashboard";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest } from "@/lib/types";
import { targetKey, type TalkTarget } from "@/lib/world/dialogue";
import type { VisitorLook } from "@/lib/world/manifest";
import { buildTalk, talkFor, targetFor, type NpcId, type TalkChoice, type TalkContext } from "@/lib/world/talk";
import type { TalkState } from "@/lib/world/talk";
import { classifyRequest, type RequestKind } from "@/lib/world/triage";
import { isTouchDevice, prefersReducedMotion } from "@/lib/world3d/support";
import type { Workshop } from "@/lib/world3d/engine";
import { useLanguage } from "../LanguageProvider";
import { RequestForm } from "../RequestForm";
import { useCreatorAwake } from "../useCreatorAwake";
import { Joystick } from "./Joystick";
import { PlacePanel } from "./PlacePanel";
import { AnswerCard, CheckInCard } from "./SystemCards";
import { TalkView } from "./TalkView";

type Card = { kind: "send" } | { kind: "register" } | { kind: "answer"; requestId: string; question: string };

interface WorkshopWorldProps {
  requests: readonly IntakeRequest[];
  look: VisitorLook;
  /** The visitor's name, or null before they checked in at reception. */
  name: string | null;
  /** The signed-in account, whose requests are "mine" (null: name-only mode). */
  userId?: string | null;
  /** Accounts are on (migration 0003): check-in registers a name + password. */
  accounts?: boolean;
  /** A dialog is open over the page (receipt, name): the visitor stands still. */
  paused: boolean;
  /** The small live preview on the dashboard: no controls, no walking. */
  preview?: boolean;
  /** The live line for the banner over the world. */
  banner: BannerLine;
  /** The demo page the request is about, for the request form. */
  source?: string | null;
  /** Bumped by the page (the dashboard's call to action): walk to reception. */
  receptionCall?: number;
  /** Opens the docked panel on a tab: every request, or the form. */
  onOpenSide: (tab: SideTab) => void;
  onDashboard: () => void;
  /** From the dashboard preview: go into the workshop. */
  onEnter: () => void;
  onChangeLook: () => void;
  /** Check-in at reception: save the name and the look. */
  onCheckIn: (name: string, look: VisitorLook) => void;
  /** A request was sent from the conversation (the list reloads). */
  onSubmitted: (request: IntakeRequest | null) => void;
  onViewReceipt: (request: IntakeRequest) => void;
  /** The engine could not start or WebGL stopped: the page falls back to the flat scene. */
  onFailure: () => void;
  /** The owner's place mode for furniture (?edit=1). */
  editMode?: boolean;
}

/**
 * The walkable 3D workshop, filling the space it is given. three.js and the engine are downloaded only when this
 * mounts. The HUD floats over the canvas: the way back to the dashboard, the live banner, camera controls and
 * tool chips. Talking to someone opens a drago-style conversation (TalkView); typed input opens in a system card
 * above it. The request list and form also live in the docked panel beside the world, reachable without walking.
 */
export function WorkshopWorld({
  requests,
  look,
  name,
  userId = null,
  accounts = false,
  paused,
  preview = false,
  banner,
  source = null,
  receptionCall = 0,
  onOpenSide,
  onDashboard,
  onEnter,
  onChangeLook,
  onCheckIn,
  onSubmitted,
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
  const [card, setCard] = useState<Card | null>(null);
  const [last, setLast] = useState<{ request: IntakeRequest; kind: RequestKind } | null>(null);
  /** Where the receptionist is walking the visitor, and the topic that opens on arrival. */
  const guide = useRef<{ target: TalkTarget; talk: TalkState } | null>(null);
  const latest = useRef({ requests, awake, onFailure, preview, look, name });
  useEffect(() => {
    latest.current = { requests, awake, onFailure, preview, look, name };
  }, [requests, awake, onFailure, preview, look, name]);

  const arrive = useCallback((target: TalkTarget) => {
    const waiting = guide.current;
    guide.current = null;
    setCard(null);
    setTalk(waiting && targetKey(waiting.target) === targetKey(target) ? waiting.talk : talkFor(target));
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
          },
          { mobile: isTouchDevice(), reducedMotion: prefersReducedMotion(), look: latest.current.look },
        );
        engine.current = created;
        created.setCreatorAwake(latest.current.awake);
        created.setPreview(latest.current.preview);
        await created.start();
        created.setRequests(latest.current.requests);
        if (active) {
          setReady(true);
          // a first-time visitor is greeted at the door by the receptionist
          if (latest.current.name === null && !latest.current.preview) setTalk({ npc: "reception", node: "root" });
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
      setTalk(null);
    };
  }, [arrive]);

  useEffect(() => {
    if (ready) engine.current?.setRequests(requests);
  }, [requests, ready]);

  useEffect(() => {
    engine.current?.setLook(look);
  }, [look, ready]);

  useEffect(() => {
    engine.current?.setCreatorAwake(awake);
  }, [awake, ready]);

  useEffect(() => {
    // the conversation is hidden in the preview (no HUD) and comes back on entering the workshop
    engine.current?.setPreview(preview);
  }, [preview, ready]);

  useEffect(() => {
    engine.current?.setPaused(paused || preview || talk !== null);
  }, [paused, preview, talk, ready]);

  /** Walks the visitor to an NPC; the given topic opens on arrival. */
  const walkTo = useCallback((npc: NpcId, node: string) => {
    const target = targetFor(npc);
    guide.current = { target, talk: { npc, node } };
    setTalk(null);
    setCard(null);
    engine.current?.guideTo(target);
  }, []);

  // the dashboard's call to action leads to reception
  const answeredCall = useRef(receptionCall);
  useEffect(() => {
    if (!ready || receptionCall === answeredCall.current) return;
    answeredCall.current = receptionCall;
    const target = targetFor("reception");
    guide.current = { target, talk: { npc: "reception", node: "root" } };
    engine.current?.guideTo(target);
  }, [receptionCall, ready]);

  const stacks = useMemo(() => cardsByStation(requests), [requests]);
  const context: TalkContext = useMemo(
    () => ({ locale, t, stacks, all: requests, mine: myRequests(requests, name, userId), name, creatorAwake: awake, last }),
    [locale, t, stacks, requests, name, userId, awake, last],
  );
  const node = talk === null ? null : buildTalk(talk, context);

  const close = useCallback(() => {
    setCard(null);
    setTalk(null);
    stage.current?.focus({ preventScroll: true });
  }, []);

  function choose(choice: TalkChoice) {
    const action = choice.action;
    switch (action.kind) {
      case "node":
        setTalk((current) => (current ? { ...current, node: action.node } : current));
        break;
      case "send":
        setCard(name === null ? { kind: "register" } : { kind: "send" });
        break;
      case "register":
        setCard({ kind: "register" });
        break;
      case "answer":
        setCard({ kind: "answer", requestId: action.requestId, question: action.question });
        break;
      case "receipt": {
        const found = requests.find((request) => request.id === action.requestId) ?? last?.request;
        if (found) onViewReceipt(found);
        break;
      }
      case "list":
        close();
        onOpenSide("requests");
        break;
      case "guide":
        walkTo(action.to, action.node);
        break;
      default:
        close();
    }
  }

  let cardView: ReactNode = null;
  if (card?.kind === "send") {
    cardView = (
      <div className="system-card system-form">
        <RequestForm
          source={source}
          onSubmitted={(created) => {
            onSubmitted(created);
            setCard(null);
            if (created) {
              setLast({ request: created, kind: classifyRequest(created.text) });
              setTalk({ npc: "reception", node: "received" });
            }
          }}
        />
        <button type="button" className="button button-small" onClick={() => setCard(null)}>
          {t("nameCancel")}
        </button>
      </div>
    );
  } else if (card?.kind === "register") {
    cardView = (
      <CheckInCard
        initialName={name}
        initialLook={look}
        accounts={accounts}
        onCancel={() => setCard(null)}
        onSave={(savedName, savedLook) => {
          onCheckIn(savedName, savedLook);
          setCard(null);
          setTalk({ npc: "reception", node: "registered" });
        }}
      />
    );
  } else if (card?.kind === "answer" && talk) {
    cardView = (
      <AnswerCard
        requestId={card.requestId}
        question={card.question}
        author={name ?? t("visitorFallbackName")}
        askedBy={talk.npc}
        onCancel={() => setCard(null)}
        onSent={() => {
          setCard(null);
          onSubmitted(null);
          setTalk({ ...talk, node: "thanks" });
        }}
      />
    );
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
        {t("talkPrompt")}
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
              onClick={() => (banner.action === "send" ? walkTo("reception", "root") : onOpenSide(banner.action))}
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
          {ready && <Joystick onMove={move} />}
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
      {hud && node && talk && (
        <TalkView
          key={`${talk.npc}:${node.node}`}
          talk={node}
          card={cardView}
          nextLabel={t("talkNext")}
          onChoose={choose}
          onClose={card ? () => setCard(null) : close}
        />
      )}
    </section>
  );
}
