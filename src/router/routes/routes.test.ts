import { describe, expect, it } from "vitest";
import { locales, translate, type MessageKey } from "@/i18n";
import { findPage, getAllRoutes, getAlternates, getLocaleFromPath, getPageIds, getPages, getPath } from "@/router";

describe("routes", () => {
  it("puts the default locale at the root and prefixes the others", () => {
    expect(getPath("home", "fr")).toBe("/");
    expect(getPath("home", "en")).toBe("/en/");
    expect(getPath("legal", "fr")).toBe("/legal/");
    expect(getPath("legal", "en")).toBe("/en/legal/");
  });

  it("gives a page the same address in every locale: only the prefix changes", () => {
    for (const pageId of getPageIds()) {
      expect(getPath(pageId, "en")).toBe(`/en${getPath(pageId, "fr")}`);
    }
  });

  it("refuses an id that is not a page", () => {
    expect(() => getPath("unknown", "fr")).toThrow(/Aucune page « unknown »/);
  });

  it("returns the alternate path of a page in every locale", () => {
    expect(getAlternates("legal")).toEqual({ fr: "/legal/", en: "/en/legal/" });
    expect(getAlternates("home")).toEqual({ fr: "/", en: "/en/" });
  });

  it("finds a page from its path, with or without trailing slash", () => {
    expect(findPage("/")).toEqual({ pageId: "home", locale: "fr" });
    expect(findPage("/en")).toEqual({ pageId: "home", locale: "en" });
    expect(findPage("/en/legal/")).toEqual({ pageId: "legal", locale: "en" });
    expect(findPage("/legal")).toEqual({ pageId: "legal", locale: "fr" });
    expect(findPage("/unknown/")).toBeNull();
    expect(findPage("/fr/legal/")).toBeNull();
  });

  it("generates one route per page and per locale, all different", () => {
    const paths = getAllRoutes().map(({ path }) => path);

    expect(paths).toHaveLength(getPageIds().length * locales.length);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("reads the locale from the first path segment, defaulting to French", () => {
    expect(getLocaleFromPath("/en/whatever")).toBe("en");
    expect(getLocaleFromPath("/de/")).toBe("fr");
    expect(getLocaleFromPath("/")).toBe("fr");
    expect(getLocaleFromPath("/legal/")).toBe("fr");
  });
});

describe("pages found in src/pages", () => {
  it("lists the home page first, then the others", () => {
    expect(getPageIds()[0]).toBe("home");
    expect(getPageIds()).toContain("legal");
  });

  it("gives each page a component", () => {
    for (const { id, Component } of getPages()) {
      expect(typeof Component, id).toBe("function");
    }
  });

  it("has a pageTitle and a description in every language for every page (the folder must have its block in the JSON files)", () => {
    for (const locale of locales) {
      for (const pageId of getPageIds()) {
        for (const field of ["pageTitle", "description"] as const) {
          const key = `pages.${pageId}.${field}` as MessageKey;
          const text = translate(locale, key);

          expect(text, `${locale} ${key}`).not.toBe(key);
          expect(text.length, `${locale} ${key}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("never uses a locale code as the first part of an address (it would clash with a prefix)", () => {
    for (const { slug } of getPages()) {
      expect(locales as readonly string[]).not.toContain(slug.split("/")[0]);
    }
  });

  it("gives every page a different address, and only the home page an empty one", () => {
    const slugs = getPages().map(({ slug }) => slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    const withoutAddress = getPages().filter(({ slug }) => slug === "");

    expect(withoutAddress.map(({ id }) => id)).toEqual(["home"]);
  });
});
