import type { Viewport } from "next";
import type { ReactNode } from "react";
import { AccountProvider } from "@/components/AccountProvider";
import { LanguageProvider } from "@/components/LanguageProvider";
import "./globals.css";
import "./ui.css";

export const metadata = {
  title: "Heinzel 夜班工坊 · Night Workshop",
  description: "白天放进来，夜里做完 · Drop it in by day, done by morning",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#15120c",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <LanguageProvider>
          <AccountProvider>{children}</AccountProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
