/** The Learning Radar mark: three range rings, a sweep and one blip. Decorative; the product name sits beside it. */
export function RadarLogo({ size = 32 }: Readonly<{ size?: number }>) {
  return (
    <svg className="radar-logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="38" height="38" rx="11" className="radar-logo-tile" />
      <circle cx="20" cy="20" r="13" className="radar-logo-ring" />
      <circle cx="20" cy="20" r="8" className="radar-logo-ring" />
      <circle cx="20" cy="20" r="3" className="radar-logo-ring" />
      <path d="M20 20 L20 7 A13 13 0 0 1 31.3 13.5 Z" className="radar-logo-sweep" />
      <circle cx="27.5" cy="12.5" r="2.2" className="radar-logo-blip" />
      <circle cx="20" cy="20" r="1.6" className="radar-logo-core" />
    </svg>
  );
}
