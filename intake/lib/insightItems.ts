// The analysis page (/insights) as a list of cards: each night's insight brief, each theme of the latest brief as
// its own card (with its count, product, a sample quote and whether it is new since the night before), and before
// the first brief the live themes counted from the requests by kind. Filters: all, by product, by kind, new. Pure.

import type { ProjectId } from "./projects";
import { isProjectId } from "./projects";
import type { BriefTheme, FullBrief, MorningReport } from "./reports";
import type { IntakeRequest } from "./types";
import { themeTable } from "./world/archive";
import { REQUEST_KINDS, type RequestKind } from "./world/triage";

export type InsightItem =
  | { id: string; type: "brief"; report: MorningReport; brief: FullBrief }
  | { id: string; type: "theme"; report: MorningReport; theme: BriefTheme; isNew: boolean; projectId: ProjectId | null; kind: string }
  | { id: string; type: "live"; kind: RequestKind; count: number; projects: { id: ProjectId; count: number }[]; quotes: string[] };

export type InsightFilter = "all" | "product" | "kind" | "new";

const asProject = (id: string): ProjectId | null => (isProjectId(id) ? id : null);

/** Every card, newest brief first, then the latest brief's themes (largest first); live themes when there is no brief. */
export function insightItems(reports: readonly MorningReport[], requests: readonly IntakeRequest[]): InsightItem[] {
  const withBrief = reports.filter((report): report is MorningReport & { brief: FullBrief } => report.brief !== null);
  const items: InsightItem[] = [];
  const latest = withBrief[0];
  if (latest) {
    const fresh = new Set(latest.brief.newRequests);
    [...latest.brief.themes]
      .map((theme, index) => ({ theme, index }))
      .sort((a, b) => b.theme.count - a.theme.count)
      .forEach(({ theme, index }) =>
        items.push({
          id: `theme:${latest.runId}:${index}`,
          type: "theme",
          report: latest,
          theme,
          isNew: theme.requests.some((hz) => fresh.has(hz)),
          projectId: asProject(theme.projectId),
          kind: theme.kind,
        }),
      );
  } else {
    const table = themeTable(requests);
    for (const kind of REQUEST_KINDS) {
      if (table.byKind[kind] === 0) continue;
      items.push({
        id: `live:${kind}`,
        type: "live",
        kind,
        count: table.byKind[kind],
        projects: table.projects.map((id) => ({ id, count: table.count[kind][id] ?? 0 })).filter((p) => p.count > 0),
        quotes: table.quotes[kind],
      });
    }
    items.sort((a, b) => (a.type === "live" && b.type === "live" ? b.count - a.count : 0));
  }
  // the briefs, newest first, at the top
  const briefs: InsightItem[] = withBrief.map((report) => ({ id: `brief:${report.runId}`, type: "brief", report, brief: report.brief }));
  return [...briefs, ...items];
}

/** The products an item is about. */
export function itemProjects(item: InsightItem): ProjectId[] {
  if (item.type === "theme") return item.projectId ? [item.projectId] : [];
  if (item.type === "live") return item.projects.map((p) => p.id);
  return [...new Set(item.brief.themes.map((theme) => asProject(theme.projectId)).filter((id): id is ProjectId => id !== null))];
}

/** The kinds an item is about. */
export function itemKinds(item: InsightItem): string[] {
  if (item.type === "theme") return item.kind ? [item.kind] : [];
  if (item.type === "live") return [item.kind];
  return [...new Set(item.brief.themes.map((theme) => theme.kind).filter(Boolean))];
}

/** The cards a filter keeps; "product" and "kind" narrow by the chosen sub-chip (null: every card with one). */
export function filterItems(items: readonly InsightItem[], filter: InsightFilter, choice: string | null = null): InsightItem[] {
  switch (filter) {
    case "new":
      return items.filter((item) => item.type === "theme" && item.isNew);
    case "product":
      return items.filter((item) => item.type !== "brief" && (choice === null ? itemProjects(item).length > 0 : itemProjects(item).includes(choice as ProjectId)));
    case "kind":
      return items.filter((item) => item.type !== "brief" && (choice === null ? itemKinds(item).length > 0 : itemKinds(item).includes(choice)));
    default:
      return [...items];
  }
}

/** The recommendations of a brief that cite any of a theme's requests. */
export function recommendationsFor(brief: FullBrief, theme: BriefTheme) {
  const asked = new Set(theme.requests);
  return brief.recommendations.filter((rec) => rec.evidence.some((line) => [...asked].some((hz) => line.includes(hz))));
}
