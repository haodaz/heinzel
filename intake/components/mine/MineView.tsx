"use client";

import { useEffect, useState } from "react";
import { myRequests } from "@/lib/dashboard";
import { markNotificationsRead, type NotificationList } from "@/lib/notifications";
import { fill } from "@/lib/office/bubbles";
import { formatReceiptTime } from "@/lib/receipt";
import type { IntakeRequest } from "@/lib/types";
import { statusTone } from "@/lib/ui/statusTone";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { loadWantedNotifications } from "../profile/useProfile";
import { ReceiptDialog } from "../ReceiptDialog";
import { RequestCard } from "../requests/RequestCard";
import { CtaButton, FilterChips, Panel } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useAccount } from "../useAccount";
import { useRequests } from "../useRequests";
import { useSenderName } from "../useSenderName";

type MineFilter = "all" | "open" | "waiting" | "done";

function matches(request: IntakeRequest, filter: MineFilter): boolean {
  if (filter === "all") return true;
  const tone = statusTone(request.status);
  if (filter === "done") return tone === "done";
  if (filter === "waiting") return tone === "waiting";
  return tone !== "done" && tone !== "waiting";
}

/**
 * My requests, a full page in the framed look: the painted reception strip, the visitor's tickets as list cards
 * (opening to the timeline 提交 → 分诊 → 修理中 → 检查中 → 已上线 / 等好大壮, links, the thread with a reply box and quick
 * replies, the receipt), filter chips, and the notifications as a timeline beside them.
 */
export function MineView() {
  const { t } = useLanguage();
  const account = useAccount();
  const { name: localName } = useSenderName();
  const { state, reload } = useRequests();
  const name = account.user?.name ?? localName;
  const userId = account.user?.id ?? null;
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);
  const [notes, setNotes] = useState<NotificationList | null>(null);
  const [filter, setFilter] = useState<MineFilter>("all");

  useEffect(() => {
    if (userId === null) return;
    let active = true;
    void loadWantedNotifications().then((list) => {
      if (active) setNotes(list);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const mine = state.status === "ready" ? myRequests(state.requests, name, userId) : [];
  const shown = mine.filter((request) => matches(request, filter));
  const toDesk = (
    <CtaButton href="/desk" small>
      {t("mineGoDesk")}
    </CtaButton>
  );

  let body;
  if (state.status === "loading") {
    body = <p className="hint">{t("listLoading")}</p>;
  } else if (state.status === "error") {
    body = (
      <p className="notice notice-error" role="alert">
        {t("listFailed")}
      </p>
    );
  } else if (name === null) {
    body = <EmptyState art="visitor_1" line={t("mineNoName")} action={toDesk} />;
  } else if (mine.length === 0) {
    body = <EmptyState art="triage" line={t("mineEmpty")} action={toDesk} />;
  } else {
    body = (
      <>
        <FilterChips<MineFilter>
          label={t("mineFilterLabel")}
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: t("mineFilterAll") },
            { id: "open", label: t("mineFilterOpen") },
            { id: "waiting", label: t("mineFilterWaiting") },
            { id: "done", label: t("mineFilterDone") },
          ]}
        />
        {shown.length === 0 && <EmptyState art="analyst" line={t("mineFilterNone")} compact />}
        <ul className="mp-list">
          {shown.map((request) => (
            <li key={request.id}>
              <RequestCard request={request} author={name} defaultOpen={mine.length <= 3} onReceipt={setReceipt} onReplied={reload} />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <PageFrame
      scene="reception"
      icon="scroll"
      title={t("mineTitle")}
      subtitle={t("mineIntro")}
      actions={
        <CtaButton href="/desk" small>
          {t("sideBringRequest")}
        </CtaButton>
      }
    >
      <div className="mp-split mine-split">
        <Panel icon="scroll" title={mine.length > 0 ? fill(t("mineCount"), { count: mine.length }) : t("mineTitle")} lights>
          {body}
        </Panel>
        <Notifications
          list={notes}
          onReadAll={() => {
            void markNotificationsRead("all").then((ok) => {
              if (ok && notes) setNotes({ notifications: notes.notifications.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })), unread: 0 });
            });
          }}
        />
      </div>
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={() => setReceipt(null)} />}
    </PageFrame>
  );
}

function Notifications({ list, onReadAll }: Readonly<{ list: NotificationList | null; onReadAll: () => void }>) {
  const { t, locale } = useLanguage();
  const items = list?.notifications ?? [];
  return (
    <div id="notifications">
      <Panel
        icon="bell"
        title={t("mineNotifications")}
        collapsible
        actions={
          list && list.unread > 0 ? (
            <button type="button" className="button button-small" onClick={onReadAll}>
              {t("mineMarkRead")}
            </button>
          ) : null
        }
      >
        {items.length === 0 ? (
          <EmptyState art="reporter" line={t("mineNotificationsEmpty")} compact />
        ) : (
          <ol className="notes mp-timeline">
            {items.map((note) => (
              <li key={note.id} className={note.readAt ? "note" : "note is-unread"}>
                <strong>{note.title[locale]}</strong>
                {note.body[locale] && <p>{note.body[locale]}</p>}
                <span className="hint">{formatReceiptTime(note.createdAt, locale)}</span>
                {note.link && (
                  <a href={note.link} target="_blank" rel="noreferrer">
                    {note.link}
                  </a>
                )}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}
