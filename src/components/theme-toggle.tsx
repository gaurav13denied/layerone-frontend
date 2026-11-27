"use client";

/** Switches between light and dark and remembers the choice on this device. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("layerone.theme", next);
  }
  return (
    <button
      onClick={toggle}
      aria-label="Switch between light and dark theme"
      title="Light / dark"
      className={`grid place-items-center w-8 h-8 rounded-md border border-line bg-s1 text-mut hover:text-fg transition-colors flex-none ${className}`}
    >
      {/* the icon shown is chosen by CSS from the active theme, so it is right before hydration */}
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <g className="hidden [[data-theme=dark]_&]:block">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </g>
        <path className="[[data-theme=dark]_&]:hidden" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      </svg>
    </button>
  );
}
