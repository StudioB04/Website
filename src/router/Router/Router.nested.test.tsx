import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import App from "@/App";
import { translate } from "@/i18n";

/**
 * Mocked pages: a home, a folder of nested pages (`Print/Global`), a two-word folder (`TradeShows`)
 * and a page whose folder has no page of its own (`Docs/Guide`). The main menu links the `web`, `enseignes`, `salons` and `blog` pages:
 * `getPath` refuses an identifier without a page, so they exist here too.
 */
vi.mock("../routes/pageModules", async () => {
  const { toKebabCase } = await import("../routes/pageFiles");
  const page = (id: string, label: string) => ({
    id,
    file: `/src/pages/${id}.tsx`,
    segments: id.split("."),
    slug: id === "home" ? "" : id.split(".").map(toKebabCase).join("/"),
    Component: () => <h1>{label}</h1>,
  });
  return {
    getPageModules: () => [
      page("home", "Accueil"),
      page("docs.guide", "Guide"),
      page("print", "Print"),
      page("print.global", "Print global"),
      page("tradeShows", "Trade shows"),
      page("web", "Web"),
      page("enseignes", "Enseignes"),
      page("salons", "Salons"),
      page("blog", "Blog"),
    ],
  };
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function heading() {
  return screen.getByRole("heading", { level: 1 }).textContent;
}

describe("Router with nested pages", () => {
  it.each([
    ["/", "Accueil"],
    ["/print/", "Print"],
    ["/print/global/", "Print global"],
    ["/trade-shows/", "Trade shows"],
    ["/docs/guide/", "Guide"],
    ["/en/", "Accueil"],
    ["/en/print/", "Print"],
    ["/en/print/global/", "Print global"],
    ["/en/trade-shows/", "Trade shows"],
    ["/en/docs/guide/", "Guide"],
  ])("serves %s", (path, expected) => {
    renderAt(path);

    expect(heading()).toBe(expected);
  });

  it("serves a nested page without its trailing slash", () => {
    renderAt("/en/print/global");

    expect(heading()).toBe("Print global");
  });

  it.each([
    /** folder without a page of its own */
    ["/docs/", "fr"],
    /** unknown level */
    ["/print/global/extra/", "fr"],
    /** folder without a page of its own, in English */
    ["/en/docs/", "en"],
    /** unknown level, in English */
    ["/en/print/global/extra/", "en"],
    /** French has no prefix */
    ["/fr/print/", "fr"],
  ] as const)("shows the 404 page for %s", (path, locale) => {
    renderAt(path);

    expect(heading()).toBe(translate(locale, "pages.error.title", { status: 404 }));
  });
});
