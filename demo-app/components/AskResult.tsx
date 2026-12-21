import Link from "next/link";
import { askHref } from "@/components/AskBox";
import { LineChart } from "@/components/charts/LineChart";
import { SignedBars } from "@/components/charts/SignedBars";
import { TableHead } from "@/components/TableHead";
import { queryLinkFor, type AskAnswer, type Breakdown, type Metric, type ParsedQuestion } from "@/lib/ask";
import type { Dataset, Term } from "@/lib/data";
import { formatNumber, formatPercent, formatScore, formatScoreChange } from "@/lib/format";
import type { MessageKey, Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { METRIC_LABELS } from "@/lib/labels";

interface AskResultProps {
  answer: AskAnswer;
  dataset: Dataset;
  followUps: readonly string[];
  locale: Locale;
  tag: string;
  t: Translate;
}

interface Context {
  answer: AskAnswer;
  dataset: Dataset;
  locale: Locale;
  tag: string;
  t: Translate;
}

const BREAKDOWN_WORDS: Record<Breakdown, MessageKey> = {
  school: "askBySchool",
  subject: "askBySubject",
  grade: "askByGrade",
  term: "askByTerm",
};

const BREAKDOWN_COLUMNS: Record<Breakdown, MessageKey> = {
  school: "askReadSchool",
  subject: "askReadSubject",
  grade: "askReadGrade",
  term: "askReadTerm",
};

/** A metric value for display; `signed` formats a change. */
function formatValue(metric: Metric, value: number | null | undefined, tag: string, signed = false): string {
  if (value === null || value === undefined) {
    return "–";
  }
  if (metric !== "average") {
    return formatPercent(value, tag, signed);
  }
  return signed ? formatScoreChange(value, tag) : formatScore(value, tag);
}

function gradeName(question: ParsedQuestion, dataset: Dataset, locale: Locale): string | undefined {
  return dataset.grades.find((grade) => grade.grade === question.grade)?.name[locale];
}

/** "2026春季三年级英语" / "Grade 3 English, Spring 2026"; the whole district when nothing narrows it. */
function scopeText(context: Context, term?: Term): string {
  const { answer, dataset, locale, t } = context;
  const parts = [answer.question.school?.name[locale], gradeName(answer.question, dataset, locale), answer.question.subject?.name[locale]];
  const named = parts.filter((part): part is string => part !== undefined);
  const core = named.length === 0 ? t("askWholeDistrict") : named.join(locale === "zh" ? "" : " ");
  if (term === undefined) {
    return core;
  }
  return locale === "zh" ? `${term.short.zh}${core}` : `${core}, ${term.short.en}`;
}

function metricWord(context: Context): string {
  const word = context.t(METRIC_LABELS[context.answer.question.metric]);
  return context.locale === "zh" ? word : word.toLowerCase();
}

function trendSentences(context: Context): string[] {
  const { answer, tag, t } = context;
  const metric = answer.question.metric;
  const first = answer.overallByTerm[0];
  const last = answer.overallByTerm.at(-1);
  const firstTerm = answer.terms[0];
  const lastTerm = answer.terms.at(-1);
  if (typeof first !== "number" || typeof last !== "number" || firstTerm === undefined || lastTerm === undefined) {
    return [t("askNoData")];
  }
  return [
    t("askAnswerTrend", {
      scope: scopeText(context),
      metric: metricWord(context),
      first: firstTerm.short[context.locale],
      firstValue: formatValue(metric, first, tag),
      last: lastTerm.short[context.locale],
      lastValue: formatValue(metric, last, tag),
      change: formatValue(metric, last - first, tag, true),
    }),
  ];
}

function changeSentences(context: Context): string[] {
  const { answer, tag, t, locale } = context;
  const top = answer.groups[0];
  if (answer.previousTerm === undefined && answer.term !== undefined) {
    return [t("askNoPrevious", { term: answer.term.short[locale] })];
  }
  if (top === undefined || answer.previousTerm === undefined || answer.term === undefined) {
    return [t("askNoData")];
  }
  const key = answer.question.direction === "low" ? "askAnswerFall" : "askAnswerRise";
  return [
    t(key, {
      previous: answer.previousTerm.short[locale],
      term: answer.term.short[locale],
      scope: scopeText(context),
      metric: metricWord(context),
      top: top.label[locale],
      value: formatValue(answer.question.metric, top.value, tag, true),
    }),
  ];
}

function rankSentences(context: Context): string[] {
  const { answer, tag, t, locale } = context;
  const top = answer.groups[0];
  const bottom = answer.groups.at(-1);
  if (top === undefined || bottom === undefined) {
    return [t("askNoData")];
  }
  const metric = answer.question.metric;
  return [
    t(answer.question.direction === "low" ? "askAnswerRankLow" : "askAnswerRankHigh", {
      scope: scopeText(context, answer.term),
      metric: metricWord(context),
      top: top.label[locale],
      value: formatValue(metric, top.value, tag),
      bottom: bottom.label[locale],
      bottomValue: formatValue(metric, bottom.value, tag),
    }),
  ];
}

function valueSentences(context: Context): string[] {
  const { answer, tag, t, locale } = context;
  if (answer.overall === null) {
    return [t("askNoData")];
  }
  const metric = answer.question.metric;
  const sentences = [
    t("askAnswerValue", { scope: scopeText(context, answer.term), metric: metricWord(context), value: formatValue(metric, answer.overall, tag) }),
  ];
  const top = answer.groups[0];
  const bottom = answer.groups.at(-1);
  if (answer.groups.length > 1 && top !== undefined && bottom !== undefined) {
    sentences.push(
      t("askAnswerSpread", {
        top: top.label[locale],
        topValue: formatValue(metric, top.value, tag),
        bottom: bottom.label[locale],
        bottomValue: formatValue(metric, bottom.value, tag),
      }),
    );
  }
  return sentences;
}

const SENTENCES = { trend: trendSentences, change: changeSentences, rank: rankSentences, value: valueSentences };

/** English templates may start with a lower-case metric word. */
function capitalize(sentence: string): string {
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

function hasData(answer: AskAnswer): boolean {
  return answer.question.intent === "trend" ? answer.terms.length > 0 : answer.groups.length > 0;
}

function TrendView({ context }: Readonly<{ context: Context }>) {
  const { answer, locale, tag, t } = context;
  const metric = answer.question.metric;
  const label = t(METRIC_LABELS[metric]);
  const values = answer.series.flatMap((line) => line.values.filter((value): value is number => value !== null));
  const lowest = Math.min(...values);
  const minimum = metric === "average" ? Math.max(0, Math.floor((lowest - 3) / 5) * 5) : Math.max(0, Math.floor((lowest - 0.03) * 20) / 20);
  const labels = answer.terms.map((term) => term.short[locale]);
  return (
    <>
      <LineChart
        title={t("askTrendChartTitle", { metric: metricWord(context) })}
        labels={labels}
        series={answer.series.map((line) => ({
          key: line.key,
          label: line.label?.[locale] ?? label,
          points: line.values.map((value) => ({ value: value ?? minimum, valueLabel: formatValue(metric, value, tag) })),
        }))}
        formatTick={(value) => (metric === "average" ? formatNumber(value, tag) : formatPercent(value, tag))}
        minimum={minimum}
      />
      <h3>{t("askTableTitle")}</h3>
      <div className="table-wrap">
        <table>
          <TableHead
            columns={[
              { label: t("askColTerm") },
              ...answer.series.map((line) => ({ label: line.label?.[locale] ?? label, numeric: true })),
            ]}
          />
          <tbody>
            {answer.terms.map((term, index) => (
              <tr key={term.code}>
                <td>{term.short[locale]}</td>
                {answer.series.map((line) => (
                  <td key={line.key} className="number">
                    {formatValue(metric, line.values[index], tag)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function GroupsView({ context }: Readonly<{ context: Context }>) {
  const { answer, locale, tag, t } = context;
  const { metric, intent } = answer.question;
  const signed = intent === "change";
  const breakdown = t(BREAKDOWN_WORDS[answer.breakdown]);
  const title =
    signed && answer.previousTerm !== undefined && answer.term !== undefined
      ? t("askChangeChartTitle", { metric: metricWord(context), breakdown, previous: answer.previousTerm.short[locale], term: answer.term.short[locale] })
      : t("askChartTitle", { metric: metricWord(context), breakdown });
  const highlight = intent === "value" ? undefined : answer.groups[0]?.key;
  return (
    <>
      <SignedBars
        title={title}
        highlight={highlight}
        bars={answer.groups.map((group) => ({
          key: group.key,
          label: group.label[locale],
          value: group.value,
          valueLabel: formatValue(metric, group.value, tag, signed),
        }))}
      />
      <h3>{t("askTableTitle")}</h3>
      <div className="table-wrap">
        <table>
          <TableHead
            columns={[
              { label: t("askColRank"), numeric: true },
              { label: t(BREAKDOWN_COLUMNS[answer.breakdown]) },
              { label: signed ? t("askColChange") : t(METRIC_LABELS[metric]), numeric: true },
            ]}
          />
          <tbody>
            {answer.groups.map((group, index) => (
              <tr key={group.key} className={group.key === highlight ? "is-answer" : undefined}>
                <td className="number">{index + 1}</td>
                <td>{group.label[locale]}</td>
                <td className="number">{formatValue(metric, group.value, tag, signed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The answer sentence, its chart, the table behind it, a link to the score query and follow-up questions. */
export function AskResult({ answer, dataset, followUps, locale, tag, t }: Readonly<AskResultProps>) {
  const context: Context = { answer, dataset, locale, tag, t };
  const sentences = SENTENCES[answer.question.intent](context).map(capitalize);
  return (
    <section className="ask-result" aria-labelledby="ask-answer-title">
      <div className="answer-card">
        <h2 id="ask-answer-title">
          <span className="answer-dot" aria-hidden="true" />
          {t("askAnswerTitle")}
        </h2>
        {sentences.map((sentence) => (
          <p key={sentence} className="answer-sentence">
            {sentence}
          </p>
        ))}
      </div>
      {hasData(answer) && (answer.question.intent === "trend" ? <TrendView context={context} /> : <GroupsView context={context} />)}
      {answer.matchCount > 0 && (
        <p className="ask-query-link">
          <Link href={queryLinkFor(answer, dataset)}>{t("askOpenQuery", { count: formatNumber(answer.matchCount, tag) })}</Link>
        </p>
      )}
      {followUps.length > 0 && (
        <nav className="follow-ups" aria-label={t("askFollowUps")}>
          <h3>{t("askFollowUps")}</h3>
          <ul>
            {followUps.map((question) => (
              <li key={question}>
                <Link href={askHref(question)} className="chip chip-follow">
                  {question}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  );
}
