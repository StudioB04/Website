import { act, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPost } from "@/api";
import { createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import App from "@/App";
import { renderPageData, type PageData } from "@/data";
import { dictionaries } from "@/i18n";

type ReactDomClient = typeof import("react-dom/client");

// react-dom/client est enveloppé pour savoir laquelle des deux fonctions est appelée, récupérer
// les racines (à démonter après chaque test) et les erreurs d'hydratation récupérables.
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

// Le HTML que le pré-rendu écrit dans #root : même arbre que `render()` de entry/server.tsx.
function prerendered(url: string, basename = "/", pageData?: PageData) {
  return renderToString(
    <StaticRouter basename={basename} location={`${basename}${url.slice(1)}`}>
      <App pageData={pageData} />
    </StaticRouter>,
  );
}

// La page telle que le navigateur la reçoit : #root rempli (build) ou vide (serveur de dev), à l'adresse `path`.
function openPage(path: string, html = "") {
  document.body.innerHTML = `<div id="root">${html}</div>`;
  window.history.pushState({}, "", path);
  return document.getElementById("root") as HTMLElement;
}

// client.tsx démarre l'application dès son import : on le charge à neuf pour chaque scénario.
async function runClient() {
  vi.resetModules();
  const { createRoot, hydrateRoot } = await import("react-dom/client");
  await act(async () => {
    await import("./client");
  });
  return { createRoot: vi.mocked(createRoot), hydrateRoot: vi.mocked(hydrateRoot) };
}

function internalHrefs(container: HTMLElement) {
  return [...container.querySelectorAll("a[href]")].map(link => link.getAttribute("href") ?? "").filter(href => href.startsWith("/"));
}

beforeEach(() => {
  spy.recoverableErrors.length = 0;
});

afterEach(async () => {
  await act(async () => {
    spy.roots.splice(0).forEach(root => root.unmount());
  });
  document.body.innerHTML = "";
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("entry/client", () => {
  it("renders the app from scratch when #root is empty (dev server)", async () => {
    const container = openPage("/mentions-legales/");

    const { createRoot, hydrateRoot } = await runClient();

    expect(createRoot).toHaveBeenCalledWith(container);
    expect(hydrateRoot).not.toHaveBeenCalled();
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.fr.pages.legal.heading);
  });

  it("hydrates the pre-rendered HTML in place when #root already has content", async () => {
    const container = openPage("/mentions-legales/", prerendered("/mentions-legales/"));
    const heading = container.querySelector("h1");

    const { createRoot, hydrateRoot } = await runClient();

    expect(hydrateRoot).toHaveBeenCalledWith(container, expect.anything());
    expect(createRoot).not.toHaveBeenCalled();
    expect(spy.recoverableErrors).toEqual([]);
    expect(heading).not.toBeNull();
    expect(container.querySelector("h1")).toBe(heading);
  });

  it("hydrates an English page without mismatch", async () => {
    const container = openPage("/en/legal-notice/", prerendered("/en/legal-notice/"));

    const { hydrateRoot } = await runClient();

    expect(hydrateRoot).toHaveBeenCalledOnce();
    expect(spy.recoverableErrors).toEqual([]);
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.legal.heading);
  });

  describe("with the data of the page", () => {
    const linkedinPosts: LinkedinPost[] = [
      createLinkedinPost({ id: "urn:li:share:1", url: "https://www.linkedin.com/feed/update/urn:li:share:1/", text: "Nouveau stand\npour un salon", publishedAt: "2026-11-24T10:30:00.000Z" }),
      createLinkedinPost({ id: "urn:li:share:2", url: "https://www.linkedin.com/feed/update/urn:li:share:2/", text: "Prix : $& 100 € </script>", publishedAt: "2026-11-20T08:00:00.000Z" }),
    ];

    function openPageWithData(path: string, pageData: PageData) {
      const container = openPage(path, prerendered(path, "/", pageData));
      document.body.insertAdjacentHTML("beforeend", renderPageData(pageData));
      return container;
    }

    it("hydrates the news page with the posts of its data script, without mismatch", async () => {
      const container = openPageWithData("/actualites/", { linkedinPosts });
      const article = container.querySelector("article");

      const { hydrateRoot } = await runClient();

      expect(hydrateRoot).toHaveBeenCalledOnce();
      expect(spy.recoverableErrors).toEqual([]);
      expect(container.querySelectorAll("article")).toHaveLength(2);
      expect(container.querySelector("article")).toBe(article);
    });

    it("hydrates the news page without mismatch when the build could not read the posts", async () => {
      const container = openPageWithData("/actualites/", { linkedinPosts: null });

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
      expect(container.textContent).toContain(dictionaries.fr.pages.blog.empty);
    });

    it("hydrates the other pages, which have no data script, without mismatch", async () => {
      openPage("/mentions-legales/", prerendered("/mentions-legales/"));

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
    });
  });

  describe("under a base path (GitHub Pages)", () => {
    beforeEach(() => {
      vi.stubEnv("BASE_URL", "/Website/");
    });

    it("uses BASE_URL as router basename to pick the page", async () => {
      const container = openPage("/Website/en/legal-notice/");

      await runClient();

      expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.legal.heading);
    });

    it("prefixes every internal link with the base path", async () => {
      // La page 404 est, pour l'instant, la seule à avoir un lien interne : l'en-tête et le pied de page sont provisoires.
      const container = openPage("/Website/en/unknown/");

      await runClient();

      expect(internalHrefs(container).length).toBeGreaterThan(0);
      expect(internalHrefs(container).every(href => href.startsWith("/Website/"))).toBe(true);
    });

    it("hydrates the pre-rendered HTML without mismatch", async () => {
      const container = openPage("/Website/mentions-legales/", prerendered("/mentions-legales/", "/Website/"));
      const heading = container.querySelector("h1");

      const { createRoot, hydrateRoot } = await runClient();

      expect(hydrateRoot).toHaveBeenCalledOnce();
      expect(createRoot).not.toHaveBeenCalled();
      expect(spy.recoverableErrors).toEqual([]);
      expect(container.querySelector("h1")).toBe(heading);
    });
  });
});
