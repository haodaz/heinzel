import type { Translate } from "@/lib/i18n/dictionary";
import { FeedbackLink } from "./FeedbackLink";
import { LogoMark } from "./Logo";

export function SiteFooter({ t }: Readonly<{ t: Translate }>) {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <LogoMark size={36} />
        <div>
          <p>
            {t("feedbackPrompt")} <FeedbackLink>{t("feedbackFooterLink")}</FeedbackLink>
          </p>
          <p className="footer-note">{t("footerNote")}</p>
        </div>
      </div>
    </footer>
  );
}
