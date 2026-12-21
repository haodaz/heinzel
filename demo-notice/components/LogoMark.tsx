interface LogoMarkProps {
  size?: number;
}

/** The messenger's mark: a rounded envelope with a stamp and a small spark (the tidy-up helper). Decorative. */
export function LogoMark({ size = 40 }: Readonly<LogoMarkProps>) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect x="3" y="11" width="38" height="28" rx="7" className="ill-sheet ill-stroke-postal" strokeWidth="2.5" />
      <path d="M5 14 L22 27 L39 14" className="ill-none ill-stroke-postal" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="29" y="4" width="15" height="15" rx="3" className="ill-sage" />
      <rect x="31.5" y="6.5" width="10" height="10" rx="2" className="ill-none ill-stroke-sheet" strokeWidth="1.4" strokeDasharray="2 1.6" />
      <path d="M12 33 l1.4 -3.6 l1.4 3.6 l3.6 1.4 l-3.6 1.4 l-1.4 3.6 l-1.4 -3.6 l-3.6 -1.4 z" className="ill-postal" />
    </svg>
  );
}
