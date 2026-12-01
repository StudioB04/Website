import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import App from "@/App";
import { translate } from "@/i18n";

// Pages simulées : un accueil, un dossier de pages imbriquées (`Print/Global`), un dossier à deux mots (`TradeShows`)
// et une page dont le dossier n'a pas de page à lui seul (`Docs/Guide`). Le menu principal lie les pages `web`, `enseignes`, `salons` et `blog` :
// `getPath` refuse un identifiant sans page, elles existent donc aussi ici.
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
    ["/docs/", "fr"], // dossier sans page à lui seul
    ["/print/global/extra/", "fr"], // niveau inconnu
    ["/en/docs/", "en"], // dossier sans page à lui seul, en anglais
    ["/en/print/global/extra/", "en"], // niveau inconnu, en anglais
    ["/fr/print/", "fr"], // le français n'a pas de préfixe
  ] as const)("shows the 404 page for %s", (path, locale) => {
    renderAt(path);

    expect(heading()).toBe(translate(locale, "pages.error.title", { status: 404 }));
  });
});
