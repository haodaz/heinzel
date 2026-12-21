import type { ReactNode } from "react";
import { EmptyEnvelopeArt } from "./Illustrations";

interface EmptyStateProps {
  title: string;
  children?: ReactNode;
}

/** A friendly, illustrated "nothing here yet" panel. */
export function EmptyState({ title, children }: Readonly<EmptyStateProps>) {
  return (
    <div className="empty-state">
      <EmptyEnvelopeArt />
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}
