export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "si-theme";
/** Server-rendered default. The inline script below corrects it before first paint. */
export const DEFAULT_THEME: Theme = "light";

/**
 * Runs synchronously in <head> before first paint: a saved choice wins,
 * otherwise the OS preference. Only reads a non-sensitive UI preference.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
