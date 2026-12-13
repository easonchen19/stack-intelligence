export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "si-theme";
export const DEFAULT_THEME: Theme = "dark";

/**
 * Runs synchronously in <head> before first paint, so a saved light-theme
 * preference never flashes dark. Only reads a non-sensitive UI preference.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
