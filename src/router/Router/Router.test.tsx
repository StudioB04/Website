import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { dictionaries, translate } from "@/i18n";

/** The home page crashes; the other pages are those of the site (the router finds them in `src/pages`, the mock targets the file). */
vi.mock("@/pages/Home/Home", () => ({
  default: () => {
    throw new Error("boom");
  },
}));

function renderAt(path: string, locale?: "fr" | "en") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App pageData={locale ? { locale } : undefined} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  /** React writes to the console the error that an error boundary catches: no need to see it here. */
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Router", () => {
  it("shows the 500 page inside the layout when a page throws", () => {
    renderAt("/");

    expect(screen.getByRole("heading", { level: 1, name: translate("fr", "pages.error.title", { status: 500 }) })).toBeDefined();
    expect(screen.getByRole("banner")).toBeDefined();
    expect(screen.getByRole("main")).toBeDefined();
  });

  it("shows the 500 page in English for an English visitor", () => {
    renderAt("/", "en");

    expect(screen.getByRole("heading", { level: 1, name: translate("en", "pages.error.title", { status: 500 }) })).toBeDefined();
  });

  it("does not affect the other pages", () => {
    renderAt("/mentions-legales");

    expect(screen.getByRole("heading", { level: 1, name: dictionaries.fr.pages.legal.title })).toBeDefined();
    expect(screen.queryByText(translate("fr", "pages.error.title", { status: 500 }))).toBeNull();
  });

  it("shows the 404 page, not the 500 page, for an unknown address", () => {
    renderAt("/does-not-exist");

    expect(screen.getByRole("heading", { level: 1, name: translate("fr", "pages.error.title", { status: 404 }) })).toBeDefined();
    expect(screen.queryByText(translate("fr", "pages.error.title", { status: 500 }))).toBeNull();
  });
});
