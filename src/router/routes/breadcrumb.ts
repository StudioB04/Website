import { findMessage, translate, type Locale } from "@/i18n";
import { HOME_ID } from "./pageFiles";
import { getPageIds, getPath } from "./routes";

interface BreadcrumbEntry {
  label: string;
  /** Address of the page. Absent for a folder that has no page of its own. */
  to?: string;
}

export interface BreadcrumbTrail {
  /** The home, then the parent pages of the current page, from the highest to the nearest. */
  items: BreadcrumbEntry[];
  currentPageLabel: string;
}

/**
 * Label of a page in the breadcrumb: its `heading` (that of the `h1`), otherwise its `link` (that of the menu), otherwise its `title` (without the site
 * name, which is only added in the `<head>`). `undefined` if the page has none of these texts.
 */
export function getPageLabel(pageId: string, locale: Locale): string | undefined {
  const heading = findMessage(locale, `pages.${pageId}.heading`);
  if (heading !== undefined) return heading;

  const link = findMessage(locale, `pages.${pageId}.link`);
  if (link !== undefined) return link;

  return findMessage(locale, `pages.${pageId}.title`);
}

/**
 * The path of the page `pageId` for the design system's `Breadcrumb` component: the home, then each parent folder of the identifier
 * (`print.global` → `print`), and the page itself as `currentPageLabel`. A parent with no page of its own (a folder without a `.tsx`) is
 * text, with no address; if it has no label in the JSON files, it is omitted. `null` for the home, which has no path, and for an
 * identifier that is not a page.
 */
export function getBreadcrumbTrail(pageId: string, locale: Locale): BreadcrumbTrail | null {
  const pageIds = getPageIds();
  if (pageId === HOME_ID || !pageIds.includes(pageId)) return null;

  const segments = pageId.split(".");
  const items: BreadcrumbEntry[] = [{ label: translate(locale, "common.breadcrumb.home"), to: getPath(HOME_ID, locale) }];

  for (let depth = 1; depth < segments.length; depth++) {
    const parentId = segments.slice(0, depth).join(".");
    const label = getPageLabel(parentId, locale);
    if (label === undefined) continue;

    items.push(pageIds.includes(parentId) ? { label, to: getPath(parentId, locale) } : { label });
  }

  return { items, currentPageLabel: getPageLabel(pageId, locale) ?? segments[segments.length - 1] };
}
