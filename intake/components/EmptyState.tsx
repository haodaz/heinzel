"use client";

import type { ReactNode } from "react";
import type { CharacterId } from "@/lib/world/manifest";
import { SpriteThumb } from "./world/SpriteThumb";

interface EmptyStateProps {
  /** Who stands in the little pixel illustration (a crew member, 好大壮 or a visitor). */
  art: CharacterId;
  /** One friendly line. */
  line: string;
  /** The next thing to do: a button or a link. */
  action?: ReactNode;
  compact?: boolean;
}

/** What a panel or page shows with no data: a small pixel figure, one friendly line and the next action. */
export function EmptyState({ art, line, action, compact = false }: Readonly<EmptyStateProps>) {
  return (
    <div className={`empty-state${compact ? " is-compact" : ""}`}>
      <SpriteThumb id={art} width={compact ? 44 : 64} className="empty-art" />
      <p className="empty-line">{line}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}
