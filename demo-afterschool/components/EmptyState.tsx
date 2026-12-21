import type { ReactNode } from "react";
import { EmptyArt } from "./Illustrations";

interface EmptyStateProps {
  title: string;
  text?: string;
  children?: ReactNode;
}

/** A playful "nothing here (yet)" panel with an illustration and an optional way on. */
export function EmptyState({ title, text, children }: Readonly<EmptyStateProps>) {
  return (
    <div className="empty-state">
      <EmptyArt />
      <div>
        <p className="empty-title">{title}</p>
        {text && <p className="empty-text">{text}</p>}
        {children}
      </div>
    </div>
  );
}
