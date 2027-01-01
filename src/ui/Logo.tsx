/** A firefly with its light on. Only for the eye, because the name is right beside it. */
export function Logo() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none">
      <path
        d="M12 9C8 3 3 4 4 8c.6 2.6 4.5 3 8 1zm0 0c4-6 9-5 8-1-.6 2.6-4.5 3-8 1z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M10 5.5 8.5 3M14 5.5 15.5 3" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="8" r="2.5" fill="currentColor" />
      <ellipse cx="12" cy="15.5" rx="3.5" ry="6" fill="var(--accent)" />
    </svg>
  );
}
