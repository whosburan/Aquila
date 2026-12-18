import type { ReactNode } from "react";
import "./app-dark.css";

/** The app pages share the landing page's dark look. The theme is scoped to .inv-shell, so the print page stays light. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return children;
}
