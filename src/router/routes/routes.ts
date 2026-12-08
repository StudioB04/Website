import type { ComponentType } from "react";
import { defaultLocale, isLocale, locales, type Locale } from "@/i18n";
import { getPageModules } from "./pageModules";

/**
 * Identifier of a page: the path of its folders in `src/pages`, in camelCase, separated by dots (`Print/Global/Global.tsx` →
 * `"print.global"`). TypeScript infers it from the language JSON files; a test checks that every page found in `src/pages` has its block there.
 */

export interface Page {
  id: string;
  /** Address of the page, the same in every language, without a language prefix or edge slashes (`print/global`). Empty for the home. */
  slug: string;
  Component: ComponentType;
}

let pages: Page[] | undefined;

/** The pages of the site, found in `src/pages`: the home first, then in alphabetical order. */
export function getPages(): Page[] {
  pages ??= getPageModules().map(({ id, slug, Component }) => ({ id, slug, Component }));
  return pages;
}

export function getPageIds(): string[] {
  return getPages().map(page => page.id);
}

function toPath(slug: string, locale: Locale): string {
  const prefix = locale === defaultLocale ? "" : `/${locale}`;
  return slug ? `${prefix}/${slug}/` : `${prefix}/`;
}

/** Full address of a page in a language: `/print/global/` in French, `/en/print/global/` in English. An identifier without a page is an error. */
export function getPath(pageId: string, locale: Locale): string {
  const page = getPages().find(({ id }) => id === pageId);
  if (!page) throw new Error(`No page "${pageId}" in src/pages.`);

  return toPath(page.slug, locale);
}

export function getAlternates(pageId: string): Record<Locale, string> {
  return Object.fromEntries(locales.map(locale => [locale, getPath(pageId, locale)])) as Record<Locale, string>;
}

function normalize(pathname: string): string {
  return pathname.endsWith("/") ? pathname : `${pathname}/`;
}

export function getLocaleFromPath(pathname: string): Locale {
  const segment = pathname.split("/")[1];
  return isLocale(segment) && segment !== defaultLocale ? segment : defaultLocale;
}

export function findPage(pathname: string): { pageId: string; locale: Locale } | null {
  const locale = getLocaleFromPath(pathname);
  const target = normalize(pathname);
  const page = getPages().find(({ slug }) => toPath(slug, locale) === target);
  return page ? { pageId: page.id, locale } : null;
}

/**
 * True if `pathname` (the one from `useLocation()`) is the address of the page `pageId`, in the language of
 * the address: for `aria-current="page"` on a menu link. A parent page is not current when one of its child pages is displayed,
 * and no page is current on an unknown address.
 */
export function isCurrentPage(pageId: string, pathname: string): boolean {
  return findPage(pathname)?.pageId === pageId;
}

/** All the addresses of the site (one per page and per language), for pre-rendering and the sitemap. */
export function getAllRoutes(): { pageId: string; locale: Locale; path: string }[] {
  return locales.flatMap(locale => getPages().map(({ id, slug }) => ({ pageId: id, locale, path: toPath(slug, locale) })));
}
