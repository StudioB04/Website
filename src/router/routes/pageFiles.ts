/**
 * Discovery of pages from the file paths of `src/pages`.
 *
 * A page is the file `<Folder>/<Folder>.tsx` (the file name is that of its folder). Its identifier is the path
 * of the folders, in camelCase and separated by dots: `Print/Global/Global.tsx` gives `print.global`, which is also the path of the
 * block of the page in the language JSON files (`pages.print.global`). A folder may contain only subfolders of pages.
 *
 * No dependency on Vite or React: this module only receives paths, which makes it testable on its own.
 */

/** Identifier of the home: `Home/Home.tsx`, served at the root of each language. */
export const HOME_ID = "home";

/** `/src/pages/Print/Global/Global.tsx`: the parent folders, then `Global/Global.tsx` (same name for the folder and the file). */
const PAGE_FILE = /^\/src\/pages\/((?:[^/]+\/)*?)([^/]+)\/\2\.tsx$/;

export interface PageFile {
  /** Original file path (`/src/pages/Print/Global/Global.tsx`). */
  file: string;
  /** One element per folder, in camelCase (`["print", "global"]`). */
  segments: string[];
  /** `segments` joined by dots (`print.global`): the key of the page in the language JSON files. */
  id: string;
  /** Address of the page, the same in every language: one element per folder, in kebab-case, without edge slashes (`print/trade-shows`). Empty for the home. */
  slug: string;
}

export function lowerFirst(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** `tradeShows` → `trade-shows`: the address of a folder. */
export function toKebabCase(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/** Reads a file path: returns the page it defines, or `null` if it is not a page (test, helper, style…). */
export function parsePageFile(file: string): PageFile | null {
  const match = PAGE_FILE.exec(file);
  if (!match) return null;

  const folders = [...match[1].split("/").filter(Boolean), match[2]];
  const segments = folders.map(lowerFirst);
  const isHome = segments.length === 1 && segments[0] === HOME_ID;
  return { file, segments, id: segments.join("."), slug: isHome ? "" : segments.map(toKebabCase).join("/") };
}

/** The pages of a list of file paths, the home first then in alphabetical order. Two files for the same page: error. */
export function toPageFiles(files: string[]): PageFile[] {
  const pages = files.flatMap(file => parsePageFile(file) ?? []);

  const seen = new Map<string, string>();
  for (const { id, file } of pages) {
    const other = seen.get(id);
    if (other !== undefined) throw new Error(`Two files define the same page "${id}": ${other} and ${file}.`);
    seen.set(id, file);
  }

  const rank = (page: PageFile) => (page.id === HOME_ID ? "" : page.id);
  return pages.sort((a, b) => rank(a).localeCompare(rank(b)));
}
