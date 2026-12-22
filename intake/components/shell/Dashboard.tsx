"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { crewSummary, feedItems, myRequests } from "@/lib/dashboard";
import { projectSummaries } from "@/lib/projectPages";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { fill } from "@/lib/office/bubbles";
import { cardsByStation, type ElfRole } from "@/lib/office/stations";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { STATUS_MESSAGES } from "@/lib/status";
import type { IntakeRequest } from "@/lib/types";
import { statusTone } from "@/lib/ui/statusTone";
import { CREATOR_AWAKE_HOURS } from "@/lib/world/awake";
import { boardColumns } from "@/lib/world/board";
import { creatorPortraitUrl, portraitUrl } from "@/lib/world/manifest";
import { cardLabel, textWithoutNotes } from "@/lib/requestProject";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { useReports } from "../pages/ReportsView";
import { ProjectTag } from "../ProjectTag";
import { CtaButton, Panel, SceneCard, SceneStrip, StatusDot } from "../ui/kit";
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

/** The board preview: a count per column, the newest cards, and the way to the full board page. */
function BoardPreview({ requests }: Readonly<{ requests: readonly IntakeRequest[] }>) {
  const { t, locale } = useLanguage();
  const columns = boardColumns(requests, null).filter(({ column }) => column.id !== "messages");
  const newest = [...requests].sort((a, b) => b.requestNumber - a.requestNumber).slice(0, 3);
  return (
    <Panel icon="board" title={t("dashBoardTitle")} collapsible actions={<a href="/board">{t("boardOpen")} ›</a>}>
      <ul className="board-preview-counts">
        {columns.map(({ column, cards }) => (
          <li key={column.id} className={cards.length > 0 ? "is-busy" : undefined}>
            <strong>{cards.length}</strong>
            <span>{column.label[locale]}</span>
          </li>
        ))}
      </ul>
      {newest.length > 0 && (
        <ul className="mp-list">
          {newest.map((request) => (
            <li key={request.id}>
              <a className="mp-card board-preview-card" href={`/board?card=${formatRequestNumber(request.requestNumber)}`}>
                <span className="mp-chip mp-chip-gold">{formatRequestNumber(request.requestNumber)}</span>
                <span className="mp-card-title">{textWithoutNotes(request.text).split("\n")[0]}</span>
                <StatusDot tone={statusTone(request.status)} label={t(STATUS_MESSAGES[request.status])} />
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="board-preview-actions">
        <CtaButton href="/board" small wide>
          {t("boardOpen")}
        </CtaButton>
      </div>
    </Panel>
  );
}

/** The compact projects panel: each product's tag, name and open count, each row to its project page. */
function ProjectsPanel({ requests }: Readonly<{ requests: readonly IntakeRequest[] }>) {
  const { t, locale } = useLanguage();
  return (
    <Panel icon="globe" title={t("dashProjectsTitle")} collapsible className="dash-projects" actions={<Link href="/projects">{t("projectAll")} ›</Link>}>
      <ul className="mp-list">
        {projectSummaries(requests).map(({ project, counts }) => (
          <li key={project.id}>
            <a className="mp-card board-preview-card dash-project-row" href={`/projects/${project.id}`}>
              <span className="project-tag" style={{ "--tag": project.color } as CSSProperties}>
                {project.short[locale]}
              </span>
              <span className="mp-card-title">{project.name[locale]}</span>
              <span
                className={`count${counts.open > 0 ? " is-busy" : ""}`}
                title={t("projectCountOpen")}
                aria-label={`${t("projectCountOpen")}: ${counts.open}`}
              >
                {counts.open}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/**
 * The dashboard view, after Merry Shipmas: the world stays full-bleed and framed panels dock over its edges. Left: the
 * hero with the big orange button, 好大壮 (her asleep / working portrait), the morning report, scene cards to the
 * full pages (项目 first) and the compact projects panel, which fills the rest of the column. Bottom: the workshop feed. Right: the board preview, the night crew and the visitor's own requests.
 * "展开工坊 / Expand the workshop" (one floating orange button at the bottom centre; or a click on the world) hides them.
 */
export function Dashboard({ requests, name, userId = null, onSend, onViewReceipt, onExpand }: Readonly<DashboardProps>) {
  const { t, locale } = useLanguage();
  const awake = useCreatorAwake();
  const reports = useReports();
  const latest = reports?.[0] ?? null;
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
        <section className="mp-panel dash-hero" aria-labelledby="dash-hero-title">
          <SceneStrip scene="workshop" className="dash-hero-strip">
            <p className="caps">{t("dashHeroLabel")}</p>
            <h2 id="dash-hero-title" className="dash-hero-title">
              {t("dashHeroTitle")}
            </h2>
            <p className="dash-hero-text">{t("dashHeroText")}</p>
            <CtaButton wide onClick={onSend}>
              {t("dashHeroCta")}
            </CtaButton>
          </SceneStrip>
        </section>
        <Panel icon="star" title={t("creatorName")} collapsible className="dash-creator">
          <div className="dash-creator-row">
            {/* eslint-disable-next-line @next/next/no-img-element -- her asleep / working portrait */}
            <img className="dash-creator-portrait" src={creatorPortraitUrl(awake)} alt="" />
            <div>
              <StatusDot tone={awake ? "done" : "info"} label={t(awake ? "dashCreatorAwake" : "dashCreatorAsleep")} />
              <p className="hint">{fill(t("dashCreatorHours"), { start: clock(hours.start), end: clock(hours.end), zone: hours.timeZone })}</p>
              {waiting.length > 0 && (
                <p>
                  {fill(t("dashCreatorWaiting"), {
                    count: waiting.length,
                    numbers: waiting.map((request) => formatRequestNumber(request.requestNumber)).join(", "),
                  })}
                </p>
              )}
            </div>
          </div>
          {waiting.length === 0 && <p className="hint">{t("dashCreatorNone")}</p>}
        </Panel>
        <Panel icon="quill" title={t("dashReportTitle")} collapsible actions={<a href="/reports">{t("dashAllReports")} ›</a>}>
          {latest ? (
            <a className="mp-card board-preview-card" href={`/reports?run=${encodeURIComponent(latest.runId)}`}>
              <span className="mp-chip">{latest.night}</span>
              <span className="mp-card-title">{latest.headline?.[locale] ?? fill(t("reportCountLine"), { count: latest.details.length })}</span>
              <StatusDot tone="done" label={fill(t("reportDoneCount"), { count: latest.summary.done })} />
            </a>
          ) : (
            <EmptyState art="reporter" line={t("dashReportEmpty")} compact />
          )}
        </Panel>
        <div className="mp-scene-grid dash-scenes">
          <SceneCard scene="moon" icon="globe" label={t("pageProjects")} href="/projects" className="dash-scene-projects" />
          <SceneCard scene="board" icon="board" label={t("pageBoard")} href="/board" />
          <SceneCard scene="dragon" icon="chart" label={t("pageInsights")} href="/insights" />
          <SceneCard scene="report" icon="quill" label={t("pageReports")} href="/reports" />
          <SceneCard scene="inspection" icon="magnifier" label={t("pageChecks")} href="/checks" />
        </div>
        <ProjectsPanel requests={requests} />
      </div>

      <Panel icon="sparkle" title={t("dashFeedTitle")} lights className="dash-feed">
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
      </Panel>

      <div className="dash-col dash-right">
        <BoardPreview requests={requests} />
        <Panel icon="person" title={t("dashCrewTitle")} collapsible className="dash-crew">
          {/* eslint-disable-next-line @next/next/no-img-element -- painted header art, shown as is */}
          <img className="panel-art crew-art" src="/world/art-cast.png" alt="" />
          <ul className="crew-list">
            {crew.map((elf) => (
              <li key={elf.role} className="crew-item">
                {/* eslint-disable-next-line @next/next/no-img-element -- a cut-out portrait from the art manifest */}
                <img className="crew-portrait" src={portraitUrl(elf.role)} alt="" />
                <span className="crew-text">
                  <strong>{t(ELF_NAMES[elf.role])}</strong>
                  <span className="hint">
                    {elf.holding === null ? t("dashCrewIdle") : fill(t("dashCrewHolding"), { number: cardLabel(elf.holding, locale) })}
                  </span>
                </span>
                <span className={`count${elf.count > 0 ? " is-busy" : ""}`}>{elf.count}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel icon="scroll" title={t("dashMineTitle")} collapsible className="dash-mine">
          {name === null && <EmptyState art="visitor_1" line={t("dashMineNoName")} action={toDesk} compact />}
          {name !== null && mine.length === 0 && <EmptyState art="visitor_2" line={fill(t("dashMineEmpty"), { name })} action={toDesk} compact />}
          {mine.length > 0 && (
            <ul className="mp-list">
              {mine.slice(0, 5).map((request) => (
                <li key={request.id} className="mp-card dash-mine-card">
                  <span className="mp-chip mp-chip-gold">{formatRequestNumber(request.requestNumber)}</span>
                  <span className="mp-card-title">
                    <ProjectTag request={request} /> {textWithoutNotes(request.text)}
                  </span>
                  <StatusDot tone={statusTone(request.status)} label={t(STATUS_MESSAGES[request.status])} />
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
        </Panel>
      </div>
      <div className="dash-expand">
        <CtaButton onClick={onExpand}>{t("worldExpand")}</CtaButton>
      </div>
    </div>
  );
}
