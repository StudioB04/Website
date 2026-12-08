import type { ComponentType } from "react";
import { toPageFiles, type PageFile } from "./pageFiles";

/**
 * All the pages, found by Vite at build time (no list to maintain by hand). Tests are excluded here;
 * `toPageFiles` then keeps only the `<Folder>/<Folder>.tsx` files.
 */
const components = import.meta.glob<ComponentType>(["/src/pages/**/*.tsx", "!/src/pages/**/*.test.tsx"], {
  eager: true,
  import: "default",
});

export interface PageModule extends PageFile {
  Component: ComponentType;
}

let modules: PageModule[] | undefined;

/**
 * The pages of the site. Read on the first call and not when the module is imported: a page can thus import `@/router`
 * without creating a cycle at evaluation.
 */
export function getPageModules(): PageModule[] {
  modules ??= toPageFiles(Object.keys(components)).map(page => {
    const Component = components[page.file];
    if (!Component) throw new Error(`${page.file} must export a default component.`);
    return { ...page, Component };
  });

  return modules;
}
