// Where requests come from and where crew state goes.
//   RequestSource: the intake's tables (requests, attachments, request_messages).
//   StateStore:    crew_runs, crew_steps, crew_reports (migration 0005).
// Both have a Supabase version (PostgREST over fetch, service role key) and a JSON-file version for dry runs and tests.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Notice } from "./notify.ts";
import type { CrewRequest, ReleaseInfo, ReportRow, RunRow, StepRow } from "./types.ts";

export interface NewMessage {
  askedBy: string;
  author: string;
  question: string | null;
  body: string;
}

export interface RequestSource {
  readonly kind: string;
  listRequests(): Promise<CrewRequest[]>;
  setStatus(id: string, status: string, note: string | null): Promise<string>;
  setProject(id: string, projectId: string): Promise<void>;
  /** Posts once: a message with the same askedBy and body is not posted again (safe to repeat after a crash). */
  postMessage(id: string, message: NewMessage): Promise<"posted" | "exists" | "noted">;
  /** Writes a notification once (same id: nothing happens). "skipped" before migration 0006. */
  notify(notice: Notice): Promise<"written" | "exists" | "skipped">;
  /** Keeps the release decision on the request (requests.crew_release); ignored before migration 0006. */
  setRelease(id: string, release: ReleaseInfo): Promise<void>;
}

export interface StateStore {
  readonly kind: string;
  openRun(): Promise<RunRow | null>;
  putRun(run: RunRow): Promise<void>;
  listRuns(): Promise<RunRow[]>;
  listSteps(): Promise<StepRow[]>;
  putStep(step: StepRow): Promise<void>;
  putReport(report: ReportRow): Promise<void>;
  latestReport(): Promise<ReportRow | null>;
}

// ---------------------------------------------------------------------------------------------------------------
// JSON files
// ---------------------------------------------------------------------------------------------------------------

function readJson<T>(path: string | null, fallback: T): T {
  if (!path || !existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** Writes to a temp file and renames it, so a kill mid-write leaves the previous file whole. */
function writeJson(path: string | null, value: unknown): void {
  if (!path) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.tmp`, JSON.stringify(value, null, 2));
  renameSync(`${path}.tmp`, path);
}

interface FileStateData {
  runs: RunRow[];
  steps: StepRow[];
  reports: ReportRow[];
}

/** Crew state in one JSON file (path null: memory only). Every change is on disk before the call returns. */
export class FileStateStore implements StateStore {
  readonly kind = "file";
  private readonly path: string | null;
  private data: FileStateData;

  constructor(path: string | null) {
    this.path = path;
    this.data = readJson<FileStateData>(path, { runs: [], steps: [], reports: [] });
  }

  private save(): void {
    writeJson(this.path, this.data);
  }

  async openRun(): Promise<RunRow | null> {
    return this.data.runs.filter((r) => r.status === "running").at(-1) ?? null;
  }
  async putRun(run: RunRow): Promise<void> {
    const i = this.data.runs.findIndex((r) => r.id === run.id);
    if (i >= 0) this.data.runs[i] = { ...run };
    else this.data.runs.push({ ...run });
    this.save();
  }
  async listRuns(): Promise<RunRow[]> {
    return this.data.runs.map((r) => ({ ...r }));
  }
  async listSteps(): Promise<StepRow[]> {
    return this.data.steps.map((s) => ({ ...s }));
  }
  async putStep(step: StepRow): Promise<void> {
    const i = this.data.steps.findIndex((s) => s.id === step.id);
    if (i >= 0) this.data.steps[i] = { ...step };
    else this.data.steps.push({ ...step });
    this.save();
  }
  async putReport(report: ReportRow): Promise<void> {
    this.data.reports = this.data.reports.filter((r) => r.runId !== report.runId);
    this.data.reports.push(report);
    this.save();
  }
  async latestReport(): Promise<ReportRow | null> {
    return this.data.reports.at(-1) ?? null;
  }
}

interface FileRequestData {
  requests: CrewRequest[];
  notifications?: Notice[];
}

/** Requests from a JSON file (the dry-run fixture); status changes and messages are written back to it. */
export class FileRequestSource implements RequestSource {
  readonly kind = "file";
  private readonly path: string | null;
  private data: FileRequestData;

  constructor(path: string | null, seed?: CrewRequest[]) {
    this.path = path;
    this.data = readJson<FileRequestData>(path, { requests: seed ? structuredClone(seed) : [] });
    if (path && !existsSync(path)) writeJson(path, this.data);
  }

  private find(id: string): CrewRequest {
    const found = this.data.requests.find((r) => r.id === id);
    if (!found) throw new Error(`unknown request ${id}`);
    return found;
  }

  async listRequests(): Promise<CrewRequest[]> {
    return structuredClone(this.data.requests).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async setStatus(id: string, status: string, note: string | null): Promise<string> {
    const request = this.find(id);
    request.status = status;
    request.statusNote = note;
    writeJson(this.path, this.data);
    return status;
  }
  async setProject(id: string, projectId: string): Promise<void> {
    this.find(id).projectId = projectId;
    writeJson(this.path, this.data);
  }
  async postMessage(id: string, message: NewMessage): Promise<"posted" | "exists"> {
    const request = this.find(id);
    if (request.messages.some((m) => m.askedBy === message.askedBy && m.body === message.body)) return "exists";
    request.messages.push({ ...message, createdAt: new Date().toISOString() });
    writeJson(this.path, this.data);
    return "posted";
  }

  async notify(notice: Notice): Promise<"written" | "exists"> {
    this.data.notifications ??= [];
    if (this.data.notifications.some((n) => n.id === notice.id)) return "exists";
    this.data.notifications.push(notice);
    writeJson(this.path, this.data);
    return "written";
  }
  async setRelease(id: string, release: ReleaseInfo): Promise<void> {
    this.find(id).release = { ...release };
    writeJson(this.path, this.data);
  }
  notifications(): Notice[] {
    return structuredClone(this.data.notifications ?? []);
  }

  /** Test helper: add a request as the intake would. */
  add(request: CrewRequest): void {
    this.data.requests.push(structuredClone(request));
    writeJson(this.path, this.data);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Supabase (PostgREST)
// ---------------------------------------------------------------------------------------------------------------

export class SupabaseError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
  /** The table or column does not exist yet (a migration has not run). */
  get missing(): boolean {
    return ["42P01", "42703", "PGRST204", "PGRST205"].includes(this.code) || this.status === 404;
  }
  /** A check constraint refused the value (e.g. a status before migration 0005). */
  get checkViolation(): boolean {
    return this.code === "23514";
  }
}

type Fetch = typeof fetch;

export class SupabaseClient {
  private readonly url: string;
  private readonly key: string;
  private readonly fetchImpl: Fetch;

  constructor(url: string, key: string, fetchImpl: Fetch = fetch) {
    this.url = url.replace(/\/+$/, "");
    this.key = key;
    this.fetchImpl = fetchImpl;
  }

  async request<T>(method: string, path: string, body?: unknown, prefer?: string): Promise<T> {
    // Like supabase-js: the same key in apikey and as the bearer token (works for sb_secret_ and legacy JWT keys).
    const headers: Record<string, string> = { apikey: this.key, authorization: `Bearer ${this.key}`, "content-type": "application/json" };
    if (prefer) headers.prefer = prefer;
    const response = await this.fetchImpl(`${this.url}/rest/v1/${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    if (!response.ok) {
      let code = "";
      let message = text.slice(0, 300);
      try {
        const parsed = JSON.parse(text) as { code?: string; message?: string };
        code = parsed.code ?? "";
        message = parsed.message ?? message;
      } catch {
        // not JSON
      }
      throw new SupabaseError(response.status, code, `Supabase ${method} ${path.split("?")[0]}: ${response.status} ${message}`);
    }
    return (text ? JSON.parse(text) : null) as T;
  }
}

interface RequestRowDb {
  id: string;
  request_number?: number | null;
  created_at: string;
  sender: string;
  text: string;
  language: "zh" | "en";
  status: string;
  status_note: string | null;
  project_id?: string | null;
  user_id?: string | null;
  crew_release?: ReleaseInfo | null;
}

export class SupabaseRequestSource implements RequestSource {
  readonly kind = "supabase";
  private readonly db: SupabaseClient;
  private threadsAvailable: boolean | null = null;
  private readonly notifications: SupabaseNotifications;

  constructor(db: SupabaseClient) {
    this.db = db;
    this.notifications = new SupabaseNotifications(db);
  }

  async listRequests(): Promise<CrewRequest[]> {
    const rows = await this.db.request<RequestRowDb[]>("GET", "requests?select=*&order=created_at.asc&limit=1000");
    const attachments = await this.db.request<{ request_id: string; file_name: string }[]>(
      "GET",
      "attachments?select=request_id,file_name&limit=5000",
    );
    let messages: { request_id: string; asked_by: string; author: string; question: string | null; body: string; created_at: string }[] = [];
    try {
      messages = await this.db.request("GET", "request_messages?select=*&order=created_at.asc&limit=5000");
      this.threadsAvailable = true;
    } catch (error) {
      if (!(error instanceof SupabaseError && error.missing)) throw error;
      this.threadsAvailable = false;
    }
    return rows.map((row) => ({
      id: row.id,
      requestNumber: row.request_number ?? null,
      createdAt: row.created_at,
      sender: row.sender,
      text: row.text,
      language: row.language,
      status: row.status,
      statusNote: row.status_note,
      projectId: row.project_id ?? projectFromNote(row.text),
      userId: row.user_id ?? null,
      release: row.crew_release ?? null,
      attachments: attachments.filter((a) => a.request_id === row.id).map((a) => a.file_name),
      messages: messages
        .filter((m) => m.request_id === row.id)
        .map((m) => ({ askedBy: m.asked_by, author: m.author, question: m.question, body: m.body, createdAt: m.created_at })),
    }));
  }

  /** Sets the status; before migration 0005 allows fixing/checking, those fall back to in_progress. Returns what was set. */
  async setStatus(id: string, status: string, note: string | null): Promise<string> {
    const patch = (value: string) =>
      this.db.request("PATCH", `requests?id=eq.${encodeURIComponent(id)}`, { status: value, status_note: note?.slice(0, 2000) ?? null }, "return=minimal");
    try {
      await patch(status);
      return status;
    } catch (error) {
      if (error instanceof SupabaseError && error.checkViolation && (status === "fixing" || status === "checking")) {
        await patch("in_progress");
        return "in_progress";
      }
      throw error;
    }
  }

  async notify(notice: Notice): Promise<"written" | "exists" | "skipped"> {
    return this.notifications.write(notice);
  }

  async setRelease(id: string, release: ReleaseInfo): Promise<void> {
    try {
      await this.db.request("PATCH", `requests?id=eq.${encodeURIComponent(id)}`, { crew_release: release }, "return=minimal");
    } catch (error) {
      if (!(error instanceof SupabaseError && error.missing)) throw error;
    }
  }

  async setProject(id: string, projectId: string): Promise<void> {
    try {
      await this.db.request("PATCH", `requests?id=eq.${encodeURIComponent(id)}`, { project_id: projectId }, "return=minimal");
    } catch (error) {
      if (!(error instanceof SupabaseError && error.missing)) throw error;
    }
  }

  async postMessage(id: string, message: NewMessage): Promise<"posted" | "exists" | "noted"> {
    if (this.threadsAvailable === false) return "noted";
    try {
      const existing = await this.db.request<{ id: string }[]>(
        "GET",
        `request_messages?select=id&request_id=eq.${encodeURIComponent(id)}&asked_by=eq.${encodeURIComponent(message.askedBy)}&body=eq.${encodeURIComponent(message.body)}`,
      );
      if (existing.length > 0) return "exists";
      await this.db.request(
        "POST",
        "request_messages",
        { request_id: id, author: message.author, asked_by: message.askedBy, question: message.question, body: message.body },
        "return=minimal",
      );
      return "posted";
    } catch (error) {
      if (error instanceof SupabaseError && error.missing) {
        this.threadsAvailable = false;
        return "noted";
      }
      throw error;
    }
  }
}

export class SupabaseNotifications {
  private available: boolean | null = null;
  private readonly db: SupabaseClient;
  constructor(db: SupabaseClient) {
    this.db = db;
  }
  async write(n: Notice): Promise<"written" | "exists" | "skipped"> {
    if (this.available === false) return "skipped";
    try {
      const rows = await this.db.request<{ id: string }[]>(
        "POST",
        "notifications?on_conflict=id",
        {
          id: n.id,
          user_id: n.userId,
          request_id: n.requestId,
          kind: n.kind,
          title_zh: n.titleZh,
          title_en: n.titleEn,
          body_zh: n.bodyZh,
          body_en: n.bodyEn,
          link: n.link,
          created_at: n.createdAt,
        },
        "resolution=ignore-duplicates,return=representation",
      );
      this.available = true;
      return Array.isArray(rows) && rows.length === 0 ? "exists" : "written";
    } catch (error) {
      if (error instanceof SupabaseError && error.missing) {
        this.available = false;
        return "skipped";
      }
      throw error;
    }
  }
}

/** The product note the intake appends before migration 0003 ("—— 产品 / Product: notice (guessed)"). */
export function projectFromNote(text: string): string | null {
  const at = text.lastIndexOf("—— 产品 / Product: ");
  if (at < 0) return null;
  const match = /^—— 产品 \/ Product: ([a-z0-9-]{1,40}) \((?:guessed|picked)\)$/.exec(text.slice(at).trimEnd());
  return match ? match[1] : null;
}

const toRun = (r: Record<string, unknown>): RunRow => ({
  id: r.id as string,
  night: r.night as string,
  status: r.status as RunRow["status"],
  startedAt: r.started_at as string,
  endsAt: r.ends_at as string,
  endedAt: (r.ended_at as string | null) ?? null,
  budgetUsd: Number(r.budget_usd),
  mode: r.mode as string,
});

const toStep = (r: Record<string, unknown>): StepRow => ({
  id: r.id as string,
  runId: r.run_id as string,
  requestId: (r.request_id as string | null) ?? null,
  requestNumber: (r.request_number as number | null) ?? null,
  agent: r.agent as StepRow["agent"],
  step: r.step as string,
  attempt: Number(r.attempt),
  status: r.status as StepRow["status"],
  startedAt: r.started_at as string,
  endedAt: (r.ended_at as string | null) ?? null,
  summary: (r.summary as string | null) ?? null,
  output: r.output ?? null,
  costUsd: Number(r.cost_usd ?? 0),
});

export class SupabaseStateStore implements StateStore {
  readonly kind = "supabase";
  private readonly db: SupabaseClient;

  constructor(db: SupabaseClient) {
    this.db = db;
  }

  /** Whether migration 0005 has run. */
  async available(): Promise<boolean> {
    try {
      await this.db.request("GET", "crew_runs?select=id&limit=1");
      return true;
    } catch (error) {
      if (error instanceof SupabaseError && error.missing) return false;
      throw error;
    }
  }

  async openRun(): Promise<RunRow | null> {
    const rows = await this.db.request<Record<string, unknown>[]>("GET", "crew_runs?select=*&status=eq.running&order=started_at.desc&limit=1");
    return rows[0] ? toRun(rows[0]) : null;
  }
  async putRun(run: RunRow): Promise<void> {
    await this.db.request(
      "POST",
      "crew_runs?on_conflict=id",
      { id: run.id, night: run.night, status: run.status, started_at: run.startedAt, ends_at: run.endsAt, ended_at: run.endedAt, budget_usd: run.budgetUsd, mode: run.mode },
      "resolution=merge-duplicates,return=minimal",
    );
  }
  async listRuns(): Promise<RunRow[]> {
    return (await this.db.request<Record<string, unknown>[]>("GET", "crew_runs?select=*&order=started_at.asc")).map(toRun);
  }
  async listSteps(): Promise<StepRow[]> {
    return (await this.db.request<Record<string, unknown>[]>("GET", "crew_steps?select=*&order=started_at.asc&limit=10000")).map(toStep);
  }
  async putStep(step: StepRow): Promise<void> {
    await this.db.request(
      "POST",
      "crew_steps?on_conflict=id",
      {
        id: step.id,
        run_id: step.runId,
        request_id: step.requestId,
        request_number: step.requestNumber,
        agent: step.agent,
        step: step.step,
        attempt: step.attempt,
        status: step.status,
        started_at: step.startedAt,
        ended_at: step.endedAt,
        summary: step.summary?.slice(0, 2000) ?? null,
        output: step.output ?? null,
        cost_usd: step.costUsd,
      },
      "resolution=merge-duplicates,return=minimal",
    );
  }
  async putReport(report: ReportRow): Promise<void> {
    await this.db.request(
      "POST",
      "crew_reports?on_conflict=run_id",
      { run_id: report.runId, created_at: report.createdAt, insight: report.insight, report: report.report, markdown: report.markdown },
      "resolution=merge-duplicates,return=minimal",
    );
  }
  async latestReport(): Promise<ReportRow | null> {
    const rows = await this.db.request<Record<string, unknown>[]>("GET", "crew_reports?select=*&order=created_at.desc&limit=1");
    const r = rows[0];
    return r ? { runId: r.run_id as string, createdAt: r.created_at as string, insight: r.insight, report: r.report, markdown: r.markdown as string } : null;
  }
}
