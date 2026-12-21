import type { Translate } from "@/lib/i18n/dictionary";
import { FeedbackLink } from "./FeedbackLink";

export function SiteFooter({ t }: Readonly<{ t: Translate }>) {
  return (
    <footer className="site-footer">
      <p>
        {t("feedbackPrompt")} <FeedbackLink>{t("feedbackFooterLink")}</FeedbackLink>
      </p>
      <p>{t("footerNote")}</p>
    </footer>
  );
}
