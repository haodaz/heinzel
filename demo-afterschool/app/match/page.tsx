import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { MatchForm } from "@/components/MatchForm";
import { MatchResults } from "@/components/MatchResults";
import { WeekPlan } from "@/components/WeekPlan";
import type { SearchParams } from "@/lib/courses";
import { DATASET } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";
import { isReady, parseMatchRequest, planWeek, suggestCourses } from "@/lib/match";

export default async function MatchPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, t } = await getI18n();
  const request = parseMatchRequest(await searchParams, DATASET);
  const suggestions = suggestCourses(DATASET.courses, request);

  let results = <EmptyState title={t("matchStartTitle")} text={t("matchStartText")} />;
  if (isReady(request) && suggestions.length === 0) {
    results = (
      <EmptyState title={t("matchNoneTitle")} text={t("matchNoneText")}>
        <Link href="/courses" className="button">
          {t("homeTryCourses")}
        </Link>
      </EmptyState>
    );
  } else if (suggestions.length > 0) {
    results = (
      <>
        <MatchResults suggestions={suggestions} request={request} locale={locale} t={t} />
        <WeekPlan planned={planWeek(suggestions)} locale={locale} t={t} />
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <h1>{t("matchTitle")}</h1>
        <p className="lead">{t("matchLead")}</p>
        <p className="small-print">
          <span className="demo-label">{t("demoRuleBased")}</span> · {t("demoRuleBasedNote")}
        </p>
      </div>
      <div className="match-layout">
        <MatchForm request={request} locale={locale} t={t} />
        <div className="match-output">{results}</div>
      </div>
    </>
  );
}
