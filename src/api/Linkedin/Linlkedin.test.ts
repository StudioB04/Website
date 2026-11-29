import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LINKEDIN_DEFAULT_LIMIT,
  LINKEDIN_MAX_COUNT,
  LINKEDIN_VERSION,
  LinkedinApiError,
  getAllLinkedinPosts,
  getLinkedinPostImages,
  getLinkedinPosts,
  mapLinkedinPostImages,
} from "./Linlkedin";
import { createLinkedinPost } from "./linkedinPost.fixture";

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

      expect(posts).toMatchObject([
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

    const all = await getAllLinkedinPosts({ accessToken, author, enrich: false });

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

    const all = await getAllLinkedinPosts({ accessToken, author, enrich: false, limit: 5 });

    expect(all).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(startAndCount(1)).toEqual(["3", "2"]);
  });

  it("never gives more posts than the limit, even if LinkedIn sends more", async () => {
    respondWith({ paging: { links: [nextLink(4)] }, elements: posts(0, 4) });

    expect(await getAllLinkedinPosts({ accessToken, author, enrich: false, limit: 2 })).toHaveLength(2);
  });

  it("asks nothing when the limit is zero", async () => {
    expect(await getAllLinkedinPosts({ accessToken, author, enrich: false, limit: 0 })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives no post for an author who has none", async () => {
    respondWith({ paging: { links: [] }, elements: [] });

    expect(await getAllLinkedinPosts({ accessToken, author, enrich: false })).toEqual([]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("passes the token, the version and the signal on to every request", async () => {
    respondWith({ paging: { links: [nextLink(1)] }, elements: posts(0, 1) });
    respondWith({ elements: posts(1, 2) });
    const { signal } = new AbortController();

    await getAllLinkedinPosts({ accessToken, author, enrich: false, version: "202601", signal });

    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ Authorization: "Bearer secret-token", "Linkedin-Version": "202601" });
      expect(init?.signal).toBe(signal);
    }
  });

  it("lets a LinkedIn error through", async () => {
    respondWith({ message: "expired" }, 401);

    await expect(getAllLinkedinPosts({ accessToken, author, enrich: false })).rejects.toBeInstanceOf(LinkedinApiError);
  });
});

describe("the content of a post", () => {
  const emptyImage = (id: string, alt: string | null = null) => ({ id, url: null, alt, aspectRatio: null });

  async function readPost(overrides: Record<string, unknown> = {}) {
    respondWith({ elements: [rawPost(overrides)] });
    return (await getLinkedinPosts({ accessToken, author })).posts[0];
  }

  describe("state", () => {
    it("gives the creation date, the author and no sponsoring for a plain post", async () => {
      expect(await readPost()).toMatchObject({
        createdAt: "2023-11-14T22:13:20.000Z",
        modifiedAt: "2023-11-14T22:15:00.000Z",
        author,
        isEdited: false,
        isSponsored: false,
        visibility: null,
      });
    });

    it("gives the last modification date, the visibility, the edition and the sponsoring when LinkedIn sends them", async () => {
      const post = await readPost({ lastModifiedAt: 1_700_000_300_000, visibility: "PUBLIC", lifecycleStateInfo: { isEditedByAuthor: true }, adContext: { isDsc: true } });

      expect(post).toMatchObject({ modifiedAt: "2023-11-14T22:18:20.000Z", visibility: "PUBLIC", isEdited: true, isSponsored: true });
    });

    it("falls back on the creation date for the modification date when the post was never published", async () => {
      expect((await readPost({ publishedAt: undefined })).modifiedAt).toBe("2023-11-14T22:13:20.000Z");
    });

    it("has an empty author when LinkedIn sends none", async () => {
      expect((await readPost({ author: undefined })).author).toBe("");
    });

    it("leaves what comes from other calls empty until the post is enriched", async () => {
      expect(await readPost()).toMatchObject({ reactions: null, comments: null, statistics: null });
    });
  });

  describe("media", () => {
    it("has no media for a text post", async () => {
      expect(await readPost({ content: {} })).toMatchObject({ images: [], video: null, document: null, article: null, poll: null, reshare: null });
      expect(await readPost({ content: undefined })).toMatchObject({ images: [], video: null, document: null, article: null, poll: null, reshare: null });
    });

    it("gives the image of an image post with its alternative text, but no address yet", async () => {
      const post = await readPost({ content: { media: { id: "urn:li:image:C4E1", altText: "Un stand de salon" } } });

      expect(post.images).toEqual([emptyImage("urn:li:image:C4E1", "Un stand de salon")]);
    });

    it("has no alternative text when the author wrote none", async () => {
      const post = await readPost({ content: { media: { id: "urn:li:image:C4E1", altText: "" } } });

      expect(post.images).toEqual([emptyImage("urn:li:image:C4E1")]);
    });

    it("gives every image of a multi-image post, and skips what is not an image", async () => {
      const post = await readPost({
        content: { multiImage: { images: [{ id: "urn:li:image:A", altText: "Première" }, { id: "urn:li:image:B" }, { id: "urn:li:video:C" }, {}] } },
      });

      expect(post.images).toEqual([emptyImage("urn:li:image:A", "Première"), emptyImage("urn:li:image:B")]);
    });

    it("gives the video of a video post, without a thumbnail or a duration yet", async () => {
      const post = await readPost({ content: { media: { id: "urn:li:video:V1", title: "La démo" } } });

      expect(post.video).toEqual({ id: "urn:li:video:V1", title: "La démo", thumbnail: null, durationMs: null, aspectRatio: null });
      expect(post.images).toEqual([]);
    });

    it("has no title for a video that has none", async () => {
      expect((await readPost({ content: { media: { id: "urn:li:video:V1" } } })).video?.title).toBeNull();
    });

    it("gives the title of a document post", async () => {
      const post = await readPost({ content: { media: { id: "urn:li:document:D1", title: "Catalogue 2026" } } });

      expect(post.document).toEqual({ id: "urn:li:document:D1", title: "Catalogue 2026" });
      expect(post.images).toEqual([]);
    });

    it("ignores a media of a type it does not know", async () => {
      expect(await readPost({ content: { media: { id: "urn:li:something:1" } } })).toMatchObject({ images: [], video: null, document: null });
    });
  });

  describe("article", () => {
    it("gives the shared link with its title, its description and the image of its thumbnail", async () => {
      const post = await readPost({ content: { article: { source: "https://exemple.fr/page", title: "Une page", description: "Sa description", thumbnail: "urn:li:image:T1" } } });

      expect(post.article).toEqual({ url: "https://exemple.fr/page", title: "Une page", description: "Sa description", image: emptyImage("urn:li:image:T1") });
    });

    it("has empty texts and no image when LinkedIn sends only the link", async () => {
      const post = await readPost({ content: { article: { source: "https://exemple.fr/page", thumbnail: "pas-un-urn" } } });

      expect(post.article).toEqual({ url: "https://exemple.fr/page", title: "", description: "", image: null });
    });

    it("has no article without a link", async () => {
      expect((await readPost({ content: { article: { title: "Sans lien" } } })).article).toBeNull();
    });
  });

  describe("poll", () => {
    it("gives the question, the options with their votes and the number of voters", async () => {
      const post = await readPost({
        content: { poll: { question: "Quelle couleur ?", options: [{ text: "Rouge", voteCount: 7 }, { text: "Bleu", voteCount: 0 }], uniqueVotersCount: 7 } },
      });

      expect(post.poll).toEqual({ question: "Quelle couleur ?", options: [{ text: "Rouge", votes: 7 }, { text: "Bleu", votes: 0 }], voters: 7 });
    });

    it("has no votes when LinkedIn hides the counts", async () => {
      const post = await readPost({ content: { poll: { question: "Et vous ?", options: [{ text: "Oui" }, {}] } } });

      expect(post.poll).toEqual({ question: "Et vous ?", options: [{ text: "Oui", votes: null }, { text: "", votes: null }], voters: null });
    });

    it("has no options when LinkedIn sends none, and no poll without a question", async () => {
      expect((await readPost({ content: { poll: { question: "Seule ?" } } })).poll).toEqual({ question: "Seule ?", options: [], voters: null });
      expect((await readPost({ content: { poll: { options: [] } } })).poll).toBeNull();
    });
  });

  describe("reshare", () => {
    it("gives the reshared post and the first post of the chain, with the address of the reshared one", async () => {
      const post = await readPost({ reshareContext: { parent: "urn:li:share:7", root: "urn:li:share:3" } });

      expect(post.reshare).toEqual({ parent: "urn:li:share:7", root: "urn:li:share:3", url: "https://www.linkedin.com/feed/update/urn:li:share:7/" });
    });

    it("takes the reshared post as the first of the chain when LinkedIn sends no root", async () => {
      expect((await readPost({ reshareContext: { parent: "urn:li:share:7" } })).reshare?.root).toBe("urn:li:share:7");
    });

    it("is not a reshare without a parent", async () => {
      expect((await readPost({ reshareContext: {} })).reshare).toBeNull();
    });
  });
});

describe("the images of a post", () => {
  const image = (id: string) => ({ id, url: null, alt: null, aspectRatio: null });
  const post = createLinkedinPost({
    id: "urn:li:share:1",
    images: [image("urn:li:image:A")],
    article: { url: "https://exemple.fr", title: "Titre", description: "Description", image: image("urn:li:image:B") },
    video: { id: "urn:li:video:V", title: null, thumbnail: image("urn:li:video:V:thumbnail"), durationMs: null, aspectRatio: null },
  });

  it("lists the images, the thumbnail of the article and the thumbnail of the video", () => {
    expect(getLinkedinPostImages(post).map(({ id }) => id)).toEqual(["urn:li:image:A", "urn:li:image:B", "urn:li:video:V:thumbnail"]);
  });

  it("lists nothing for a post without images", () => {
    expect(getLinkedinPostImages(createLinkedinPost({ id: "urn:li:share:2" }))).toEqual([]);
  });

  it("replaces every image, wherever it is, without changing the post it receives", () => {
    const mapped = mapLinkedinPostImages(post, ({ id, ...rest }) => ({ ...rest, id, url: `/${id}` }));

    expect(getLinkedinPostImages(mapped).map(({ url }) => url)).toEqual(["/urn:li:image:A", "/urn:li:image:B", "/urn:li:video:V:thumbnail"]);
    expect(getLinkedinPostImages(post).every(({ url }) => url === null)).toBe(true);
  });

  it("keeps a post without article or video without article or video", () => {
    const mapped = mapLinkedinPostImages(createLinkedinPost({ id: "urn:li:share:2" }), image => image);

    expect(mapped).toMatchObject({ images: [], article: null, video: null });
  });

  it("keeps an article and a video without thumbnail without thumbnail", () => {
    const bare = createLinkedinPost({
      id: "urn:li:share:3",
      article: { url: "https://exemple.fr", title: "", description: "", image: null },
      video: { id: "urn:li:video:W", title: null, thumbnail: null, durationMs: null, aspectRatio: null },
    });

    const mapped = mapLinkedinPostImages(bare, ({ id, ...rest }) => ({ ...rest, id, url: "/x" }));

    expect(mapped.article?.image).toBeNull();
    expect(mapped.video?.thumbnail).toBeNull();
  });
});
