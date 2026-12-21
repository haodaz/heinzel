"use client";

import { useEffect, useMemo, useState, type CSSProperties, type SyntheticEvent } from "react";
import { elfBubble, elfName, fill } from "@/lib/office/bubbles";
import {
  BACKGROUND_URL,
  CARD_URL,
  bubbleAlign,
  cardAnchor,
  SCENE,
  elfSpriteUrl,
  pixelScale,
  type SceneConfig,
  type ScenePoint,
} from "@/lib/office/scene";
import {
  ELF_ROLES,
  STATION_IDS,
  cardsByStation,
  stackPlacement,
  stationForStatus,
  type ElfRole,
} from "@/lib/office/stations";
import { formatRequestNumber } from "@/lib/receipt";
import { STATUS_MESSAGES } from "@/lib/status";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";

/** Sprite sizes assumed until the real files have loaded (they are measured, never trusted). */
const FALLBACK_ELF_HEIGHT = 32;
const FALLBACK_CARD = { width: 16, height: 12 };
const BUBBLE_MS = 6000;

interface OfficeSceneProps {
  /** The requests to show; an empty list while loading or after an error. */
  requests: readonly IntakeRequest[];
  onOpenCard: (request: IntakeRequest) => void;
  /** The layout; public/office/scene.json unless a test passes its own. */
  scene?: SceneConfig;
}

/** The rendered height of an element, followed with ResizeObserver where the browser has it. */
function useHeight(element: HTMLElement | null): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (element === null || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver((entries) => setHeight(entries[0]?.contentRect.height ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return height;
}

function at(point: ScenePoint): CSSProperties {
  return { left: `${point.x}%`, top: `${point.y}%` };
}

/**
 * The night workshop: a lamp-lit scene where every request is a card at the station for its status,
 * and the five elves look busy exactly when their station has work. All positions come from scene.json.
 */
export function OfficeScene({ requests, onOpenCard, scene = SCENE }: Readonly<OfficeSceneProps>) {
  const { t } = useLanguage();
  const [sceneElement, setSceneElement] = useState<HTMLDivElement | null>(null);
  const sceneHeight = useHeight(sceneElement);
  const [elfHeight, setElfHeight] = useState(0);
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 });
  const [speaker, setSpeaker] = useState<ElfRole | null>(null);

  const stacks = useMemo(() => cardsByStation(requests), [requests]);
  // Cards keep one DOM order (by request number) so a status change slides the same element across.
  const ordered = useMemo(() => [...requests].sort((a, b) => a.requestNumber - b.requestNumber), [requests]);

  useEffect(() => {
    if (speaker === null) {
      return;
    }
    const timer = window.setTimeout(() => setSpeaker(null), BUBBLE_MS);
    return () => window.clearTimeout(timer);
  }, [speaker]);

  const scale = pixelScale(sceneHeight, scene.elfHeightPct, elfHeight || FALLBACK_ELF_HEIGHT);
  const elfPx = (elfHeight || FALLBACK_ELF_HEIGHT) * scale;
  const cardWidth = (cardSize.width || FALLBACK_CARD.width) * scale;
  const cardHeight = (cardSize.height || FALLBACK_CARD.height) * scale;

  const measureElf = (event: SyntheticEvent<HTMLImageElement>) => setElfHeight(event.currentTarget.naturalHeight);
  const measureCard = (event: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    setCardSize({ width: naturalWidth, height: naturalHeight });
  };

  const bubbleText = speaker === null ? "" : elfBubble(speaker, stacks[speaker], t);
  const statusLabel = (status: string) => {
    const key = STATUS_MESSAGES[status as IntakeRequest["status"]];
    return key ? t(key) : status;
  };

  return (
    <section className="office" aria-labelledby="office-title">
      <h2 id="office-title" className="visually-hidden">
        {t("officeTitle")}
      </h2>
      <div
        ref={setSceneElement}
        className="office-scene"
        style={{ backgroundImage: `url(${BACKGROUND_URL})`, "--elf-px": `${elfPx}px` } as CSSProperties}
      >
        <span className="office-sign" style={at(scene.stations.inbox)}>
          {t("officeInbox")}
        </span>
        <span
          className="office-sign office-sign-chair"
          style={at(scene.stations.creator)}
          title={t("officeChairLabel")}
        >
          {t("officeChair")}
        </span>

        {ELF_ROLES.map((role) => {
          const working = stacks[role].length > 0;
          const point = scene.stations[role];
          return (
            <button
              key={role}
              type="button"
              className={`office-elf${working ? " is-working" : ""}`}
              style={{ ...at(point), zIndex: Math.round(point.y) }}
              aria-label={elfName(role, t)}
              aria-pressed={speaker === role}
              data-role={role}
              onClick={() => setSpeaker((current) => (current === role ? null : role))}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 1x pixel art scaled by a whole number; next/image would resample it */}
              <img src={elfSpriteUrl(role, working)} alt="" height={elfPx} onLoad={measureElf} draggable={false} />
            </button>
          );
        })}

        {ordered.map((request) => {
          const station = stationForStatus(request.status);
          const stack = stacks[station];
          const index = stack.indexOf(request);
          const { dx, dy, z } = stackPlacement(index, stack.length);
          const anchor = cardAnchor(scene, station);
          const number = formatRequestNumber(request.requestNumber);
          return (
            <div
              key={request.id}
              className="office-card-track"
              data-station={station}
              style={{ transform: `translate(${anchor.x}%, ${anchor.y}%)`, zIndex: 200 + z }}
            >
              <button
                type="button"
                className="office-card"
                style={{ transform: `translate(calc(-50% + ${dx}px), calc(-100% + ${dy}px))` }}
                aria-label={fill(t("officeCard"), { number, status: statusLabel(request.status) })}
                title={number}
                onClick={() => onOpenCard(request)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- 1x pixel art scaled by a whole number */}
                <img
                  src={CARD_URL}
                  alt=""
                  width={cardWidth}
                  height={cardHeight}
                  onLoad={measureCard}
                  draggable={false}
                />
              </button>
            </div>
          );
        })}

        {STATION_IDS.filter((station) => stacks[station].length > 1).map((station) => (
          <span
            key={station}
            className="office-badge"
            data-station={station}
            aria-hidden="true"
            style={{
              ...at(cardAnchor(scene, station)),
              transform: `translate(${cardWidth / 2 - 6}px, ${-cardHeight - 10}px)`,
            }}
          >
            {stacks[station].length}
          </span>
        ))}

        {speaker !== null && (
          <p
            className={`office-bubble office-bubble-${bubbleAlign(scene.stations[speaker].x)}`}
            style={at(scene.stations[speaker])}
            aria-hidden="true"
          >
            {bubbleText}
          </p>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {bubbleText}
      </p>
      <p className="office-hint">{t("officeHint")}</p>
    </section>
  );
}
