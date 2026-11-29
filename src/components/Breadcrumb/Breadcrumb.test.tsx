import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider, translate, type Locale } from "@/i18n";
import Breadcrumb, { type BreadcrumbProps } from "./Breadcrumb";

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

function renderAt(path: string, { locale = "fr", basename = "/", ...props }: { locale?: Locale; basename?: string } & BreadcrumbProps = {}) {
  return render(
    <MemoryRouter basename={basename} initialEntries={[`${basename === "/" ? "" : basename.replace(/\/$/, "")}${path}`]}>
      <I18nProvider locale={locale}>
        <Breadcrumb {...props} />
        <CurrentPath />
      </I18nProvider>
    </MemoryRouter>,
  );
}

// jsdom ne sait pas changer de page : un clic qui n'est pas intercepté par le composant tente une navigation et affiche une erreur.
const blockNavigation = (event: Event) => event.preventDefault();

afterEach(() => document.removeEventListener("click", blockNavigation));

describe("Breadcrumb", () => {
  it("renders nothing on the home page", () => {
    renderAt("/");

    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("renders nothing on an unknown address", () => {
    renderAt("/inconnue/");

    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("shows the home page as a link, then the current page", () => {
    renderAt("/mentions-legales/");
    const nav = screen.getByRole("navigation", { name: translate("fr", "common.breadcrumb.title") });

    const home = within(nav).getByRole("link", { name: translate("fr", "common.breadcrumb.home") });
    expect(home.getAttribute("href")).toBe("/");

    const current = within(nav).getByText(translate("fr", "pages.legal.heading"));
    expect(current.closest("[aria-current]")?.getAttribute("aria-current")).toBe("page");
    expect(within(nav).getAllByRole("link")).toHaveLength(1);
  });

  it("is in the language of the page", () => {
    renderAt("/en/legal-notice/", { locale: "en" });
    const nav = screen.getByRole("navigation", { name: translate("en", "common.breadcrumb.title") });

    expect(
      within(nav)
        .getByRole("link", { name: translate("en", "common.breadcrumb.home") })
        .getAttribute("href"),
    ).toBe("/en/");
    expect(within(nav).getByText(translate("en", "pages.legal.heading"))).toBeDefined();
  });

  it("prefixes the links with the hosting subfolder", () => {
    renderAt("/en/legal-notice/", { locale: "en", basename: "/Website/" });

    expect(screen.getByRole("link", { name: translate("en", "common.breadcrumb.home") }).getAttribute("href")).toBe("/Website/en/");
  });

  it("passes the other properties to the design system breadcrumb", () => {
    renderAt("/mentions-legales/", { className: "custom", homeAsIcon: true, "aria-label": "Chemin" });
    const nav = screen.getByRole("navigation", { name: "Chemin" });

    expect(nav.classList.contains("custom")).toBe(true);
    expect(
      within(nav)
        .getByRole("link", { name: translate("fr", "common.breadcrumb.home") })
        .querySelector("svg"),
    ).not.toBeNull();
  });

  describe("click on a link", () => {
    it("navigates without reloading the page, the router location excluding the hosting subfolder", () => {
      renderAt("/en/legal-notice/", { locale: "en", basename: "/Website/" });

      const notPrevented = fireEvent.click(screen.getByRole("link", { name: translate("en", "common.breadcrumb.home") }));

      expect(notPrevented).toBe(false);
      expect(screen.getByRole("status").textContent).toBe("/en/");
    });

    it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }])("leaves the browser alone with %o", modifier => {
      document.addEventListener("click", blockNavigation);
      renderAt("/mentions-legales/");

      fireEvent.click(screen.getByRole("link", { name: translate("fr", "common.breadcrumb.home") }), modifier);

      expect(screen.getByRole("status").textContent).toBe("/mentions-legales/");
    });

    it("calls onClick first and does not navigate when it prevents the default action", () => {
      document.addEventListener("click", blockNavigation);
      const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
      renderAt("/mentions-legales/", { onClick });

      fireEvent.click(screen.getByRole("link", { name: translate("fr", "common.breadcrumb.home") }));

      expect(onClick).toHaveBeenCalledOnce();
      expect(screen.getByRole("status").textContent).toBe("/mentions-legales/");
    });

    it("ignores a click outside the links", () => {
      renderAt("/mentions-legales/");

      expect(fireEvent.click(screen.getByRole("navigation"))).toBe(true);
      expect(screen.getByRole("status").textContent).toBe("/mentions-legales/");
    });
  });
});
