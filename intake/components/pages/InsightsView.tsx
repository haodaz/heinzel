"use client";

import { useState } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { filterItems, insightItems, itemKinds, itemProjects, recommendationsFor, type InsightFilter, type InsightItem } from "@/lib/insightItems";
import { fill } from "@/lib/office/bubbles";
import { PRODUCTS, isProjectId, projectById } from "@/lib/projects";
import type { BriefRecommendation, FullBrief } from "@/lib/reports";
import { REQUEST_KINDS, type RequestKind } from "@/lib/world/triage";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { Chip, CtaButton, FilterChips, Panel, PixelIcon, StatusDot } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useRequests } from "../useRequests";
import { useReports } from "./ReportsView";
import { useSelection } from "./useSelection";

export const KIND_LABELS: Record<RequestKind, MessageKey> = {
  bug: "themeBug",
  taste: "themeTaste",
  data: "themeData",
  document: "themeDocument",
  question: "themeQuestion",
  vague: "themeVague",
};

function kindLabel(kind: string, t: (key: MessageKey) => string): string {
  return (REQUEST_KINDS as readonly string[]).includes(kind) ? t(KIND_LABELS[kind as RequestKind]) : kind;
}

function ProductChip({ id }: Readonly<{ id: string }>) {
  const { locale } = useLanguage();
  if (!isProjectId(id) || id === "other") return null;
  const project = projectById(id);
  return (
    <span className="project-tag" style={{ "--tag": project.color } as React.CSSProperties}>
      {project.short[locale]}
    </span>
  );
}

/** A request number links to its card on the board. */
function HzLink({ hz }: Readonly<{ hz: string }>) {
  return (
    <a className="mp-chip mp-chip-gold" href={`/board?card=${encodeURIComponent(hz)}`}>
      {hz}
    </a>
  );
}

function Recommendations({ list }: Readonly<{ list: readonly BriefRecommendation[] }>) {
  const { t } = useLanguage();
  if (list.length === 0) return null;
  return (
    <>
      <h3 className="mp-section-title">{t("themesRecommendations")}</h3>
      <ol className="mp-list insight-recs">
        {list.map((rec) => (
          <li key={`${rec.rank}:${rec.title}`} className="mp-card">
            <div className="mp-card-head is-static">
              <span className="mp-initials report-icon" aria-hidden="true">
                {rec.rank}
              </span>
              <span className="mp-card-main">
                <span className="mp-card-title is-wrapping">{rec.title}</span>
                {rec.why && <span className="hint">{rec.why}</span>}
                <span className="mp-card-top">
                  {rec.effort && <Chip>{fill(t("insightEffort"), { effort: rec.effort })}</Chip>}
                  {rec.risk && <Chip>{fill(t("insightRisk"), { risk: rec.risk })}</Chip>}
                </span>
                {rec.evidence.length > 0 && (
                  <ul className="insight-evidence">
                    {rec.evidence.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function BriefDetail({ brief }: Readonly<{ brief: FullBrief }>) {
  const { t } = useLanguage();
  const lists: [MessageKey, string[]][] = [
    ["themesInsights", brief.insights],
    ["insightNew", brief.newNotes],
    ["insightSignals", brief.signals],
    ["insightConflicts", brief.conflicts],
  ];
  return (
    <div className="insight-detail">
      <div className="mp-stat-row">
        <div className="mp-stat">
          <strong>{brief.totalRequests}</strong>
          <span>{t("insightTotal")}</span>
        </div>
        <div className="mp-stat">
          <strong>{brief.themes.length}</strong>
          <span>{t("insightThemes")}</span>
        </div>
        <div className="mp-stat">
          <strong>{brief.newRequests.length}</strong>
          <span>{t("insightNewCount")}</span>
        </div>
      </div>
      {lists.map(([title, lines]) =>
        lines.length === 0 ? null : (
          <section key={title}>
            <h3 className="mp-section-title">{t(title)}</h3>
            <ul>
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ),
      )}
      <Recommendations list={brief.recommendations} />
      {brief.themes.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("themesBriefThemes")}</h3>
          <ul className="insight-theme-lines">
            {brief.themes.map((theme) => (
              <li key={`${theme.projectId}:${theme.theme}`}>
                <strong>{theme.theme}</strong> <ProductChip id={theme.projectId} /> · {theme.count}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ItemDetail({ item }: Readonly<{ item: InsightItem }>) {
  const { t, locale } = useLanguage();
  if (item.type === "brief") return <BriefDetail brief={item.brief} />;
  if (item.type === "live") {
    return (
      <div className="insight-detail">
        <p className="mp-detail-meta">
          <Chip tone="gold">{fill(t("insightCount"), { count: item.count })}</Chip>
          {item.projects.map((p) => (
            <Chip key={p.id}>
              {projectById(p.id).short[locale]} · {p.count}
            </Chip>
          ))}
        </p>
        <h3 className="mp-section-title">{t("themesQuotes")}</h3>
        {item.quotes.map((quote) => (
          <blockquote key={quote} className="mp-quote">
            {quote}
          </blockquote>
        ))}
        <p className="hint">{t("insightLiveNote")}</p>
      </div>
    );
  }
  const { theme } = item;
  const brief = item.report.brief;
  return (
    <div className="insight-detail">
      <p className="mp-detail-meta">
        <Chip tone="gold">{fill(t("insightCount"), { count: theme.count })}</Chip>
        <ProductChip id={theme.projectId} />
        {theme.kind && <Chip>{kindLabel(theme.kind, t)}</Chip>}
        {item.isNew && <StatusDot tone="open" label={t("insightIsNew")} />}
      </p>
      {theme.summary && <p className="insight-summary">{theme.summary}</p>}
      {theme.quotes.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("themesQuotes")}</h3>
          {theme.quotes.map((quote) => (
            <blockquote key={quote} className="mp-quote">
              {quote}
            </blockquote>
          ))}
        </>
      )}
      {theme.askedBy.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("insightAskedBy")}</h3>
          <p className="mp-detail-meta">
            {theme.askedBy.map((who) => (
              <Chip key={who}>@{who}</Chip>
            ))}
          </p>
        </>
      )}
      {theme.requests.length > 0 && (
        <>
          <h3 className="mp-section-title">{t("insightRequests")}</h3>
          <p className="mp-detail-meta">
            {theme.requests.map((hz) => (
              <HzLink key={hz} hz={hz} />
            ))}
          </p>
        </>
      )}
      {brief && <Recommendations list={recommendationsFor(brief, theme)} />}
    </div>
  );
}

function itemTitle(item: InsightItem, t: (key: MessageKey) => string, locale: "zh" | "en"): string {
  if (item.type === "brief") return item.report.headline?.[locale] ?? fill(t("insightBriefOf"), { night: item.report.night });
  if (item.type === "theme") return item.theme.theme;
  return t(KIND_LABELS[item.kind]);
}

function itemIcon(item: InsightItem) {
  return item.type === "brief" ? "scroll" : "chart";
}

/**
 * 分析 as a full page, list → detail like a feedback inbox: each night's insight brief and each theme as a card (count,
 * product tags, a sample quote, a status dot), filter chips 全部 / 按产品 / 按类型 / 新出现, and the chosen card's detail
 * (the whole brief, or the theme's quotes, who asked, its requests and the recommendations with evidence and effort).
 */
export function InsightsView({ initialItem = null }: Readonly<{ initialItem?: string | null }>) {
  const { t, locale } = useLanguage();
  const reports = useReports();
  const { state } = useRequests();
  const [filter, setFilter] = useState<InsightFilter>("all");
  const [choice, setChoice] = useState<string | null>(null);
  const [selected, select] = useSelection("item", initialItem);
  const loading = reports === undefined || state.status === "loading";
  const items = insightItems(reports ?? [], state.status === "ready" ? state.requests : []);
  const shown = filterItems(items, filter, choice);
  const open = items.find((item) => item.id === selected) ?? null;

  const subOptions =
    filter === "product"
      ? [...PRODUCTS.map((p) => p.id), "other" as const].map((id) => ({ id, label: projectById(id).short[locale], color: projectById(id).color }))
      : REQUEST_KINDS.map((kind) => ({ id: kind, label: t(KIND_LABELS[kind]) }));

  return (
    <PageFrame scene="board" icon="chart" title={t("pageInsights")} subtitle={t("insightsSubtitle")}>
      <div className="mp-split">
        <Panel icon="chart" title={t("insightsList")} lights>
          <FilterChips<InsightFilter>
            label={t("mineFilterLabel")}
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setChoice(null);
            }}
            options={[
              { id: "all", label: t("mineFilterAll") },
              { id: "product", label: t("insightByProduct") },
              { id: "kind", label: t("insightByKind") },
              { id: "new", label: t("insightIsNew") },
            ]}
          />
          {(filter === "product" || filter === "kind") && (
            <FilterChips<string> label={t(filter === "product" ? "insightByProduct" : "insightByKind")} value={choice ?? ""} onChange={(id) => setChoice(choice === id ? null : id)} options={subOptions} />
          )}
          {loading && <p className="hint">{t("listLoading")}</p>}
          {!loading && items.length === 0 && <EmptyState art="analyst" line={t("themesEmpty")} action={<CtaButton href="/desk" small>{t("mineGoDesk")}</CtaButton>} />}
          {!loading && items.length > 0 && shown.length === 0 && <EmptyState art="analyst" line={t("mineFilterNone")} compact />}
          <ul className="mp-list">
            {shown.map((item) => {
              const quote = item.type === "theme" ? item.theme.quotes[0] : item.type === "live" ? item.quotes[0] : item.brief.insights[0];
              const count = item.type === "theme" ? item.theme.count : item.type === "live" ? item.count : item.brief.totalRequests;
              return (
                <li key={item.id}>
                  <article className={`mp-card insight-card${item.id === selected ? " is-selected" : ""}`}>
                    <button type="button" className="mp-card-head" aria-pressed={item.id === selected} onClick={() => select(item.id)}>
                      <span className="mp-initials report-icon" aria-hidden="true">
                        <PixelIcon name={itemIcon(item)} size={20} />
                      </span>
                      <span className="mp-card-main">
                        <span className="mp-card-top">
                          <Chip tone={item.type === "brief" ? "teal" : "gold"}>{item.type === "brief" ? t("insightBrief") : fill(t("insightCount"), { count })}</Chip>
                          {itemProjects(item)
                            .slice(0, 3)
                            .map((id) => (
                              <ProductChip key={id} id={id} />
                            ))}
                          {item.type !== "brief" && itemKinds(item).map((kind) => <Chip key={kind}>{kindLabel(kind, t)}</Chip>)}
                        </span>
                        <span className="mp-card-title">{itemTitle(item, t, locale)}</span>
                        {quote && <span className="insight-quote">“{quote}”</span>}
                      </span>
                      {item.type === "theme" && item.isNew && <StatusDot tone="open" label={t("insightIsNew")} />}
                      {item.type === "brief" && <StatusDot tone="info" label={item.report.night} />}
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel icon={open ? itemIcon(open) : "scroll"} title={open ? itemTitle(open, t, locale) : t("insightPick")}>
          {open ? <ItemDetail item={open} /> : <EmptyState art="analyst" line={t(items.length === 0 ? "themesBriefEmpty" : "insightPickLine")} compact />}
        </Panel>
      </div>
    </PageFrame>
  );
}
