"use client";

import { useEffect, useId, useState, type CSSProperties, type FormEvent } from "react";
import { loadInsightBrief, type InsightBrief } from "@/lib/insight";
import { PRODUCTS, isProjectId, projectById, type ProjectId } from "@/lib/projects";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { textWithoutNotes } from "@/lib/requestProject";
import { submitRequest } from "@/lib/submitRequest";
import { loadThread, type ThreadMessage } from "@/lib/threads";
import type { IntakeRequest } from "@/lib/types";
import { searchArchive, themeTable } from "@/lib/world/archive";
import { boardColumns } from "@/lib/world/board";
import type { FeaturePanel } from "@/lib/world/features";
import type { RequestKind } from "@/lib/world/triage";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useLanguage } from "../LanguageProvider";
import { ProjectTag } from "../ProjectTag";
import { StatusBadge } from "../StatusBadge";
import { WorldPanel } from "./WorldPanel";

const KIND_LABELS: Record<RequestKind, MessageKey> = {
  bug: "themeBug",
  taste: "themeTaste",
  data: "themeData",
  document: "themeDocument",
  question: "themeQuestion",
  vague: "themeVague",
};

const TITLES: Record<Exclude<FeaturePanel, "mailslot">, MessageKey> = {
  message: "bellTitle",
  board: "boardTitle",
  report: "reportTitle",
  archive: "archiveTitle",
  themes: "themesTitle",
  checks: "checksTitle",
};

interface FeaturePanelsProps {
  panel: Exclude<FeaturePanel, "mailslot">;
  requests: readonly IntakeRequest[];
  name: string | null;
  onClose: () => void;
  onViewReceipt: (request: IntakeRequest) => void;
  /** A message was left (the list reloads). */
  onSubmitted: (request: IntakeRequest | null) => void;
  /** Not checked in yet: go to the reception first. */
  onCheckIn: () => void;
}

/** The panel a feature of the workshop opens (bell, board, printing press, archive shelf, cork board, check log). */
export function FeaturePanels({ panel, requests, name, onClose, onViewReceipt, onSubmitted, onCheckIn }: Readonly<FeaturePanelsProps>) {
  const { t } = useLanguage();
  return (
    <WorldPanel title={t(TITLES[panel])} onClose={onClose}>
      {panel === "message" && <MessageForm name={name} onSubmitted={onSubmitted} onViewReceipt={onViewReceipt} onCheckIn={onCheckIn} />}
      {panel === "board" && <BoardView requests={requests} onViewReceipt={onViewReceipt} />}
      {panel === "report" && <p className="hint">{t("reportEmpty")}</p>}
      {panel === "checks" && <p className="hint">{t("checksEmpty")}</p>}
      {panel === "archive" && <ArchiveView requests={requests} onViewReceipt={onViewReceipt} />}
      {panel === "themes" && <ThemesView requests={requests} />}
    </WorldPanel>
  );
}

const MESSAGE_ABOUT: readonly ProjectId[] = ["heinzel", "other"];

/** The reception bell: a message for the Product Creator, not tied to a product. */
export function MessageForm({
  name,
  onSubmitted,
  onViewReceipt,
  onCheckIn,
}: Readonly<Pick<FeaturePanelsProps, "name" | "onSubmitted" | "onViewReceipt" | "onCheckIn">>) {
  const { t, locale } = useLanguage();
  const id = useId();
  const [text, setText] = useState("");
  const [about, setAbout] = useState<ProjectId>("other");
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  const [sent, setSent] = useState<IntakeRequest | null | undefined>(undefined);

  if (name === null) {
    return (
      <div className="stack">
        <p className="hint">{t("bellNeedsName")}</p>
        <button type="button" className="button button-primary" onClick={onCheckIn}>
          {t("bellCheckIn")}
        </button>
      </div>
    );
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    try {
      const created = await submitRequest({
        sender: name as string,
        text: text.trim(),
        language: locale,
        projectId: about,
        projectSource: "picked",
        kind: "message",
      });
      onSubmitted(created);
      setSent(created);
      setText("");
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  if (sent !== undefined) {
    return (
      <div className="stack" role="status">
        <p>{t("bellSent")}</p>
        <div className="actions">
          {sent && (
            <button type="button" className="button" onClick={() => onViewReceipt(sent)}>
              {t("receiptView")}
            </button>
          )}
          <button type="button" className="button" onClick={() => setSent(undefined)}>
            {t("bellAnother")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="stack" onSubmit={(event) => void send(event)}>
      <p className="hint">{t("bellIntro")}</p>
      <label className="field" htmlFor={`${id}-text`}>
        {t("bellLabel")}
        <textarea id={`${id}-text`} className="textarea" rows={5} maxLength={5000} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <fieldset className="look-choice">
        <legend>{t("bellAbout")}</legend>
        {MESSAGE_ABOUT.map((option) => (
          <label key={option} className="chip">
            <input type="radio" name={`${id}-about`} value={option} checked={about === option} onChange={() => setAbout(option)} />{" "}
            {t(option === "heinzel" ? "bellAboutWorkshop" : "bellAboutOther")}
          </label>
        ))}
      </fieldset>
      {state === "failed" && (
        <p className="notice notice-error" role="alert">
          {t("bellFailed")}
        </p>
      )}
      <button type="submit" className="button button-primary" disabled={state === "sending" || text.trim() === ""}>
        {t("bellSend")}
      </button>
    </form>
  );
}

/** The project board full size: the same columns, a filter by product, a card opens its receipt and thread. */
export function BoardView({ requests, onViewReceipt }: Readonly<Pick<FeaturePanelsProps, "requests" | "onViewReceipt">>) {
  const { t, locale } = useLanguage();
  const [project, setProject] = useState<ProjectId | null>(null);
  const [open, setOpen] = useState<IntakeRequest | null>(null);
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const columns = boardColumns(requests, project);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadThread(open.id).then((messages) => {
      if (active) setThread(messages);
    });
    return () => {
      active = false;
    };
  }, [open]);

  return (
    <div className="board-view">
      <div className="board-filter" role="group" aria-label={t("boardFilter")}>
        <button type="button" className="chip chip-button" aria-pressed={project === null} onClick={() => setProject(null)}>
          {t("boardAll")}
        </button>
        {[...PRODUCTS.map((p) => p.id), "other" as const].map((id) => (
          <button
            key={id}
            type="button"
            className="chip chip-button"
            aria-pressed={project === id}
            style={{ "--tag": projectById(id).color } as CSSProperties}
            onClick={() => setProject(id)}
          >
            {projectById(id).short[locale]}
          </button>
        ))}
      </div>
      <div className="board-columns">
        {columns.map(({ column, cards }) => (
          <section key={column.id} className={`board-column board-${column.id}`} aria-label={column.label[locale]}>
            <h3 className="board-column-head">
              <span>{column.label[locale]}</span>
              <span className="count">{cards.length}</span>
            </h3>
            <ul>
              {cards.map((card) => (
                <li key={card.request.id}>
                  <button
                    type="button"
                    className="board-card"
                    style={{ "--tag": card.color } as CSSProperties}
                    aria-pressed={open?.id === card.request.id}
                    onClick={() => {
                      setThread(null);
                      setOpen(card.request);
                    }}
                  >
                    {card.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {open && (
        <section className="board-detail" aria-label={formatRequestNumber(open.requestNumber)}>
          <p className="request-id">
            <span className="request-number">{formatRequestNumber(open.requestNumber)}</span>
            <ProjectTag request={open} />
            <StatusBadge status={open.status} />
          </p>
          <p className="request-text">{textWithoutNotes(open.text)}</p>
          <h4 className="caps">{t("boardThread")}</h4>
          {thread === null && <p className="hint">{t("listLoading")}</p>}
          {thread?.length === 0 && <p className="hint">{t("boardThreadEmpty")}</p>}
          {thread && thread.length > 0 && (
            <ul className="thread">
              {thread.map((message) => (
                <li key={message.id}>
                  <span className="hint">
                    {message.author} · {formatReceiptTime(message.createdAt, locale)}
                  </span>
                  {message.question && <p className="hint">{message.question}</p>}
                  <p>{message.body}</p>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="button button-small" onClick={() => onViewReceipt(open)}>
            {t("receiptView")}
          </button>
        </section>
      )}
    </div>
  );
}

/** The archive shelf: finished requests, searchable; past morning reports once the crew writes them. */
function ArchiveView({ requests, onViewReceipt }: Readonly<Pick<FeaturePanelsProps, "requests" | "onViewReceipt">>) {
  const { t } = useLanguage();
  const id = useId();
  const [query, setQuery] = useState("");
  const found = searchArchive(requests, query);
  return (
    <div className="stack">
      <h3 className="caps">{t("archiveReports")}</h3>
      <p className="hint">{t("reportEmpty")}</p>
      <h3 className="caps">{t("archiveDone")}</h3>
      <label className="field" htmlFor={`${id}-q`}>
        {t("archiveSearch")}
        <input id={`${id}-q`} className="input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {found.length === 0 && <p className="hint">{t("archiveNone")}</p>}
      <ul className="mine-list">
        {found.map((request) => (
          <li key={request.id} className="mine-item">
            <span className="request-number">{formatRequestNumber(request.requestNumber)}</span>
            <ProjectTag request={request} />
            <span className="mine-text">{textWithoutNotes(request.text)}</span>
            <button type="button" className="button button-small" onClick={() => onViewReceipt(request)}>
              {t("receiptView")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The analysis wall: the themes so far counted by kind and by product, a few example quotes per kind, and the latest
 * insight brief once the crew's analyst has written one (a clear empty state before either exists).
 */
export function ThemesView({ requests }: Readonly<Pick<FeaturePanelsProps, "requests">>) {
  const { t } = useLanguage();
  const [brief, setBrief] = useState<InsightBrief | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void loadInsightBrief().then((loaded) => {
      if (active) setBrief(loaded);
    });
    return () => {
      active = false;
    };
  }, []);
  const table = themeTable(requests);
  return (
    <div className="stack themes-view">
      {table.total === 0 ? <p className="hint">{t("themesEmpty")}</p> : <ThemeCounts table={table} />}
      <section className="stack" aria-label={t("themesBrief")}>
        <h3 className="caps">{t("themesBrief")}</h3>
        {brief === undefined && <p className="hint">{t("listLoading")}</p>}
        {brief === null && <p className="hint">{t("themesBriefEmpty")}</p>}
        {brief && <BriefView brief={brief} />}
      </section>
    </div>
  );
}

function BriefView({ brief }: Readonly<{ brief: InsightBrief }>) {
  const { t, locale } = useLanguage();
  return (
    <>
      {brief.createdAt && <p className="hint">{formatReceiptTime(brief.createdAt, locale)}</p>}
      {brief.themes.length > 0 && (
        <>
          <h4 className="caps">{t("themesBriefThemes")}</h4>
          <ul className="themes-brief">
            {brief.themes.map((theme) => (
              <li key={`${theme.projectId}:${theme.theme}`}>
                <strong>{theme.theme}</strong>
                {isProjectId(theme.projectId) && ` · ${projectById(theme.projectId).short[locale]}`} · {theme.count}
                {theme.quotes.map((said) => (
                  <q key={said} className="themes-quote">
                    {said}
                  </q>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
      {brief.insights.length > 0 && (
        <>
          <h4 className="caps">{t("themesInsights")}</h4>
          <ul>
            {brief.insights.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {brief.recommendations.length > 0 && (
        <>
          <h4 className="caps">{t("themesRecommendations")}</h4>
          <ol>
            {brief.recommendations.map((rec) => (
              <li key={rec.rank}>
                <strong>{rec.title}</strong>
                {rec.why && ` · ${rec.why}`}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}

function ThemeCounts({ table }: Readonly<{ table: ReturnType<typeof themeTable> }>) {
  const { t, locale } = useLanguage();
  const kinds = table.kinds.filter((kind) => table.byKind[kind] > 0);
  return (
    <>
    <table className="themes-table">
      <thead>
        <tr>
          <th scope="col">{t("themesKind")}</th>
          {table.projects.map((id) => (
            <th key={id} scope="col">
              {projectById(id).short[locale]}
            </th>
          ))}
          <th scope="col">{t("themesTotal")}</th>
        </tr>
      </thead>
      <tbody>
        {kinds.map((kind) => (
          <tr key={kind}>
            <th scope="row">{t(KIND_LABELS[kind])}</th>
            {table.projects.map((id) => (
              <td key={id}>{table.count[kind][id] ?? 0}</td>
            ))}
            <td>{table.byKind[kind]}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <section className="stack" aria-label={t("themesQuotes")}>
      <h3 className="caps">{t("themesQuotes")}</h3>
      <ul className="themes-quotes">
        {kinds.map((kind) => (
          <li key={kind}>
            <strong>{t(KIND_LABELS[kind])}</strong>
            {table.quotes[kind].map((said) => (
              <q key={said} className="themes-quote">
                {said}
              </q>
            ))}
          </li>
        ))}
      </ul>
    </section>
    </>
  );
}
