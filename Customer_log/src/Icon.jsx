const iconShapes = {
  home: (
    <>
      <path d="m3.5 10 8.5-7 8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M9.5 20v-6h5v6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
      <path d="M7.5 3v4M16.5 3v4M3.5 9.5h17" />
      <path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01" />
    </>
  ),
  history: (
    <>
      <path d="M3.5 11a8.5 8.5 0 1 1 2.2 6" />
      <path d="M3.5 5.5V11h5.5M12 7v5l3.5 2" />
    </>
  ),
  contract: (
    <>
      <path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
      <path d="M14 3.5V8h4M8 12h8M8 16h8" />
    </>
  ),
  device: (
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M10 5.5h4M11 18.5h2" />
    </>
  ),
  chevronRight: <path d="m9 18 6-6-6-6" />,
  customer: (
    <>
      <circle cx="10" cy="8" r="3.25" />
      <path d="M4 20a6 6 0 0 1 12 0M16.5 16.5l1.5 1.5 3-3.5" />
    </>
  ),
  logout: (
    <>
      <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
      <path d="M14 16l4-4-4-4M18 12H9" />
    </>
  ),
};

export default function Icon({ name, size = 20 }) {
  const shape = iconShapes[name];
  if (!shape) return null;

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {shape}
    </svg>
  );
}
