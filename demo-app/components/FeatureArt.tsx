// Small line illustrations for the landing page's feature cards, drawn in the cockpit's neon colours.

import type { JSX } from "react";

export type FeatureArtKind = "ask" | "cockpit" | "mine";

function AskArt() {
  return (
    <>
      <rect x="8" y="10" width="70" height="26" rx="10" className="art-panel" />
      <path d="M20 36 L16 46 L30 36" className="art-panel" />
      <line x1="18" y1="20" x2="62" y2="20" className="art-line art-cyan" />
      <line x1="18" y1="27" x2="46" y2="27" className="art-line art-dim" />
      <rect x="64" y="44" width="48" height="30" rx="8" className="art-panel" />
      <rect x="72" y="60" width="6" height="8" rx="1.5" className="art-fill art-cyan" />
      <rect x="82" y="54" width="6" height="14" rx="1.5" className="art-fill art-pink" />
      <rect x="92" y="50" width="6" height="18" rx="1.5" className="art-fill art-lime" />
      <path d="M104 14 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" className="art-fill art-amber" />
    </>
  );
}

function CockpitArt() {
  return (
    <>
      <path d="M22 66 A38 38 0 0 1 98 66" className="art-line art-dim art-thick" />
      <path d="M22 66 A38 38 0 0 1 82 36" className="art-line art-cyan art-thick" />
      <line x1="60" y1="66" x2="80" y2="42" className="art-line art-pink" />
      <circle cx="60" cy="66" r="4" className="art-fill art-pink" />
      <rect x="8" y="8" width="26" height="14" rx="4" className="art-panel" />
      <rect x="86" y="8" width="26" height="14" rx="4" className="art-panel" />
      <line x1="13" y1="15" x2="28" y2="15" className="art-line art-lime" />
      <line x1="91" y1="15" x2="104" y2="15" className="art-line art-amber" />
    </>
  );
}

function MineArt() {
  return (
    <>
      <rect x="8" y="8" width="104" height="64" rx="10" className="art-panel" />
      <line x1="18" y1="58" x2="102" y2="58" className="art-line art-dim" />
      <path d="M18 52 L38 44 L58 48 L78 30 L102 22" className="art-line art-cyan" />
      <path d="M18 56 L38 52 L58 40 L78 42 L102 36" className="art-line art-pink" />
      <circle cx="78" cy="30" r="3.5" className="art-fill art-cyan" />
      <circle cx="58" cy="40" r="3.5" className="art-fill art-pink" />
      <circle cx="96" cy="64" r="11" className="art-line art-lime" />
      <line x1="104" y1="72" x2="112" y2="80" className="art-line art-lime art-thick" />
    </>
  );
}

const ART: Record<FeatureArtKind, () => JSX.Element> = { ask: AskArt, cockpit: CockpitArt, mine: MineArt };

export function FeatureArt({ kind }: Readonly<{ kind: FeatureArtKind }>) {
  const Art = ART[kind];
  return (
    <svg className="feature-art" viewBox="0 0 120 84" aria-hidden="true" focusable="false">
      <Art />
    </svg>
  );
}
