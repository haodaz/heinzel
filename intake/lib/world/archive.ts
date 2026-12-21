// What the archive shelf and the analyst's cork board show: finished requests found by a search, and the themes so
// far counted by kind and by product. Pure, so tested.

import { PROJECTS, type ProjectId } from "../projects";
import { formatRequestNumber } from "../receipt";
import { isMessage, projectOf, textWithoutNotes } from "../requestProject";
import type { IntakeRequest } from "../types";
import { REQUEST_KINDS, classifyRequest, type RequestKind } from "./triage";

/** Finished requests (newest first) whose number, sender, product or text contains every word of the query. */
export function searchArchive(requests: readonly IntakeRequest[], query: string): IntakeRequest[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return requests
    .filter((request) => request.status === "done")
    .filter((request) => {
      const project = projectOf(request);
      const product = project ? PROJECTS.find((p) => p.id === project) : undefined;
      const haystack = [
        formatRequestNumber(request.requestNumber),
        request.sender,
        textWithoutNotes(request.text),
        product?.name.zh ?? "",
        product?.name.en ?? "",
      ]
        .join(" ")
        .toLocaleLowerCase();
      return words.every((word) => haystack.includes(word));
    })
    .sort((a, b) => b.requestNumber - a.requestNumber);
}

export interface ThemeTable {
  kinds: RequestKind[];
  /** The products with at least one request, in registry order. */
  projects: ProjectId[];
  /** count[kind][project]; messages for the Product Creator are left out. */
  count: Record<RequestKind, Partial<Record<ProjectId, number>>>;
  byKind: Record<RequestKind, number>;
  byProject: Partial<Record<ProjectId, number>>;
  /** Up to QUOTES_PER_KIND short example quotes per kind, newest first. */
  quotes: Record<RequestKind, string[]>;
  total: number;
}

export const QUOTES_PER_KIND = 2;
const QUOTE_LENGTH = 60;

function quote(text: string): string {
  const body = text.replaceAll(/\s+/g, " ").trim();
  const chars = Array.from(body);
  return chars.length > QUOTE_LENGTH ? `${chars.slice(0, QUOTE_LENGTH).join("")}…` : body;
}

/** The themes so far: every request (not messages) counted by its kind and its product. */
export function themeTable(requests: readonly IntakeRequest[]): ThemeTable {
  const count = Object.fromEntries(REQUEST_KINDS.map((kind) => [kind, {}])) as ThemeTable["count"];
  const byKind = Object.fromEntries(REQUEST_KINDS.map((kind) => [kind, 0])) as Record<RequestKind, number>;
  const byProject: Partial<Record<ProjectId, number>> = {};
  const quotes = Object.fromEntries(REQUEST_KINDS.map((kind): [RequestKind, string[]] => [kind, []])) as Record<RequestKind, string[]>;
  let total = 0;
  const newestFirst = [...requests].sort((a, b) => b.requestNumber - a.requestNumber);
  for (const request of newestFirst) {
    if (isMessage(request)) continue;
    const text = textWithoutNotes(request.text);
    const kind = classifyRequest(text);
    const said = quote(text.split("\n").filter((line) => !/^(页面|Page):/.test(line.trim())).join(" "));
    if (said !== "" && quotes[kind].length < QUOTES_PER_KIND) quotes[kind].push(said);
    const project = projectOf(request) ?? "other";
    count[kind][project] = (count[kind][project] ?? 0) + 1;
    byKind[kind]++;
    byProject[project] = (byProject[project] ?? 0) + 1;
    total++;
  }
  return {
    kinds: [...REQUEST_KINDS],
    projects: PROJECTS.map((p) => p.id).filter((id) => (byProject[id] ?? 0) > 0),
    count,
    byKind,
    byProject,
    quotes,
    total,
  };
}
