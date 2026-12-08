/**
 * The pages of the site and their address, the same in every language: the language does not come from the address but from the visitor (the
 * `lang` cookie, then the browser). A trailing slash is redirected away, so these are the only addresses.
 *
 * The name of a member is also the key of the page in the language files, in lower camel case (`Legal` → `pages.legal`).
 * Adding a page: a line here, its component in `Router.tsx`, its block in `fr.json` and `en.json`.
 */
export enum Routes {
  Home = "/",
  Web = "/numerique",
  Print = "/impression",
  Enseignes = "/enseignes-signaletique",
  Salons = "/salons-plv",
  Blog = "/actualites",
  Legal = "/mentions-legales",
  Contact = "/contact",
}

const keys = Object.fromEntries(Object.entries(Routes).map(([name, path]) => [path, name.charAt(0).toLowerCase() + name.slice(1)])) as Record<Routes, string>;

/** Key of a page in the language files (`pages.<key>`): the name of its member of `Routes`, in lower camel case (`Routes.Legal` → `legal`). */
export function getPageKey(route: Routes): string {
  return keys[route];
}

/** The page at an address, with or without a trailing slash. `null` for an unknown address. */
export function findRoute(pathname: string): Routes | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  return Object.values(Routes).find(route => route === path) ?? null;
}

/**
 * True if `pathname` (the one from `useLocation()`) is the address of the page `route`: for `aria-current="page"` on a menu link.
 * No page is current on an unknown address.
 */
export function isCurrentPage(route: Routes, pathname: string): boolean {
  return findRoute(pathname) === route;
}
