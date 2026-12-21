import type { Translate } from "@/lib/i18n/dictionary";
import { FeedbackLink } from "./FeedbackLink";

export function SiteFooter({ t }: Readonly<{ t: Translate }>) {
  return (
    <footer className="site-footer">
      <p className="footer-postmark" aria-hidden="true">
        {t("footerStamp")}
      </p>
      <p>
        {t("feedbackPrompt")} <FeedbackLink>{t("feedbackFooterLink")}</FeedbackLink>
      </p>
      <p>{t("footerNote")}</p>
    </footer>
  );
}
