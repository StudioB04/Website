import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { LinkedinData } from "@/linkedin";

/** Les données que le serveur a lues pour rendre une page : le navigateur les relit avant l'hydratation, pour rendre exactement la même page. */
export interface PageData {
  /** La première page de posts LinkedIn : `null` quand le serveur n'a pas pu la lire, absente quand la page d'arrivée n'est pas Actualités. */
  linkedinPosts?: LinkedinData | null;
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

// Les données du HTML rendu par le serveur, à lire avant l'hydratation : le navigateur doit rendre exactement ce que le serveur a rendu.
// Sans balise, ou avec une balise illisible (serveur de dev, qui ne rend rien), la page n'a pas de données.
export function readPageData(doc: Document = document): PageData {
  const text = doc.getElementById(PAGE_DATA_ID)?.textContent;
  if (!text) return {};

  try {
    return JSON.parse(text) as PageData;
  } catch {
    return {};
  }
}
