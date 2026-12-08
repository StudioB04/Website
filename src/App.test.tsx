import { StrictMode, type ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { dictionaries, localeNames, locales, translate, type Locale } from "./i18n";
import { LOCALE_COOKIE } from "./i18n/preference";
import { getPageMeta } from "@/head";
import { Routes } from "@/router";

function renderAt(path: string, locale?: Locale, extra?: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App pageData={locale ? { locale } : undefined} />
      {extra}
    </MemoryRouter>,
  );
}

/** Client-side navigation without going through the interface: the header is temporary, it has neither a menu nor a language selector. */
function GoTo({ to, children }: { to: string; children: string }) {
  const navigate = useNavigate();
  return <button onClick={() => navigate(to)}>{children}</button>;
}

/** The language button is in the settings dialog, which is closed in jsdom. */
function languageButton(locale: Locale) {
  return screen.getByRole("button", { name: localeNames[locale], hidden: true });
}

afterEach(() => {
  document.cookie = `${LOCALE_COOKIE}=; Path=/; Max-Age=0`;
});

describe("App", () => {
  describe.each(locales)("in %s", locale => {
    it.each(Object.values(Routes))("renders %s with its title and lang", path => {
      renderAt(path, locale);

      expect(screen.getByRole("main")).toBeDefined();
      expect(document.title).toBe(getPageMeta(Object.values(Routes).find(route => route === path) ?? null, locale).title);
      expect(document.documentElement.lang).toBe(locale);
    });

    it("shows the not found page for an unknown address, with the title of the error page", () => {
      renderAt("/does-not-exist", locale);

      expect(screen.getByRole("heading", { level: 1, name: translate(locale, "pages.error.title", { status: 404 }) })).toBeDefined();
      expect(document.title).toBe(`${translate(locale, "pages.error.pageTitle", { status: 404 })} | StudioB04`);
      expect(document.documentElement.lang).toBe(locale);
    });
  });

  it("provides a skip link targeting the main landmark", () => {
    renderAt("/");
    const skipLink = screen.getAllByRole("link").find(link => link.getAttribute("href") === "#main");

    expect(skipLink).toBeDefined();
    expect(screen.getByRole("main").id).toBe("main");
  });

  it("serves the home page at the root, in French by default", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    expect(document.title).toBe(`${dictionaries.fr.pages.home.pageTitle} | StudioB04`);
    expect(document.documentElement.lang).toBe("fr");
  });

  it("serves a page at the same address in the language of the visitor", () => {
    renderAt(Routes.Legal, "en");

    expect(screen.getByRole("heading", { level: 1, name: dictionaries.en.pages.legal.title })).toBeDefined();

    renderAt(Routes.Legal, "fr");

    expect(screen.getByRole("heading", { level: 1, name: dictionaries.fr.pages.legal.title })).toBeDefined();
  });

  it("takes the language of the cookie when the server gave none (dev server)", () => {
    document.cookie = `${LOCALE_COOKIE}=en; Path=/`;

    renderAt("/");

    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe(`${dictionaries.en.pages.home.pageTitle} | StudioB04`);
  });

  it("prefers the language of the server to the cookie, which the browser already agreed with when it hydrates", () => {
    document.cookie = `${LOCALE_COOKIE}=en; Path=/`;

    renderAt("/", "fr");

    expect(document.documentElement.lang).toBe("fr");
  });

  describe("language button", () => {
    it("changes the language of the page without leaving it, and remembers the choice", () => {
      renderAt(Routes.Legal, "fr");

      fireEvent.click(languageButton("en"));

      expect(document.documentElement.lang).toBe("en");
      expect(document.title).toBe(`${dictionaries.en.pages.legal.pageTitle} | StudioB04`);
      expect(screen.getByRole("heading", { level: 1, name: dictionaries.en.pages.legal.title })).toBeDefined();
      expect(document.cookie).toContain(`${LOCALE_COOKIE}=en`);

      fireEvent.click(languageButton("fr"));

      expect(document.documentElement.lang).toBe("fr");
      expect(document.cookie).toContain(`${LOCALE_COOKIE}=fr`);
    });

    it("keeps the language when the visitor goes to another page", () => {
      renderAt("/", "fr", <GoTo to={Routes.Legal}>to legal</GoTo>);

      fireEvent.click(languageButton("en"));
      fireEvent.click(screen.getByRole("button", { name: "to legal" }));

      expect(screen.getByRole("heading", { level: 1, name: dictionaries.en.pages.legal.title })).toBeDefined();
    });

    it("changes the language without going back to the top of the page, nor moving the focus to the heading", () => {
      const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
      renderAt(Routes.Legal, "fr");
      scrollTo.mockClear();

      fireEvent.click(languageButton("en"));

      expect(scrollTo).not.toHaveBeenCalled();
      expect(document.activeElement).not.toBe(screen.getByRole("heading", { level: 1 }));
      scrollTo.mockRestore();
    });
  });

  it("keeps the same layout when navigating", () => {
    renderAt("/", undefined, <GoTo to={Routes.Legal}>to legal</GoTo>);
    const header = screen.getByRole("banner");

    fireEvent.click(screen.getByRole("button", { name: "to legal" }));

    expect(document.title).toBe(`${dictionaries.fr.pages.legal.pageTitle} | StudioB04`);
    expect(screen.getByRole("banner")).toBe(header);
  });

  it("goes back to the top of the page after a client-side navigation, not on first render", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    render(
      <StrictMode>
        <MemoryRouter initialEntries={[Routes.Legal]}>
          <App />
          <GoTo to="/">to home</GoTo>
        </MemoryRouter>
      </StrictMode>,
    );
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "to home" }));

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    expect(document.activeElement).toBe(document.body);
    scrollTo.mockRestore();
  });
});
