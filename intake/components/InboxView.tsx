"use client";

import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { bannerLine, viewHref, type SideTab, type View } from "@/lib/dashboard";
import { fill } from "@/lib/office/bubbles";
import type { IntakeRequest } from "@/lib/types";
import type { VisitorLook } from "@/lib/world/manifest";
import { webglAvailable } from "@/lib/world3d/support";
import { AppHeader } from "./AppHeader";
import { NamePrompt } from "./NamePrompt";
import { OfficeScene } from "./OfficeScene";
import { ReceiptDialog } from "./ReceiptDialog";
import { RequestForm } from "./RequestForm";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";
import { useSenderName } from "./useSenderName";
import { Dashboard } from "./shell/Dashboard";
import { SidePanel } from "./shell/SidePanel";
import { ViewTabs } from "./shell/ViewTabs";
import { LookPicker } from "./world/LookPicker";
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
  const { name } = useSenderName();
  const { look, saveLook } = useVisitorLook();
  const detected = useSyncExternalStore(subscribeNever, getClientSupport, getServerSupport);
  const [failed, setFailed] = useState(false);
  const [pickingLook, setPickingLook] = useState(false);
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

  const handleSubmitted = useCallback(
    (created: IntakeRequest | null) => {
      setSideTab("requests");
      reload();
      setReceipt(created);
    },
    [reload],
  );
  const closeReceipt = useCallback(() => setReceipt(null), []);
  const closeName = useCallback(() => setEditingName(false), []);
  /** Opens the docked panel (the bottom sheet on phones) on a tab, in the world view. */
  const openSide = useCallback((tab: SideTab) => {
    setView("world");
    setSideTab(tab);
    setCollapsed(false);
    setSheetOpen(true);
  }, [setView]);
  const openForm = useCallback(() => openSide("send"), [openSide]);
  const showWorld = useCallback(() => setView("world"), [setView]);
  const showDashboard = useCallback(() => setView("dashboard"), [setView]);
  const fail = useCallback(() => setFailed(true), []);
  const changeLook = useCallback(() => setPickingLook(true), []);
  const pickLook = useCallback(
    (next: VisitorLook) => {
      saveLook(next);
      setPickingLook(false);
    },
    [saveLook],
  );

  const sceneRequests = state.status === "ready" ? state.requests : NO_REQUESTS;
  const mode: Support = failed ? "flat" : detected;
  const preview = view === "dashboard";

  // What fills the world area: the walkable workshop after the name and the look; without WebGL the flat scene
  // with the form and list under it (a plain page, as before).
  let stage: ReactNode = null;
  if (mode === "flat") {
    stage = preview ? (
      <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
    ) : (
      <div className="flat-page stack">
        <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
        <NamePrompt />
        <RequestForm source={source} onSubmitted={handleSubmitted} />
        <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
        <div className="sign-out">
          <SignOutButton />
        </div>
      </div>
    );
  } else if (mode === "webgl" && name === null) {
    stage = (
      <div className="world world-intro">
        <NamePrompt />
      </div>
    );
  } else if (mode === "webgl" && (look === null || pickingLook)) {
    stage = (
      <section className="world world-intro" aria-label={t("lookTitle")}>
        <div className="panel world-looks">
          <LookPicker current={look} onPick={pickLook} />
        </div>
      </section>
    );
  } else if (mode === "webgl" && look !== null) {
    stage = (
      <WorkshopWorld
        requests={sceneRequests}
        look={look}
        paused={receipt !== null || editingName}
        preview={preview}
        banner={bannerLine(sceneRequests, t)}
        onOpenSide={openSide}
        onDashboard={showDashboard}
        onEnter={showWorld}
        onChangeLook={changeLook}
        onFailure={fail}
        editMode={editMode}
      />
    );
  }

  const nameChip =
    name === null ? null : (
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
        {preview && (
          <Dashboard requests={sceneRequests} name={name} onSend={openForm} onViewReceipt={setReceipt} />
        )}
        <div className="shell-stage">{stage}</div>
        {mode === "webgl" && (
          <SidePanel
            hidden={preview}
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
              send: <RequestForm source={source} onSubmitted={handleSubmitted} />,
            }}
          />
        )}
      </main>
      {editingName && (
        <WorldPanel title={t("nameTitle")} onClose={closeName}>
          <NamePrompt startEditing onDone={closeName} />
        </WorldPanel>
      )}
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={closeReceipt} />}
    </div>
  );
}
