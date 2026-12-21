"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { bannerLine, myRequests, viewHref, type SideTab, type View } from "@/lib/dashboard";
import { deskHref, navigateTo } from "@/lib/navigate";
import { fill } from "@/lib/office/bubbles";
import type { IntakeRequest } from "@/lib/types";
import { webglAvailable } from "@/lib/world3d/support";
import { AppHeader } from "./AppHeader";
import { EmptyState } from "./EmptyState";
import { NamePrompt } from "./NamePrompt";
import { OfficeScene } from "./OfficeScene";
import { ReceiptDialog } from "./ReceiptDialog";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";
import { useSenderName } from "./useSenderName";
import { saveDisplayName, useAccount } from "./useAccount";
import { Dashboard } from "./shell/Dashboard";
import { SidePanel } from "./shell/SidePanel";
import { ViewTabs } from "./shell/ViewTabs";
import { WorkshopWorld } from "./world/WorkshopWorld";
import { WorldPanel } from "./world/WorldPanel";
import { useVisitorLook } from "./world/useVisitorLook";

const NO_REQUESTS: readonly IntakeRequest[] = [];

type Support = "unknown" | "webgl" | "flat";

let support: Support | null = null;

/** Checked once per page load: WebGL draws the walkable workshop, without it the flat scene is shown. */
function getClientSupport(): Support {
  support ??= webglAvailable() ? "webgl" : "flat";
  return support;
}

function getServerSupport(): Support {
  return "unknown";
}

function subscribeNever(): () => void {
  return () => undefined;
}

/** The one way in for anything new: the reception elf at the desk (a card in the panel and the flat page). */
function DeskCard({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const { t } = useLanguage();
  return (
    <section className="card desk-card" aria-label={t("deskTitle")}>
      <EmptyState
        art="triage"
        line={t("sideDeskLine")}
        action={
          <button type="button" className="button button-cta" onClick={onOpen}>
            {t("sideDeskButton")}
          </button>
        }
      />
    </section>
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
  const [view, setViewState] = useState<View>(initialView);
  /** Switches the view and keeps the address in step (`?view=dashboard`), without a navigation. */
  const setView = useCallback((next: View) => {
    setViewState(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(window.history.state, "", viewHref(window.location.href, next));
    }
  }, []);
  const [sideTab, setSideTab] = useState<SideTab>("requests");
  const [collapsed, setCollapsed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const closeReceipt = useCallback(() => setReceipt(null), []);
  const closeName = useCallback(() => setEditingName(false), []);
  /** Opens the docked panel (the bottom sheet on phones) on a tab, in the world view. */
  const openSide = useCallback(
    (tab: SideTab) => {
      setView("world");
      setSideTab(tab);
      setCollapsed(false);
      setSheetOpen(true);
    },
    [setView],
  );
  const openDesk = useCallback((topic?: "message") => navigateTo(deskHref(source, topic ?? null)), [source]);
  const openMine = useCallback(() => navigateTo("/mine"), []);
  /** After the name dialog: a signed-in account also saves the name it is called by. */
  const finishName = useCallback(
    (saved: string | null) => {
      setEditingName(false);
      if (saved !== null && account.user) {
        void saveDisplayName(saved).then((ok) => {
          if (ok) void account.refresh();
        });
      }
    },
    [account],
  );
  const showWorld = useCallback(() => setView("world"), [setView]);
  const showDashboard = useCallback(() => setView("dashboard"), [setView]);
  const fail = useCallback(() => setFailed(true), []);

  const sceneRequests = state.status === "ready" ? state.requests : NO_REQUESTS;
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

  // What fills the world area: the walkable workshop; without WebGL the flat scene with the desk card and the list.
  let stage: ReactNode = null;
  if (mode === "flat") {
    stage = dashboard ? (
      <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
    ) : (
      <div className="flat-page stack">
        <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
        <DeskCard onOpen={() => openDesk()} />
        <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
        <div className="sign-out">
          <SignOutButton />
        </div>
      </div>
    );
  } else if (mode === "webgl") {
    stage = (
      <WorkshopWorld
        requests={sceneRequests}
        look={look ?? account.user?.look ?? "visitor_1"}
        lookColors={colors ?? account.user?.lookColors ?? null}
        name={name}
        userId={userId}
        paused={receipt !== null || editingName}
        preview={dashboard}
        banner={bannerLine(sceneRequests, t, myRequests(sceneRequests, name, userId))}
        onViewReceipt={setReceipt}
        onOpenSide={openSide}
        onOpenDesk={openDesk}
        onOpenMine={openMine}
        onDashboard={showDashboard}
        onFailure={fail}
        editMode={editMode}
      />
    );
  }

  // the name chip is for visitors without an account; an account's name lives in the profile menu
  const nameChip =
    name === null || account.user ? null : (
      <button
        type="button"
        className="chip chip-button name-chip"
        aria-label={fill(t("nameChipLabel"), { name })}
        onClick={() => setEditingName(true)}
      >
        <span aria-hidden="true">✎ </span>
        {name}
      </button>
    );

  const shellClasses = ["shell", `shell-${view}`, mode === "flat" ? "is-flat" : "", collapsed ? "side-collapsed" : ""];
  return (
    <div className="app">
      <AppHeader nav={<ViewTabs view={view} onView={setView} />} chips={nameChip} />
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
            tab={sideTab}
            onTab={setSideTab}
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
            sheetOpen={sheetOpen}
            onSheetOpenChange={setSheetOpen}
            panels={{
              requests: (
                <>
                  <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
                  <div className="sign-out">
                    <SignOutButton />
                  </div>
                </>
              ),
              send: <DeskCard onOpen={() => openDesk()} />,
            }}
          />
        )}
      </main>
      {editingName && (
        <WorldPanel title={t("nameTitle")} onClose={closeName}>
          <NamePrompt startEditing initialName={name} onDone={finishName} />
        </WorldPanel>
      )}
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={closeReceipt} />}
    </div>
  );
}
