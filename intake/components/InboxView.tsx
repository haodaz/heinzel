"use client";

import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import type { IntakeRequest } from "@/lib/types";
import type { VisitorLook } from "@/lib/world/manifest";
import { webglAvailable } from "@/lib/world3d/support";
import { NamePrompt } from "./NamePrompt";
import { OfficeScene } from "./OfficeScene";
import { ReceiptDialog } from "./ReceiptDialog";
import { RequestForm } from "./RequestForm";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";
import { useSenderName } from "./useSenderName";
import { LookPicker } from "./world/LookPicker";
import { WorkshopWorld } from "./world/WorkshopWorld";
import { WorldPanel } from "./world/WorldPanel";
import { useVisitorLook } from "./world/useVisitorLook";

const NO_REQUESTS: readonly IntakeRequest[] = [];

type Panel = "send" | "list" | "both";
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
}

export function InboxView({ source = null }: Readonly<InboxViewProps>) {
  const { t } = useLanguage();
  const { state, refreshing, reload } = useRequests();
  const { name } = useSenderName();
  const { look, saveLook } = useVisitorLook();
  const detected = useSyncExternalStore(subscribeNever, getClientSupport, getServerSupport);
  const [failed, setFailed] = useState(false);
  const [pickingLook, setPickingLook] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);

  const handleSubmitted = useCallback(
    (created: IntakeRequest | null) => {
      setPanel(null);
      reload();
      setReceipt(created);
    },
    [reload],
  );
  const closeReceipt = useCallback(() => setReceipt(null), []);
  const closePanel = useCallback(() => setPanel(null), []);
  const fail = useCallback(() => setFailed(true), []);
  const changeLook = useCallback(() => setPickingLook(true), []);
  const pickLook = useCallback(
    (next: VisitorLook) => {
      saveLook(next);
      setPickingLook(false);
    },
    [saveLook],
  );
  const viewReceiptFromPanel = useCallback((request: IntakeRequest) => {
    setPanel(null);
    setReceipt(request);
  }, []);

  const openForm = useCallback(() => setPanel("send"), []);

  const sceneRequests = state.status === "ready" ? state.requests : NO_REQUESTS;
  const mode: Support = failed ? "flat" : detected;
  // With the walkable workshop the room is the page: the form and list open in the panel (from the mail slot, an
  // elf, the List button or the skip link). Without WebGL, or before the name is given, they stay in the page.
  const formsInPage = mode === "flat" || name === null;

  // The walkable workshop comes after the team code and the name: first the look, then the room.
  let stage: ReactNode = null;
  if (mode === "flat") {
    stage = <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />;
  } else if (mode === "webgl" && name !== null && (look === null || pickingLook)) {
    stage = (
      <section className="world world-looks" aria-label={t("lookTitle")}>
        <LookPicker current={look} onPick={pickLook} />
        <p className="world-under">
          <button type="button" className="button button-link" onClick={openForm}>
            {t("worldSkip")}
          </button>
        </p>
      </section>
    );
  } else if (mode === "webgl" && name !== null && look !== null) {
    stage = (
      <WorkshopWorld
        requests={sceneRequests}
        look={look}
        paused={panel !== null || receipt !== null}
        onOpenPanel={setPanel}
        onChangeLook={changeLook}
        onFailure={fail}
      />
    );
  }

  return (
    <>
      {stage}
      <section className="stack inbox-body" aria-labelledby="inbox-title">
        <h2 id="inbox-title" className="visually-hidden">
          {t("inboxTitle")}
        </h2>
        <NamePrompt />
        {formsInPage && (
          <>
            <RequestForm source={source} onSubmitted={handleSubmitted} />
            <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
          </>
        )}
        <div className="sign-out">
          <SignOutButton />
        </div>
        {panel !== null && (
          <WorldPanel title={t(panel === "send" ? "panelSendTitle" : "panelListTitle")} onClose={closePanel}>
            {panel !== "list" && <RequestForm source={source} onSubmitted={handleSubmitted} />}
            {panel !== "send" && (
              <RequestList
                state={state}
                refreshing={refreshing}
                onRefresh={reload}
                onViewReceipt={viewReceiptFromPanel}
              />
            )}
          </WorldPanel>
        )}
        {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={closeReceipt} />}
      </section>
    </>
  );
}
