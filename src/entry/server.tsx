import { StrictMode } from "react";
import { prerender } from "react-dom/static";
import { StaticRouter } from "react-router";
import App from "@/App";
import { BASE_URL, NOINDEX, SITE_URL } from "@/config";
import { renderPageData } from "@/data";
import { renderHead } from "@/head";
import { getAllRoutes, findPage, getLocaleFromPath } from "@/router";
import { loadPageData } from "./pageData";

export { getAllRoutes, NOINDEX, SITE_URL };
export { getStaticData } from "./pageData";

export async function render(url: string) {
  const match = findPage(url);
  const locale = match?.locale ?? getLocaleFromPath(url);
  const pageData = await loadPageData(match?.pageId ?? null);

  const { prelude } = await prerender(
    <StrictMode>
      <StaticRouter basename={BASE_URL} location={`${BASE_URL}${url.slice(1)}`}>
        <App pageData={pageData} />
      </StaticRouter>
    </StrictMode>,
  );

  return {
    html: await new Response(prelude).text(),
    head: renderHead(match?.pageId ?? null, locale),
    data: renderPageData(pageData),
    locale,
  };
}
