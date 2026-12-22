"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { bannerLine, myRequests, viewHref, type SideTab, type View } from "@/lib/dashboard";
import { deskHref, navigateTo } from "@/lib/navigate";
import type { IntakeRequest } from "@/lib/types";
import { prefetchEngine } from "@/lib/world3d/loadEngine";
import { webglAvailable } from "@/lib/world3d/support";
import { OWNER_SHEET } from "@/lib/world/manifest";
import { AppHeader } from "./AppHeader";
import { EmptyState } from "./EmptyState";
import { OfficeScene } from "./OfficeScene";
import { ReceiptDialog } from "./ReceiptDialog";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";
import { useSenderName } from "./useSenderName";
import { useAccount } from "./useAccount";
import { RequestCard } from "./requests/RequestCard";
import { Dashboard } from "./shell/Dashboard";
import { SidePanel } from "./shell/SidePanel";
import { ViewTabs } from "./shell/ViewTabs";
import { CtaButton } from "./ui/kit";
import { WorkshopWorld } from "./world/WorkshopWorld";
import { useVisitorLook } from "./world/useVisitorLook";

const NO_REQUESTS: readonly IntakeRequest[] = [];

type Support = "unknown" | "webgl" | "flat";

let support: Support | null = null;

/** Checked once per page load: WebGL draws the walkable workshop, without it the flat scene is shown. */
function getClientSupport(): Support {
  support ??= webglAvailable() ? "webgl" : "flat";
  return support;
}

// Start downloading the 3D engine as soon as this code runs in a browser that can draw it, before React has even
// hydrated the page; the world picks up the same download when it mounts.
if (typeof window !== "undefined" && getClientSupport() === "webgl") prefetchEngine();

function getServerSupport(): Support {
  return "unknown";
}

function subscribeNever(): () => void {
  return () => undefined;
}

interface SideRequestsProps {
  mine: readonly IntakeRequest[];
  name: string | null;
  onOpenDesk: () => void;
  onViewReceipt: (request: IntakeRequest) => void;
  onReplied: () => void;
}

/** The side panel's content: one big "投递需求" button to the desk, then the visitor's own requests as list cards. */
export function SideRequests({ mine, name, onOpenDesk, onViewReceipt, onReplied }: Readonly<SideRequestsProps>) {
  const { t } = useLanguage();
  return (
    <div className="side-requests">
      <CtaButton wide onClick={onOpenDesk}>
        {t("sideBringRequest")}
      </CtaButton>
      <p className="hint side-requests-line">{t("sideDeskLine")}</p>
      {name === null && <EmptyState art="visitor_1" line={t("dashMineNoName")} compact />}
      {name !== null && mine.length === 0 && <EmptyState art="triage" line={t("sideMineEmpty")} compact />}
      {mine.length > 0 && (
        <ul className="mp-list">
          {mine.map((request) => (
            <li key={request.id}>
              <RequestCard request={request} author={name} compact onReceipt={onViewReceipt} onReplied={onReplied} />
            </li>
          ))}
        </ul>
      )}
      <div className="side-requests-links">
        <a className="button button-small" href="/mine">
          {t("deskSeeMine")}
        </a>
        <a className="button button-small" href="/board">
          {t("boardOpen")}
        </a>
      </div>
    </div>
  );
}

interface InboxViewProps {
  /** The demo page the request is about (already checked), if the visitor came from one. */
  source?: string | null;
  /** The view named in the address (`?view=dashboard`). */
  initialView?: View;
  /** The owner's place mode for furniture (`?edit=1`). */
  editMode?: boolean;
}

export function InboxView({ source = null, initialView = "world", editMode = false }: Readonly<InboxViewProps>) {
  const { t } = useLanguage();
  const { state, refreshing, reload } = useRequests();
  const { name: localName } = useSenderName();
  const account = useAccount();
  // signed in to an account: the sender's name comes from it
  const name = account.user?.name ?? localName;
  const userId = account.user?.id ?? null;
  const { look, colors } = useVisitorLook();
  const detected = useSyncExternalStore(subscribeNever, getClientSupport, getServerSupport);
  const [failed, setFailed] = useState(false);
  /** Bumped by "重试 3D": a fresh world (and a fresh 12 s) after the flat page took over. */
  const [attempt, setAttempt] = useState(0);
  const [view, setViewState] = useState<View>(initialView);
  /** Switches the view and keeps the address in step (`?view=dashboard`), without a navigation. */
  const setView = useCallback((next: View) => {
    setViewState(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(window.history.state, "", viewHref(window.location.href, next));
    }
  }, []);
  const [collapsed, setCollapsed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const closeReceipt = useCallback(() => setReceipt(null), []);
  const openDesk = useCallback((topic?: "message") => navigateTo(deskHref(source, topic ?? null)), [source]);
  /** Opens the docked panel (the bottom sheet on phones) in the world view; "send" goes straight to the desk. */
  const openSide = useCallback(
    (tab: SideTab) => {
      if (tab === "send") {
        openDesk();
        return;
      }
      setView("world");
      setCollapsed(false);
      setSheetOpen(true);
    },
    [setView, openDesk],
  );
  const openMine = useCallback(() => navigateTo("/mine"), []);
  const showWorld = useCallback(() => setView("world"), [setView]);
  const showDashboard = useCallback(() => setView("dashboard"), [setView]);
  const fail = useCallback(() => setFailed(true), []);
  const retry3d = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  const sceneRequests = state.status === "ready" ? state.requests : NO_REQUESTS;
  // memoised so the world (React.memo) only re-renders when what it shows changes, never for panels or dialogs
  const mine = useMemo(() => myRequests(sceneRequests, name, userId), [sceneRequests, name, userId]);
  const banner = useMemo(() => bannerLine(mine, t), [t, mine]);
  const owner = account.user?.isOwner === true;
  const worldLook = owner ? OWNER_SHEET : (look ?? account.user?.look ?? "visitor_1");
  const worldColors = owner ? null : (colors ?? account.user?.lookColors ?? null);
  const mode: Support = failed ? "flat" : detected;
  const dashboard = view === "dashboard";

  // On the dashboard the world stays full size under the docked panels: a click on the world itself is "expand"
  // (the world view). Clicks on the panels never reach it (they are not inside the stage).
  useEffect(() => {
    const element = stageRef.current;
    if (!dashboard || !element) return;
    element.addEventListener("click", showWorld);
    return () => element.removeEventListener("click", showWorld);
  }, [dashboard, showWorld]);

  // What fills the world area: the walkable workshop; without WebGL the flat scene with the desk button and the list.
  let stage: ReactNode = null;
  if (mode === "flat") {
    stage = dashboard ? (
      <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
    ) : (
      <div className="flat-page stack">
        {failed && (
          <p className="notice flat-note" role="status">
            {t("worldFlatNote")} ·{" "}
            <button type="button" className="button button-link" onClick={retry3d}>
              {t("worldRetry3d")}
            </button>
          </p>
        )}
        <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
        <CtaButton wide onClick={() => openDesk()}>
          {t("flatDesk")}
        </CtaButton>
        <div className="flat-links">
          <a className="button button-small" href="/mine">
            {t("flatMine")}
          </a>
          <a className="button button-small" href="/board">
            {t("flatBoard")}
          </a>
        </div>
        <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
        <div className="sign-out">
          <SignOutButton />
        </div>
      </div>
    );
  } else if (mode === "webgl") {
    stage = (
      <WorkshopWorld
        key={attempt}
        requests={sceneRequests}
        look={worldLook}
        owner={owner}
        lookColors={worldColors}
        name={name}
        userId={userId}
        paused={receipt !== null}
        preview={dashboard}
        banner={banner}
        onOpenSide={openSide}
        onOpenDesk={openDesk}
        onOpenMine={openMine}
        onDashboard={showDashboard}
        onFailure={fail}
        editMode={editMode}
      />
    );
  } else {
    // before the browser has said whether it draws WebGL (the server's page, the first paint): the loading line already
    // fills the whole stage
    stage = (
      <section className="world">
        <div className="world-loading" role="status">
          <p>{t("worldLoading")}</p>
        </div>
      </section>
    );
  }

  const shellClasses = ["shell", `shell-${view}`, mode === "flat" ? "is-flat" : "", collapsed ? "side-collapsed" : ""];
  return (
    <div className="app">
      <AppHeader nav={<ViewTabs view={view} onView={setView} />} />
      <main className={shellClasses.filter(Boolean).join(" ")}>
        <h2 className="visually-hidden">{t("inboxTitle")}</h2>
        <div className="shell-stage" ref={stageRef}>
          {stage}
        </div>
        {dashboard && (
          <Dashboard
            requests={sceneRequests}
            name={name}
            userId={userId}
            onSend={() => openDesk()}
            onViewReceipt={setReceipt}
            onExpand={showWorld}
          />
        )}
        {mode === "webgl" && (
          <SidePanel
            hidden={dashboard}
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
            sheetOpen={sheetOpen}
            onSheetOpenChange={setSheetOpen}
          >
            <SideRequests mine={mine} name={name} onOpenDesk={() => openDesk()} onViewReceipt={setReceipt} onReplied={reload} />
          </SidePanel>
        )}
      </main>
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={closeReceipt} />}
    </div>
  );
}
