import type { ReactNode } from "react";
import "./app-dark.css";

/** The app pages share the landing page's look. The dark theme is scoped to .inv-shell, so the print page stays light. The light/dark switch sits in the app header. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return children;
}
