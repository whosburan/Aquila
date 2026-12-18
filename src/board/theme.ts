export const THEME_KEY = "aq-theme";

/** Runs in <head> before paint: light unless the visitor chose dark, so the page never flashes. */
export const THEME_SCRIPT = `try{document.documentElement.dataset.theme=localStorage.getItem("${THEME_KEY}")==="dark"?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}`;
