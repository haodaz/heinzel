import Link from "next/link";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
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
        <LanguageSwitch locale={locale} label={t("languageLabel")} />
      </div>
      <nav aria-label={t("appName")}>
        <ul>
          <li>
            <Link href="/">{t("navHome")}</Link>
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
