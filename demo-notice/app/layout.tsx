import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getI18n } from "@/lib/i18n/server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("appName"), description: t("appTagline") };
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { locale, tag, t } = await getI18n();

  return (
    <html lang={tag}>
      <body>
        <SiteHeader locale={locale} t={t} />
        <main className="page">{children}</main>
        <SiteFooter t={t} />
      </body>
    </html>
  );
}
