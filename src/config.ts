/** Public URL of the site, without a trailing slash (e.g. https://www.studiob04.fr). */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? "https://www.studiob04.fr").replace(/\/$/, "");

/** Preprod: every page carries `noindex` and no sitemap is published. */
export const NOINDEX = import.meta.env.VITE_NOINDEX === "true";

/** Posts per page of the news page: the page asks for this many at a time, and so does the server for the first page it writes in the HTML. */
export const LINKEDIN_PAGE_SIZE = 10;
