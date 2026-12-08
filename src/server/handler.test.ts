// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/i18n";
import type { LinkedinPage } from "@/api/Linkedin";
import createLinkedinPostMock from "@/api/Linkedin/Linkedin.mock";
import { LINKEDIN_PAGE_SIZE } from "@/api/Linkedin";
import { createHandler, type RenderResult } from "./handler";

const template = `<!doctype html><html lang="fr"><head><!--app-head--></head><body><div id="root"><!--app-html--></div><!--app-data--></body></html>`;
const result: RenderResult = { html: "<h1>Accueil</h1>", head: "<title>Accueil</title>", data: "", locale: "fr", status: 200 };

const render = vi.fn(async (path: string, locale: Locale): Promise<RenderResult> => ({ ...result, html: `<h1>${path}</h1>`, locale }));
const linkedin: LinkedinPage = {
  posts: [createLinkedinPostMock({ id: "urn:li:share:1", text: "Prix : $& 100 € </script>" })],
  meta: { totalCount: 1, hasPrevious: false, hasNext: false },
};
const getLinkedinPosts = vi.fn<(page: { from: number; length: number }) => Promise<LinkedinPage>>(async () => linkedin);

function setup(options: { noindex?: boolean } = {}) {
  return createHandler({
    template,
    render,
    routes: ["/", "/mentions-legales"],
    getLinkedinPosts,
    siteUrl: "https://example.com",
    noindex: options.noindex ?? false,
  });
}

const get = (path: string, init?: RequestInit) => setup()(new Request(`https://example.com${path}`, init));

beforeEach(() => {
  render.mockClear();
  getLinkedinPosts.mockClear();
});

describe("pages", () => {
  it("fills the template with the head, the page and its data, and says the language of the page", async () => {
    render.mockResolvedValueOnce({ html: "<h1>Home</h1>", head: "<title>Home</title>", data: '<script id="page-data"></script>', locale: "en", status: 200 });

    const response = await get("/");
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(body).toContain('<html lang="en">');
    expect(body).toContain("<title>Home</title>");
    expect(body).toContain('<div id="root"><h1>Home</h1></div>');
    expect(body).toContain('<script id="page-data"></script>');
    expect(body).not.toContain("<!--app-");
  });

  it("renders the path of the request, without its query", async () => {
    await get("/mentions-legales?utm=1");

    expect(render).toHaveBeenCalledWith("/mentions-legales", "fr");
  });

  it("renders the page in the language of the cookie, otherwise of the browser, otherwise in French", async () => {
    await get("/", { headers: { cookie: "theme=dark; lang=en", "accept-language": "fr-FR,fr;q=0.9" } });
    await get("/", { headers: { "accept-language": "en-US,en;q=0.9,fr;q=0.8" } });
    await get("/");

    expect(render.mock.calls.map(([, locale]) => locale)).toEqual(["en", "en", "fr"]);
  });

  it("tells the CDN that a page depends on the cookie and on the language of the browser, the not found page included, and nothing else does", async () => {
    render.mockResolvedValueOnce({ ...result, status: 404 });

    for (const response of [await get("/"), await get("/inconnue")]) {
      expect(response.headers.get("Netlify-Vary")).toBe("language=fr|en,cookie=lang");
    }
    for (const path of ["/robots.txt", "/sitemap.xml", "/api/linkedin-posts"]) {
      expect((await get(path)).headers.get("Netlify-Vary"), path).toBeNull();
    }
  });

  it("writes a text with $ signs as it is", async () => {
    render.mockResolvedValueOnce({ ...result, html: "<p>Prix : $& $' $1</p>" });

    expect(await (await get("/")).text()).toContain("<p>Prix : $& $' $1</p>");
  });

  it("answers with the status of the render: the not found page is rendered with a 404", async () => {
    render.mockResolvedValueOnce({ ...result, html: "<h1>Erreur 404</h1>", status: 404 });

    const response = await get("/inconnue");

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("<h1>Erreur 404</h1>");
  });

  it("lets the CDN keep the pages, the not found one included, and the browser always ask again", async () => {
    render.mockResolvedValueOnce({ ...result, status: 404 });

    for (const response of [await get("/"), await get("/inconnue")]) {
      expect(response.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
      expect(response.headers.get("Netlify-CDN-Cache-Control")).toContain("s-maxage=300");
    }
  });

  it("answers a HEAD request with the same status and headers, without a body", async () => {
    const response = await get("/", { method: "HEAD" });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(await response.text()).toBe("");
  });

  it.each(["POST", "PUT", "DELETE", "PATCH"])("refuses %s, and says which methods are allowed", async method => {
    const response = await get("/", { method });

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
    expect(render).not.toHaveBeenCalled();
  });
});

describe("addresses", () => {
  it("redirects an address with a final slash to the one without it, query kept: one address per page", async () => {
    const response = await get("/mentions-legales/?x=1&y=2");

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/mentions-legales?x=1&y=2");
    expect(render).not.toHaveBeenCalled();
  });

  it("removes every final slash, and does not redirect the root", async () => {
    expect((await get("/mentions-legales//")).headers.get("Location")).toBe("/mentions-legales");
    expect((await get("/")).status).toBe(200);
  });

  it("never redirects to another site, whatever the slashes at the start", async () => {
    const response = await get("//example.org/evil/");

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/example.org/evil");
    expect((await get("//")).headers.get("Location")).toBe("/");
  });

  it("renders an address with slashes at the start but none at the end as it is: the page will not be found, nothing is redirected", async () => {
    const response = await get("//example.org/evil");

    expect(response.status).not.toBe(301);
    expect(render).toHaveBeenCalledWith("//example.org/evil", "fr");
  });

  it.each(["/favicon.ico", "/assets/index-abc.js", "/images/missing.png"])("answers 404 for the file %s without rendering a page", async path => {
    const response = await get(path);

    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(render).not.toHaveBeenCalled();
  });
});

describe("robots.txt and sitemap.xml", () => {
  it("points the robots to the sitemap in production", async () => {
    const response = await get("/robots.txt");

    expect(await response.text()).toBe("User-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml\n");
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
  });

  it("lists every address of the site in the sitemap, with today's date", async () => {
    const response = await get("/sitemap.xml");
    const body = await response.text();
    const today = new Date().toISOString().slice(0, 10);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(body).toContain(`<url><loc>https://example.com/</loc><lastmod>${today}</lastmod></url>`);
    expect(body).toContain(`<url><loc>https://example.com/mentions-legales</loc><lastmod>${today}</lastmod></url>`);
  });

  it("has no sitemap and no Disallow in the preproduction, or the noindex tag would never be read", async () => {
    const handle = setup({ noindex: true });

    expect(await (await handle(new Request("https://example.com/robots.txt"))).text()).toBe("User-agent: *\nAllow: /\n");
    expect((await handle(new Request("https://example.com/sitemap.xml"))).status).toBe(404);
  });
});

describe("X-Robots-Tag", () => {
  const paths = ["/", "/mentions-legales", "/blog/", "/missing.png", "/robots.txt", "/sitemap.xml", "/api/linkedin-posts", "/api/linkedin-posts?from=abc"];
  const request = (path: string, init?: RequestInit) => new Request(`https://example.com${path}`, init);

  it.each(paths)("is noindex on %s in the preproduction", async path => {
    expect((await setup({ noindex: true })(request(path))).headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it.each(paths)("is not set on %s in production", async path => {
    expect((await get(path)).headers.get("X-Robots-Tag")).toBeNull();
  });

  it("is noindex on the other answers of the preproduction: error page, HEAD, 405 and unavailable posts", async () => {
    const handle = setup({ noindex: true });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render.mockResolvedValueOnce({ ...result, status: 404 });
    getLinkedinPosts.mockRejectedValueOnce(new Error("refused"));

    const answers = [
      await handle(request("/unknown")),
      await handle(request("/", { method: "HEAD" })),
      await handle(request("/", { method: "POST" })),
      await handle(request("/api/linkedin-posts")),
    ];

    expect(answers.map(answer => answer.status)).toEqual([404, 200, 405, 503]);
    expect(answers.map(answer => answer.headers.get("X-Robots-Tag"))).toEqual(["noindex", "noindex", "noindex", "noindex"]);
  });

  it("is noindex when the render fails in the preproduction", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render.mockRejectedValueOnce(new Error("boom"));

    const response = await setup({ noindex: true })(request("/"));
    consoleError.mockRestore();

    expect(response.status).toBe(500);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });
});

describe("/api/linkedin-posts", () => {
  it("answers with the page of posts that it was given, as it is", async () => {
    const response = await get("/api/linkedin-posts?from=10&length=5");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(await response.json()).toEqual(JSON.parse(JSON.stringify(linkedin)));
  });

  it("asks for the page of the query, the first posts of a normal page when the query says nothing", async () => {
    await get("/api/linkedin-posts?from=10&length=5");
    await get("/api/linkedin-posts?from=20");
    await get("/api/linkedin-posts");

    expect(getLinkedinPosts.mock.calls.map(([page]) => page)).toEqual([
      { from: 10, length: 5 },
      { from: 20, length: LINKEDIN_PAGE_SIZE },
      { from: 0, length: LINKEDIN_PAGE_SIZE },
    ]);
  });

  it("lets the CDN keep the answer for a few minutes, as for the pages", async () => {
    const response = await get("/api/linkedin-posts");

    expect(response.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(response.headers.get("Netlify-CDN-Cache-Control")).toContain("s-maxage=300");
  });

  it("answers a HEAD request without a body", async () => {
    const response = await get("/api/linkedin-posts", { method: "HEAD" });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it.each(["from=-1", "from=abc", "from=1.5", "from=", "from=1001", "from=9999999", "length=0", "length=21", "length=x", "length=", "from=0&length=-5"])(
    "refuses the query %s without asking LinkedIn",
    async query => {
      const response = await get(`/api/linkedin-posts?${query}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "invalid-parameters" });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("Netlify-CDN-Cache-Control")).toBeNull();
      expect(getLinkedinPosts).not.toHaveBeenCalled();
    },
  );

  it.each(["from=0", "from=1000", "length=1", "length=20", "from=30&length=10"])("accepts the query %s", async query => {
    expect((await get(`/api/linkedin-posts?${query}`)).status).toBe(200);
  });

  it("answers 503, kept by nobody, when the posts could not be read, and says why in the logs only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    getLinkedinPosts.mockRejectedValueOnce(new Error("LinkedIn responded 401: token expired"));

    const response = await get("/api/linkedin-posts");

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(warn).toHaveBeenCalledWith("News: the LinkedIn posts could not be read (LinkedIn responded 401: token expired).");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Netlify-CDN-Cache-Control")).toBeNull();
  });

  it("reads the posts only when a request asks for them", async () => {
    await get("/");
    await get("/robots.txt");
    await get("/api/other/");
    expect(getLinkedinPosts).not.toHaveBeenCalled();

    await get("/api/linkedin-posts");
    expect(getLinkedinPosts).toHaveBeenCalledOnce();
  });

  it("does not answer to anything but GET and HEAD", async () => {
    const response = await get("/api/linkedin-posts", { method: "POST" });

    expect(response.status).toBe(405);
    expect(getLinkedinPosts).not.toHaveBeenCalled();
  });
});

describe("errors", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers 500, logs the error and shows nothing of it when the render fails", async () => {
    const failure = new Error("secret detail");
    render.mockRejectedValueOnce(failure);

    const response = await get("/");

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret detail");
    expect(response.headers.get("Netlify-CDN-Cache-Control")).toBeNull();
    expect(console.error).toHaveBeenCalledWith(failure);
  });

  it("shows nothing of the reason when the posts cannot be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    getLinkedinPosts.mockRejectedValueOnce(new Error("boom"));

    expect(await (await get("/api/linkedin-posts")).text()).not.toContain("boom");
  });
});
