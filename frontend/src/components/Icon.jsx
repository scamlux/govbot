/**
 * Monochrome line icons (24px grid, 1.5 stroke, currentColor) for the "Civic Studio"
 * look. Replaces coloured emoji on landing/role/step cards. Decorative: aria-hidden.
 */
const PATHS = {
  // roles
  citizen: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="11" r="2" />
      <path d="M6 16c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2M14.5 10h4M14.5 13.5h3" />
    </>
  ),
  resident: (
    <>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9.5h13V10" />
      <path d="M10 19.5V14h4v5.5" />
    </>
  ),
  tourist: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  // how it works
  chat: (
    <>
      <path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
  book: (
    <>
      <path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z" />
      <path d="M5 16.5a3 3 0 0 1 3-3h11M9 8h6" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" />
    </>
  ),
  // categories (backend slugs)
  "identity-documents": (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <circle cx="12" cy="10" r="2.5" />
      <path d="M8.5 16.5h7" />
    </>
  ),
  business: (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="2" />
      <path d="M9 7.5v-2a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3 13h18" />
    </>
  ),
  taxes: (
    <>
      <path d="M6 3.5h12v17l-3-1.8-3 1.8-3-1.8-3 1.8z" />
      <path d="m9.5 14.5 5-5M9.8 9.8h.01M14.2 14.2h.01" />
    </>
  ),
  healthcare: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  "visa-migration": (
    <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z" />
  ),
  transport: (
    <>
      <path d="M5 16.5V11l2-5h10l2 5v5.5H5z" />
      <path d="M5 11h14M7.5 16.5v2.5M16.5 16.5v2.5M8 14h.01M16 14h.01" />
    </>
  ),
  residence: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  // utility bar + trust row + official sources
  // landing "for everyone" cards + accessibility block (round 9)
  "aud-citizen": (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <circle cx="12" cy="10" r="3" />
      <path d="M8 17h8" />
    </>
  ),
  "aud-student": (
    <>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11v5c2 2 10 2 12 0v-5" />
    </>
  ),
  "aud-elder": <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />,
  "aud-business": (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
    </>
  ),
  "aud-resident": (
    <>
      <path d="M3 21h18M5 21V8l7-5 7 5v13" />
      <path d="M10 21v-6h4v6" />
    </>
  ),
  "aud-tourist": <path d="M2 16l20-8-6 12-3-5-5 3z" />,
  mic: (
    <>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
    </>
  ),
  lines: <path d="M4 6h16M4 12h10M4 18h7" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  phone: (
    <path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 5.2 5.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z" />
  ),
  shield: (
    <>
      <path d="M12 3.5 5 6v5.5c0 4.4 2.9 7.6 7 9 4.1-1.4 7-4.6 7-9V6z" />
      <path d="m8.8 12 2.2 2.2 4.2-4.4" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.2 2.7 2.7L16 9.4" />
    </>
  ),
  portal: (
    <>
      <rect x="3" y="4.5" width="18" height="12.5" rx="2" />
      <path d="M8 20.5h8M12 17v3.5M7 9h10M7 12.5h6" />
    </>
  ),
  building: (
    <>
      <path d="M3.5 9.5 12 4l8.5 5.5z" />
      <path d="M5.5 9.5v8M10 9.5v8M14 9.5v8M18.5 9.5v8M3.5 20h17M4.5 17.5h15" />
    </>
  ),
  law: (
    <>
      <path d="M12 4v16M7 20h10M5 7.5h14" />
      <path d="m5 7.5-2.5 6a3 3 0 0 0 5 0zM19 7.5l-2.5 6a3 3 0 0 0 5 0z" />
    </>
  ),
  external: <path d="M14 4.5h5.5V10M19.5 4.5 11 13M17.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.6v.1" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4 2.8 19.5h18.4z" />
      <path d="M12 10v4.5M12 17v.1" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 12s3.5-6.5 9-6.5S21 12 21 12s-3.5 6.5-9 6.5S3 12 3 12z" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="m4 4 16 16" />
    </>
  ),
  list: <path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4 6.5h.1M4 12h.1M4 17.5h.1" />,
  download: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
  refresh: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4" />
      <path d="M19.5 4.5v4h-4" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  share: (
    <>
      <circle cx="17.5" cy="6.5" r="2.5" />
      <circle cx="6.5" cy="12" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
      <path d="m8.7 10.8 6.6-3.1M8.7 13.2l6.6 3.1" />
    </>
  ),
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18.5" cy="12" r="1.2" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  volume: (
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </>
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" />,
  send: <path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" />,
  thumbUp: (
    <>
      <path d="M8 10.5V19H5.5a1 1 0 0 1-1-1v-6.5a1 1 0 0 1 1-1H8Z" />
      <path d="m8 10.5 3.2-6a1.6 1.6 0 0 1 2.9 1.2L13.4 9h4.4a1.8 1.8 0 0 1 1.8 2.2l-1.2 6a1.8 1.8 0 0 1-1.8 1.8H8" />
    </>
  ),
  thumbDown: (
    <>
      <path d="M8 13.5V5H5.5a1 1 0 0 0-1 1v6.5a1 1 0 0 0 1 1H8Z" />
      <path d="m8 13.5 3.2 6a1.6 1.6 0 0 0 2.9-1.2L13.4 15h4.4a1.8 1.8 0 0 0 1.8-2.2l-1.2-6A1.8 1.8 0 0 0 16.6 5.5H8" />
    </>
  ),
  text: (
    <>
      <path d="M3.5 18 8 6l4.5 12M5.2 14h5.6" />
      <path d="m14.5 18 3.2-8.5L21 18M15.7 15.5h4.1" />
    </>
  ),
  android: (
    <>
      <path d="M6 10.5a6 6 0 0 1 12 0V17a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 17v-6.5Z" />
      <path d="M8.5 5 7 3M15.5 5 17 3M9.5 10.5h.01M14.5 10.5h.01" />
    </>
  ),
  apple: (
    <>
      <path d="M12 7.5c-1-1.3-3.5-1.7-5 0-1.7 1.9-.9 6 1.3 8.5.9 1 1.9 1.5 2.7 1.5s1-.4 1-.4.2.4 1 .4 1.8-.5 2.7-1.5c.8-.9 1.3-1.9 1.6-2.7-1.7-.7-2.4-3.4-.5-4.9-1.1-1.5-3.2-1.6-4.8-.9Z" />
      <path d="M12 7c0-1.8 1-3 2.5-3.5" />
    </>
  ),
  chevronDown: <path d="m6 9.5 6 6 6-6" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
};

export function hasIcon(name) {
  return Object.prototype.hasOwnProperty.call(PATHS, name);
}

export default function Icon({ name, size = 24, className = "" }) {
  const body = PATHS[name];
  if (!body) return null;
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  );
}

/** Category glyph: line icon for known slugs, the backend emoji for unknown ones. */
export function CategoryIcon({ slug, fallback, size = 26 }) {
  if (hasIcon(slug)) return <Icon name={slug} size={size} />;
  return <span aria-hidden="true">{fallback}</span>;
}
