"use client";

import { EmptyState } from "./EmptyState";
import { useLanguage } from "./LanguageProvider";

/** The owner's admin room, still being fitted out. */
export function StudioView() {
  const { t } = useLanguage();
  return (
    <section className="panel page-panel studio" aria-labelledby="studio-title">
      <h2 id="studio-title" className="page-title">
        {t("studioTitle")} · {t("studioComingSoon")}
      </h2>
      <EmptyState
        art="creator"
        line={t("studioLine")}
        action={
          <a className="button" href="/inbox?view=dashboard">
            {t("viewDashboard")}
          </a>
        }
      />
    </section>
  );
}
