import { StrictMode } from "react";
import { prerender } from "react-dom/static";
import { StaticRouter } from "react-router";
import App from "@/App";
import { renderPageData, type PageData } from "@/pageData";
import { renderHead } from "@/head";
import { findPage, getLocaleFromPath } from "@/router";
import { loadLinkedinPosts } from "./linkedinPosts";

/**
 * Renders the page at the address `url`: the HTML of `#root`, the `<head>`, the data script, the language and the status (404 when the address
 * has no page). The news page is rendered with the first page of LinkedIn posts, which search engines read in the HTML.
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
