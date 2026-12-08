import { findMessage, translate, type Locale } from "@/i18n";
import { getPageKey, Routes } from "@/router";

export interface BreadcrumbTrail {
  /** The home: the pages are all one level below it. */
  items: { label: string; to: string }[];
  currentPageLabel: string;
}

/**
 * Label of a page in the breadcrumb: its `heading` (that of the `h1`), otherwise its `link` (that of the menu), otherwise its `title` (without the site
 * name, which is only added in the `<head>`). `undefined` if the page has none of these texts.
 */
export function getPageLabel(route: Routes, locale: Locale): string | undefined {
  const block = `pages.${getPageKey(route)}`;

  return findMessage(locale, `${block}.heading`) ?? findMessage(locale, `${block}.link`) ?? findMessage(locale, `${block}.title`);
}

/** The path of the page `route` for the design system's `Breadcrumb` component: the home, then the page itself as `currentPageLabel`. `null` for the home. */
export function getBreadcrumbTrail(route: Routes, locale: Locale): BreadcrumbTrail | null {
  if (route === Routes.Home) return null;

  return {
    items: [{ label: translate(locale, "common.breadcrumb.home"), to: Routes.Home }],
    currentPageLabel: getPageLabel(route, locale) ?? getPageKey(route),
  };
}
