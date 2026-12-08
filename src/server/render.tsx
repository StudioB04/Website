import { StrictMode } from "react";
import { prerender } from "react-dom/static";
import { StaticRouter } from "react-router";
import App from "@/App";
import { getLinkedinPosts } from "@/api/Linkedin";
import { LINKEDIN_PAGE_SIZE } from "@/config";
import { renderPageData, type PageData } from "@/pageData";
import { renderHead } from "@/head";
import { defaultLocale, type Locale } from "@/i18n";
import { findRoute, Routes } from "@/router";

/** The first page of posts, or `null` when LinkedIn cannot be read (token missing, expired or refused): the news page is then rendered without posts. */
function readFirstPosts() {
  return getLinkedinPosts({ from: 0, length: LINKEDIN_PAGE_SIZE }).catch((error: unknown) => {
    console.warn(`News: the LinkedIn posts could not be read (${error instanceof Error ? error.message : String(error)}).`);

    return null;
  });
}

/**
 * Renders the page at the address `url`: the HTML of `#root`, the `<head>`, the data script, the language and the status (404 when the address
 * has no page). `locale` is the language of the visitor, which the address does not give: the browser reads it back in the data script.
 * The news page is rendered with the first page of LinkedIn posts, which search engines read in the HTML.
 */
export async function render(url: string, locale: Locale = defaultLocale) {
  const route = findRoute(url);
  const pageData: PageData = { locale, ...(route === Routes.Blog ? { linkedinPosts: await readFirstPosts() } : {}) };

  const { prelude } = await prerender(
    <StrictMode>
      <StaticRouter location={url}>
        <App pageData={pageData} />
      </StaticRouter>
    </StrictMode>,
  );

  return {
    html: await new Response(prelude).text(),
    head: renderHead(route, locale),
    data: renderPageData(pageData),
    locale,
    status: route ? 200 : 404,
  };
}
