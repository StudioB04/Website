import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPost } from "@/api";
import { createLinkedinData, createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import type { PageData } from "@/data";

const posts: LinkedinPost[] = [
  createLinkedinPost({ id: "urn:li:share:1", commentary: "Un" }),
  createLinkedinPost({ id: "urn:li:share:2", commentary: "Deux" }),
];
const images = { results: { "urn:li:image:A": { downloadUrl: "https://example.com/a.jpg" } }, statuses: {}, errors: {} };
const data = createLinkedinData(posts, { images });
const ready = { status: "ready", posts, images, videos: null, socialMetadata: null };

const fetchMock = vi.fn<typeof fetch>();

// Les posts déjà chargés sont gardés dans le module d'un montage à l'autre : chaque test le charge à neuf, avec le contexte de `@/data` qui va avec.
async function renderUseLinkedinPosts(data: PageData = {}) {
  vi.resetModules();
  const { useLinkedinPosts } = await import("./useLinkedinPosts");
  const { PageDataProvider } = await import("@/data");
  const wrapper = ({ children }: { children: ReactNode }) => <PageDataProvider data={data}>{children}</PageDataProvider>;

  return { ...renderHook(() => useLinkedinPosts(), { wrapper }), useLinkedinPosts, wrapper };
}

function respondWithPosts() {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(data)));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("useLinkedinPosts", () => {
  describe("with the posts in the page (arrival on the news page)", () => {
    it("gives the posts of the page, and what LinkedIn answered besides, without asking for anything", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: data });

      expect(result.current).toEqual(ready);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("gives an empty list when the build found no post", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: createLinkedinData([]) });

      expect(result.current).toEqual({ status: "ready", posts: [], images: null, videos: null, socialMetadata: null });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("says that the posts are unavailable when the build could not read them, without asking for anything", async () => {
      const { result } = await renderUseLinkedinPosts({ linkedinPosts: null });

      expect(result.current).toEqual({ status: "unavailable" });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("without the posts in the page (navigation inside the site)", () => {
    it("loads the JSON file written by the build", async () => {
      respondWithPosts();

      const { result } = await renderUseLinkedinPosts();

      expect(result.current).toEqual({ status: "loading" });
      await waitFor(() => expect(result.current).toEqual(ready));
      expect(String(fetchMock.mock.calls[0][0])).toBe("/data/linkedin-posts.json");
    });

    it("looks for the file under the base path of the site", async () => {
      vi.stubEnv("BASE_URL", "/Website/");
      respondWithPosts();

      const { result } = await renderUseLinkedinPosts();

      await waitFor(() => expect(result.current.status).toBe("ready"));
      expect(String(fetchMock.mock.calls[0][0])).toBe("/Website/data/linkedin-posts.json");
    });

    it("does not load the file again when the page is shown again", async () => {
      respondWithPosts();
      const { result, unmount, useLinkedinPosts, wrapper } = await renderUseLinkedinPosts();
      await waitFor(() => expect(result.current.status).toBe("ready"));
      unmount();

      const again = renderHook(() => useLinkedinPosts(), { wrapper });

      expect(again.result.current).toEqual(ready);
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it.each([
      { name: "the file does not exist (the build had no posts)", respond: () => fetchMock.mockResolvedValueOnce(new Response("", { status: 404 })) },
      { name: "the network fails", respond: () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")) },
      { name: "the file is not JSON", respond: () => fetchMock.mockResolvedValueOnce(new Response("<html>")) },
      { name: "the file says that the build could not read the posts", respond: () => fetchMock.mockResolvedValueOnce(new Response("null")) },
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
      respondWithPosts();

      const again = renderHook(() => useLinkedinPosts(), { wrapper });

      await waitFor(() => expect(again.result.current).toEqual(ready));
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
});
