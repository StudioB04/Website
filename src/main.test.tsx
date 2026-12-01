import { act, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPost } from "@/linkedin/linkedinPost.fixture";
import App from "@/App";
import { renderPageData, type PageData } from "@/pageData";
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

// Le HTML que le pré-rendu écrit dans #root : même arbre que `render()` de server/render.tsx.
function prerendered(url: string, pageData?: PageData) {
  return renderToString(
    <StaticRouter location={url}>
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

// main.tsx démarre l'application dès son import : on le charge à neuf pour chaque scénario.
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
    const container = openPage("/legal/");

    const { createRoot, hydrateRoot } = await runClient();

    expect(createRoot).toHaveBeenCalledWith(container);
    expect(hydrateRoot).not.toHaveBeenCalled();
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.fr.pages.legal.heading);
  });

  it("hydrates the pre-rendered HTML in place when #root already has content", async () => {
    const container = openPage("/legal/", prerendered("/legal/"));
    const heading = container.querySelector("h1");

    const { createRoot, hydrateRoot } = await runClient();

    expect(hydrateRoot).toHaveBeenCalledWith(container, expect.anything());
    expect(createRoot).not.toHaveBeenCalled();
    expect(spy.recoverableErrors).toEqual([]);
    expect(heading).not.toBeNull();
    expect(container.querySelector("h1")).toBe(heading);
  });

  it("hydrates an English page without mismatch", async () => {
    const container = openPage("/en/legal/", prerendered("/en/legal/"));

    const { hydrateRoot } = await runClient();

    expect(hydrateRoot).toHaveBeenCalledOnce();
    expect(spy.recoverableErrors).toEqual([]);
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.legal.heading);
  });

  describe("with the data of the page", () => {
    const linkedinPosts = createLinkedinData([
      createLinkedinPost({ id: "urn:li:share:1", commentary: "Nouveau stand\npour un salon", createdAt: Date.UTC(2026, 10, 24, 10, 30) }),
      createLinkedinPost({ id: "urn:li:share:2", commentary: "Prix : $& 100 € </script>", createdAt: Date.UTC(2026, 10, 20, 8, 0) }),
    ]);

    function openPageWithData(path: string, pageData: PageData) {
      const container = openPage(path, prerendered(path, pageData));
      document.body.insertAdjacentHTML("beforeend", renderPageData(pageData));
      return container;
    }

    it("hydrates the news page with the posts of its data script, without mismatch", async () => {
      const container = openPageWithData("/blog/", { linkedinPosts });
      const article = container.querySelector("article");

      const { hydrateRoot } = await runClient();

      expect(hydrateRoot).toHaveBeenCalledOnce();
      expect(spy.recoverableErrors).toEqual([]);
      expect(container.querySelectorAll("article")).toHaveLength(2);
      expect(container.querySelector("article")).toBe(article);
    });

    it("hydrates the news page without mismatch when the build could not read the posts", async () => {
      const container = openPageWithData("/blog/", { linkedinPosts: null });

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
      expect(container.textContent).toContain(dictionaries.fr.pages.blog.empty);
    });

    it("hydrates the other pages, which have no data script, without mismatch", async () => {
      openPage("/legal/", prerendered("/legal/"));

      await runClient();

      expect(spy.recoverableErrors).toEqual([]);
    });
  });
});
