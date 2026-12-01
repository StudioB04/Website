import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPage, createLinkedinPost } from "@/linkedin/linkedinPost.fixture";
import type { LinkedinData } from "@/linkedin";
import type { PageData } from "@/pageData";

const fetchMock = vi.fn<typeof fetch>();
const asked = () => fetchMock.mock.calls.map(([input]) => String(input));
const respondWith = (data: LinkedinData | null) => new Response(JSON.stringify(data));

/** Répond à `/api/linkedin-posts?start=…` comme le serveur le ferait, avec `total` posts de 2 par page. */
function serve(total = 5, count = 2) {
  fetchMock.mockImplementation(async input =>
    respondWith(createLinkedinPage(Number(new URL(String(input), "https://example.com").searchParams.get("start")), count, total)),
  );
}

// Les pages déjà chargées sont gardées dans le module d'un montage à l'autre : chaque test le charge à neuf, avec le contexte de `@/pageData` qui va avec.
async function renderUseLinkedinPosts(data: PageData = {}) {
  vi.resetModules();
  const { useLinkedinPosts } = await import("./useLinkedinPosts");
  const { PageDataProvider } = await import("@/pageData");
  const wrapper = ({ children }: { children: ReactNode }) => <PageDataProvider data={data}>{children}</PageDataProvider>;

  return { ...renderHook(() => useLinkedinPosts(), { wrapper }), useLinkedinPosts, wrapper };
}

/** Le résultat du hook quand la page est prête : le test échoue sinon. */
function ready(result: { current: Awaited<ReturnType<typeof renderUseLinkedinPosts>>["result"]["current"] }) {
  if (result.current.status !== "ready") throw new Error(`Posts ${result.current.status}`);
  return result.current;
}

const ids = (data: LinkedinData) => data.posts.elements.map(post => post.id);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useLinkedinPosts", () => {
  describe("with the first page in the page (arrival on the news page)", () => {
    it("gives the posts of the page, and what LinkedIn answered besides, without asking for anything", async () => {
      const images = { results: { "urn:li:image:A": { downloadUrl: "https://example.com/a.jpg" } }, statuses: {}, errors: {} };
      const data = createLinkedinPage(0, 2, 5, { images });

      const { result } = await renderUseLinkedinPosts({ linkedinPosts: data });

      expect(result.current).toMatchObject({ status: "ready", data, number: 1, pages: 3, first: 1, last: 2, total: 5, pending: false, failed: false });
      expect(ready(result).data.images).toBe(images);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("has no previous page on the first page, and a next one when there are more posts", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });

      expect(ready(result).previous).toBeUndefined();
      expect(ready(result).next).toBeTypeOf("function");
    });

    it("has a single page, and no next one, when the posts fit in it", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 10, 4) });

      expect(result.current).toMatchObject({ status: "ready", number: 1, pages: 1, first: 1, last: 4, total: 4 });
      expect(ready(result).next).toBeUndefined();
    });

    it("gives an empty page when there is no post", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinData([]) });

      expect(result.current).toMatchObject({ status: "ready", pages: 1, total: 0 });
      expect(ready(result).data.posts.elements).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("says that the posts are unavailable when the server could not read them, without asking for anything", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: null });

      expect(result.current).toEqual({ status: "unavailable" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("counts the posts it has when LinkedIn gives no paging", async () => {
      const data = createLinkedinData([createLinkedinPost({ id: "urn:li:share:1" }), createLinkedinPost({ id: "urn:li:share:2" })]);

      const { result } = await renderUseLinkedinPosts({ linkedinPosts: data });

      expect(result.current).toMatchObject({ number: 1, pages: 1, first: 1, last: 2, total: 2 });
      expect(ready(result).next).toBeUndefined();
    });
  });

  describe("without the posts in the page (navigation inside the site)", () => {
    it("asks the API for the first page", async () => {
      serve();

      const { result } = await renderUseLinkedinPosts();

      expect(result.current).toEqual({ status: "loading" });
      await waitFor(() => expect(result.current.status).toBe("ready"));
      expect(asked()).toEqual(["/api/linkedin-posts?start=0"]);
      expect(ids(ready(result).data)).toEqual(["urn:li:share:1", "urn:li:share:2"]);
    });

    it("does not ask again when the page is shown again", async () => {
      serve();
      const { result, unmount, useLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.status).toBe("ready"));
      unmount();

      const again = renderHook(() => useLinkedinPosts(), { wrapper });

      expect(again.result.current.status).toBe("ready");
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it.each([
      { name: "the posts cannot be read (503)", respond: () => fetchMock.mockResolvedValueOnce(new Response('{"error":"unavailable"}', { status: 503 })) },
      { name: "the API does not exist (the dev server answers with the page)", respond: () => fetchMock.mockResolvedValueOnce(new Response("<html>")) },
      { name: "the network fails", respond: () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")) },
      { name: "the answer is null", respond: () => fetchMock.mockResolvedValueOnce(new Response("null")) },
    ])("says that the posts are unavailable when $name", async ({ respond }) => {
      respond();

      const { result } = await renderUseLinkedinPosts();

      await waitFor(() => expect(result.current).toEqual({ status: "unavailable" }));
    });

    it("tries again on the next visit after a failure", async () => {
      fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      const { result, unmount, useLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.status).toBe("unavailable"));
      unmount();
      serve();

      const again = renderHook(() => useLinkedinPosts(), { wrapper });

      await waitFor(() => expect(again.result.current.status).toBe("ready"));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("gives up the request when the page is left, and shows nothing afterwards", async () => {
      let signal: AbortSignal | null | undefined;
      fetchMock.mockImplementationOnce((_input, init) => {
        signal = init?.signal;
        return new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
      });
      const { unmount } = await renderUseLinkedinPosts();

      unmount();
      await act(async () => {});

      expect(signal?.aborted).toBe(true);
    });
  });

  describe("next and previous pages", () => {
    it("asks the API for the page that LinkedIn names as the next one, and shows it when it arrives", async () => {
      serve();
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });

      await act(async () => ready(result).next?.());

      expect(asked()).toEqual(["/api/linkedin-posts?start=2"]);
      expect(result.current).toMatchObject({ status: "ready", number: 2, pages: 3, first: 3, last: 4, total: 5, pending: false });
      expect(ids(ready(result).data)).toEqual(["urn:li:share:3", "urn:li:share:4"]);
      expect(ready(result).previous).toBeTypeOf("function");
    });

    it("goes to the end, where there is no next page", async () => {
      serve();
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });

      await act(async () => ready(result).next?.());
      await act(async () => ready(result).next?.());

      expect(result.current).toMatchObject({ number: 3, pages: 3, first: 5, last: 5, total: 5 });
      expect(ready(result).next).toBeUndefined();
    });

    it("follows the link of LinkedIn, not the count, when a page has fewer posts than asked for", async () => {
      const first = createLinkedinPage(0, 3, 6);
      first.posts.elements.pop();
      first.posts.paging!.links = [{ rel: "next", href: "/rest/posts?q=author&count=3&start=3" }];
      fetchMock.mockImplementation(async () => respondWith(createLinkedinPage(3, 3, 6)));
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: first });

      expect(ready(result)).toMatchObject({ first: 1, last: 2 });

      await act(async () => ready(result).next?.());

      expect(asked()).toEqual(["/api/linkedin-posts?start=3"]);
      expect(result.current).toMatchObject({ first: 4, last: 6 });
    });

    it("counts from the paging when LinkedIn gives no link, as long as there are posts left", async () => {
      const first = createLinkedinPage(0, 2, 3);
      delete first.posts.paging!.links;
      serve(3);
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: first });

      await act(async () => ready(result).next?.());

      expect(asked()).toEqual(["/api/linkedin-posts?start=2"]);
    });

    it("has no next page when the link of LinkedIn does not name one", async () => {
      const first = createLinkedinPage(0, 2, 5);
      first.posts.paging!.links = [{ rel: "next", href: "/rest/posts?q=author&count=2" }];

      const { result } = await renderUseLinkedinPosts({ linkedinPosts: first });

      expect(ready(result).next).toBeUndefined();
    });

    it("has no next page when the paging says that the posts are all there", async () => {
      const first = createLinkedinPage(0, 2, 2);
      delete first.posts.paging!.links;

      const { result } = await renderUseLinkedinPosts({ linkedinPosts: first });

      expect(ready(result).next).toBeUndefined();
    });

    it("keeps the page in place, and says that the next one is loading, until it arrives", async () => {
      let answer: (response: Response) => void = () => {};
      fetchMock.mockReturnValue(new Promise<Response>(resolve => (answer = resolve)));
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });

      act(() => ready(result).next?.());

      expect(result.current).toMatchObject({ status: "ready", number: 1, pending: true });

      await act(async () => answer(respondWith(createLinkedinPage(2, 2, 5))));

      expect(result.current).toMatchObject({ number: 2, pending: false });
    });

    it("asks for the next page once, whatever the number of clicks while it loads", async () => {
      let answer: (response: Response) => void = () => {};
      fetchMock.mockReturnValue(new Promise<Response>(resolve => (answer = resolve)));
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });
      const next = ready(result).next;

      act(() => {
        next?.();
        next?.();
      });
      await act(async () => answer(respondWith(createLinkedinPage(2, 2, 5))));

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(result.current).toMatchObject({ number: 2 });
    });

    it("says so, and stays on the page, when the next one cannot be loaded, and tries again at the next click", async () => {
      fetchMock.mockResolvedValueOnce(new Response("", { status: 502 }));
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });

      await act(async () => ready(result).next?.());

      expect(result.current).toMatchObject({ status: "ready", number: 1, pending: false, failed: true });

      serve();
      await act(async () => ready(result).next?.());

      expect(result.current).toMatchObject({ number: 2, failed: false });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("goes back to the previous page, without asking for it again, and forward again without asking either", async () => {
      serve();
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });
      await act(async () => ready(result).next?.());
      await act(async () => ready(result).next?.());

      act(() => ready(result).previous?.());
      expect(result.current).toMatchObject({ number: 2, first: 3, last: 4 });

      act(() => ready(result).previous?.());
      expect(result.current).toMatchObject({ number: 1, first: 1, last: 2 });
      expect(ready(result).previous).toBeUndefined();

      act(() => ready(result).next?.());
      expect(result.current).toMatchObject({ number: 2 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("forgets the failure of a next page when going back", async () => {
      serve();
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });
      await act(async () => ready(result).next?.());
      fetchMock.mockResolvedValueOnce(new Response("", { status: 502 }));
      await act(async () => ready(result).next?.());

      expect(result.current).toMatchObject({ number: 2, failed: true });

      act(() => ready(result).previous?.());

      expect(result.current).toMatchObject({ number: 1, failed: false });
    });

    it("gives up the next page when going back while it loads", async () => {
      let signal: AbortSignal | null | undefined;
      serve();
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });
      await act(async () => ready(result).next?.());
      fetchMock.mockImplementationOnce((_input, init) => {
        signal = init?.signal;
        return new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
      });

      act(() => ready(result).next?.());
      expect(result.current).toMatchObject({ number: 2, pending: true });

      await act(async () => ready(result).previous?.());

      expect(signal?.aborted).toBe(true);
      expect(result.current).toMatchObject({ number: 1, pending: false, failed: false });
    });

    it("gives up the request when the page is left while the next one loads", async () => {
      let signal: AbortSignal | null | undefined;
      fetchMock.mockImplementationOnce((_input, init) => {
        signal = init?.signal;
        return new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
      });
      const { result, unmount } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPage(0, 2, 5) });

      act(() => ready(result).next?.());
      unmount();
      await act(async () => {});

      expect(signal?.aborted).toBe(true);
    });
  });
});
