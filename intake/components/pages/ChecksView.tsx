"use client";

import { useEffect, useState } from "react";
import { fill } from "@/lib/office/bubbles";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { loadChecks, type CheckRun } from "@/lib/reports";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { Chip, FilterChips, Panel, PixelIcon, StatusDot } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useSelection } from "./useSelection";

type CheckFilter = "all" | "pass" | "fail";

function verdict(check: CheckRun): { tone: "done" | "failed" | "progress"; key: "checkPassed" | "checkFailed" | "checkRunning" } {
  if (check.status === "started" || check.pass === null) return { tone: "progress", key: "checkRunning" };
  return check.pass ? { tone: "done", key: "checkPassed" } : { tone: "failed", key: "checkFailed" };
}

function CheckDetail({ check }: Readonly<{ check: CheckRun }>) {
  const { t, locale } = useLanguage();
  const result = verdict(check);
  return (
    <div className="check-detail">
      <p className="mp-detail-meta">
        <StatusDot tone={result.tone} label={t(result.key)} />
        <Chip>{fill(t("checkAttempt"), { n: check.attempt })}</Chip>
        <Chip>{formatReceiptTime(check.startedAt, locale)}</Chip>
        {check.requestNumber !== null && (
          <a className="mp-chip mp-chip-gold" href={`/board?card=${formatRequestNumber(check.requestNumber)}`}>
            {formatRequestNumber(check.requestNumber)}
          </a>
        )}
      </p>
      {check.reasons.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("checkReasons")}</h3>
          <ul>
            {check.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </>
      )}
      <h3 className="mp-section-title">{t("checkCommands")}</h3>
      {check.commands.length === 0 ? (
        <p className="hint">{t("checkNoCommands")}</p>
      ) : (
        <ul className="mp-list">
          {check.commands.map((command) => (
            <li key={command.name} className="mp-card check-command">
              <details>
                <summary className="mp-card-head is-static">
                  <span className="mp-card-title">{command.name}</span>
                  <StatusDot tone={command.ok ? "done" : "failed"} label={t(command.ok ? "checkPassed" : "checkFailed")} />
                </summary>
                {command.tail && <pre className="check-tail">{command.tail}</pre>}
              </details>
            </li>
          ))}
        </ul>
      )}
      {check.review && (
        <>
          <h3 className="mp-section-title">{t("checkReview")}</h3>
          <p>
            <StatusDot tone={check.review.verdict === "pass" ? "done" : check.review.verdict === "fail" ? "failed" : "info"} label={check.review.verdict} />
          </p>
          {check.review.reasons.length > 0 && (
            <ul>
              {check.review.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {check.sonar && (
        <>
          <h3 className="mp-section-title">SonarQube</h3>
          <p className="mp-card-text">{check.sonar}</p>
        </>
      )}
      {check.summary && (
        <details className="report-markdown">
          <summary>{t("checkSummary")}</summary>
          <pre>{check.summary}</pre>
        </details>
      )}
    </div>
  );
}

/** 检查记录 as a full page: every check run as a card (pass / fail, request, try), and the chosen run's details. */
export function ChecksView({ initialCheck = null }: Readonly<{ initialCheck?: string | null }>) {
  const { t, locale } = useLanguage();
  const [checks, setChecks] = useState<CheckRun[] | undefined>(undefined);
  const [filter, setFilter] = useState<CheckFilter>("all");
  const [selected, select] = useSelection("check", initialCheck);

  useEffect(() => {
    let active = true;
    void loadChecks().then((list) => {
      if (active) setChecks(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const list = (checks ?? []).filter((check) => filter === "all" || (filter === "pass" ? check.pass === true : check.pass === false));
  const open = (checks ?? []).find((check) => check.id === selected) ?? null;

  return (
    <PageFrame scene="inspection" icon="magnifier" title={t("pageChecks")} subtitle={t("checksSubtitle")}>
      <div className="mp-split">
        <Panel icon="magnifier" title={t("checksList")} lights>
          <FilterChips<CheckFilter>
            label={t("mineFilterLabel")}
            value={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: t("mineFilterAll") },
              { id: "pass", label: t("checkPassed") },
              { id: "fail", label: t("checkFailed") },
            ]}
          />
          {checks === undefined && <p className="hint">{t("listLoading")}</p>}
          {checks?.length === 0 && <EmptyState art="checker" line={t("emptyChecks")} />}
          <ul className="mp-list">
            {list.map((check) => {
              const result = verdict(check);
              return (
                <li key={check.id}>
                  <article className={`mp-card${check.id === selected ? " is-selected" : ""}`}>
                    <button type="button" className="mp-card-head" aria-pressed={check.id === selected} onClick={() => select(check.id)}>
                      <span className="mp-initials report-icon" aria-hidden="true">
                        <PixelIcon name="magnifier" size={20} />
                      </span>
                      <span className="mp-card-main">
                        <span className="mp-card-top">
                          {check.requestNumber !== null && <Chip tone="gold">{formatRequestNumber(check.requestNumber)}</Chip>}
                          <Chip>{fill(t("checkAttempt"), { n: check.attempt })}</Chip>
                          <Chip>{formatReceiptTime(check.startedAt, locale)}</Chip>
                        </span>
                        <span className="mp-card-title">{check.commands.map((c) => `${c.ok ? "✓" : "✗"} ${c.name}`).join(" · ") || t("checkNoCommands")}</span>
                      </span>
                      <StatusDot tone={result.tone} label={t(result.key)} />
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel icon="scroll" title={open && open.requestNumber !== null ? formatRequestNumber(open.requestNumber) : t("checkPick")}>
          {open ? <CheckDetail check={open} /> : <EmptyState art="checker" line={t((checks ?? []).length === 0 ? "emptyChecks" : "checkPickLine")} compact />}
        </Panel>
      </div>
    </PageFrame>
  );
}
