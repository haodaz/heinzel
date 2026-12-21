"use client";

import type { ReactNode } from "react";
import type { PixelIconName } from "@/lib/ui/pixelIcons";
import type { SceneName } from "@/lib/ui/scenes";
import { AppHeader } from "../AppHeader";
import { useLanguage } from "../LanguageProvider";
import { PixelIcon, SceneStrip } from "./kit";

interface PageFrameProps {
  scene: SceneName;
  icon: PixelIconName;
  title: string;
  subtitle?: string;
  /** Where "←" leads (the workshop by default). */
  back?: { href: string; label: string };
  /** Buttons at the right of the header strip. */
  actions?: ReactNode;
  /** Narrow pages (the desk, the feedback page) keep a reading width. */
  narrow?: boolean;
  children: ReactNode;
}

/**
 * A full page in the Merry Shipmas look: the top bar, a painted header strip (a crop of the workshop under a dark
 * gradient) with the page's icon, title, one line and the way back, then the page's framed panels.
 */
export function PageFrame({ scene, icon, title, subtitle, back, actions, narrow = false, children }: Readonly<PageFrameProps>) {
  const { t } = useLanguage();
  const way = back ?? { href: "/inbox", label: t("deskBack") };
  return (
    <div className="app">
      <AppHeader />
      <main className={`mp-page${narrow ? " is-narrow" : ""}`}>
        <SceneStrip scene={scene} className="mp-page-hero">
          <a className="mp-back" href={way.href}>
            <span aria-hidden="true">← </span>
            {way.label}
          </a>
          <div className="mp-page-title-row">
            <span className="mp-page-icon">
              <PixelIcon name={icon} size={36} />
            </span>
            <div>
              <h1 className="mp-page-title">{title}</h1>
              {subtitle && <p className="mp-page-sub">{subtitle}</p>}
            </div>
            {actions && <div className="mp-page-actions">{actions}</div>}
          </div>
        </SceneStrip>
        <div className="mp-page-body">{children}</div>
      </main>
    </div>
  );
}
