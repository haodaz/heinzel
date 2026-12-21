"use client";

import { useEffect, useState } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { fill } from "@/lib/office/bubbles";
import { isProjectId, projectById } from "@/lib/projects";
import { formatReceiptTime } from "@/lib/receipt";
import { loadReports, type MorningReport } from "@/lib/reports";
import type { StatusTone } from "@/lib/ui/statusTone";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { Chip, CtaButton, Panel, PixelIcon, StatusDot } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useSelection } from "./useSelection";

/** The dot and word for each outcome in a report. */
export const OUTCOMES: Record<string, { tone: StatusTone; label: MessageKey }> = {
  released: { tone: "done", label: "outcomeReleased" },
  awaiting_approval: { tone: "waiting", label: "outcomeAwaiting" },
  reverted: { tone: "failed", label: "outcomeReverted" },
  needs_you: { tone: "waiting", label: "outcomeNeedsYou" },
  failed: { tone: "failed", label: "outcomeFailed" },
  waiting: { tone: "info", label: "outcomeWaiting" },
  in_progress: { tone: "progress", label: "outcomeInProgress" },
  untouched: { tone: "info", label: "outcomeUntouched" },
};

export function outcomeOf(outcome: string) {
  return OUTCOMES[outcome] ?? OUTCOMES.untouched;
}

/** Loads the reports once: undefined while loading. */
export function useReports(): MorningReport[] | undefined {
  const [reports, setReports] = useState<MorningReport[] | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void loadReports().then((list) => {
      if (active) setReports(list);
    });
    return () => {
      active = false;
    };
  }, []);
  return reports;
}

function ReportDetail({ report }: Readonly<{ report: MorningReport }>) {
  const { t, locale } = useLanguage();
  const s = report.summary;
  const stats: [number, MessageKey][] = [
    [s.done, "outcomeReleased"],
    [s.awaitingApproval, "outcomeAwaiting"],
    [s.needsYou, "outcomeNeedsYou"],
    [s.failed, "outcomeFailed"],
    [s.reverted, "outcomeReverted"],
    [s.waiting, "outcomeWaiting"],
  ];
  return (
    <div className="report-detail">
      {report.headline && <p className="report-headline">{report.headline[locale]}</p>}
      <div className="mp-stat-row">
        {stats.map(([count, label]) => (
          <div key={label} className="mp-stat">
            <strong>{count}</strong>
            <span>{t(label)}</span>
          </div>
        ))}
      </div>
      {s.forYou.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("reportForYou")}</h3>
          <ul className="report-foryou">
            {s.forYou.map((item) => (
              <li key={`${item.hz}:${item.text.en}`}>
                {item.hz && <Chip tone="gold">{item.hz}</Chip>} {item.text[locale]}
              </li>
            ))}
          </ul>
        </>
      )}
      {report.brief && report.brief.insights.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("themesInsights")}</h3>
          <ul>
            {report.brief.insights.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <a href={`/insights?item=${encodeURIComponent(`brief:${report.runId}`)}`}>{t("reportOpenBrief")} ›</a>
        </>
      )}
      <h3 className="mp-section-title">{t("reportRequests")}</h3>
      {report.details.length === 0 ? (
        <p className="hint">{t("reportNoRequests")}</p>
      ) : (
        <ul className="mp-list">
          {report.details.map((d) => {
            const outcome = outcomeOf(d.outcome);
            return (
              <li key={d.hz} className="mp-card report-item">
                <div className="mp-card-head is-static">
                  <span className="mp-card-main">
                    <span className="mp-card-top">
                      <Chip tone="gold">{d.hz}</Chip>
                      {d.sender && <span className="mp-card-name">@{d.sender}</span>}
                      {isProjectId(d.projectId) && d.projectId !== "other" && <Chip>{projectById(d.projectId).short[locale]}</Chip>}
                      {d.tries > 0 && <Chip>{fill(t("reportTries"), { n: d.tries })}</Chip>}
                    </span>
                    <span className="mp-card-title is-wrapping">{d.reason || "—"}</span>
                    {d.question && <span className="hint">{fill(t("reportAsked"), { question: d.question })}</span>}
                    {(d.previewUrl || d.compareUrl) && (
                      <span className="report-links">
                        {d.previewUrl && (
                          <a href={d.previewUrl} target="_blank" rel="noreferrer">
                            {t("livePreview")}
                          </a>
                        )}
                        {d.compareUrl && (
                          <a href={d.compareUrl} target="_blank" rel="noreferrer">
                            {t("liveCompare")}
                          </a>
                        )}
                      </span>
                    )}
                  </span>
                  <StatusDot tone={outcome.tone} label={t(outcome.label)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint">{fill(t("reportCost"), { cost: s.costUsd.toFixed(2), budget: s.budgetUsd.toFixed(2) })}</p>
      {report.markdown && (
        <details className="report-markdown">
          <summary>{t("reportFullText")}</summary>
          <pre>{report.markdown}</pre>
        </details>
      )}
    </div>
  );
}

/** 晨报 as a full page: the reports by night on the left, the chosen night's full report on the right. */
export function ReportsView({ initialRun = null }: Readonly<{ initialRun?: string | null }>) {
  const { t, locale } = useLanguage();
  const reports = useReports();
  const [selected, select] = useSelection("run", initialRun);
  const list = reports ?? [];
  // the printing press asks for the latest issue
  const open = (selected === "latest" ? list[0] : list.find((r) => r.runId === selected)) ?? null;

  return (
    <PageFrame scene="report" icon="quill" title={t("pageReports")} subtitle={t("reportSubtitle")}>
      <div className="mp-split">
        <Panel icon="quill" title={t("reportNights")} lights>
          {reports === undefined && <p className="hint">{t("listLoading")}</p>}
          {reports?.length === 0 && <EmptyState art="reporter" line={t("emptyReport")} action={<CtaButton href="/desk" small>{t("mineGoDesk")}</CtaButton>} />}
          <ul className="mp-list">
            {list.map((report) => (
              <li key={report.runId}>
                <article className={`mp-card${report.runId === open?.runId ? " is-selected" : ""}`}>
                  <button type="button" className="mp-card-head" aria-pressed={report.runId === open?.runId} onClick={() => select(report.runId)}>
                    <span className="mp-initials report-icon" aria-hidden="true">
                      <PixelIcon name="quill" size={20} />
                    </span>
                    <span className="mp-card-main">
                      <span className="mp-card-top">
                        <span className="mp-card-name">{report.night}</span>
                        <Chip>{formatReceiptTime(report.createdAt, locale)}</Chip>
                      </span>
                      <span className="mp-card-title">{report.headline?.[locale] ?? fill(t("reportCountLine"), { count: report.details.length })}</span>
                    </span>
                    <StatusDot tone={report.summary.needsYou > 0 ? "waiting" : "done"} label={fill(t("reportDoneCount"), { count: report.summary.done })} />
                  </button>
                </article>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel icon="scroll" title={open ? fill(t("reportOf"), { night: open.night }) : t("reportPick")}>
          {open ? <ReportDetail report={open} /> : <EmptyState art="reporter" line={t(list.length === 0 ? "emptyReport" : "reportPickLine")} compact />}
        </Panel>
      </div>
    </PageFrame>
  );
}
