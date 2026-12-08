import { NOINDEX, SITE_URL } from "@/config";
import { findMessage, translate } from "@/i18n";
import type { Locale, TranslationParams } from "@/i18n";
import { getPageKey, Routes } from "@/router";

const ogLocales: Record<Locale, string> = { fr: "fr_FR", en: "en_GB" };

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export interface PageMeta {
  /** Tab title: the `pageTitle` of the page in the JSON files, followed by the site name (`Mentions légales | StudioB04`). */
  title: string;
  /** The `description` of the page in the JSON files, or the one of the home page for a page without one (never a missing key). */
  description: string;
}

const NOT_FOUND_STATUS = 404;

/**
 * A path with no page (`route` is `null`) takes the `pages.error` block, with status 404 for its `{{status}}`.
 * A page without `description` in the language files takes the one of the home page, so that `<meta name="description">` is never a key.
 * The site name is added here, once, for the pre-rendered `<title>` as well as for `document.title` (client-side navigation).
 */
export function getPageMeta(route: Routes | null, locale: Locale): PageMeta {
  const block = `pages.${route === null ? "error" : getPageKey(route)}`;
  const params: TranslationParams = route === null ? { status: NOT_FOUND_STATUS } : {};
  const descriptionKey = findMessage(locale, `${block}.description`) === undefined ? "pages.home.description" : `${block}.description`;

  return {
    title: `${translate(locale, `${block}.pageTitle`, params)} | ${translate(locale, "site.name")}`,
    description: translate(locale, descriptionKey, params),
  };
}

/**
 * Every page has the same address in every language, so there is no `hreflang`: a search engine, which sends no browser language, reads the French version.
 */
export function renderHead(route: Routes | null, locale: Locale): string {
  const { title, description } = getPageMeta(route, locale);
  const tags = [`<title>${escapeHtml(title)}</title>`, `<meta name="description" content="${escapeHtml(description)}" />`];

  if (route === null || NOINDEX) {
    tags.push(`<meta name="robots" content="noindex" />`);
  }

  if (route === null) {
    return tags.join("\n    ");
  }

  const url = `${SITE_URL}${route}`;

  tags.push(`<link rel="canonical" href="${url}" />`);

  tags.push(
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(translate(locale, "site.name"))}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="${ogLocales[locale]}" />`,
  );

  if (route === Routes.Home) {
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: translate(locale, "site.name"),
      url,
      description,
    };
    tags.push(`<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`);
  }

  return tags.join("\n    ");
}
