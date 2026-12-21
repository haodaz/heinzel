import Link from "next/link";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { FeedbackLink } from "./FeedbackLink";
import { LanguageSwitch } from "./LanguageSwitch";

interface SiteHeaderProps {
  locale: Locale;
  t: Translate;
}

export function SiteHeader({ locale, t }: Readonly<SiteHeaderProps>) {
  return (
    <header className="site-header">
      <div className="brand">
        <Link href="/" className="brand-name">
          {t("appName")}
        </Link>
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
            <Link href="/teacher">{t("navTeacher")}</Link>
          </li>
          <li>
            <Link href="/teacher/new">{t("navNew")}</Link>
          </li>
          <li>
            <Link href="/parent">{t("navParent")}</Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
