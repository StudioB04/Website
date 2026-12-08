import { describe, expect, it, vi } from "vitest";
import { translate } from "@/i18n";
import { getBreadcrumbTrail, getPageLabel } from "./breadcrumb";

/**
 * Mocked pages: the home, two real pages from the JSON files (`legal`, `web`), a folder of nested pages (`print` and `print.global`),
 * a page without a label (`tradeShows`) and a page whose parent folder has no page of its own (`docs.guide`).
 */
vi.mock("./pageModules", async () => {
  const { toKebabCase } = await import("./pageFiles");
  const page = (id: string) => ({
    id,
    file: `/src/pages/${id}.tsx`,
    segments: id.split("."),
    slug: id === "home" ? "" : id.split(".").map(toKebabCase).join("/"),
    Component: () => null,
  });
  return { getPageModules: () => ["home", "legal", "web", "docs.guide", "print", "print.global", "tradeShows", "news"].map(page) };
});

/** Texts added to those of the JSON files: labels of the nested pages, `title` alone for `news`. */
const messages: Record<string, Record<string, string>> = {
  fr: {
    "pages.print.link": "Impression",
    "pages.print.global.link": "Global",
    "pages.print.global.heading": "Impression globale",
    "pages.docs.link": "Documentation",
    "pages.docs.guide.link": "Guide",
    "pages.news.title": "Actualités",
  },
  en: {
    "pages.print.link": "Print",
    "pages.print.global.heading": "Global print",
    "pages.docs.guide.link": "Guide",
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

  it("falls back to the menu label, then to the title", () => {
    expect(getPageLabel("web", "fr")).toBe("Numérique");
    expect(getPageLabel("web", "en")).toBe("Digital");
    expect(getPageLabel("news", "fr")).toBe("Actualités");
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

  it("links the parent pages of a nested page, with their address", () => {
    expect(getBreadcrumbTrail("print.global", "fr")).toEqual({
      items: [
        { label: "Accueil", to: "/" },
        { label: "Impression", to: "/print/" },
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
