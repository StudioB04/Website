import { findMessage, translate, type Locale } from "@/i18n";
import { HOME_ID } from "./pageFiles";
import { getPageIds, getPath } from "./routes";

export interface BreadcrumbEntry {
  label: string;
  /** Adresse de la page, sans le sous-dossier d'hébergement. Absente pour un dossier qui n'a pas de page à lui seul. */
  to?: string;
}

export interface BreadcrumbTrail {
  /** L'accueil, puis les pages mères de la page courante, de la plus haute à la plus proche. */
  items: BreadcrumbEntry[];
  currentPageLabel: string;
}

/**
 * Libellé d'une page dans le fil d'Ariane : son `heading` (celui du `h1`), sinon son `link` (celui du menu), sinon son `title` sans le
 * suffixe du site (`Mentions légales – StudioB04` → `Mentions légales`). `undefined` si la page n'a aucun de ces textes.
 */
export function getPageLabel(pageId: string, locale: Locale): string | undefined {
  const heading = findMessage(locale, `pages.${pageId}.heading`);
  if (heading !== undefined) return heading;

  const link = findMessage(locale, `pages.${pageId}.link`);
  if (link !== undefined) return link;

  const title = findMessage(locale, `pages.${pageId}.title`);
  const suffix = ` – ${translate(locale, "site.name")}`;
  return title?.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

/**
 * Le chemin de la page `pageId` pour le composant `Breadcrumb` du design system : l'accueil, puis chaque dossier parent de l'identifiant
 * (`print.global` → `print`), et la page elle-même en `currentPageLabel`. Un parent sans page à lui seul (dossier sans `.tsx`) est du
 * texte, sans adresse ; s'il n'a aucun libellé dans les JSON, il est omis. `null` pour l'accueil, qui n'a pas de chemin, et pour un
 * identifiant qui n'est pas une page.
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
