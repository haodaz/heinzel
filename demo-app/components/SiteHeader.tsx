import Link from "next/link";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { FeedbackLink } from "./FeedbackLink";
import { LanguageSwitch } from "./LanguageSwitch";
import { RadarLogo } from "./RadarLogo";

interface SiteHeaderProps {
  locale: Locale;
  t: Translate;
}

export function SiteHeader({ locale, t }: Readonly<SiteHeaderProps>) {
  return (
    <header className="site-header">
      <div className="brand">
        <div className="brand-mark">
          <RadarLogo />
          <div>
            <Link href="/" className="brand-name">
              {t("appName")}
            </Link>
            <span className="brand-eyebrow" data-testid="brand-eyebrow">{t("appEyebrow")}</span>
          </div>
        </div>
        <div className="header-actions">
          <FeedbackLink className="button feedback-button">{t("feedbackButton")}</FeedbackLink>
          <LanguageSwitch locale={locale} label={t("languageLabel")} />
        </div>
      </div>
      <nav aria-label={t("appName")}>
        <ul>
          <li>
            <Link href="/">{t("navHome")}</Link>
          </li>
          <li>
            <Link href="/overview">{t("navOverview")}</Link>
          </li>
          <li>
            <Link href="/ask" className="nav-ask">
              <span aria-hidden="true">✦ </span>
              {t("navAsk")}
            </Link>
          </li>
          <li>
            <Link href="/query">{t("navQuery")}</Link>
          </li>
          {ANALYSES.map((entry) => (
            <li key={entry.slug}>
              <Link href={analysisHref(entry)}>{t(entry.titleKey)}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
