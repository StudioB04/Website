/**
 * @fileoverview The site's server: a request comes in, a response goes out, without depending on Netlify or Vite. The rendering, the HTML template,
 * the list of addresses and the reading of the LinkedIn posts are provided by the caller (`site.ts` for Netlify, fakes in the tests).
 */

import { locales, type Locale } from "@/i18n";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/preference";
import type { LinkedinPage } from "@/api/Linkedin";
import { LINKEDIN_PAGE_SIZE } from "@/config";

export interface RenderResult {
  html: string;
  head: string;
  data: string;
  locale: string;
  /** 404 for an address with no page: the error page is rendered all the same. */
  status: number;
}

export interface HandlerOptions {
  /** The `index.html` built by Vite, with the markers `<!--app-head-->`, `<!--app-html-->` and `<!--app-data-->`. */
  template: string;
  /** `path` starts with `/` and has no trailing slash (except the home); `locale` is the language of the visitor, which the address does not give. */
  render: (path: string, locale: Locale) => Promise<RenderResult>;
  /** The addresses of the pages, for the sitemap. */
  routes: string[];
  /** A page of LinkedIn posts for `/api/linkedin-posts`: `length` posts from the `from`th. Rejects when they could not be read (token missing or refused). */
  getLinkedinPosts: (page: { from: number; length: number }) => Promise<LinkedinPage>;
  /** Without a trailing slash. */
  siteUrl: string;
  /** Preproduction: pages with the noindex tag, an `X-Robots-Tag: noindex` header on every answer, and no sitemap. */
  noindex: boolean;
}

/** For the browser: always revalidate. For Netlify's CDN: keep for 5 minutes, then serve the old version while it renews. */
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, durable, s-maxage=300, stale-while-revalidate=86400",
};

/**
 * A page has one address for every language, so its answer depends on the `lang` cookie and on the browser's language: the CDN keeps one copy
 * for each. Every page carries the same header, as Netlify requires.
 */
const PAGE_CACHE_HEADERS = { ...CACHE_HEADERS, "Netlify-Vary": `language=${locales.join("|")},cookie=${LOCALE_COOKIE}` };

const LINKEDIN_POSTS_PATH = "/api/linkedin-posts";

/** LinkedIn counts posts by rank: beyond these limits the request makes no sense, and each different rank would be one more call to LinkedIn. 20 is the size of a batch of images. */
const MAX_FROM = 1000;
const MAX_LENGTH = 20;

function text(body: string, status: number, type = "text/plain", headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "Content-Type": `${type}; charset=utf-8`, ...headers } });
}

/** An API error: never kept by the CDN, so that a page read too early or a LinkedIn incident does not stay on the site for an hour. */
function apiError(error: string, status: number): Response {
  return text(JSON.stringify({ error }), status, "application/json", { "Cache-Control": "no-store" });
}

/** A non-negative integer written in digits: `fallback` when the parameter is missing, `null` when it is invalid or outside `[min, max]`. */
function integerParam(value: string | null, fallback: number, min: number, max: number): number | null {
  if (value === null) return fallback;
  if (!/^\d{1,6}$/.test(value)) return null;

  const number = Number(value);

  return number >= min && number <= max ? number : null;
}

export function createHandler({ template, render, routes, getLinkedinPosts, siteUrl, noindex }: HandlerOptions) {
  /** The replacements are functions: with a string, `$&` or `$'` in a text (a post, a price) would be interpreted by `replace`. */
  function fillTemplate({ html, head, data, locale }: RenderResult): string {
    return template
      .replace('<html lang="fr">', `<html lang="${locale}">`)
      .replace("<!--app-head-->", () => head)
      .replace("<!--app-html-->", () => html)
      .replace("<!--app-data-->", () => data);
  }

  function robots(): Response {
    /** Preprod: no `Disallow`, otherwise the noindex tag would never be read. */
    return text(noindex ? "User-agent: *\nAllow: /\n" : `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`, 200, "text/plain", CACHE_HEADERS);
  }

  function sitemap(): Response {
    if (noindex) return text("Not found", 404);

    const today = new Date().toISOString().slice(0, 10);
    const urls = routes.map(path => `  <url><loc>${siteUrl}${path}</loc><lastmod>${today}</lastmod></url>`);

    return text(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
      200,
      "application/xml",
      CACHE_HEADERS,
    );
  }

  /** A page of posts (see `LinkedinPage`): `from` is the rank of the first post, `length` the number of posts. A token that is missing or refused gives 503. */
  async function linkedinPosts(params: URLSearchParams): Promise<Response> {
    const from = integerParam(params.get("from"), 0, 0, MAX_FROM);
    const length = integerParam(params.get("length"), LINKEDIN_PAGE_SIZE, 1, MAX_LENGTH);

    if (from === null || length === null) return apiError("invalid-parameters", 400);

    try {
      return text(JSON.stringify(await getLinkedinPosts({ from, length })), 200, "application/json", CACHE_HEADERS);
    } catch (error) {
      console.warn(`News: the LinkedIn posts could not be read (${error instanceof Error ? error.message : String(error)}).`);

      return apiError("unavailable", 503);
    }
  }

  async function route(pathname: string, search: string, headers: Headers): Promise<Response> {
    if (pathname === "/robots.txt") return robots();
    if (pathname === "/sitemap.xml") return sitemap();
    if (pathname === LINKEDIN_POSTS_PATH) return linkedinPosts(new URLSearchParams(search));

    /** A file address that does not exist (the CDN serves those that do): no need to render the error page. */
    if (/\.[^/]+$/.test(pathname)) return text("Not found", 404);

    /** One address per page: without a trailing slash. Leading slashes are reduced to one: `//example.com/` must not become a redirect to another site. */
    if (pathname !== "/" && pathname.endsWith("/")) {
      return new Response(null, { status: 301, headers: { Location: `${pathname.replace(/^\/+/, "/").replace(/\/+$/, "") || "/"}${search}` } });
    }

    const locale = resolveLocale({ cookie: headers.get("cookie"), acceptLanguage: headers.get("accept-language") });
    const result = await render(pathname, locale);

    return text(fillTemplate(result), result.status, "text/html", PAGE_CACHE_HEADERS);
  }

  async function respond(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") return text("Method Not Allowed", 405, "text/plain", { Allow: "GET, HEAD" });

    const { pathname, search } = new URL(request.url);

    try {
      const response = await route(pathname, search, request.headers);

      return request.method === "HEAD" ? new Response(null, response) : response;
    } catch (error) {
      console.error(error);

      return text("Erreur interne du serveur", 500);
    }
  }

  /** Preproduction: the header covers what the meta tag cannot (JSON, text, redirects, errors), so no answer can be indexed. */
  return async function handle(request: Request): Promise<Response> {
    const response = await respond(request);

    if (noindex) response.headers.set("X-Robots-Tag", "noindex");

    return response;
  };
}
