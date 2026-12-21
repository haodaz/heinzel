// Small inline illustrations (no image files, nothing loaded from elsewhere). All decorative: aria-hidden.

import type { ReactNode } from "react";

const INK = "#1a1a2e";
const LINE = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" } as const;

function Art({ className, viewBox, children }: Readonly<{ className: string; viewBox: string; children: ReactNode }>) {
  return (
    <svg className={className} viewBox={viewBox} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/** The landing's hero: a blob stage with a ball, a music note, a pencil and a sun. */
export function HeroArt() {
  return (
    <Art className="hero-art" viewBox="0 0 320 280">
      <path d="M160 18c70-6 140 30 146 104s-44 140-132 142S10 222 14 140 90 24 160 18z" fill="#2d5bff" {...LINE} />
      <path d="M58 206c40-30 80 10 120-14s70-8 100-30" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 14" />
      <circle cx="250" cy="64" r="30" fill="#ffd23f" {...LINE} />
      <path d="M250 18v-10M296 64h10M282 32l8-8M282 96l8 8" {...LINE} />
      <circle cx="110" cy="150" r="44" fill="#fff" {...LINE} />
      <path d="M110 128l20 14-8 24h-24l-8-24z" fill={INK} />
      <path d="M110 106v22M150 140l-20 2M140 188l-18-22M80 188l18-22M70 140l20 2" {...LINE} fill="none" />
      <path d="M206 120v66" {...LINE} fill="none" />
      <path d="M206 120l40-12v20l-40 12z" fill="#ff5a36" {...LINE} />
      <ellipse cx="192" cy="190" rx="16" ry="12" fill="#ffd23f" {...LINE} />
      <g transform="rotate(-30 240 220)">
        <rect x="200" y="210" width="80" height="22" rx="4" fill="#2bb673" {...LINE} />
        <path d="M280 210l18 11-18 11z" fill="#fff4c2" {...LINE} />
      </g>
    </Art>
  );
}

/** Feature card: two picks with a score bubble (Match me). */
export function MatchArt() {
  return (
    <Art className="feature-art" viewBox="0 0 120 80">
      <rect x="8" y="12" width="70" height="22" rx="11" fill="#fff4c2" {...LINE} />
      <rect x="8" y="44" width="56" height="22" rx="11" fill="#e3ebff" {...LINE} />
      <circle cx="94" cy="30" r="20" fill="#ff5a36" {...LINE} />
      <path d="M86 30l6 6 10-12" fill="none" {...LINE} stroke="#fff" />
      <path d="M104 56l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffd23f" {...LINE} strokeWidth={2} />
    </Art>
  );
}

/** Feature card: a seat meter (Seats at a glance). */
export function SeatsArt() {
  return (
    <Art className="feature-art" viewBox="0 0 120 80">
      <rect x="8" y="14" width="104" height="22" rx="11" fill="#fff" {...LINE} />
      <rect x="8" y="14" width="66" height="22" rx="11" fill="#2bb673" {...LINE} />
      <circle cx="24" cy="60" r="9" fill="#2d5bff" {...LINE} />
      <circle cx="50" cy="60" r="9" fill="#2d5bff" {...LINE} />
      <circle cx="76" cy="60" r="9" fill="#fff" {...LINE} />
      <circle cx="102" cy="60" r="9" fill="#fff" {...LINE} />
    </Art>
  );
}

/** Feature card: a ticket with a tick (Sign up). */
export function SignupArt() {
  return (
    <Art className="feature-art" viewBox="0 0 120 80">
      <path d="M12 16h96v16a8 8 0 0 0 0 16v16H12V48a8 8 0 0 0 0-16z" fill="#ffd23f" {...LINE} />
      <path d="M44 40l10 10 20-20" fill="none" {...LINE} strokeWidth={6} />
    </Art>
  );
}

/** Empty states: a curious blob with a magnifier. */
export function EmptyArt() {
  return (
    <Art className="empty-art" viewBox="0 0 140 110">
      <path d="M62 10c30-2 56 14 58 44s-20 50-52 50S8 90 10 58 32 12 62 10z" fill="#fff4c2" {...LINE} />
      <circle cx="48" cy="50" r="5" fill={INK} />
      <circle cx="76" cy="46" r="5" fill={INK} />
      <path d="M52 74c6-4 14-4 20 0" fill="none" {...LINE} />
      <circle cx="106" cy="76" r="14" fill="#e3ebff" {...LINE} />
      <path d="M116 86l14 14" {...LINE} strokeWidth={7} />
    </Art>
  );
}
