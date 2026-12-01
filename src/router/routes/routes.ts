import type { ComponentType } from "react";
import { defaultLocale, isLocale, locales, type Locale } from "@/i18n";
import { getPageModules } from "./pageModules";

/**
 * Identifiant d'une page : le chemin de ses dossiers dans `src/pages`, en camelCase, séparé par des points (`Print/Global/Global.tsx` →
 * `"print.global"`). TypeScript le déduit des JSON de langue ; un test vérifie que chaque page trouvée dans `src/pages` y a son bloc.
 */

export interface Page {
  id: string;
  /** Adresse de la page, la même dans toutes les langues, sans préfixe de langue ni slash de bord (`print/global`). Vide pour l'accueil. */
  slug: string;
  Component: ComponentType;
}

let pages: Page[] | undefined;

/** Les pages du site, trouvées dans `src/pages` : l'accueil d'abord, puis par ordre alphabétique. */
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

/** Adresse complète d'une page dans une langue : `/print/global/` en français, `/en/print/global/` en anglais. Un identifiant sans page est une erreur. */
export function getPath(pageId: string, locale: Locale): string {
  const page = getPages().find(({ id }) => id === pageId);
  if (!page) throw new Error(`Aucune page « ${pageId} » dans src/pages.`);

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
 * Vrai si `pathname` (celui de `useLocation()`) est l'adresse de la page `pageId`, dans la langue de
 * l'adresse : pour `aria-current="page"` sur le lien d'un menu. Une page mère n'est pas courante quand une de ses pages filles est affichée,
 * et aucune page ne l'est sur une adresse inconnue.
 */
export function isCurrentPage(pageId: string, pathname: string): boolean {
  return findPage(pathname)?.pageId === pageId;
}

/** Toutes les adresses du site (une par page et par langue), pour le pré-rendu et le sitemap. */
export function getAllRoutes(): { pageId: string; locale: Locale; path: string }[] {
  return locales.flatMap(locale => getPages().map(({ id, slug }) => ({ pageId: id, locale, path: toPath(slug, locale) })));
}
