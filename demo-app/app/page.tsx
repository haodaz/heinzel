import Link from "next/link";
import { AskBox, askHref } from "@/components/AskBox";
import { FeatureArt, type FeatureArtKind } from "@/components/FeatureArt";
import { FeedbackLink } from "@/components/FeedbackLink";
import { RadarLogo } from "@/components/RadarLogo";
import { answerQuestion, EXAMPLE_QUESTIONS, parseQuestion } from "@/lib/ask";
import { loadDataset } from "@/lib/data";
import { formatNumber, formatScoreChange } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";

interface Feature {
  kind: FeatureArtKind;
  title: MessageKey;
  text: MessageKey;
  href: string;
}

const FEATURES: readonly Feature[] = [
  { kind: "ask", title: "landingFeatureAskTitle", text: "landingFeatureAskText", href: "/ask" },
  { kind: "cockpit", title: "landingFeatureCockpitTitle", text: "landingFeatureCockpitText", href: "/overview" },
  { kind: "mine", title: "landingFeatureMineTitle", text: "landingFeatureMineText", href: "/query" },
];

const TESTER_STEPS: readonly MessageKey[] = ["landingTester1", "landingTester2", "landingTester3", "landingTester4"];

/** Where the blips sit on the radar, in percent of its size. */
const BLIP_SPOTS = [
  { left: 64, top: 24 },
  { left: 24, top: 38 },
  { left: 58, top: 70 },
];

export default async function LandingPage() {
  const { locale, tag, t } = await getI18n();
  const dataset = loadDataset();
  const tryQuestion = EXAMPLE_QUESTIONS[locale][0] ?? "";
  // The radar shows the real answer to the first example question: the three schools that gained most in maths.
  const gains = answerQuestion(dataset, parseQuestion(tryQuestion, dataset)).groups.slice(0, BLIP_SPOTS.length);

  return (
    <div className="landing">
      <section className="hero" aria-labelledby="landing-title">
        <div className="hero-copy">
          <p className="eyebrow">{t("landingKicker")}</p>
          <h1 id="landing-title" className="hero-title">
            <RadarLogo size={52} />
            <span>{t("appName")}</span>
          </h1>
          <p className="hero-promise">{t("landingPromise")}</p>
          <p className="lead">{t("landingLead")}</p>
          <p className="audience">{t("landingAudience")}</p>
          <AskBox
            large
            label={t("landingAskLabel")}
            placeholder={t("askPlaceholder")}
            submit={t("askSubmit")}
            examples={EXAMPLE_QUESTIONS[locale]}
            examplesLabel={t("landingExamples")}
          />
          <p className="ai-note">{t("aiDisclaimer")}</p>
          <div className="hero-actions">
            <Link href={askHref(tryQuestion)} className="button button-glow">
              {t("landingTry")}
            </Link>
            <Link href="/overview" className="button button-ghost">
              {t("landingCockpit")}
            </Link>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="radar">
            <div className="radar-sweep" />
            {gains.map((group, index) => (
              <span
                key={group.key}
                className={`blip blip-${index}`}
                style={{ left: `${BLIP_SPOTS[index]?.left ?? 50}%`, top: `${BLIP_SPOTS[index]?.top ?? 50}%` }}
              >
                <span className="blip-label">
                  {group.label[locale]} <strong>{formatScoreChange(group.value, tag)}</strong>
                </span>
              </span>
            ))}
          </div>
          <dl className="hero-stats">
            <div>
              <dt>{t("landingStatSchools")}</dt>
              <dd>{formatNumber(dataset.schools.length, tag)}</dd>
            </div>
            <div>
              <dt>{t("landingStatRecords")}</dt>
              <dd>{formatNumber(dataset.scores.length, tag)}</dd>
            </div>
            <div>
              <dt>{t("landingStatComments")}</dt>
              <dd>{formatNumber(dataset.feedback.length, tag)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="landing-features">
        <h2 id="landing-features" className="section-title">
          {t("landingFeaturesTitle")}
        </h2>
        <ul className="feature-grid">
          {FEATURES.map((feature) => (
            <li key={feature.kind} className="feature-card">
              <FeatureArt kind={feature.kind} />
              <h3>
                <Link href={feature.href}>{t(feature.title)}</Link>
              </h3>
              <p>{t(feature.text)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="tester-panel" aria-labelledby="landing-tester">
        <h2 id="landing-tester" className="section-title">
          {t("landingTesterTitle")}
        </h2>
        <ol className="tester-steps">
          {TESTER_STEPS.map((step) => (
            <li key={step}>{t(step)}</li>
          ))}
        </ol>
        <p className="tester-actions">
          <Link href={askHref(tryQuestion)} className="button button-glow">
            {t("landingTry")}
          </Link>
          <FeedbackLink className="button button-ghost">{t("landingFeedback")}</FeedbackLink>
        </p>
      </section>
    </div>
  );
}
