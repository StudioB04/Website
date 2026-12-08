import { act, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import createLinkedinPostMock, { createLinkedinPageMock } from "@/api/Linkedin/Linkedin.mock";
import App from "@/App";
import { renderPageData, type PageData } from "@/pageData";
import { dictionaries, translate } from "@/i18n";

type ReactDomClient = typeof import("react-dom/client");

/**
 * react-dom/client is wrapped to know which of the two functions is called, to collect
 * the roots (to unmount after each test) and the recoverable hydration errors.
 */
const spy = vi.hoisted(() => ({
  roots: [] as Array<{ unmount: () => void }>,
  recoverableErrors: [] as unknown[],
}));

vi.mock("react-dom/client", async importOriginal => {
  const actual = await importOriginal<ReactDomClient>();
  return {
    ...actual,
    createRoot: vi.fn((...args: Parameters<ReactDomClient["createRoot"]>) => {
      const root = actual.createRoot(...args);
      spy.roots.push(root);
      return root;
    }),
    hydrateRoot: vi.fn((container: Parameters<ReactDomClient["hydrateRoot"]>[0], node: Parameters<ReactDomClient["hydrateRoot"]>[1]) => {
      const root = actual.hydrateRoot(container, node, { onRecoverableError: error => spy.recoverableErrors.push(error) });
      spy.roots.push(root);
      return root;
    }),
  };
});

/** The HTML the pre-render writes into #root: same tree as `render()` in server/render.tsx. */
function prerendered(url: string, pageData?: PageData) {
  return renderToString(
    <StaticRouter location={url}>
      <App pageData={pageData} />
    </StaticRouter>,
  );
}

/** The page as the browser receives it: #root filled (build) or empty (dev server), at the address `path`. */
function openPage(path: string, html = "") {
  document.body.innerHTML = `<div id="root">${html}</div>`;
  window.history.pushState({}, "", path);
  return document.getElementById("root") as HTMLElement;
}

/** The page as the server writes it: its HTML, then the script tag with its data (the language of the visitor, the posts). */
function openPageWithData(path: string, pageData: PageData) {
  const container = openPage(path, prerendered(path, pageData));
  document.body.insertAdjacentHTML("beforeend", renderPageData(pageData));
  return container;
}

/** main.tsx starts the application as soon as it is imported: it is loaded anew for each scenario. */
async function runClient() {
  vi.resetModules();
  const { createRoot, hydrateRoot } = await import("react-dom/client");
  await act(async () => {
    await import("./main");
  });
  return { createRoot: vi.mocked(createRoot), hydrateRoot: vi.mocked(hydrateRoot) };
}

beforeEach(() => {
  spy.recoverableErrors.length = 0;
});

afterEach(async () => {
  await act(async () => {
    spy.roots.splice(0).forEach(root => root.unmount());
  });
  document.body.innerHTML = "";
  vi.resetModules();
});

describe("main", () => {
  it("renders the app from scratch when #root is empty (dev server)", async () => {
    const container = openPage("/mentions-legales");

    const { createRoot, hydrateRoot } = await runClient();

    expect(createRoot).toHaveBeenCalledWith(container);
    expect(hydrateRoot).not.toHaveBeenCalled();
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.fr.pages.legal.title);
  });

  it("hydrates the pre-rendered HTML in place when #root already has content", async () => {
    const container = openPage("/mentions-legales", prerendered("/mentions-legales"));
    const heading = container.querySelector("h1");

    const { createRoot, hydrateRoot } = await runClient();

    expect(hydrateRoot).toHaveBeenCalledWith(container, expect.anything());
    expect(createRoot).not.toHaveBeenCalled();
    expect(spy.recoverableErrors).toEqual([]);
    expect(heading).not.toBeNull();
    expect(container.querySelector("h1")).toBe(heading);
  });

  it("hydrates a page in the language of the server, which is the one of the data script, without mismatch", async () => {
    const container = openPageWithData("/mentions-legales", { locale: "en" });

    const { hydrateRoot } = await runClient();

    expect(hydrateRoot).toHaveBeenCalledOnce();
    expect(spy.recoverableErrors).toEqual([]);
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.legal.title);
  });

  describe("with the data of the page", () => {
    const linkedinPosts = createLinkedinPageMock({
      posts: [
        createLinkedinPostMock({ id: "urn:li:share:1", text: "Nouveau stand\npour un salon", createdAt: new Date(Date.UTC(2026, 10, 24, 10, 30)) }),
        createLinkedinPostMock({ id: "urn:li:share:2", text: "Prix : $& 100 € </script>", createdAt: new Date(Date.UTC(2026, 10, 20, 8, 0)) }),
      ],
    });

    it("hydrates the news page with the posts of its data script, without mismatch", async () => {
      const container = openPageWithData("/actualites", { locale: "fr", linkedinPosts });
      const article = container.querySelector("article");

      const { hydrateRoot } = await runClient();

      expect(hydrateRoot).toHaveBeenCalledOnce();
      expect(spy.recoverableErrors).toEqual([]);
      expect(container.querySelectorAll("article")).toHaveLength(2);
      expect(container.querySelector("article")).toBe(article);
    });

    it("hydrates the news page without mismatch when the build could not read the posts", async () => {
      const container = openPageWithData("/actualites", { locale: "fr", linkedinPosts: null });

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
      expect(container.textContent).toContain(dictionaries.fr.pages.blog.empty);
    });

    it("hydrates the home page in English, which the address does not say, without mismatch", async () => {
      const container = openPageWithData("/", { locale: "en" });

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
      expect(within(container).getByRole("link", { name: translate("en", "common.buttons.back-to-home") })).toBeDefined();
    });

    it("hydrates a page without data script (the HTML of an older build) in French, without mismatch", async () => {
      openPage("/mentions-legales", prerendered("/mentions-legales"));

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
    });
  });
});
