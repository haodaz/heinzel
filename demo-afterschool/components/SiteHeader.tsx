import Link from "next/link";
import type { MessageKey, Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { FeedbackLink } from "./FeedbackLink";
import { LanguageSwitch } from "./LanguageSwitch";
import { LogoMark } from "./Logo";

interface SiteHeaderProps {
  locale: Locale;
  t: Translate;
}

const NAV: readonly { href: string; label: MessageKey }[] = [
  { href: "/", label: "navHome" },
  { href: "/match", label: "navMatch" },
  { href: "/courses", label: "navCourses" },
  { href: "/mine", label: "navMine" },
];

export function SiteHeader({ locale, t }: Readonly<SiteHeaderProps>) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="brand-name">
          <LogoMark size={40} />
          <span>{t("appName")}</span>
        </Link>
        <nav aria-label={t("navLabel")}>
          <ul>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={item.href === "/match" ? "nav-match" : undefined}>
                  {t(item.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="header-actions">
          <FeedbackLink className="button feedback-button">{t("feedbackButton")}</FeedbackLink>
          <LanguageSwitch locale={locale} label={t("languageLabel")} />
        </div>
      </div>
    </header>
  );
}
