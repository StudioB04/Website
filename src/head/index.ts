import { NOINDEX, SITE_URL } from "@/config";
import { defaultLocale, locales, translate } from "@/i18n";
import type { Locale, TranslationParams } from "@/i18n";
import { getAlternates, getPath } from "@/router";

const ogLocales: Record<Locale, string> = { fr: "fr_FR", en: "en_GB" };

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export interface PageMeta {
  /** Tab title: the `pageTitle` of the page in the JSON files, followed by the site name (`Mentions légales | StudioB04`). */
  title: string;
  description: string;
}

const NOT_FOUND_STATUS = 404;

/**
 * A path with no page (`pageId` is `null`) takes the `pages.error` block, with status 404 for its `{{status}}`.
 * The site name is added here, once, for the pre-rendered `<title>` as well as for `document.title` (client-side navigation).
 */
export function getPageMeta(pageId: string | null, locale: Locale): PageMeta {
  const block = `pages.${pageId ?? "error"}`;
  const params: TranslationParams = pageId === null ? { status: NOT_FOUND_STATUS } : {};

  return {
    title: `${translate(locale, `${block}.pageTitle`, params)} | ${translate(locale, "site.name")}`,
    description: translate(locale, `${block}.description`, params),
  };
}

export function renderHead(pageId: string | null, locale: Locale): string {
  const { title, description } = getPageMeta(pageId, locale);
  const tags = [`<title>${escapeHtml(title)}</title>`, `<meta name="description" content="${escapeHtml(description)}" />`];

  if (pageId === null || NOINDEX) {
    tags.push(`<meta name="robots" content="noindex" />`);
  }

  if (pageId === null) {
    return tags.join("\n    ");
  }

  const url = `${SITE_URL}${getPath(pageId, locale)}`;
  const alternates = getAlternates(pageId);

  tags.push(`<link rel="canonical" href="${url}" />`);
  for (const alt of locales) {
    tags.push(`<link rel="alternate" hreflang="${alt}" href="${SITE_URL}${alternates[alt]}" />`);
  }
  tags.push(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}${alternates[defaultLocale]}" />`);

  tags.push(
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(translate(locale, "site.name"))}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="${ogLocales[locale]}" />`,
  );

  if (pageId === "home") {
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
