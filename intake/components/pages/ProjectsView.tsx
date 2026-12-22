"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { fill } from "@/lib/office/bubbles";
import {
  PROJECT_INTROS,
  deskHrefFor,
  projectActivity,
  projectChecks,
  projectHost,
  projectSummaries,
  repoFolderUrl,
  requestsForProject,
  countRequests,
  lastActivity,
  type ProjectActivity,
} from "@/lib/projectPages";
import { projectById, type Project, type ProjectId } from "@/lib/projects";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { loadChecks, type CheckRun } from "@/lib/reports";
import { textWithoutNotes } from "@/lib/requestProject";
import { STATUS_MESSAGES } from "@/lib/status";
import { statusTone } from "@/lib/ui/statusTone";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { Chip, CtaButton, ListCard, Panel, StatusDot, type DotTone } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useRequests } from "../useRequests";
import { OUTCOMES, useReports } from "./ReportsView";

function useChecks(): CheckRun[] | undefined {
  const [checks, setChecks] = useState<CheckRun[] | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void loadChecks().then((list) => {
      if (active) setChecks(list);
    });
    return () => {
      active = false;
    };
  }, []);
  return checks;
}

/** The product's pixel tag: a small square block in its colour. */
function PixelTag({ project, size = 18 }: Readonly<{ project: Project; size?: number }>) {
  return <span className="project-pixel" style={{ "--tag": project.color, width: size, height: size } as CSSProperties} aria-hidden="true" />;
}

/** The three counts of a product (in progress / with 好大壮 / done). */
function Counts({ counts }: Readonly<{ counts: { open: number; waiting: number; done: number } }>) {
  const { t } = useLanguage();
  return (
    <ul className="project-counts">
      <li className={counts.open > 0 ? "is-busy" : undefined}>
        <strong>{counts.open}</strong>
        <span>{t("projectCountOpen")}</span>
      </li>
      <li className={counts.waiting > 0 ? "is-waiting" : undefined}>
        <strong>{counts.waiting}</strong>
        <span>{t("projectCountWaiting")}</span>
      </li>
      <li>
        <strong>{counts.done}</strong>
        <span>{t("projectCountDone")}</span>
      </li>
    </ul>
  );
}

/** /projects: one big light card per product (the workshop included), each leading to its project page. */
export function ProjectsView() {
  const { t, locale } = useLanguage();
  const { state } = useRequests();
  const requests = state.status === "ready" ? state.requests : [];
  const summaries = projectSummaries(requests);
  return (
    <PageFrame scene="workshop" icon="globe" title={t("pageProjects")} subtitle={t("projectsSubtitle")}>
      {state.status === "error" && (
        <p className="notice notice-error" role="alert">
          {t("listFailed")}
        </p>
      )}
      <Panel icon="globe" title={t("projectsList")} lights>
        <ul className="project-grid">
          {summaries.map(({ project, counts, lastActivity: last }) => {
            const host = projectHost(project);
            return (
              <li key={project.id}>
                <article className="mp-card project-card" style={{ "--tag": project.color } as CSSProperties} aria-labelledby={`project-${project.id}`}>
                  <header className="project-card-head">
                    <PixelTag project={project} size={22} />
                    <h2 id={`project-${project.id}`} className="project-card-name">
                      <a href={`/projects/${project.id}`}>{project.name[locale]}</a>
                    </h2>
                  </header>
                  <p className="project-card-text">{project.description[locale]}</p>
                  {host && project.url && (
                    <a className="project-host" href={project.url} target="_blank" rel="noopener noreferrer">
                      {host} ↗
                    </a>
                  )}
                  <Counts counts={counts} />
                  <p className="hint project-last">
                    {last && state.status === "ready"
                      ? fill(t("projectLastActivity"), { when: formatReceiptTime(last, locale) })
                      : state.status === "loading"
                        ? t("listLoading")
                        : t("projectNoActivity")}
                  </p>
                  <CtaButton href={`/projects/${project.id}`} small wide ariaLabel={`${t("projectDetails")}: ${project.name[locale]}`}>
                    {t("projectDetails")}
                  </CtaButton>
                </article>
              </li>
            );
          })}
        </ul>
      </Panel>
    </PageFrame>
  );
}

const RELEASE_OUTCOMES: Record<string, string> = { releasing: "in_progress", release_failed: "failed" };

function outcomeOf(line: ProjectActivity): { tone: DotTone; key: (typeof OUTCOMES)[string]["label"] | null } {
  const known = OUTCOMES[RELEASE_OUTCOMES[line.outcome] ?? line.outcome];
  return known ? { tone: known.tone, key: known.label } : { tone: "info", key: null };
}

function ActivityLine({ line }: Readonly<{ line: ProjectActivity }>) {
  const { t, locale } = useLanguage();
  const outcome = outcomeOf(line);
  return (
    <li className="mp-card project-activity">
      <span className="mp-card-top">
        <a className="mp-chip mp-chip-gold" href={`/board?card=${line.hz}`}>
          {line.hz}
        </a>
        <StatusDot tone={outcome.tone} label={outcome.key ? t(outcome.key) : line.outcome} />
        {line.kind === "report" && line.runId !== null ? (
          <a className="mp-chip" href={`/reports?run=${encodeURIComponent(line.runId)}`}>
            {fill(t("projectReport"), { night: line.night ?? "" })}
          </a>
        ) : (
          <Chip>{t("projectRelease")}</Chip>
        )}
        <Chip>
          <time dateTime={line.at}>{formatReceiptTime(line.at, locale)}</time>
        </Chip>
      </span>
      {line.reason && <span className="mp-card-text">{line.reason}</span>}
      {(line.liveUrl || line.previewUrl || line.compareUrl) && (
        <span className="project-links">
          {line.liveUrl && (
            <a href={line.liveUrl} target="_blank" rel="noopener noreferrer">
              {t("projectLive")}
            </a>
          )}
          {line.previewUrl && (
            <a href={line.previewUrl} target="_blank" rel="noopener noreferrer">
              {t("projectPreview")}
            </a>
          )}
          {line.compareUrl && (
            <a href={line.compareUrl} target="_blank" rel="noopener noreferrer">
              {t("projectCompare")}
            </a>
          )}
        </span>
      )}
    </li>
  );
}

function checkTone(check: CheckRun): { tone: DotTone; key: "checkPassed" | "checkFailed" | "checkRunning" } {
  if (check.status === "started" || check.pass === null) return { tone: "progress", key: "checkRunning" };
  return check.pass ? { tone: "done", key: "checkPassed" } : { tone: "failed", key: "checkFailed" };
}

/**
 * /projects/[id]: the product's introduction and the big orange button to the product (new tab), then everything
 * related to it: its requests (each to its card on the board, with the receipt), the crew's report lines and release
 * decisions, the latest checks on its requests, its folder in the repository, and the desk with the product chosen.
 */
export function ProjectView({ id }: Readonly<{ id: ProjectId }>) {
  const { t, locale } = useLanguage();
  const { state } = useRequests();
  const reports = useReports();
  const checks = useChecks();
  const project = projectById(id);
  const requests = state.status === "ready" ? state.requests : [];
  const own = requestsForProject(requests, id);
  const counts = countRequests(own);
  const last = lastActivity(own);
  const activity = projectActivity(id, requests, reports ?? []);
  const runs = projectChecks(id, requests, checks ?? []);
  const repo = repoFolderUrl(project);
  const host = projectHost(project);
  const desk = deskHrefFor(id);

  return (
    <PageFrame
      scene="workshop"
      icon="globe"
      title={project.name[locale]}
      subtitle={project.description[locale]}
      back={{ href: "/projects", label: t("projectAll") }}
    >
      <section className="mp-panel project-hero" aria-label={project.name[locale]} style={{ "--tag": project.color } as CSSProperties}>
        <div className="mp-panel-body project-hero-body">
          <div className="project-hero-text">
            <p className="project-hero-name">
              <PixelTag project={project} size={22} />
              <strong>{project.name[locale]}</strong>
              <span className="project-tag" style={{ "--tag": project.color } as CSSProperties}>
                {project.short[locale]}
              </span>
            </p>
            <p className="project-intro">{PROJECT_INTROS[id][locale]}</p>
            <Counts counts={counts} />
            {last && <p className="hint">{fill(t("projectLastActivity"), { when: formatReceiptTime(last, locale) })}</p>}
          </div>
          <div className="project-hero-actions">
            {project.url && (
              <CtaButton href={project.url} external wide plain className="project-open">
                {t("projectOpenProduct")}
              </CtaButton>
            )}
            {host && <span className="hint project-hero-host">{host}</span>}
            <CtaButton href={desk} tone="gold" wide small>
              {t("projectRequestFor")}
            </CtaButton>
          </div>
        </div>
      </section>

      <div className="project-sections">
        <Panel icon="scroll" title={t("projectRequests")} lights actions={<span className="count">{own.length}</span>}>
          {state.status === "loading" && <p className="hint">{t("listLoading")}</p>}
          {state.status === "error" && (
            <p className="notice notice-error" role="alert">
              {t("listFailed")}
            </p>
          )}
          {state.status === "ready" && own.length === 0 && (
            <EmptyState art="triage" line={t("projectRequestsEmpty")} action={<CtaButton href={desk} small>{t("projectRequestFor")}</CtaButton>} compact />
          )}
          {own.length > 0 && (
            <ul className="mp-list">
              {own.map((request) => (
                <li key={request.id}>
                  <ListCard
                    name={request.sender}
                    title={textWithoutNotes(request.text).split("\n")[0]}
                    href={`/board?card=${formatRequestNumber(request.requestNumber)}`}
                    chips={
                      <>
                        <Chip tone="gold">{formatRequestNumber(request.requestNumber)}</Chip>
                        <Chip>
                          <time dateTime={request.createdAt}>{formatReceiptTime(request.createdAt, locale)}</time>
                        </Chip>
                      </>
                    }
                    status={{ tone: statusTone(request.status), label: t(STATUS_MESSAGES[request.status]) }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="project-side">
          <Panel icon="quill" title={t("projectActivityTitle")}>
            {reports === undefined && state.status === "loading" ? (
              <p className="hint">{t("listLoading")}</p>
            ) : activity.length === 0 ? (
              <EmptyState art="reporter" line={t("projectActivityEmpty")} compact />
            ) : (
              <ul className="mp-list">
                {activity.map((line) => (
                  <ActivityLine key={`${line.kind}:${line.runId ?? ""}:${line.hz}`} line={line} />
                ))}
              </ul>
            )}
          </Panel>

          <Panel icon="magnifier" title={t("projectChecksTitle")} actions={<a href="/checks">{t("pageChecks")} ›</a>}>
            {checks === undefined ? (
              <p className="hint">{t("listLoading")}</p>
            ) : runs.length === 0 ? (
              <EmptyState art="checker" line={t("projectChecksEmpty")} compact />
            ) : (
              <ul className="mp-list">
                {runs.map((check) => {
                  const verdict = checkTone(check);
                  return (
                    <li key={check.id}>
                      <a className="mp-card board-preview-card" href={`/checks?check=${encodeURIComponent(check.id)}`}>
                        {check.requestNumber !== null && <span className="mp-chip mp-chip-gold">{formatRequestNumber(check.requestNumber)}</span>}
                        <span className="mp-card-title">{check.commands.map((c) => `${c.ok ? "✓" : "✗"} ${c.name}`).join(" · ") || t("checkNoCommands")}</span>
                        <StatusDot tone={verdict.tone} label={t(verdict.key)} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {repo && project.folder && (
            <Panel icon="book" title={t("projectRepoTitle")}>
              <p>
                <a className="project-repo" href={repo} target="_blank" rel="noopener noreferrer">
                  {fill(t("projectRepoLink"), { folder: project.folder })}
                </a>
              </p>
              <p className="hint">{t("projectRepoNote")}</p>
            </Panel>
          )}
        </div>
      </div>
    </PageFrame>
  );
}
