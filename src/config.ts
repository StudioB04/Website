/** Public URL of the site, without a trailing slash (e.g. https://www.studiob04.fr). */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? "https://www.studiob04.fr").replace(/\/$/, "");

/** Preprod: every page carries `noindex` and no sitemap is published. */
export const NOINDEX = import.meta.env.VITE_NOINDEX === "true";
