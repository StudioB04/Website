import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import ErrorPage from "./ErrorPage";
import { I18nProvider, translate, type Locale } from "@/i18n";

function renderError(locale: Locale, status?: number) {
  return render(
    <MemoryRouter>
      <I18nProvider locale={locale}>
        <ErrorPage status={status} />
      </I18nProvider>
    </MemoryRouter>,
  );
}

const cases = (["fr", "en"] as const).flatMap(locale => [404, 500].map(status => ({ locale, status })));

describe("ErrorPage", () => {
  it.each(cases)("shows the $status texts in $locale and a link back to the home page", ({ locale, status }) => {
    const { container } = renderError(locale, status);

    expect(screen.getByRole("heading", { level: 1, name: translate(locale, "pages.error.title", { status }) })).toBeDefined();
    // Le texte des JSON tient sur plusieurs lignes : chaque ligne se retrouve dans la page, séparée de la suivante par un saut de ligne.
    for (const line of translate(locale, "pages.error.text").split("\n")) {
      expect(container.textContent).toContain(line);
    }
    expect(screen.getByRole("link", { name: translate(locale, "common.buttons.back-to-home") }).getAttribute("href")).toBe(locale === "fr" ? "/" : "/en/");
  });

  it("is a 404 by default", () => {
    renderError("fr");

    expect(screen.getByRole("heading", { level: 1, name: translate("fr", "pages.error.title", { status: 404 }) })).toBeDefined();
  });

  it("has a different title for a 404 and a 500", () => {
    for (const locale of ["fr", "en"] as const) {
      expect(translate(locale, "pages.error.title", { status: 404 })).not.toBe(translate(locale, "pages.error.title", { status: 500 }));
    }
  });

  it("makes the heading focusable, so the focus can be moved to it after a navigation", () => {
    renderError("fr", 500);

    expect(screen.getByRole("heading", { level: 1 }).getAttribute("tabindex")).toBe("-1");
  });
});
