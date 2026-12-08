/**
 * @fileoverview Le serveur du site : une requête entre, une réponse sort, sans dépendre ni de Netlify ni de Vite. Le rendu, le modèle HTML, la
 * liste des adresses et la lecture des posts LinkedIn sont fournis par l'appelant (`site.ts` pour Netlify, des faux dans les tests).
 */

import { LINKEDIN_DEFAULT_COUNT } from "@/linkedin";
import type { LinkedinData } from "@/linkedin";

export interface RenderResult {
  html: string;
  head: string;
  data: string;
  locale: string;
  /** 404 pour une adresse sans page : la page d'erreur est rendue quand même. */
  status: number;
}

export interface HandlerOptions {
  /** L'`index.html` construit par Vite, avec les repères `<!--app-head-->`, `<!--app-html-->` et `<!--app-data-->`. */
  template: string;
  /** `path` commence et finit par `/`. */
  render: (path: string) => Promise<RenderResult>;
  getAllRoutes: () => { path: string }[];
  /** Une page de posts LinkedIn pour `/api/linkedin-posts`, ou `null` quand ils n'ont pas pu être lus (jeton absent ou refusé). */
  getLinkedinPosts: (page: { start: number; count: number }) => Promise<LinkedinData | null>;
  /** Sans slash final. */
  siteUrl: string;
  /** Preproduction: pages with the noindex tag, an `X-Robots-Tag: noindex` header on every answer, and no sitemap. */
  noindex: boolean;
}

/** Pour le navigateur : toujours revalider. Pour le CDN de Netlify : garder 5 minutes, puis servir l'ancienne version pendant qu'elle se renouvelle. */
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, durable, s-maxage=300, stale-while-revalidate=86400",
};

const LINKEDIN_POSTS_PATH = "/api/linkedin-posts";

/** LinkedIn compte les posts par rang : au-delà de ces limites, la demande n'a pas de sens, et chaque rang différent serait un appel de plus à LinkedIn. */
const MAX_START = 1000;
const MAX_COUNT = 50;

function text(body: string, status: number, type = "text/plain", headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "Content-Type": `${type}; charset=utf-8`, ...headers } });
}

/** Une erreur de l'API : jamais gardée par le CDN, pour qu'une page lue trop tôt ou un incident de LinkedIn ne reste pas une heure sur le site. */
function apiError(error: string, status: number): Response {
  return text(JSON.stringify({ error }), status, "application/json", { "Cache-Control": "no-store" });
}

/** Un entier positif ou nul écrit en chiffres : `fallback` quand le paramètre manque, `null` quand il est invalide ou hors de `[min, max]`. */
function integerParam(value: string | null, fallback: number, min: number, max: number): number | null {
  if (value === null) return fallback;
  if (!/^\d{1,6}$/.test(value)) return null;

  const number = Number(value);

  return number >= min && number <= max ? number : null;
}

export function createHandler({ template, render, getAllRoutes, getLinkedinPosts, siteUrl, noindex }: HandlerOptions) {
  /** Les remplacements sont des fonctions : avec une chaîne, `$&` ou `$'` dans un texte (un post, un prix) seraient interprétés par `replace`. */
  function fillTemplate({ html, head, data, locale }: RenderResult): string {
    return template
      .replace('<html lang="fr">', `<html lang="${locale}">`)
      .replace("<!--app-head-->", () => head)
      .replace("<!--app-html-->", () => html)
      .replace("<!--app-data-->", () => data);
  }

  function robots(): Response {
    /** Préprod : pas de `Disallow`, sinon la balise noindex ne serait jamais lue. */
    return text(noindex ? "User-agent: *\nAllow: /\n" : `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`, 200, "text/plain", CACHE_HEADERS);
  }

  function sitemap(): Response {
    if (noindex) return text("Not found", 404);

    const today = new Date().toISOString().slice(0, 10);
    const urls = getAllRoutes().map(({ path }) => `  <url><loc>${siteUrl}${path}</loc><lastmod>${today}</lastmod></url>`);

    return text(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
      200,
      "application/xml",
      CACHE_HEADERS,
    );
  }

  /** Ce que LinkedIn répond, tel quel (voir `LinkedinData`) : `start` est le rang du premier post, `count` le nombre de posts. */
  async function linkedinPosts(params: URLSearchParams): Promise<Response> {
    const start = integerParam(params.get("start"), 0, 0, MAX_START);
    const count = integerParam(params.get("count"), LINKEDIN_DEFAULT_COUNT, 1, MAX_COUNT);

    if (start === null || count === null) return apiError("invalid-parameters", 400);

    const data = await getLinkedinPosts({ start, count });

    return data ? text(JSON.stringify(data), 200, "application/json", CACHE_HEADERS) : apiError("unavailable", 503);
  }

  async function route(pathname: string, search: string): Promise<Response> {
    if (pathname === "/robots.txt") return robots();
    if (pathname === "/sitemap.xml") return sitemap();
    if (pathname === LINKEDIN_POSTS_PATH) return linkedinPosts(new URLSearchParams(search));

    /** Une adresse de fichier qui n'existe pas (le CDN sert ceux qui existent) : inutile de rendre la page d'erreur. */
    if (/\.[^/]+$/.test(pathname)) return text("Not found", 404);

    /** Les slashes de tête sont réduits à un : `//example.com` ne doit pas devenir une redirection vers un autre site. */
    if (!pathname.endsWith("/")) return new Response(null, { status: 301, headers: { Location: `${pathname.replace(/^\/+/, "/")}/${search}` } });

    const result = await render(pathname);

    return text(fillTemplate(result), result.status, "text/html", CACHE_HEADERS);
  }

  async function respond(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") return text("Method Not Allowed", 405, "text/plain", { Allow: "GET, HEAD" });

    const { pathname, search } = new URL(request.url);

    try {
      const response = await route(pathname, search);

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
