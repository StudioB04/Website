import { StrictMode, type ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { describe, expect, it } from "vitest";
import App from "./App";
import { dictionaries, translate } from "./i18n";
import { getPageMeta } from "@/head";
import { getAllRoutes } from "@/router";

function renderAt(path: string, extra?: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      {extra}
    </MemoryRouter>,
  );
}

/** Client-side navigation without going through the interface: the header is temporary, it has neither a menu nor a language selector. */
function GoTo({ to, children }: { to: string; children: string }) {
  const navigate = useNavigate();
  return <button onClick={() => navigate(to)}>{children}</button>;
}

describe("App", () => {
  it.each(getAllRoutes())("renders $path with its title and lang", ({ path, pageId, locale }) => {
    renderAt(path);

    expect(screen.getByRole("main")).toBeDefined();
    expect(document.title).toBe(getPageMeta(pageId, locale).title);
    expect(document.documentElement.lang).toBe(locale);
  });

  it("provides a skip link targeting the main landmark", () => {
    renderAt("/");
    const skipLink = screen.getAllByRole("link").find(link => link.getAttribute("href") === "#main");

    expect(skipLink).toBeDefined();
    expect(screen.getByRole("main").id).toBe("main");
  });

  it("serves the French home page at the root, without redirect", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    expect(document.title).toBe(`${dictionaries.fr.pages.home.pageTitle} | StudioB04`);
    expect(document.documentElement.lang).toBe("fr");
  });

  it("shows the not found page in French for unknown URLs without prefix", () => {
    renderAt("/does-not-exist/");
    expect(screen.getByRole("heading", { level: 1, name: translate("fr", "pages.error.title", { status: 404 }) })).toBeDefined();
    expect(document.documentElement.lang).toBe("fr");
  });

  it("shows the not found page in the locale of the URL", () => {
    renderAt("/en/does-not-exist/");
    expect(screen.getByRole("heading", { level: 1, name: translate("en", "pages.error.title", { status: 404 }) })).toBeDefined();
    expect(document.documentElement.lang).toBe("en");
  });

  it("titles an unknown address like the error page, with the 404 status, in the language of the URL", () => {
    renderAt("/does-not-exist/");
    expect(document.title).toBe("Erreur 404 | StudioB04");

    renderAt("/en/does-not-exist/");
    expect(document.title).toBe("Error 404 | StudioB04");
  });

  it("keeps the same layout when navigating and when switching language", () => {
    renderAt(
      "/",
      <>
        <GoTo to="/legal/">to legal</GoTo>
        <GoTo to="/en/legal/">to english</GoTo>
      </>,
    );
    const header = screen.getByRole("banner");

    fireEvent.click(screen.getByRole("button", { name: "to legal" }));
    expect(document.title).toBe(`${dictionaries.fr.pages.legal.pageTitle} | StudioB04`);
    expect(screen.getByRole("banner")).toBe(header);

    fireEvent.click(screen.getByRole("button", { name: "to english" }));
    expect(document.title).toBe(`${dictionaries.en.pages.legal.pageTitle} | StudioB04`);
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("banner")).toBe(header);
  });

  it("moves focus to the page heading after a client-side navigation, not on first render", () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/legal/"]}>
          <App />
          <GoTo to="/">to home</GoTo>
        </MemoryRouter>
      </StrictMode>,
    );
    expect(document.activeElement).toBe(document.body);

    fireEvent.click(screen.getByRole("button", { name: "to home" }));

    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });
});
