"use client";

import { useState, type CSSProperties } from "react";
import { myRequests } from "@/lib/dashboard";
import { projectSummaries } from "@/lib/projectPages";
import { PRODUCTS, projectById, type ProjectId } from "@/lib/projects";
import { formatRequestNumber } from "@/lib/receipt";
import { STATUS_MESSAGES } from "@/lib/status";
import type { IntakeRequest } from "@/lib/types";
import { statusTone } from "@/lib/ui/statusTone";
import { boardColumns } from "@/lib/world/board";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { ProjectTag } from "../ProjectTag";
import { ReceiptDialog } from "../ReceiptDialog";
import { RequestCard, splitText } from "../requests/RequestCard";
import { CtaButton, FilterChips, Initials, Panel, StatusDot } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useAccount } from "../useAccount";
import { useRequests } from "../useRequests";
import { useSenderName } from "../useSenderName";
import { useSelection } from "./useSelection";

type ProjectFilter = ProjectId | "all";

/** A card on the board: initials, @sender, number, the first line and a status dot. */
function BoardCard({ request, selected, onSelect }: Readonly<{ request: IntakeRequest; selected: boolean; onSelect: () => void }>) {
  const { t } = useLanguage();
  return (
    <article className={`mp-card board-card-mp${selected ? " is-selected" : ""}`}>
      <button type="button" className="mp-card-head" aria-pressed={selected} onClick={onSelect}>
        <Initials name={request.sender} size={30} />
        <span className="mp-card-main">
          <span className="mp-card-top">
            <span className="mp-card-name">@{request.sender}</span>
            <span className="mp-chip mp-chip-gold">{formatRequestNumber(request.requestNumber)}</span>
          </span>
          <span className="mp-card-title">{splitText(request.text).title}</span>
          <span className="board-card-foot">
            <ProjectTag request={request} />
            <StatusDot tone={statusTone(request.status)} label={t(STATUS_MESSAGES[request.status])} />
          </span>
        </span>
      </button>
    </article>
  );
}

/**
 * The project board as a full page: product filter tabs, the columns (新信 → 分诊中 → 修理中 → 检查中 → 等好大壮 →
 * 完成, and 留言) with list cards; a card opens its detail beside the board (text, timeline, links, thread, receipt),
 * kept in the address as ?card=HZ-0007.
 */
export function BoardView({ initialCard = null }: Readonly<{ initialCard?: string | null }>) {
  const { t, locale } = useLanguage();
  const { state, reload } = useRequests();
  const account = useAccount();
  const { name: localName } = useSenderName();
  const name = account.user?.name ?? localName;
  const [project, setProject] = useState<ProjectFilter>("all");
  const [selected, select] = useSelection("card", initialCard);
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);

  const requests = state.status === "ready" ? state.requests : [];
  const mine = new Set(myRequests(requests, name, account.user?.id ?? null).map((r) => r.id));
  const columns = boardColumns(requests, project === "all" ? null : project);
  const open = requests.find((r) => formatRequestNumber(r.requestNumber) === selected) ?? null;

  let board;
  if (state.status === "loading") board = <p className="hint">{t("listLoading")}</p>;
  else if (state.status === "error")
    board = (
      <p className="notice notice-error" role="alert">
        {t("listFailed")}
      </p>
    );
  else if (requests.length === 0)
    board = <EmptyState art="triage" line={t("emptyBoard")} action={<CtaButton href="/desk" small>{t("mineGoDesk")}</CtaButton>} />;
  else
    board = (
      <div className="board-cols">
        {columns.map(({ column, cards }) => (
          <section key={column.id} className={`board-col board-col-${column.id}`} aria-label={column.label[locale]}>
            <h3 className="board-col-head">
              <span>{column.label[locale]}</span>
              <span className="count">{cards.length}</span>
            </h3>
            {cards.length === 0 ? (
              <p className="hint board-col-empty">{t("boardColumnEmpty")}</p>
            ) : (
              <ul className="mp-list">
                {cards.map((card) => {
                  const id = formatRequestNumber(card.request.requestNumber);
                  return (
                    <li key={card.request.id}>
                      <BoardCard request={card.request} selected={selected === id} onSelect={() => select(selected === id ? null : id)} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    );

  return (
    <PageFrame
      scene="board"
      icon="board"
      title={t("pageBoard")}
      subtitle={t("boardSubtitle")}
      actions={
        <CtaButton href="/desk" small>
          {t("sideBringRequest")}
        </CtaButton>
      }
    >
      <FilterChips<ProjectFilter>
        label={t("boardFilter")}
        value={project}
        onChange={setProject}
        options={[
          { id: "all", label: t("boardAll") },
          ...[...PRODUCTS.map((p) => p.id), "other" as const].map((id) => ({ id, label: projectById(id).short[locale], color: projectById(id).color })),
        ]}
      />
      <nav className="board-projects" aria-label={t("pageProjects")}>
        {projectSummaries(requests).map(({ project: p, counts }) => (
          <a key={p.id} className="project-tag board-project-link" href={`/projects/${p.id}`} style={{ "--tag": p.color } as CSSProperties}>
            {p.short[locale]}
            <span className="board-project-count">{counts.total}</span>
            <span className="visually-hidden"> · {t("boardProjectPage")}</span>
            <span aria-hidden="true"> ›</span>
          </a>
        ))}
      </nav>
      <div className={`board-layout${open ? " has-detail" : ""}`}>
        <Panel icon="board" title={t("boardColumns")} lights>
          {board}
        </Panel>
        {open && (
          <Panel
            icon="scroll"
            title={formatRequestNumber(open.requestNumber)}
            actions={
              <button type="button" className="button button-small" onClick={() => select(null)}>
                {t("panelClose")}
              </button>
            }
          >
            <RequestCard key={open.id} request={open} author={mine.has(open.id) ? name : null} defaultOpen onReceipt={setReceipt} onReplied={reload} />
          </Panel>
        )}
      </div>
      {selected && !open && state.status === "ready" && <EmptyState art="analyst" line={t("boardCardMissing")} compact />}
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={() => setReceipt(null)} />}
    </PageFrame>
  );
}
