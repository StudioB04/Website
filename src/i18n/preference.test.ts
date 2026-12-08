import { afterEach, describe, expect, it } from "vitest";
import { LOCALE_COOKIE, parseAcceptLanguage, resolveLocale, saveLocale } from "./preference";

describe("parseAcceptLanguage", () => {
  it("takes the language with the highest quality among those of the site", () => {
    expect(parseAcceptLanguage("fr-FR,fr;q=0.9,en;q=0.8")).toBe("fr");
    expect(parseAcceptLanguage("en-US,en;q=0.9,fr;q=0.8")).toBe("en");
    expect(parseAcceptLanguage("de,en;q=0.5,fr;q=0.7")).toBe("fr");
  });

  it("ignores the region and the case", () => {
    expect(parseAcceptLanguage("EN-gb")).toBe("en");
  });

  it("keeps the first of two languages with the same quality, and gives no quality the weight 1", () => {
    expect(parseAcceptLanguage("en,fr")).toBe("en");
    expect(parseAcceptLanguage("fr;q=0.8,en")).toBe("en");
  });

  it("ignores a language refused with q=0, a wildcard, and a quality that is not a number", () => {
    expect(parseAcceptLanguage("fr;q=0,en;q=0.1")).toBe("en");
    expect(parseAcceptLanguage("*")).toBeUndefined();
    expect(parseAcceptLanguage("fr;q=abc,en;q=0.5")).toBe("en");
  });

  it("gives nothing when the browser asks for none of the languages of the site, or for none", () => {
    expect(parseAcceptLanguage("de,es;q=0.8")).toBeUndefined();
    expect(parseAcceptLanguage("")).toBeUndefined();
    expect(parseAcceptLanguage(null)).toBeUndefined();
    expect(parseAcceptLanguage(undefined)).toBeUndefined();
  });
});

describe("resolveLocale", () => {
  it("prefers the cookie to the language of the browser", () => {
    expect(resolveLocale({ cookie: "lang=en", acceptLanguage: "fr-FR,fr;q=0.9" })).toBe("en");
    expect(resolveLocale({ cookie: "theme=dark; lang=fr; other=1", acceptLanguage: "en" })).toBe("fr");
  });

  it("takes the language of the browser without a cookie, or with a cookie that is not a language of the site", () => {
    expect(resolveLocale({ acceptLanguage: "en-US,en;q=0.9" })).toBe("en");
    expect(resolveLocale({ cookie: "theme=dark", acceptLanguage: "en" })).toBe("en");
    expect(resolveLocale({ cookie: "lang=de", acceptLanguage: "en" })).toBe("en");
    expect(resolveLocale({ cookie: "lang=", acceptLanguage: "en" })).toBe("en");
  });

  it("falls back to French", () => {
    expect(resolveLocale()).toBe("fr");
    expect(resolveLocale({ cookie: null, acceptLanguage: null })).toBe("fr");
    expect(resolveLocale({ acceptLanguage: "de" })).toBe("fr");
  });

  it("does not take a cookie whose name only ends like the one of the site", () => {
    expect(resolveLocale({ cookie: "xlang=en" })).toBe("fr");
  });
});

describe("saveLocale", () => {
  afterEach(() => {
    document.cookie = `${LOCALE_COOKIE}=; Path=/; Max-Age=0`;
  });

  it("writes the choice in a cookie that the server reads back", () => {
    saveLocale("en");

    expect(document.cookie).toContain(`${LOCALE_COOKIE}=en`);
    expect(resolveLocale({ cookie: document.cookie, acceptLanguage: "fr" })).toBe("en");
  });

  it("writes it for the whole site, for a year", () => {
    const doc = { cookie: "" } as Document;

    saveLocale("fr", doc);

    expect(doc.cookie).toBe("lang=fr; Path=/; Max-Age=31536000; SameSite=Lax");
  });
});
