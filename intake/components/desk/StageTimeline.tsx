"use client";

import type { Stage } from "@/lib/progress";
import { useLanguage } from "../LanguageProvider";

/** 提交 → 分诊 → 修理中 → 检查中 → 已上线 / 等好大壮, with the current stage marked. */
export function StageTimeline({ stages }: Readonly<{ stages: readonly Stage[] }>) {
  const { t } = useLanguage();
  return (
    <ol className="stages" aria-label={t("stagesLabel")}>
      {stages.map((stage) => (
        <li key={stage.id} className={`stage is-${stage.state}`} aria-current={stage.state === "current" ? "step" : undefined}>
          <span className="stage-dot" aria-hidden="true" />
          <span className="stage-label">{t(stage.label)}</span>
        </li>
      ))}
    </ol>
  );
}
