import { defaultLocale, isLocale, type Locale } from "./index";

/** The cookie that remembers the language the visitor chose: only the home, which has one address for every language, reads it. */
export const LOCALE_COOKIE = "lang";

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/** The value of a cookie in a `Cookie` header (or in `document.cookie`), `undefined` if it is not there. */
function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }

  return undefined;
}

/** The language of the site that the browser prefers, from an `Accept-Language` header: `fr-FR,fr;q=0.9,en;q=0.8` → `fr`. `undefined` if it asks for none. */
export function parseAcceptLanguage(header: string | null | undefined): Locale | undefined {
  const choices = (header ?? "").split(",").flatMap((part, order) => {
    const [tag, ...parameters] = part.trim().split(";");
    const language = tag.trim().toLowerCase().split("-")[0];
    const weight = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith("q="));
    const quality = weight === undefined ? 1 : Number(weight.slice(2));

    return isLocale(language) && quality > 0 ? [{ language, quality, order }] : [];
  });

  return choices.sort((a, b) => b.quality - a.quality || a.order - b.order)[0]?.language;
}

/** The language to show at an address that does not fix it: the saved choice of the visitor, otherwise the browser's language, otherwise French. */
export function resolveLocale({ cookie, acceptLanguage }: { cookie?: string | null; acceptLanguage?: string | null } = {}): Locale {
  const saved = readCookie(cookie, LOCALE_COOKIE);

  return isLocale(saved) ? saved : (parseAcceptLanguage(acceptLanguage) ?? defaultLocale);
}

/** Remembers the language the visitor chose (browser only): the home page is then served in that language. */
export function saveLocale(locale: Locale, doc: Document = document): void {
  doc.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${ONE_YEAR_IN_SECONDS}; SameSite=Lax`;
}
