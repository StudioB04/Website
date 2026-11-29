import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LINKEDIN_DEFAULT_LIMIT, LINKEDIN_MAX_COUNT, LINKEDIN_VERSION, LinkedinApiError, getAllLinkedinPosts, getLinkedinPosts } from "./Linlkedin";

const author = "urn:li:organization:2414183";
const accessToken = "secret-token";

const fetchMock = vi.fn<typeof fetch>();

function respondWith(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
}

function requestedUrl(): URL {
  return new URL(String(fetchMock.mock.calls[0][0]));
}

function rawPost(overrides: Record<string, unknown> = {}) {
  return { id: "urn:li:share:100", author, commentary: "Bonjour", createdAt: 1_700_000_000_000, publishedAt: 1_700_000_100_000, ...overrides };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getLinkedinPosts", () => {
  describe("request", () => {
    it("asks the posts of the author, most recently modified first, from the first post by default", async () => {
      respondWith({ paging: { start: 0, count: 10, links: [] }, elements: [] });

      await getLinkedinPosts({ accessToken, author });

      const url = requestedUrl();
      expect(url.origin + url.pathname).toBe("https://api.linkedin.com/rest/posts");
      expect(url.searchParams.get("q")).toBe("author");
      expect(url.searchParams.get("author")).toBe(author);
      expect(url.searchParams.get("start")).toBe("0");
      expect(url.searchParams.get("count")).toBe("10");
      expect(url.searchParams.get("sortBy")).toBe("LAST_MODIFIED");
    });

    it("encodes the colons of the URN, as the API expects", async () => {
      respondWith({ elements: [] });

      await getLinkedinPosts({ accessToken, author });

      expect(String(fetchMock.mock.calls[0][0])).toContain("author=urn%3Ali%3Aorganization%3A2414183");
    });

    it("sends the token, the API version and the Rest.li protocol version", async () => {
      respondWith({ elements: [] });

      await getLinkedinPosts({ accessToken, author });

      expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
        Authorization: "Bearer secret-token",
        "Linkedin-Version": LINKEDIN_VERSION,
        "X-Restli-Protocol-Version": "2.0.0",
      });
    });

    it("uses the version, the start, the count and the abort signal it is given", async () => {
      respondWith({ elements: [] });
      const { signal } = new AbortController();

      await getLinkedinPosts({ accessToken, author, version: "202601", start: 30, count: 5, signal });

      expect(requestedUrl().searchParams.get("start")).toBe("30");
      expect(requestedUrl().searchParams.get("count")).toBe("5");
      expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ "Linkedin-Version": "202601" });
      expect(fetchMock.mock.calls[0][1]?.signal).toBe(signal);
    });

    it.each([
      { asked: 0, sent: "1" },
      { asked: -4, sent: "1" },
      { asked: 7.9, sent: "7" },
      { asked: 500, sent: String(LINKEDIN_MAX_COUNT) },
    ])("sends a count of $sent when $asked is asked", async ({ asked, sent }) => {
      respondWith({ elements: [] });

      await getLinkedinPosts({ accessToken, author, count: asked });

      expect(requestedUrl().searchParams.get("count")).toBe(sent);
    });

    it.each([
      { asked: -10, sent: 0 },
      { asked: 12.6, sent: 12 },
    ])("starts at $sent when $asked is asked", async ({ asked, sent }) => {
      respondWith({ elements: [] });

      const page = await getLinkedinPosts({ accessToken, author, start: asked });

      expect(requestedUrl().searchParams.get("start")).toBe(String(sent));
      expect(page.start).toBe(sent);
    });
  });

  describe("posts", () => {
    it("gives the id, the public address, the text and the ISO publication date of each post", async () => {
      respondWith({ elements: [rawPost(), rawPost({ id: "urn:li:ugcPost:200", commentary: "Second", publishedAt: 1_700_000_200_000 })] });

      const { posts } = await getLinkedinPosts({ accessToken, author });

      expect(posts).toEqual([
        { id: "urn:li:share:100", url: "https://www.linkedin.com/feed/update/urn:li:share:100/", text: "Bonjour", publishedAt: "2023-11-14T22:15:00.000Z" },
        { id: "urn:li:ugcPost:200", url: "https://www.linkedin.com/feed/update/urn:li:ugcPost:200/", text: "Second", publishedAt: "2023-11-14T22:16:40.000Z" },
      ]);
    });

    it("falls back on the creation date when the post has no publication date", async () => {
      respondWith({ elements: [rawPost({ publishedAt: undefined })] });

      const { posts } = await getLinkedinPosts({ accessToken, author });

      expect(posts[0].publishedAt).toBe("2023-11-14T22:13:20.000Z");
    });

    it("gives an empty text to a post without commentary", async () => {
      respondWith({ elements: [rawPost({ commentary: undefined })] });

      expect((await getLinkedinPosts({ accessToken, author })).posts[0].text).toBe("");
    });

    it("gives no post when the response has no elements", async () => {
      respondWith({ paging: { start: 0, count: 10, links: [] } });

      expect((await getLinkedinPosts({ accessToken, author })).posts).toEqual([]);
    });

    it("turns the LinkedIn text format into plain text", async () => {
      const commentary = [
        "Nouveau projet avec @[DevtestCo](urn:li:organization:2414183) {hashtag|\\#|Design} {hashtag|＃|Print}",
        "\\* Point 1 \\(à voir\\) 50 \\#1 snake\\_case a\\\\b",
      ].join("\n");
      respondWith({ elements: [rawPost({ commentary })] });

      const { posts } = await getLinkedinPosts({ accessToken, author });

      expect(posts[0].text).toBe("Nouveau projet avec DevtestCo #Design #Print\n* Point 1 (à voir) 50 #1 snake_case a\\b");
    });

    it("keeps a text that has nothing to decode as it is", async () => {
      respondWith({ elements: [rawPost({ commentary: "Un texte simple : 100 % fait main, C:/dossier." })] });

      expect((await getLinkedinPosts({ accessToken, author })).posts[0].text).toBe("Un texte simple : 100 % fait main, C:/dossier.");
    });
  });

  describe("pagination", () => {
    const nextLink = (start: number) => ({ rel: "next", type: "application/json", href: `/rest/posts?q=author&author=${author}&start=${start}&count=10` });

    it("gives the start of the next page from the next link", async () => {
      respondWith({ paging: { start: 0, count: 10, links: [nextLink(10)] }, elements: [rawPost()] });

      const page = await getLinkedinPosts({ accessToken, author });

      expect(page.start).toBe(0);
      expect(page.nextStart).toBe(10);
    });

    it("follows the start of the link even when the page holds fewer posts than asked", async () => {
      respondWith({ paging: { links: [nextLink(8)] }, elements: [rawPost(), rawPost({ id: "urn:li:share:101" })] });

      expect((await getLinkedinPosts({ accessToken, author, start: 5, count: 5 })).nextStart).toBe(8);
    });

    it("has no next page when there is no next link", async () => {
      respondWith({ paging: { start: 0, count: 10, links: [{ rel: "prev", href: "/rest/posts?start=0" }] }, elements: [rawPost()] });

      expect((await getLinkedinPosts({ accessToken, author })).nextStart).toBeNull();
    });

    it("has no next page when the response has no paging", async () => {
      respondWith({ elements: [rawPost()] });

      expect((await getLinkedinPosts({ accessToken, author })).nextStart).toBeNull();
    });

    it("moves on by the number of posts received when the next link has no usable start", async () => {
      respondWith({ paging: { links: [{ rel: "next", href: "/rest/posts?q=author" }] }, elements: [rawPost(), rawPost({ id: "urn:li:share:101" })] });

      expect((await getLinkedinPosts({ accessToken, author, start: 20 })).nextStart).toBe(22);
    });

    it("has no next page when the link does not move forward and nothing was received (no endless loop)", async () => {
      respondWith({ paging: { links: [nextLink(0)] }, elements: [] });

      expect((await getLinkedinPosts({ accessToken, author })).nextStart).toBeNull();
    });
  });

  describe("errors", () => {
    it("throws a LinkedinApiError with the status and the message of LinkedIn", async () => {
      respondWith({ status: 401, serviceErrorCode: 65601, code: "REVOKED_ACCESS_TOKEN", message: "The token used in the request has been revoked by the user" }, 401);

      const error = await getLinkedinPosts({ accessToken, author }).catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(LinkedinApiError);
      expect(error).toMatchObject({ name: "LinkedinApiError", status: 401 });
      expect((error as Error).message).toBe("LinkedIn a répondu 401 : The token used in the request has been revoked by the user");
    });

    it("keeps the body as the detail when it is not a LinkedIn message", async () => {
      respondWith("Bad gateway", 502);
      respondWith({ code: "X" }, 500);

      await expect(getLinkedinPosts({ accessToken, author })).rejects.toThrow("LinkedIn a répondu 502 : Bad gateway");
      await expect(getLinkedinPosts({ accessToken, author })).rejects.toThrow('LinkedIn a répondu 500 : {"code":"X"}');
    });

    it("gives only the status when the body is empty", async () => {
      respondWith("", 403);

      await expect(getLinkedinPosts({ accessToken, author })).rejects.toThrow(/^LinkedIn a répondu 403$/);
    });
  });
});

describe("getAllLinkedinPosts", () => {
  const nextLink = (start: number) => ({ rel: "next", href: `/rest/posts?q=author&start=${start}` });
  const posts = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => rawPost({ id: `urn:li:share:${from + index}` }));

  function startAndCount(call: number) {
    const { searchParams } = new URL(String(fetchMock.mock.calls[call][0]));
    return [searchParams.get("start"), searchParams.get("count")];
  }

  it("follows the next pages until the last one", async () => {
    respondWith({ paging: { links: [nextLink(4)] }, elements: posts(0, 4) });
    respondWith({ paging: { links: [nextLink(7)] }, elements: posts(4, 7) });
    respondWith({ paging: { links: [] }, elements: posts(7, 9) });

    const all = await getAllLinkedinPosts({ accessToken, author });

    expect(all.map(post => post.id)).toEqual(Array.from({ length: 9 }, (_, index) => `urn:li:share:${index}`));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect([0, 1, 2].map(startAndCount)).toEqual([
      ["0", String(LINKEDIN_DEFAULT_LIMIT)],
      ["4", String(LINKEDIN_DEFAULT_LIMIT - 4)],
      ["7", String(LINKEDIN_DEFAULT_LIMIT - 7)],
    ]);
  });

  it("stops at the limit, without asking more posts than needed", async () => {
    respondWith({ paging: { links: [nextLink(3)] }, elements: posts(0, 3) });
    respondWith({ paging: { links: [nextLink(5)] }, elements: posts(3, 5) });

    const all = await getAllLinkedinPosts({ accessToken, author, limit: 5 });

    expect(all).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(startAndCount(1)).toEqual(["3", "2"]);
  });

  it("never gives more posts than the limit, even if LinkedIn sends more", async () => {
    respondWith({ paging: { links: [nextLink(4)] }, elements: posts(0, 4) });

    expect(await getAllLinkedinPosts({ accessToken, author, limit: 2 })).toHaveLength(2);
  });

  it("asks nothing when the limit is zero", async () => {
    expect(await getAllLinkedinPosts({ accessToken, author, limit: 0 })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives no post for an author who has none", async () => {
    respondWith({ paging: { links: [] }, elements: [] });

    expect(await getAllLinkedinPosts({ accessToken, author })).toEqual([]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("passes the token, the version and the signal on to every request", async () => {
    respondWith({ paging: { links: [nextLink(1)] }, elements: posts(0, 1) });
    respondWith({ elements: posts(1, 2) });
    const { signal } = new AbortController();

    await getAllLinkedinPosts({ accessToken, author, version: "202601", signal });

    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ Authorization: "Bearer secret-token", "Linkedin-Version": "202601" });
      expect(init?.signal).toBe(signal);
    }
  });

  it("lets a LinkedIn error through", async () => {
    respondWith({ message: "expired" }, 401);

    await expect(getAllLinkedinPosts({ accessToken, author })).rejects.toBeInstanceOf(LinkedinApiError);
  });
});
