import { AskBox } from "@/components/AskBox";
import { AskResult } from "@/components/AskResult";
import { answerQuestion, EXAMPLE_QUESTIONS, parseQuestion, suggestFollowUps, type AskAnswer } from "@/lib/ask";
import { latestTerm, loadDataset, type Dataset } from "@/lib/data";
import type { MessageKey, Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { getI18n } from "@/lib/i18n/server";
import { METRIC_LABELS } from "@/lib/labels";
import type { SearchParams } from "@/lib/query";

function intentLabel(answer: AskAnswer): MessageKey {
  const { intent, direction } = answer.question;
  if (intent === "trend") {
    return "askIntentTrend";
  }
  if (intent === "value") {
    return "askIntentValue";
  }
  if (intent === "rank") {
    return direction === "low" ? "askIntentRankLow" : "askIntentRankHigh";
  }
  return direction === "low" ? "askIntentChangeLow" : "askIntentChangeHigh";
}

function termLabel(answer: AskAnswer, dataset: Dataset, locale: Locale, t: Translate): string {
  if (answer.question.intent === "trend") {
    return t("askAllTerms");
  }
  if (answer.question.term !== undefined) {
    return answer.question.term.short[locale];
  }
  return t("askLatestTerm", { term: latestTerm(dataset)?.short[locale] ?? "–" });
}

interface ReadingProps {
  answer: AskAnswer;
  dataset: Dataset;
  locale: Locale;
  t: Translate;
}

/** The parsed question as labelled chips, so people can see what the rules picked up. */
function Reading({ answer, dataset, locale, t }: Readonly<ReadingProps>) {
  const { question } = answer;
  const grade = dataset.grades.find((item) => item.grade === question.grade);
  const items: Array<[MessageKey, string, boolean]> = [
    ["askReadSchool", question.school?.name[locale] ?? t("askAll"), question.school !== undefined],
    ["askReadGrade", grade?.name[locale] ?? t("askAll"), grade !== undefined],
    ["askReadSubject", question.subject?.name[locale] ?? t("askAll"), question.subject !== undefined],
    ["askReadTerm", termLabel(answer, dataset, locale, t), question.term !== undefined],
    ["askReadMetric", t(METRIC_LABELS[question.metric]), true],
    ["askReadIntent", t(intentLabel(answer)), true],
  ];
  return (
    <section className="reading" aria-labelledby="reading-title">
      <h2 id="reading-title" className="eyebrow">
        {t("askReadingTitle")}
      </h2>
      <dl>
        {items.map(([key, value, picked]) => (
          <div key={key} className={picked ? "reading-item is-picked" : "reading-item"}>
            <dt>{t(key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function AskPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, tag, t } = await getI18n();
  const dataset = loadDataset();
  const text = firstValue((await searchParams).q).slice(0, 120);
  const question = parseQuestion(text, dataset);
  const answer = question.understood ? answerQuestion(dataset, question) : undefined;
  const examples = EXAMPLE_QUESTIONS[locale];

  return (
    <div className="ask-page">
      <header className="page-head">
        <p className="eyebrow">{t("appEyebrow")}</p>
        <h1>{t("askTitle")}</h1>
        <p className="lead">{t("askLead")}</p>
      </header>
      <AskBox
        label={t("askLabel")}
        placeholder={t("askPlaceholder")}
        submit={t("askSubmit")}
        defaultValue={text}
        examples={answer === undefined ? examples : []}
        examplesLabel={t("landingExamples")}
      />
      <p className="ai-note">{t("aiDisclaimer")}</p>
      {text === "" && <p className="empty-state">{t("askEmpty")}</p>}
      {text !== "" && answer === undefined && (
        <p className="empty-state" role="status">
          {t("askNotUnderstood")}
        </p>
      )}
      {answer !== undefined && (
        <div className="ask-layout">
          <Reading answer={answer} dataset={dataset} locale={locale} t={t} />
          <AskResult
            answer={answer}
            dataset={dataset}
            followUps={suggestFollowUps(answer, dataset, locale)}
            locale={locale}
            tag={tag}
            t={t}
          />
        </div>
      )}
    </div>
  );
}
