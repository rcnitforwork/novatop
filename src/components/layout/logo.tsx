export function Logo() {
  return (
    <span className="flex items-center gap-2 text-h3 font-bold">
      <svg aria-hidden viewBox="0 0 32 32" className="size-8">
        <rect width="32" height="32" rx="7" className="fill-brand-primary" />
        <path
          d="M16 5l2.6 8.4L27 16l-8.4 2.6L16 27l-2.6-8.4L5 16l8.4-2.6z"
          fill="var(--text-inverse)"
        />
      </svg>
      NovaTop
    </span>
  );
}
