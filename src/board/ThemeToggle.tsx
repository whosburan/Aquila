"use client";

import { usePathname } from "next/navigation";
import { THEME_KEY } from "./theme";
import "./theme-toggle.css";


/** Switches between light and dark and remembers the choice. The icon follows the theme through CSS only. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const path = usePathname();
  if (path?.endsWith("/print")) return null;
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode: the switch still works for this visit.
    }
  }
  return (
    <button type="button" className={`aq-theme ${className}`} onClick={toggle} aria-label="Switch light or dark mode" title="Light or dark">
      <svg className="aq-moon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M13.5 9.6A5.75 5.75 0 0 1 6.4 2.5a5.75 5.75 0 1 0 7.1 7.1z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <svg className="aq-sun" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </button>
  );
}
