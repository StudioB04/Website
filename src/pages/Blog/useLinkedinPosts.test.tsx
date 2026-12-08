import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import createLinkedinPostMock, { createLinkedinPageMock } from "@/api/Linkedin/Linkedin.mock";
import type { PageData } from "@/pageData";

const fetchMock = vi.fn<typeof fetch>();
const asked = () => fetchMock.mock.calls.map(([input]) => String(input));

/** What the server gives when a call does not say how many posts it wants: the page size is its choice, not the page's. */
const PAGE_SIZE = 10;

/** Answers `/api/linkedin-posts?from=…` as the server would, with `totalCount` posts in all. */
function serve(totalCount = 25) {
  fetchMock.mockImplementation(async input => {
    const { searchParams } = new URL(String(input), "https://example.com");
    const from = Number(searchParams.get("from"));
    const length = Number(searchParams.get("length") ?? PAGE_SIZE);

    return new Response(JSON.stringify(createLinkedinPageMock({ from, length, totalCount })));
  });
}

/** An answer that the test gives when it wants, to look at what the hook does in the meantime. */
function defer() {
  let resolve!: (response: Response) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Response>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

/** The posts already loaded are kept in the module from one mount to the next: each test loads it anew, with the `@/pageData` context that goes with it. */
async function renderUseLinkedinPosts(data: PageData = {}) {
  vi.resetModules();
  const { useLinkedinPosts, forgetLinkedinPosts } = await import("./useLinkedinPosts");
  const { PageDataProvider } = await import("@/pageData");
  const wrapper = ({ children }: { children: ReactNode }) => <PageDataProvider data={data}>{children}</PageDataProvider>;

  return { ...renderHook(() => useLinkedinPosts(), { wrapper }), useLinkedinPosts, forgetLinkedinPosts, wrapper, PageDataProvider };
}

type Hook = Awaited<ReturnType<typeof renderUseLinkedinPosts>>["result"];

/** Asks for more posts and waits for the end of the request. */
async function loadMore(result: Hook) {
  if (!result.current.loadMore) throw new Error("No more posts to ask for");
  const more = result.current.loadMore;

  await act(async () => more());
  await waitFor(() => expect(result.current.pending).toBe(false));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useLinkedinPosts", () => {
  describe("with the first posts in the page (arrival on the news page)", () => {
    it("gives the posts of the page without asking for anything", async () => {
      const page = createLinkedinPageMock({ length: 10, totalCount: 25 });

      const { result } = await renderUseLinkedinPosts({ linkedinPosts: page });

      expect(result.current).toMatchObject({ loading: false, posts: page.posts, totalCount: 25, pending: false, failed: false });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("offers to load more posts when there are some", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });

      expect(result.current.loadMore).toBeTypeOf("function");
    });

    it("offers nothing more when all the posts are in the page", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 4 }) });

      expect(result.current.posts).toHaveLength(4);
      expect(result.current.loadMore).toBeUndefined();
    });

    it("gives no post, and does not ask for any, when there is none", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPageMock({ posts: [] }) });

      expect(result.current).toMatchObject({ loading: false, posts: [], totalCount: 0, loadMore: undefined });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("gives no post, and does not ask for any, when the server could not read them", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: null });

      expect(result.current).toMatchObject({ loading: false, posts: [], totalCount: 0, loadMore: undefined });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("arriving from another page of the site (no post in the page)", () => {
    it("asks for the first posts, and says that they are loading meanwhile", async () => {
      const answer = defer();
      fetchMock.mockReturnValue(answer.promise);

      const { result } = await renderUseLinkedinPosts();

      expect(result.current).toMatchObject({ loading: true, posts: [], loadMore: undefined });
      expect(asked()).toEqual(["/api/linkedin-posts?from=0"]);

      const page = createLinkedinPageMock({ length: 10, totalCount: 25 });
      await act(async () => answer.resolve(new Response(JSON.stringify(page))));

      expect(result.current).toMatchObject({ loading: false, posts: page.posts, totalCount: 25 });
      expect(result.current.loadMore).toBeTypeOf("function");
    });

    it("gives the date of each post as a Date, which the API wrote as text", async () => {
      const date = new Date(Date.UTC(2026, 10, 24, 10, 30));
      const page = createLinkedinPageMock({ posts: [createLinkedinPostMock({ createdAt: date })] });
      fetchMock.mockResolvedValue(new Response(JSON.stringify(page)));

      const { result } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(JSON.stringify(page)).toContain('"createdAt":"2026-11-24T10:30:00.000Z"');
      expect(result.current.posts[0].createdAt).toEqual(date);
    });

    it.each([
      { name: "answers with an error", answer: () => Promise.resolve(new Response('{"error":"unavailable"}', { status: 503 })) },
      { name: "cannot be reached", answer: () => Promise.reject(new Error("offline")) },
    ])("gives no post when the API $name", async ({ answer }) => {
      fetchMock.mockImplementation(answer);

      const { result } = await renderUseLinkedinPosts();

      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current).toMatchObject({ posts: [], totalCount: 0, loadMore: undefined });
    });

    it("does not ask again when the page renders again", async () => {
      serve();

      const { result, rerender } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));
      rerender();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("loading more posts", () => {
    it("asks for the posts that follow the ones shown, and adds them after these", async () => {
      serve(25);
      const { result } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));
      const first = result.current.posts;

      await loadMore(result);

      expect(asked()).toEqual(["/api/linkedin-posts?from=0", "/api/linkedin-posts?from=10"]);
      expect(result.current.posts).toHaveLength(20);
      expect(result.current.posts.slice(0, 10)).toEqual(first);
      expect(result.current.totalCount).toBe(25);
      expect(result.current.failed).toBe(false);
    });

    it("keeps the posts shown in place and says that more are loading meanwhile", async () => {
      const page = createLinkedinPageMock({ length: 10, totalCount: 25 });
      const answer = defer();
      fetchMock.mockReturnValue(answer.promise);
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: page });

      act(() => result.current.loadMore?.());

      expect(result.current).toMatchObject({ pending: true, loading: false, posts: page.posts });

      await act(async () => answer.resolve(new Response(JSON.stringify(createLinkedinPageMock({ from: 10, length: 10, totalCount: 25 })))));

      expect(result.current.pending).toBe(false);
    });

    it("does not ask twice for the same posts while they are loading", async () => {
      fetchMock.mockReturnValue(defer().promise);
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });

      act(() => result.current.loadMore?.());
      act(() => result.current.loadMore?.());

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("stops offering more posts once all of them are shown", async () => {
      serve(14);
      const { result } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));

      await loadMore(result);

      expect(result.current.posts).toHaveLength(14);
      expect(result.current.loadMore).toBeUndefined();
    });

    it("does not show a post twice when a new post moved the ranks between two calls", async () => {
      const page = createLinkedinPageMock({ length: 10, totalCount: 25 });
      const repeated = page.posts[9];
      const newer = createLinkedinPostMock();
      fetchMock.mockResolvedValue(new Response(JSON.stringify({ posts: [repeated, newer], meta: { totalCount: 26, hasPrevious: true, hasNext: false } })));
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: page });

      await loadMore(result);

      expect(result.current.posts.map(({ id }) => id)).toEqual([...page.posts.map(({ id }) => id), newer.id]);
      expect(result.current.totalCount).toBe(26);
    });

    it("keeps the posts shown, and tells that the request failed, when the API cannot be reached", async () => {
      const page = createLinkedinPageMock({ length: 10, totalCount: 25 });
      fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: page });

      await loadMore(result);

      expect(result.current).toMatchObject({ posts: page.posts, pending: false, failed: true });
      expect(result.current.loadMore).toBeTypeOf("function");
    });

    it("tries again when asked again, and forgets the failure when it works", async () => {
      fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
      serve(25);
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });
      await loadMore(result);

      await loadMore(result);

      expect(result.current).toMatchObject({ failed: false, pending: false });
      expect(result.current.posts).toHaveLength(20);
      expect(asked()).toEqual(["/api/linkedin-posts?from=10", "/api/linkedin-posts?from=10"]);
    });
  });

  describe("posts kept while the visitor stays on the site", () => {
    it("gives back all the posts loaded when coming back to the page, without any call", async () => {
      serve(50);
      const { result, unmount, useLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));
      for (let index = 0; index < 4; index++) await loadMore(result);
      const shown = result.current.posts;
      expect(shown).toHaveLength(50);
      unmount();
      fetchMock.mockClear();

      const back = renderHook(() => useLinkedinPosts(), { wrapper });

      expect(back.result.current).toMatchObject({ loading: false, posts: shown, totalCount: 50, loadMore: undefined });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("goes on with the next posts after coming back", async () => {
      serve(50);
      const { result, unmount, useLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));
      await loadMore(result);
      unmount();
      fetchMock.mockClear();

      const back = renderHook(() => useLinkedinPosts(), { wrapper });
      await loadMore(back.result);

      expect(asked()).toEqual(["/api/linkedin-posts?from=20"]);
      expect(back.result.current.posts).toHaveLength(30);
    });

    it("prefers the posts loaded to the first ones written in the page", async () => {
      serve(25);
      const { result, unmount, useLinkedinPosts, PageDataProvider } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));
      await loadMore(result);
      const shown = result.current.posts;
      unmount();

      const back = renderHook(() => useLinkedinPosts(), {
        wrapper: ({ children }) => (
          <PageDataProvider data={{ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) }}>{children}</PageDataProvider>
        ),
      });

      expect(back.result.current.posts).toEqual(shown);
    });

    it("keeps the first posts of the page for the next visit, as the ones loaded", async () => {
      const { result, unmount, useLinkedinPosts } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });
      const shown = result.current.posts;
      unmount();

      const back = renderHook(() => useLinkedinPosts());

      expect(back.result.current.posts).toEqual(shown);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("keeps the first posts when the visitor leaves before they arrive", async () => {
      const answer = defer();
      fetchMock.mockReturnValue(answer.promise);
      const { unmount, useLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      unmount();
      const page = createLinkedinPageMock({ length: 10, totalCount: 25 });
      await act(async () => answer.resolve(new Response(JSON.stringify(page))));
      fetchMock.mockClear();

      const back = renderHook(() => useLinkedinPosts(), { wrapper });

      expect(back.result.current.posts).toEqual(page.posts);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("forgets the posts loaded with forgetLinkedinPosts", async () => {
      serve(25);
      const { result, unmount, useLinkedinPosts, forgetLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.loading).toBe(false));
      unmount();
      forgetLinkedinPosts();
      fetchMock.mockClear();

      const back = renderHook(() => useLinkedinPosts(), { wrapper });

      expect(back.result.current.loading).toBe(true);
      await waitFor(() => expect(back.result.current.loading).toBe(false));
      expect(asked()).toEqual(["/api/linkedin-posts?from=0"]);
    });
  });
});
