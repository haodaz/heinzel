"use client";

import { useId, useMemo, useState } from "react";
import { SAMPLE_DRAFT } from "@/lib/sampleDraft";
import { useStoredValue } from "@/lib/storage";
import { tidyDraft, type TidyResult } from "@/lib/tidy";
import { EmptyState } from "./EmptyState";
import { DRAFT_KEY, parseDraft } from "./NoticeDraftForm";

export type TidyLabel =
  | "title"
  | "intro"
  | "sample"
  | "run"
  | "emptyTitle"
  | "empty"
  | "ready"
  | "stale"
  | "summary"
  | "bigType"
  | "english"
  | "keptInChinese"
  | "noPoints"
  | "demo";

interface TidyPanelProps {
  firstSchool: string;
  labels: Record<TidyLabel, string>;
}

interface Source {
  title: string;
  body: string;
}

function TidyOutput({ result, labels }: Readonly<{ result: TidyResult; labels: Record<TidyLabel, string> }>) {
  return (
    <div className="tidy-output">
      <section className="tidy-card tidy-summary-card" aria-label={labels.summary}>
        <h3>{labels.summary}</h3>
        {result.summary.length > 0 ? (
          <ol className="tidy-summary">
            {result.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        ) : (
          <p className="hint">{labels.noPoints}</p>
        )}
      </section>
      <section className="tidy-card big-type-card" aria-label={labels.bigType}>
        <h3>{labels.bigType}</h3>
        <div className="big-type" lang="zh-CN">
          {result.bigType.map((line) => (
            <p key={`${line.label ?? ""}${line.text}`}>
              {line.label && <strong>{line.label}：</strong>}
              {line.text}
            </p>
          ))}
        </div>
      </section>
      <section className="tidy-card english-card" aria-label={labels.english}>
        <h3>{labels.english}</h3>
        <div className="english-letter" lang="en">
          {result.english.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        {result.english.keptInChinese.length > 0 && (
          <>
            <p className="hint">{labels.keptInChinese}</p>
            <ul className="kept-in-chinese" lang="zh-CN">
              {result.english.keptInChinese.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

/** "一键整理 / Tidy up" beside the new-notice form: reads the same saved draft and turns it into three versions. */
export function TidyPanel({ firstSchool, labels }: Readonly<TidyPanelProps>) {
  const headingId = useId();
  const [stored, save] = useStoredValue(DRAFT_KEY);
  const [source, setSource] = useState<Source | null>(null);
  const draft = parseDraft(stored, firstSchool);
  const result = useMemo(() => (source ? tidyDraft(source.body, source.title) : null), [source]);
  const hasBody = draft.body.trim() !== "";
  const stale = source !== null && (source.body !== draft.body || source.title !== draft.title);

  function fillSample() {
    save(JSON.stringify({ ...draft, title: SAMPLE_DRAFT.title, body: SAMPLE_DRAFT.body }));
    setSource({ title: SAMPLE_DRAFT.title, body: SAMPLE_DRAFT.body });
  }

  return (
    <section className="tidy-panel" aria-labelledby={headingId}>
      <div className="tidy-head">
        <h2 id={headingId}>
          <span className="spark" aria-hidden="true">
            ✦
          </span>{" "}
          {labels.title}
        </h2>
        <p className="fine-print">{labels.demo}</p>
      </div>
      <p className="hint">{labels.intro}</p>
      <div className="actions">
        <button type="button" onClick={fillSample}>
          {labels.sample}
        </button>
        <button type="button" className="primary" disabled={!hasBody} onClick={() => setSource({ title: draft.title, body: draft.body })}>
          {labels.run}
        </button>
      </div>
      {stale && (
        <p className="notice" role="status">
          {labels.stale}
        </p>
      )}
      {result && <TidyOutput result={result} labels={labels} />}
      {!result && <EmptyState title={hasBody ? labels.ready : labels.emptyTitle}>{!hasBody && <p className="hint">{labels.empty}</p>}</EmptyState>}
    </section>
  );
}
