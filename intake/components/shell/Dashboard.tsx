"use client";

import { crewSummary, feedItems, myRequests } from "@/lib/dashboard";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { fill } from "@/lib/office/bubbles";
import { cardsByStation, type ElfRole } from "@/lib/office/stations";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { STATUS_MESSAGES } from "@/lib/status";
import type { IntakeRequest } from "@/lib/types";
import { CREATOR_AWAKE_HOURS } from "@/lib/world/awake";
import { portraitUrl } from "@/lib/world/manifest";
import { cardLabel, textWithoutNotes } from "@/lib/requestProject";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { ProjectTag } from "../ProjectTag";
import { StatusBadge } from "../StatusBadge";
import { useCreatorAwake } from "../useCreatorAwake";


const ELF_NAMES: Record<ElfRole, MessageKey> = {
  triage: "elfTriageName",
  fixer: "elfFixerName",
  checker: "elfCheckerName",
  analyst: "elfAnalystName",
  reporter: "elfReporterName",
};

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

interface DashboardProps {
  requests: readonly IntakeRequest[];
  name: string | null;
  /** The signed-in account (its requests are "mine"), or null in name-only mode. */
  userId?: string | null;
  /** To the request desk. */
  onSend: () => void;
  onViewReceipt: (request: IntakeRequest) => void;
  /** Hides the panels: the world view. */
  onExpand: () => void;
}

/**
 * The dashboard view, after Merry Shipmas: the world stays full-bleed at the world view's zoom and the panels dock
 * over its edges. Left: the next step, the Product Creator and the morning report. Right: the night crew and the
 * visitor's own requests. Bottom: the workshop feed. "进入工坊" (or a click on the world) hides them.
 */
export function Dashboard({ requests, name, userId = null, onSend, onViewReceipt, onExpand }: Readonly<DashboardProps>) {
  const { t, locale } = useLanguage();
  const awake = useCreatorAwake();
  const waiting = cardsByStation(requests).creator;
  const mine = myRequests(requests, name, userId);
  const feed = feedItems(requests);
  const crew = crewSummary(requests);
  const hours = CREATOR_AWAKE_HOURS;
  const toDesk = (
    <button type="button" className="button button-small" onClick={onSend}>
      {t("mineGoDesk")}
    </button>
  );

  return (
    <div className="dash-overlay">
      <div className="dash-col dash-left">
        <section className="panel dash-hero" aria-labelledby="dash-hero-title">
          <p className="caps">{t("dashHeroLabel")}</p>
          <h2 id="dash-hero-title" className="dash-hero-title">
            {t("dashHeroTitle")}
          </h2>
          <p className="dash-hero-text">{t("dashHeroText")}</p>
          <button type="button" className="button button-cta button-wide" onClick={onSend}>
            {t("dashHeroCta")}
          </button>
        </section>
        <section className="panel dash-creator" aria-labelledby="dash-creator-title">
          <h2 id="dash-creator-title" className="caps">
            {t("creatorName")}
          </h2>
          <p className={`dash-creator-status${awake ? " is-awake" : ""}`}>
            {t(awake ? "creatorStatusAwake" : "creatorStatusAsleep")}
          </p>
          <p className="hint">
            {fill(t("dashCreatorHours"), { start: clock(hours.start), end: clock(hours.end), zone: hours.timeZone })}
          </p>
          {waiting.length === 0 ? (
            <EmptyState art="creator" line={t("dashCreatorNone")} compact />
          ) : (
            <p>
              {fill(t("dashCreatorWaiting"), {
                count: waiting.length,
                numbers: waiting.map((request) => formatRequestNumber(request.requestNumber)).join(", "),
              })}
            </p>
          )}
        </section>
        <section className="panel dash-report" aria-labelledby="dash-report-title">
          <h2 id="dash-report-title" className="caps">
            {t("dashReportTitle")}
          </h2>
          <EmptyState art="reporter" line={t("dashReportEmpty")} compact />
        </section>
      </div>

      <section className="panel dash-feed" aria-labelledby="dash-feed-title">
        <h2 id="dash-feed-title" className="caps">
          {t("dashFeedTitle")}
        </h2>
        {feed.length === 0 ? (
          <EmptyState art="fixer" line={t("dashFeedEmpty")} action={toDesk} compact />
        ) : (
          <ul className="feed">
            {feed.map((item) => {
              const number = formatRequestNumber(item.request.requestNumber);
              const text =
                item.kind === "sent"
                  ? fill(t("dashFeedSent"), { sender: item.request.sender, number })
                  : fill(t("dashFeedStatus"), { number, status: t(STATUS_MESSAGES[item.request.status]) });
              return (
                <li key={`${item.request.id}:${item.kind}`} className="feed-item">
                  <time dateTime={item.at}>{formatReceiptTime(item.at, locale)}</time>
                  <span className="feed-text">
                    <ProjectTag request={item.request} /> {text}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="dash-col dash-right">
        <section className="panel dash-crew" aria-labelledby="dash-crew-title">
          {/* eslint-disable-next-line @next/next/no-img-element -- painted header art, shown as is */}
          <img className="panel-art crew-art" src="/world/art-cast.png" alt="" />
          <h2 id="dash-crew-title" className="caps">
            {t("dashCrewTitle")}
          </h2>
          <ul className="crew-list">
            {crew.map((elf) => (
              <li key={elf.role} className="crew-item">
                {/* eslint-disable-next-line @next/next/no-img-element -- a cut-out portrait from the art manifest */}
                <img className="crew-portrait" src={portraitUrl(elf.role)} alt="" />
                <span className="crew-text">
                  <strong>{t(ELF_NAMES[elf.role])}</strong>
                  <span className="hint">
                    {elf.holding === null
                      ? t("dashCrewIdle")
                      : fill(t("dashCrewHolding"), { number: cardLabel(elf.holding, locale) })}
                  </span>
                </span>
                <span className={`count${elf.count > 0 ? " is-busy" : ""}`}>{elf.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel dash-mine" aria-labelledby="dash-mine-title">
          <h2 id="dash-mine-title" className="caps">
            {t("dashMineTitle")}
          </h2>
          {name === null && <EmptyState art="visitor_1" line={t("dashMineNoName")} action={toDesk} compact />}
          {name !== null && mine.length === 0 && (
            <EmptyState art="visitor_2" line={fill(t("dashMineEmpty"), { name })} action={toDesk} compact />
          )}
          {mine.length > 0 && (
            <ul className="mine-list">
              {mine.map((request) => (
                <li key={request.id} className="mine-item">
                  <span className="request-number">{formatRequestNumber(request.requestNumber)}</span>
                  <StatusBadge status={request.status} />
                  <span className="mine-text">
                    <ProjectTag request={request} /> {textWithoutNotes(request.text)}
                  </span>
                  <button type="button" className="button button-small" onClick={() => onViewReceipt(request)}>
                    {t("receiptView")}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {mine.length > 0 && (
            <a className="button button-small" href="/mine">
              {t("deskSeeMine")}
            </a>
          )}
        </section>
      </div>
      <div className="dash-expand">
        <button type="button" className="button button-cta" onClick={onExpand}>
          {t("worldEnter")}
        </button>
      </div>
    </div>
  );
}
