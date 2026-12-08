// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dictionaries, translate } from "@/i18n";
import { render } from "./render";

describe("render", () => {
  it("prerenders a page to static HTML with its head, in the language of the visitor", async () => {
    const { html, head, locale, status } = await render("/mentions-legales", "en");

    expect(status).toBe(200);
    expect(locale).toBe("en");
    expect(html).toContain("<h1");
    expect(html).toContain(dictionaries.en.pages.legal.title);
    expect(head).toContain("<title>Legal notice | StudioB04</title>");
  });

  it("prerenders the same address in French when the visitor is French, and by default", async () => {
    const french = await render("/mentions-legales", "fr");
    const byDefault = await render("/mentions-legales");

    expect(french.locale).toBe("fr");
    expect(french.html).toContain(dictionaries.fr.pages.legal.title);
    expect(french.head).toContain("<title>Mentions légales | StudioB04</title>");
    expect(byDefault.html).toBe(french.html);
  });

  it("prerenders the home page at the root, in either language", async () => {
    expect((await render("/", "fr")).head).toContain(`<title>${dictionaries.fr.pages.home.pageTitle} | StudioB04</title>`);
    expect((await render("/", "en")).head).toContain(`<title>${dictionaries.en.pages.home.pageTitle} | StudioB04</title>`);
  });

  it("prerenders the not found page for unknown URLs, in the language of the visitor", async () => {
    const { html, head, locale, status } = await render("/404", "en");

    expect(status).toBe(404);
    expect(locale).toBe("en");
    expect(html).toContain(translate("en", "pages.error.title", { status: 404 }));
    expect(head).toContain("noindex");
  });

  it("does not know the old addresses (language prefix, folder name)", async () => {
    expect((await render("/en/mentions-legales", "en")).status).toBe(404);
    expect((await render("/legal", "fr")).status).toBe(404);
  });
});
