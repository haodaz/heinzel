import type { ReactNode } from "react";

// One chunky inline icon per course kind (category code), drawn on a 32×32 grid with the ink outline.

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const GLYPHS: Record<string, ReactNode> = {
  art: (
    <>
      <path d="M16 5C9 5 4 10 4 16s5 11 10 11c2 0 2-2 1-3s0-3 2-3h3c5 0 8-3 8-7 0-5-5-9-12-9z" {...STROKE} />
      <circle cx="10" cy="15" r="2" fill="currentColor" />
      <circle cx="15" cy="10" r="2" fill="currentColor" />
      <circle cx="21" cy="12" r="2" fill="currentColor" />
    </>
  ),
  coding: (
    <>
      <rect x="4" y="6" width="24" height="20" rx="4" {...STROKE} />
      <path d="M12 13l-3 3 3 3M20 13l3 3-3 3M17 12l-2 8" {...STROKE} />
    </>
  ),
  football: (
    <>
      <circle cx="16" cy="16" r="11" {...STROKE} />
      <path d="M16 11l4.5 3.3-1.7 5.2h-5.6l-1.7-5.2z" fill="currentColor" />
      <path d="M16 5v6M26 13l-5.5 1.3M22.5 25l-3.7-5.5M9.5 25l3.7-5.5M6 13l5.5 1.3" {...STROKE} />
    </>
  ),
  choir: (
    <>
      <path d="M12 23V8l14-3v15" {...STROKE} />
      <ellipse cx="9" cy="23" rx="4" ry="3" fill="currentColor" />
      <ellipse cx="23" cy="20" rx="4" ry="3" fill="currentColor" />
    </>
  ),
  homework: (
    <>
      <path d="M5 8c4-2 8-2 11 1v17c-3-3-7-3-11-1zM27 8c-4-2-8-2-11 1v17c3-3 7-3 11-1z" {...STROKE} />
    </>
  ),
  chess: (
    <>
      <path d="M5 10h22M5 16h22M5 22h22M10 5v22M16 5v22M22 5v22" {...STROKE} strokeWidth={1.5} />
      <circle cx="10" cy="10" r="3.5" fill="currentColor" />
      <circle cx="22" cy="22" r="3.5" fill="currentColor" />
      <circle cx="16" cy="16" r="3.5" fill="#fff" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  calligraphy: (
    <>
      <path d="M22 4l6 6-11 11-6-6z" {...STROKE} />
      <path d="M11 15l-4 4c-2 2-2 5-3 8 3-1 6-1 8-3l4-4" {...STROKE} />
    </>
  ),
  science: (
    <>
      <path d="M12 4h8M13 4v9L6 25c-1 2 0 3 2 3h16c2 0 3-1 2-3l-7-12V4" {...STROKE} />
      <path d="M9 20h14" {...STROKE} />
      <circle cx="14" cy="24" r="1.5" fill="currentColor" />
      <circle cx="19" cy="23" r="1.5" fill="currentColor" />
    </>
  ),
};

const FALLBACK = <circle cx="16" cy="16" r="10" {...STROKE} />;

/** The icon of a course kind in a coloured blob; the colour comes from the kind-<code> class. */
export function KindIcon({ kind, size = 40 }: Readonly<{ kind: string; size?: number }>) {
  return (
    <span className={`kind-icon kind-${kind}`} aria-hidden="true">
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 32 32" focusable="false">
        {GLYPHS[kind] ?? FALLBACK}
      </svg>
    </span>
  );
}
