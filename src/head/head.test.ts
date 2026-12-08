import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@/config";
import { dictionaries } from "@/i18n";
import { escapeHtml, getPageMeta, renderHead } from "@/head";
import { Routes } from "@/router";

describe("head", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  });

  it("renders title, description and canonical, and no hreflang since a page has the same address in every language", () => {
    const head = renderHead(Routes.Legal, "fr");
    expect(head).toContain("<title>Mentions légales | StudioB04</title>");
    expect(head).toContain('<meta name="description"');
    expect(head).toContain(`<link rel="canonical" href="${SITE_URL}/mentions-legales" />`);
    expect(head).not.toContain("hreflang");
    expect(head).toContain('<meta property="og:locale" content="fr_FR" />');
  });

  describe("page description", () => {
    it("is the description of the page", () => {
      expect(getPageMeta(Routes.Web, "fr").description).toBe(dictionaries.fr.pages.web.description);
      expect(getPageMeta(null, "en").description).not.toMatch(/^pages\./);
    });

    it("is the one of the home page for a page without description, never a key", () => {
      const print = dictionaries.fr.pages.print as Record<string, unknown>;
      const description = print.description;

      delete print.description;
      try {
        expect(getPageMeta(Routes.Print, "fr").description).toBe(dictionaries.fr.pages.home.description);
        expect(renderHead(Routes.Print, "fr")).toContain(`<meta name="description" content="${escapeHtml(dictionaries.fr.pages.home.description)}" />`);
      } finally {
        print.description = description;
      }
    });
  });

  describe("page title", () => {
    it("is the pageTitle of the page followed by the site name, added once, in every language", () => {
      expect(getPageMeta(Routes.Legal, "fr").title).toBe(`${dictionaries.fr.pages.legal.pageTitle} | StudioB04`);
      expect(getPageMeta(Routes.Legal, "en").title).toBe(`${dictionaries.en.pages.legal.pageTitle} | StudioB04`);
      expect(renderHead(Routes.Legal, "en")).toContain("<title>Legal notice | StudioB04</title>");
    });

    it("reads the pageTitle, not the title (which is the heading of the page), on every page including the home page", () => {
      expect(getPageMeta(Routes.Home, "fr").title).toBe("Accueil | StudioB04");
      expect(getPageMeta(Routes.Home, "en").title).toBe("Home | StudioB04");
      expect(getPageMeta(Routes.Web, "fr").title).toBe(`${dictionaries.fr.pages.web.pageTitle} | StudioB04`);
      expect(getPageMeta(Routes.Web, "fr").title).not.toContain(dictionaries.fr.pages.web.title);
    });

    it("gives an address without page the error title, with the 404 status", () => {
      expect(getPageMeta(null, "fr").title).toBe("Erreur 404 | StudioB04");
      expect(getPageMeta(null, "en").title).toBe("Error 404 | StudioB04");
      expect(renderHead(null, "en")).toContain("<title>Error 404 | StudioB04</title>");
    });

    it("uses the same title for the browser tab and for og:title", () => {
      const head = renderHead(Routes.Legal, "fr");
      expect(head).toContain('<meta property="og:title" content="Mentions légales | StudioB04" />');
    });

    it("has a pageTitle on every page and on the error page, in both languages, without the site name", () => {
      for (const locale of ["fr", "en"] as const) {
        for (const [id, page] of Object.entries(dictionaries[locale].pages)) {
          expect("pageTitle" in page && typeof page.pageTitle === "string", `${locale}.${id}`).toBe(true);
          if ("pageTitle" in page) expect(page.pageTitle, `${locale}.${id}`).not.toContain("StudioB04");
        }
      }
    });
  });

  it("gives a page the same canonical in both languages, and the home the site root", () => {
    expect(renderHead(Routes.Legal, "en")).toContain(`<link rel="canonical" href="${SITE_URL}/mentions-legales" />`);
    expect(renderHead(Routes.Home, "fr")).toContain(`<link rel="canonical" href="${SITE_URL}/" />`);
    expect(renderHead(Routes.Home, "en")).toContain(`<link rel="canonical" href="${SITE_URL}/" />`);
  });

  it("tells the language of the page with og:locale", () => {
    expect(renderHead(Routes.Home, "fr")).toContain('<meta property="og:locale" content="fr_FR" />');
    expect(renderHead(Routes.Home, "en")).toContain('<meta property="og:locale" content="en_GB" />');
  });

  it("adds JSON-LD on the home page only", () => {
    expect(renderHead(Routes.Home, "en")).toContain("application/ld+json");
    expect(renderHead(Routes.Legal, "en")).not.toContain("application/ld+json");
  });

  it("marks the not found page as noindex without canonical", () => {
    const head = renderHead(null, "fr");
    expect(head).toContain('content="noindex"');
    expect(head).not.toContain("canonical");
  });

  it("does not add noindex on regular pages by default", () => {
    expect(renderHead(Routes.Home, "fr")).not.toContain("noindex");
  });
});

describe("head in preprod mode", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("adds noindex on every page while keeping the canonical", async () => {
    vi.stubEnv("VITE_NOINDEX", "true");
    vi.resetModules();
    const { renderHead: renderPreprodHead } = await import("@/head");

    const head = renderPreprodHead(Routes.Legal, "en");
    expect(head).toContain('<meta name="robots" content="noindex" />');
    expect(head).toContain('rel="canonical"');
  });
});
