/** The product's mark: a sunny blob with a creek (溪) running through it and a spark. Decorative. */
export function LogoMark({ size = 44 }: Readonly<{ size?: number }>) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path
        d="M33 4c12 0 25 7 27 21s-4 30-19 34S8 57 5 41 15 4 33 4z"
        fill="#ffd23f"
        stroke="#1a1a2e"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M12 38c7-6 13 4 20-2s13 2 20-4" fill="none" stroke="#2d5bff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="24" cy="24" r="3.5" fill="#1a1a2e" />
      <circle cx="40" cy="22" r="3.5" fill="#1a1a2e" />
      <path d="M51 6l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#ff5a36" stroke="#1a1a2e" strokeWidth="2" />
    </svg>
  );
}
