import Link from "next/link";
import type { ReactNode } from "react";
import { FeedbackLink } from "@/components/FeedbackLink";
import { HeroArt, MatchArt, SeatsArt, SignupArt } from "@/components/Illustrations";
import { LogoMark } from "@/components/Logo";
import { seatsLeft } from "@/lib/courses";
import { DATASET } from "@/lib/data";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";
import { EXAMPLE_HREF } from "@/lib/match";

const FEATURES: readonly { href: string; title: MessageKey; text: MessageKey; art: ReactNode; tone: string }[] = [
  { href: "/match", title: "featureMatchTitle", text: "featureMatchText", art: <MatchArt />, tone: "tone-sun" },
  { href: "/courses", title: "featureSeatsTitle", text: "featureSeatsText", art: <SeatsArt />, tone: "tone-grass" },
  { href: "/mine", title: "featureSignupTitle", text: "featureSignupText", art: <SignupArt />, tone: "tone-blue" },
];

const TRY_ITEMS: readonly MessageKey[] = ["homeTry1", "homeTry2", "homeTry3", "homeTry4", "homeTry5", "homeTry6"];

export default async function HomePage() {
  const { locale, tag, t } = await getI18n();
  const number = new Intl.NumberFormat(tag);
  const seats = DATASET.courses.flatMap((course) => course.slots).reduce((sum, slot) => sum + Math.max(0, seatsLeft(slot)), 0);
  const figures: [string, string][] = [
    [number.format(DATASET.courses.length), t("homeCourses")],
    [number.format(DATASET.schools.length), t("homeSchools")],
    [number.format(seats), t("homeSeats")],
    [number.format(DATASET.categories.length), t("homeCategories")],
  ];

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="sticker tone-tomato">{t("homeKicker")}</p>
          <h1 className="hero-name">
            <LogoMark size={64} />
            <span>{t("appName")}</span>
          </h1>
          <p className="hero-slogan">{t("homeTitle")}</p>
          <p className="hero-promise">{t("homePromise")}</p>
          <div className="cta-row">
            <Link href="/match" className="button primary big">
              {t("homeTryMatch")} →
            </Link>
            <Link href="/courses" className="button big">
              {t("homeTryCourses")}
            </Link>
          </div>
          <p className="small-print">
            <Link href={EXAMPLE_HREF}>{t("homeExample")}</Link> · <span className="demo-label">{t("demoRuleBased")}</span>
          </p>
        </div>
        <HeroArt />
      </section>

      <section className="stats" aria-labelledby="stats-title">
        <h2 id="stats-title" className="sticker tone-blue">
          {t("homeStats")} · {DATASET.term[locale]}
        </h2>
        <ul className="stat-list">
          {figures.map(([value, label]) => (
            <li key={label} className="stat">
              <span className="stat-value">{value}</span>
              <span className="stat-label">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="features-title">
        <h2 id="features-title" className="section-title">
          {t("homeFeaturesTitle")}
        </h2>
        <ul className="feature-grid">
          {FEATURES.map((feature) => (
            <li key={feature.href} className={`chunk feature ${feature.tone}`}>
              {feature.art}
              <h3>
                <Link href={feature.href}>{t(feature.title)}</Link>
              </h3>
              <p>{t(feature.text)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="try-panel chunk" aria-labelledby="try-title">
        <h2 id="try-title" className="section-title">
          {t("homeTryTitle")}
        </h2>
        <ol className="try-list">
          {TRY_ITEMS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
      </section>

      <section className="feedback-panel chunk tone-sun" aria-labelledby="feedback-title">
        <div>
          <h2 id="feedback-title">{t("homeFeedbackTitle")}</h2>
          <p>{t("homeFeedbackText")}</p>
        </div>
        <FeedbackLink className="button feedback-button big">{t("feedbackButton")}</FeedbackLink>
      </section>
    </>
  );
}
