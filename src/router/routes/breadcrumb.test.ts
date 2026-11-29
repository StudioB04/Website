import { describe, expect, it, vi } from "vitest";
import { translate } from "@/i18n";
import { getBreadcrumbTrail, getPageLabel } from "./breadcrumb";

// Pages simulées : l'accueil, deux pages réelles des JSON (`legal`, `web`), un dossier de pages imbriquées (`print` et `print.global`),
// une page sans libellé (`tradeShows`) et une page dont le dossier mère n'a pas de page à lui seul (`docs.guide`).
vi.mock("./pageModules", () => {
  const page = (id: string) => ({ id, file: `/src/pages/${id}.tsx`, segments: id.split("."), Component: () => null });
  return { getPageModules: () => ["home", "legal", "web", "docs.guide", "print", "print.global", "tradeShows", "news"].map(page) };
});

// Textes ajoutés à ceux des JSON : adresses des dossiers, libellés des pages imbriquées, `title` seul pour `news`.
const messages: Record<string, Record<string, string>> = {
  fr: {
    "pages.print.slug": "imprimerie",
    "pages.print.link": "Impression",
    "pages.print.global.link": "Global",
    "pages.print.global.heading": "Impression globale",
    "pages.docs.link": "Documentation",
    "pages.docs.guide.link": "Guide",
    "pages.news.title": "Actualités – StudioB04",
  },
  en: {
    "pages.print.slug": "print",
    "pages.print.link": "Print",
    "pages.print.global.heading": "Global print",
    "pages.docs.guide.link": "Guide",
    "pages.news.title": "News",
  },
};

vi.mock("@/i18n", async importOriginal => {
  const actual = await importOriginal<typeof import("@/i18n")>();
  return { ...actual, findMessage: (locale: "fr" | "en", key: string) => messages[locale]?.[key] ?? actual.findMessage(locale, key) };
});

describe("getPageLabel", () => {
  it("prefers the heading of the page to its menu label", () => {
    expect(getPageLabel("print.global", "fr")).toBe("Impression globale");
  });

  it("falls back to the menu label, then to the title without the site name", () => {
    expect(getPageLabel("web", "fr")).toBe("Numérique");
    expect(getPageLabel("web", "en")).toBe("Digital");
    expect(getPageLabel("news", "fr")).toBe("Actualités");
  });

  it("keeps a title that does not end with the site name", () => {
    expect(getPageLabel("news", "en")).toBe("News");
  });

  it("has no label for a page without any text", () => {
    expect(getPageLabel("tradeShows", "fr")).toBeUndefined();
  });
});

describe("getBreadcrumbTrail", () => {
  it("has no trail on the home page", () => {
    expect(getBreadcrumbTrail("home", "fr")).toBeNull();
    expect(getBreadcrumbTrail("home", "en")).toBeNull();
  });

  it("has no trail for an identifier that is not a page", () => {
    expect(getBreadcrumbTrail("unknown", "fr")).toBeNull();
    expect(getBreadcrumbTrail("print.unknown", "fr")).toBeNull();
    expect(getBreadcrumbTrail("docs", "fr")).toBeNull();
  });

  it("starts with the home page, then ends with the label of the current page", () => {
    expect(getBreadcrumbTrail("legal", "fr")).toEqual({ items: [{ label: "Accueil", to: "/" }], currentPageLabel: "Mentions légales" });
    expect(getBreadcrumbTrail("legal", "en")).toEqual({ items: [{ label: "Home", to: "/en/" }], currentPageLabel: "Legal notice" });
  });

  it("links the parent pages of a nested page, with their address in the language", () => {
    expect(getBreadcrumbTrail("print.global", "fr")).toEqual({
      items: [
        { label: "Accueil", to: "/" },
        { label: "Impression", to: "/imprimerie/" },
      ],
      currentPageLabel: "Impression globale",
    });
    expect(getBreadcrumbTrail("print.global", "en")?.items).toEqual([
      { label: "Home", to: "/en/" },
      { label: "Print", to: "/en/print/" },
    ]);
  });

  it("shows a parent folder without page as text, with no address", () => {
    expect(getBreadcrumbTrail("docs.guide", "fr")).toEqual({
      items: [{ label: "Accueil", to: "/" }, { label: "Documentation" }],
      currentPageLabel: "Guide",
    });
  });

  it("leaves out a parent folder without page and without label", () => {
    expect(getBreadcrumbTrail("docs.guide", "en")?.items).toEqual([{ label: "Home", to: "/en/" }]);
  });

  it("falls back to the name of the folder when the page has no text at all", () => {
    expect(getBreadcrumbTrail("tradeShows", "fr")?.currentPageLabel).toBe("tradeShows");
  });

  it("reads the label of the home page from the language files", () => {
    expect(getBreadcrumbTrail("legal", "fr")?.items[0].label).toBe(translate("fr", "common.breadcrumb.home"));
    expect(getBreadcrumbTrail("legal", "en")?.items[0].label).toBe(translate("en", "common.breadcrumb.home"));
  });
});
