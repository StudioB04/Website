import { StrictMode } from "react";
import { prerender } from "react-dom/static";
import { StaticRouter } from "react-router";
import App from "@/App";
import { renderPageData, type PageData } from "@/pageData";
import { renderHead } from "@/head";
import { findPage, getLocaleFromPath } from "@/router";
import { loadLinkedinPosts } from "./linkedinPosts";

/**
 * Rend la page de l'adresse `url` : le HTML de `#root`, le `<head>`, le script des données, la langue et le statut (404 quand l'adresse n'a pas de page).
 * La page Actualités est rendue avec la première page de posts LinkedIn, que les moteurs de recherche lisent dans le HTML.
 */
export async function render(url: string) {
  const match = findPage(url);
  const locale = match?.locale ?? getLocaleFromPath(url);
  const pageData: PageData = match?.pageId === "blog" ? { linkedinPosts: await loadLinkedinPosts() } : {};

  const { prelude } = await prerender(
    <StrictMode>
      <StaticRouter location={url}>
        <App pageData={pageData} />
      </StaticRouter>
    </StrictMode>,
  );

  return {
    html: await new Response(prelude).text(),
    head: renderHead(match?.pageId ?? null, locale),
    data: renderPageData(pageData),
    locale,
    status: match ? 200 : 404,
  };
}
