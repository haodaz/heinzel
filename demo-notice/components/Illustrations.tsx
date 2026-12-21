// Small inline SVG illustrations in the paper-and-envelope style. All are decorative (aria-hidden); colours come
// from the ill-* classes in app/globals.css.

import type { ReactNode } from "react";

interface ArtProps {
  className?: string;
}

function Art({ className, viewBox, children }: Readonly<ArtProps & { viewBox: string; children: ReactNode }>) {
  return (
    <svg className={className ? `art ${className}` : "art"} viewBox={viewBox} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/** The landing's hero: an open envelope with a tidied letter, a stamp and a postmark. */
export function HeroLetter() {
  return (
    <Art className="hero-art" viewBox="0 0 320 260">
      <ellipse cx="160" cy="236" rx="128" ry="14" className="ill-shadow" />
      <path d="M40 112 L160 40 L280 112 V220 a12 12 0 0 1 -12 12 H52 a12 12 0 0 1 -12 -12 Z" className="ill-envelope" />
      <rect x="72" y="58" width="176" height="150" rx="10" className="ill-sheet ill-stroke-line" strokeWidth="2" />
      <rect x="92" y="78" width="96" height="10" rx="5" className="ill-postal" />
      <circle cx="98" cy="110" r="5" className="ill-sage" />
      <rect x="110" y="105" width="110" height="9" rx="4.5" className="ill-line" />
      <circle cx="98" cy="134" r="5" className="ill-sage" />
      <rect x="110" y="129" width="92" height="9" rx="4.5" className="ill-line" />
      <circle cx="98" cy="158" r="5" className="ill-sage" />
      <rect x="110" y="153" width="102" height="9" rx="4.5" className="ill-line" />
      <path d="M40 120 L160 192 L280 120 V220 a12 12 0 0 1 -12 12 H52 a12 12 0 0 1 -12 -12 Z" className="ill-envelope-front" />
      <path d="M40 220 L130 168 M280 220 L190 168" className="ill-none ill-stroke-fold" strokeWidth="2" />
      <rect x="226" y="20" width="58" height="66" rx="6" className="ill-sheet ill-stroke-postal" strokeWidth="2" strokeDasharray="5 3" />
      <rect x="234" y="28" width="42" height="50" rx="4" className="ill-sage-soft" />
      <path d="M255 40 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 l10 -4 z" className="ill-postal" />
      <circle cx="210" cy="72" r="26" className="ill-none ill-stroke-ink" strokeWidth="2" opacity="0.55" />
      <path d="M180 64 q15 -8 30 0 t30 0 M180 74 q15 -8 30 0 t30 0" className="ill-none ill-stroke-ink" strokeWidth="2" opacity="0.55" />
    </Art>
  );
}

/** "Tidy up": a crumpled page turning into three neat lines. */
export function TidyArt() {
  return (
    <Art viewBox="0 0 120 80">
      <path d="M10 18 l20 -6 l14 8 l-4 22 l-22 6 l-10 -12 z" className="ill-line" />
      <path d="M50 40 h14 m-5 -5 l5 5 l-5 5" className="ill-none ill-stroke-postal" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="72" y="12" width="40" height="54" rx="6" className="ill-sheet ill-stroke-line" strokeWidth="2" />
      <circle cx="80" cy="26" r="3" className="ill-postal" />
      <rect x="86" y="24" width="20" height="4" rx="2" className="ill-sage" />
      <circle cx="80" cy="39" r="3" className="ill-postal" />
      <rect x="86" y="37" width="16" height="4" rx="2" className="ill-sage" />
      <circle cx="80" cy="52" r="3" className="ill-postal" />
      <rect x="86" y="50" width="18" height="4" rx="2" className="ill-sage" />
    </Art>
  );
}

/** Big type and English: a large character card next to an "EN" card. */
export function VersionsArt() {
  return (
    <Art viewBox="0 0 120 80">
      <rect x="10" y="10" width="52" height="60" rx="8" className="ill-postal-soft" />
      <text x="36" y="52" textAnchor="middle" className="ill-text-postal" fontSize="32" fontWeight="700">
        大
      </text>
      <rect x="58" y="18" width="52" height="52" rx="8" className="ill-sheet ill-stroke-ink" strokeWidth="2" />
      <text x="84" y="51" textAnchor="middle" className="ill-text-ink" fontSize="20" fontWeight="700" letterSpacing="1">
        EN
      </text>
    </Art>
  );
}

/** The chase list: a bell with ticked and unticked names. */
export function ChaseArt({ className }: Readonly<ArtProps>) {
  return (
    <Art className={className} viewBox="0 0 120 80">
      <path d="M26 54 h28 l-4 -6 v-14 a10 10 0 0 0 -20 0 v14 z" className="ill-postal" />
      <circle cx="40" cy="58" r="4" className="ill-postal" />
      <path d="M18 30 q-4 6 0 12 M62 30 q4 6 0 12" className="ill-none ill-stroke-postal" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="70" y="16" width="40" height="12" rx="6" className="ill-sage-soft" />
      <path d="M75 22 l3 3 l5 -6" className="ill-none ill-stroke-sage" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="70" y="34" width="40" height="12" rx="6" className="ill-sage-soft" />
      <path d="M75 40 l3 3 l5 -6" className="ill-none ill-stroke-sage" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="70" y="52" width="40" height="12" rx="6" className="ill-postal-soft" />
      <circle cx="78" cy="58" r="3" className="ill-postal" />
    </Art>
  );
}

/** Friendly empty states: an empty envelope with a little heart. */
export function EmptyEnvelopeArt() {
  return (
    <Art className="empty-art" viewBox="0 0 120 90">
      <ellipse cx="60" cy="82" rx="44" ry="5" className="ill-shadow" />
      <rect x="18" y="26" width="84" height="52" rx="10" className="ill-sheet ill-stroke-postal" strokeWidth="2.5" />
      <path d="M20 30 L60 56 L100 30" className="ill-none ill-stroke-postal" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M60 22 c-4 -7 -14 -4 -12 3 c1 4 6 7 12 11 c6 -4 11 -7 12 -11 c2 -7 -8 -10 -12 -3 z" className="ill-postal" />
      <circle cx="16" cy="16" r="3" className="ill-sage" />
      <circle cx="104" cy="14" r="2.5" className="ill-sage" />
    </Art>
  );
}
