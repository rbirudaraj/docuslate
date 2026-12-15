export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#C9F269" />
      <rect x="8" y="5" width="20" height="26" rx="4" fill="#14251F" />
      <path
        d="M12.5 12h11M12.5 16.5h7"
        stroke="#C9F269"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M11.5 23.5c3-4 5 2 7.5-1.8s4.2 0 5.8-3.5"
        stroke="#C9F269"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className={`brand ${light ? "brand-light" : ""}`}>
      <LogoMark />
      <span className="brand-name">docuslate</span>
    </span>
  );
}
