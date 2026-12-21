import Link from "next/link";
import type { ReactNode } from "react";
import { FeedbackLink } from "@/components/FeedbackLink";
import { ChaseArt, HeroLetter, TidyArt, VersionsArt } from "@/components/Illustrations";
import { LogoMark } from "@/components/LogoMark";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";

/** A sent notice with unread parents in several classes, to show the chase list. */
const DEMO_READS_NOTICE = "N039";
/** A class whose parents have plenty of notices. */
const DEMO_PARENT_CLASS = "P01-3-1";

interface Feature {
  key: string;
  art: ReactNode;
  title: MessageKey;
  text: MessageKey;
  href: string;
}

const FEATURES: Feature[] = [
  { key: "tidy", art: <TidyArt />, title: "featureTidyTitle", text: "featureTidyText", href: "/teacher/new" },
  { key: "versions", art: <VersionsArt />, title: "featureVersionsTitle", text: "featureVersionsText", href: "/teacher/new" },
  { key: "chase", art: <ChaseArt />, title: "featureChaseTitle", text: "featureChaseText", href: `/notices/${DEMO_READS_NOTICE}/reads` },
];

const TRY_STEPS: { key: MessageKey; href: string }[] = [
  { key: "tryStep1", href: "/teacher/new" },
  { key: "tryStep2", href: "/teacher/new" },
  { key: "tryStep3", href: `/notices/${DEMO_READS_NOTICE}/reads` },
  { key: "tryStep4", href: `/parent?class=${DEMO_PARENT_CLASS}` },
];

export default async function LandingPage() {
  const { t } = await getI18n();

  return (
    <div className="landing">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">{t("landingEyebrow")}</p>
          <h1 id="hero-title" className="hero-title">
            <LogoMark size={64} />
            <span>{t("appName")}</span>
          </h1>
          <p className="hero-promise">{t("landingPromise")}</p>
          <h2 className="for-whom-title">{t("landingForWhom")}</h2>
          <ul className="for-whom">
            <li>{t("landingForTeachers")}</li>
            <li>{t("landingForParents")}</li>
          </ul>
          <div className="cta-row">
            <Link href="/teacher/new" className="button primary big">
              {t("landingTryTidy")} →
            </Link>
            <Link href={`/parent?class=${DEMO_PARENT_CLASS}`} className="button big">
              {t("landingTryParent")}
            </Link>
          </div>
          <p className="fine-print">{t("demoRuleBased")}</p>
        </div>
        <HeroLetter />
      </section>

      <section aria-labelledby="features-title">
        <h2 id="features-title" className="section-title">
          {t("landingFeaturesTitle")}
        </h2>
        <ul className="feature-grid">
          {FEATURES.map((feature) => (
            <li key={feature.key} className="feature-card">
              {feature.art}
              <h3>{t(feature.title)}</h3>
              <p>{t(feature.text)}</p>
              <Link href={feature.href} className="feature-link">
                {t("featureGo")} <span aria-hidden="true">→</span>
                <span className="visually-hidden">: {t(feature.title)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="try-sheet" aria-labelledby="try-title">
        <h2 id="try-title" className="section-title">
          {t("landingTryTitle")}
        </h2>
        <ol className="try-list">
          {TRY_STEPS.map((step) => (
            <li key={step.key}>
              <Link href={step.href}>{t(step.key)}</Link>
            </li>
          ))}
          <li>
            <FeedbackLink>{t("tryStep5")}</FeedbackLink>
          </li>
        </ol>
      </section>

      <section className="feedback-card" aria-labelledby="feedback-title">
        <div>
          <h2 id="feedback-title">{t("landingFeedbackTitle")}</h2>
          <p>{t("landingFeedbackText")}</p>
        </div>
        <FeedbackLink className="button primary big">{t("feedbackButton")}</FeedbackLink>
      </section>
    </div>
  );
}
