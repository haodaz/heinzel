"use client";

import { useEffect, useState } from "react";
import { releaseLinks, ticketStages, type CrewRelease, type CrewStepView } from "@/lib/progress";
import { formatRequestNumber } from "@/lib/receipt";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { REQUEST_STATUSES } from "@/lib/types";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { StageTimeline } from "./StageTimeline";

export const LIVE_POLL_MS = 10_000;

interface LiveState {
  running: boolean;
  steps: CrewStepView[];
  release: CrewRelease | null;
  status: RequestStatus;
}

/** The crew's live state for a request; null when it cannot be read. */
export async function loadLive(requestId: string): Promise<LiveState | null> {
  try {
    const response = await fetch(`/api/crew/live?request=${encodeURIComponent(requestId)}`, { cache: "no-store" });
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<LiveState> & { status?: unknown };
    const status = REQUEST_STATUSES.find((s) => s === body.status) ?? "new";
    return { running: body.running === true, steps: Array.isArray(body.steps) ? body.steps : [], release: body.release ?? null, status };
  } catch {
    return null;
  }
}

/** Whether the night crew is running right now. */
export async function crewRunning(): Promise<boolean> {
  try {
    const response = await fetch("/api/crew/live", { cache: "no-store" });
    return response.ok && ((await response.json()) as { running?: unknown }).running === true;
  } catch {
    return false;
  }
}

interface LiveProgressProps {
  request: IntakeRequest;
  onHide: () => void;
}

/**
 * Opens beside the chat while the night crew runs: the ticket's steps (triage → fixing → checking → released or
 * waiting for 好大壮) from crew_steps and the release decision, with preview and live links, every 10 seconds.
 */
export function LiveProgress({ request, onHide }: Readonly<LiveProgressProps>) {
  const { t } = useLanguage();
  const [live, setLive] = useState<LiveState>({ running: true, steps: [], release: null, status: request.status });

  useEffect(() => {
    let active = true;
    const poll = () =>
      void loadLive(request.id).then((next) => {
        if (active && next) setLive(next);
      });
    poll();
    const timer = window.setInterval(poll, LIVE_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [request.id]);

  const stages = ticketStages(live);
  const links = releaseLinks(live.release);
  return (
    <aside className="desk-live panel" aria-label={t("liveTitle")}>
      <div className="desk-live-head">
        <h3 className="caps">
          {t("liveTitle")} · {formatRequestNumber(request.requestNumber)}
        </h3>
        <button type="button" className="button button-small" onClick={onHide}>
          {t("liveHide")}
        </button>
      </div>
      <p className="hint">{t("liveRefreshing")}</p>
      <StageTimeline stages={stages} />
      {live.steps.length === 0 && <EmptyState art="triage" line={t("liveWaiting")} compact />}
      {links.length > 0 && (
        <ul className="live-links">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} target="_blank" rel="noreferrer">
                {t(link.label)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
