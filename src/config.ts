/** URL publique du site, sans slash final (ex. https://www.studiob04.fr). */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? "https://www.studiob04.fr").replace(/\/$/, "");

/** Préprod : toutes les pages portent `noindex` et aucun sitemap n'est publié. */
export const NOINDEX = import.meta.env.VITE_NOINDEX === "true";
