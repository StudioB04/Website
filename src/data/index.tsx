import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { LinkedinPost } from "@/api";

/** Les données lues pendant le build, avec lesquelles une page est pré-rendue puis hydratée. */
export interface PageData {
  /** Les posts LinkedIn : `null` quand le build n'a pas pu les lire, absent quand la page d'arrivée n'est pas Actualités. */
  linkedinPosts?: LinkedinPost[] | null;
}

export const PAGE_DATA_ID = "page-data";

const PageDataContext = createContext<PageData>({});

export function PageDataProvider({ data = {}, children }: { data?: PageData; children: ReactNode }) {
  return <PageDataContext.Provider value={data}>{children}</PageDataContext.Provider>;
}

export function usePageData(): PageData {
  return useContext(PageDataContext);
}

// Les données de la page, dans une balise <script> que le navigateur ne lit pas comme du code : `<` et les séparateurs de ligne
// Unicode y sont écrits en \uXXXX, pour qu'un texte de post ne puisse ni refermer la balise ni casser la ligne.
export function renderPageData(data: PageData): string {
  if (Object.keys(data).length === 0) return "";

  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return `<script type="application/json" id="${PAGE_DATA_ID}">${json}</script>`;
}

// Les données du HTML pré-rendu, à lire avant l'hydratation : le navigateur doit rendre exactement ce que le serveur a rendu.
// Sans balise, ou avec une balise illisible (serveur de dev, page vue sans le build), la page n'a pas de données.
export function readPageData(doc: Document = document): PageData {
  const text = doc.getElementById(PAGE_DATA_ID)?.textContent;
  if (!text) return {};

  try {
    return JSON.parse(text) as PageData;
  } catch {
    return {};
  }
}
