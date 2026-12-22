"use client";

import type { IntentSection } from "@/lib/ownerIntent";
import { fill } from "@/lib/office/bubbles";
import { formatReceiptTime } from "@/lib/receipt";
import { EmptyState } from "./EmptyState";
import { useLanguage } from "./LanguageProvider";

export interface StudioIntent {
  title: string;
  intro: string;
  sections: IntentSection[];
  /** When the note was last changed (ISO), or null. */
  updatedAt: string | null;
}

/** The owner's admin room: 好大壮's product intent as the Requirements elf and the night crew read it. */
export function StudioView({ intent }: Readonly<{ intent: StudioIntent | null }>) {
  const { t, locale } = useLanguage();
  return (
    <section className="panel page-panel studio" aria-labelledby="studio-title">
      <h2 id="studio-title" className="page-title">
        {t("studioIntentTitle")}
      </h2>
      <p className="hint studio-used-by">{t("studioIntentUsedBy")}</p>
      {intent === null ? (
        <EmptyState art="creator" line={t("studioIntentMissing")} />
      ) : (
        <article className="intent-paper">
          {intent.updatedAt && (
            <p className="intent-updated">{fill(t("studioIntentUpdated"), { time: formatReceiptTime(intent.updatedAt, locale) })}</p>
          )}
          {intent.title && <h3 className="intent-title">{intent.title}</h3>}
          {intent.intro && <p className="intent-intro">{intent.intro}</p>}
          {intent.sections.map((section) => (
            <section key={section.heading} className="intent-section" aria-label={section.heading}>
              <h4>{section.heading}</h4>
              <ul>
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          ))}
        </article>
      )}
    </section>
  );
}
