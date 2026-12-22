import Link from "next/link";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { FeedbackLink } from "./FeedbackLink";
import { LanguageSwitch } from "./LanguageSwitch";
import { NavLink } from "./NavLink";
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
            <NavLink href="/">{t("navHome")}</NavLink>
          </li>
          <li>
            <NavLink href="/overview">{t("navOverview")}</NavLink>
          </li>
          <li>
            <NavLink href="/ask">
              <span aria-hidden="true">✦ </span>
              {t("navAsk")}
            </NavLink>
          </li>
          <li>
            <NavLink href="/query">{t("navQuery")}</NavLink>
          </li>
          {ANALYSES.map((entry) => (
            <li key={entry.slug}>
              <NavLink href={analysisHref(entry)}>{t(entry.titleKey)}</NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
