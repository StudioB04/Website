import { describe, expect, it, vi } from "vitest";
import { dictionaries, translate } from "@/i18n";
import { Routes } from "@/router";
import { getBreadcrumbTrail, getPageLabel } from "./breadcrumbTrail";

/** Texts taken away from the JSON files (`undefined`): `Routes.Salons` keeps only its `title` in French, `Routes.Blog` has no text at all in English. */
const hidden: Record<string, string[]> = {
  fr: ["pages.salons.link", "pages.salons.heading"],
  en: ["pages.blog.link", "pages.blog.title", "pages.blog.heading"],
};

vi.mock("@/i18n", async importOriginal => {
  const actual = await importOriginal<typeof import("@/i18n")>();

  return { ...actual, findMessage: (locale: "fr" | "en", key: string) => (hidden[locale].includes(key) ? undefined : actual.findMessage(locale, key)) };
});

describe("getPageLabel", () => {
  it("prefers the heading of the page to its menu label", () => {
    expect(getPageLabel(Routes.Legal, "fr")).toBe("Mentions légales");
    expect(getPageLabel(Routes.Legal, "en")).toBe("Legal notice");
  });

  it("falls back to the menu label, then to the title", () => {
    expect(getPageLabel(Routes.Web, "fr")).toBe("Numérique");
    expect(getPageLabel(Routes.Web, "en")).toBe("Digital");
    expect(getPageLabel(Routes.Blog, "fr")).toBe(dictionaries.fr.pages.blog.link);
    expect(getPageLabel(Routes.Salons, "fr")).toBe(dictionaries.fr.pages.salons.title);
  });

  it("has no label for a page without any text", () => {
    expect(getPageLabel(Routes.Blog, "en")).toBeUndefined();
  });
});

describe("getBreadcrumbTrail", () => {
  it("has no trail on the home page", () => {
    expect(getBreadcrumbTrail(Routes.Home, "fr")).toBeNull();
    expect(getBreadcrumbTrail(Routes.Home, "en")).toBeNull();
  });

  it("starts with the home page, then ends with the label of the current page", () => {
    expect(getBreadcrumbTrail(Routes.Legal, "fr")).toEqual({ items: [{ label: "Accueil", to: "/" }], currentPageLabel: "Mentions légales" });
    expect(getBreadcrumbTrail(Routes.Legal, "en")).toEqual({ items: [{ label: "Home", to: "/" }], currentPageLabel: "Legal notice" });
  });

  it("falls back to the identifier of the page when it has no text at all", () => {
    expect(getBreadcrumbTrail(Routes.Blog, "en")?.currentPageLabel).toBe("blog");
  });

  it("reads the label of the home page from the language files", () => {
    expect(getBreadcrumbTrail(Routes.Legal, "fr")?.items[0].label).toBe(translate("fr", "common.breadcrumb.home"));
    expect(getBreadcrumbTrail(Routes.Legal, "en")?.items[0].label).toBe(translate("en", "common.breadcrumb.home"));
  });
});
