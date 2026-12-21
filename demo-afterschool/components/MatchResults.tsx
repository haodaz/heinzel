import Link from "next/link";
import { slotLabel } from "@/lib/courses";
import { schoolByCode } from "@/lib/data";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { SCORE, matchReason, type MatchRequest, type Suggestion } from "@/lib/match";
import { KindIcon } from "./KindIcon";

interface MatchResultsProps {
  suggestions: readonly Suggestion[];
  request: MatchRequest;
  locale: Locale;
  t: Translate;
}

/** The ranked picks: rank, kind, course, slot, the template reason, the score and a sign-up link. */
export function MatchResults({ suggestions, request, locale, t }: Readonly<MatchResultsProps>) {
  return (
    <section className="match-results" aria-labelledby="results-title">
      <div className="results-head">
        <h2 id="results-title">{t("matchFound", { count: suggestions.length })}</h2>
        <p className="sticker tone-blue demo-label">{t("demoRuleBased")}</p>
      </div>
      <details className="how">
        <summary>{t("matchHow")}</summary>
        <p>{t("matchHowText", SCORE)}</p>
        <p className="hint">{t("demoRuleBasedNote")}</p>
      </details>
      <ol className="pick-list">
        {suggestions.map((suggestion, position) => (
          <li key={suggestion.course.id} className="chunk pick">
            <p className="pick-rank">{t("matchRank", { rank: position + 1 })}</p>
            <KindIcon kind={suggestion.course.category} size={48} />
            <div className="pick-body">
              <h3>{suggestion.course.name[locale]}</h3>
              <p className="hint">
                {schoolByCode(suggestion.course.school)?.name[locale]} · {slotLabel(suggestion.slot, locale)}
              </p>
              <p className="pick-reason">{matchReason(suggestion, request, locale)}</p>
            </div>
            <p className="pick-score">
              <span className="pick-score-label">{t("matchScore")}</span>
              <span className="pick-score-value">{t("matchScoreValue", { score: suggestion.score })}</span>
            </p>
            <Link className="button primary pick-signup" href={`/signup?slot=${suggestion.slot.id}`}>
              {t("matchSignUp")}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
