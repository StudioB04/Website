import { describe, expect, it } from "vitest";
import { locales, translate, type MessageKey } from "@/i18n";
import { getPageMeta } from "@/head";
import { findRoute, getPageKey, isCurrentPage, Routes } from "@/router";

describe("Routes", () => {
  it("gives the home the root address and every other page one address of its own", () => {
    const addresses = Object.values(Routes);

    expect(Routes.Home).toBe("/");
    expect(new Set(addresses).size).toBe(addresses.length);
    expect(addresses.filter(address => address !== Routes.Home).every(address => /^\/[a-z0-9]+(-[a-z0-9]+)*$/.test(address))).toBe(true);
  });

  it("is the same address in every language: it is the French name of the page", () => {
    expect(Routes.Legal).toBe("/mentions-legales");
    expect(Routes.Web).toBe("/numerique");
    expect(Routes.Blog).toBe("/actualites");
  });

  it("never starts an address with a language code", () => {
    for (const address of Object.values(Routes)) {
      expect(locales as readonly string[], address).not.toContain(address.split("/")[1]);
    }
  });

  it("has a pageTitle in every language for every page (the member must have its block in the language files)", () => {
    for (const locale of locales) {
      for (const route of Object.values(Routes)) {
        const key = `pages.${getPageKey(route)}.pageTitle` as MessageKey;
        const text = translate(locale, key);

        expect(text, `${locale} ${key}`).not.toBe(key);
        expect(text.length, `${locale} ${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("gives every page a description in every language: its own, or the one of the home page", () => {
    for (const locale of locales) {
      for (const route of Object.values(Routes)) {
        const { description } = getPageMeta(route, locale);

        expect(description, `${locale} ${route}`).not.toMatch(/^pages\./);
        expect(description.length, `${locale} ${route}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("getPageKey", () => {
  it("is the name of the member in lower camel case", () => {
    expect(getPageKey(Routes.Home)).toBe("home");
    expect(getPageKey(Routes.Legal)).toBe("legal");
    expect(getPageKey(Routes.Enseignes)).toBe("enseignes");
  });
});

describe("findRoute", () => {
  it("finds a page from its address, with or without trailing slash", () => {
    expect(findRoute("/")).toBe(Routes.Home);
    expect(findRoute("/mentions-legales")).toBe(Routes.Legal);
    expect(findRoute("/mentions-legales/")).toBe(Routes.Legal);
  });

  it("finds nothing at an unknown address, nor at an old one (language prefix, folder name)", () => {
    expect(findRoute("/unknown")).toBeNull();
    expect(findRoute("/en")).toBeNull();
    expect(findRoute("/en/mentions-legales")).toBeNull();
    expect(findRoute("/legal")).toBeNull();
    expect(findRoute("/mentions-legales/autre")).toBeNull();
    expect(findRoute("//")).toBeNull();
  });
});

describe("isCurrentPage", () => {
  it("is true at the address of the page", () => {
    expect(isCurrentPage(Routes.Legal, "/mentions-legales")).toBe(true);
    expect(isCurrentPage(Routes.Legal, "/mentions-legales/")).toBe(true);
    expect(isCurrentPage(Routes.Home, "/")).toBe(true);
  });

  it("is false for another page, and everywhere on an unknown address", () => {
    expect(isCurrentPage(Routes.Web, "/mentions-legales")).toBe(false);
    expect(isCurrentPage(Routes.Legal, "/unknown")).toBe(false);
  });
});
