import type { ReactNode } from "react";
import { ThemeToggle } from "@/board/ThemeToggle";
import "./app-dark.css";

/** The app pages share the landing page's look and its light/dark switch. The dark theme is scoped to .inv-shell, so the print page stays light. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ThemeToggle className="aq-theme-app" />
    </>
  );
}
