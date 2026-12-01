// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dictionaries, translate } from "@/i18n";
import { render } from "./render";

describe("render", () => {
  it("prerenders a page to static HTML with its head", async () => {
    const { html, head, locale, status } = await render("/en/legal/");

    expect(status).toBe(200);
    expect(locale).toBe("en");
    expect(html).toContain("<h1");
    expect(html).toContain(dictionaries.en.pages.legal.heading);
    expect(head).toContain("<title>Legal notice | StudioB04</title>");
  });

  it("prerenders the not found page for unknown URLs", async () => {
    const { html, head, locale, status } = await render("/404/");

    expect(status).toBe(404);
    expect(locale).toBe("fr");
    expect(html).toContain(translate("fr", "pages.error.title", { status: 404 }));
    expect(head).toContain("noindex");
  });
});
