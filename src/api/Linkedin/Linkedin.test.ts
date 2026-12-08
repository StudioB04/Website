// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLinkedinPosts } from "./Linkedin";
import createLinkedinPostMock, { createLinkedinPageMock } from "./Linkedin.mock";

const author = "urn:li:organization:2414183";
const fetchMock = vi.fn<typeof fetch>();
const warn = vi.spyOn(console, "warn");

/** Makes `fetch` answer according to the requested path: an object is the JSON response, a `Response` is returned as is. A missing path answers 404. */
function serve(routes: Record<string, unknown>) {
  fetchMock.mockImplementation(async input => {
    const { pathname } = new URL(String(input));
    if (!(pathname in routes)) return new Response("", { status: 404 });

    const reply = routes[pathname];
    return reply instanceof Response ? reply.clone() : new Response(JSON.stringify(reply));
  });
}

const calls = (pathname: string) => fetchMock.mock.calls.map(([input]) => String(input)).filter(url => new URL(url).pathname === pathname);
const forbidden = () => new Response(JSON.stringify({ message: "Accessing this resource is forbidden", status: 403 }), { status: 403 });
const results = (assets: Record<string, unknown>) => ({ results: assets, statuses: {}, errors: {} });

beforeEach(() => {
  fetchMock.mockReset();
  warn.mockReset().mockImplementation(() => {});
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "secret-token");
  vi.stubEnv("LINKEDIN_AUTHOR", author);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("getLinkedinPosts", () => {
  describe("the posts", () => {
    it("asks LinkedIn for the posts of the author, most recently modified first, from the rank and for the length it is given", async () => {
      serve({ "/rest/posts": { paging: { total: 0 }, elements: [] } });

      await getLinkedinPosts({ from: 30, length: 5 });

      const [url] = calls("/rest/posts");
      const [, init] = fetchMock.mock.calls[0];

      expect(new URL(url).origin).toBe("https://api.linkedin.com");
      expect(Object.fromEntries(new URL(url).searchParams)).toEqual({ q: "author", author, start: "30", count: "5", sortBy: "LAST_MODIFIED" });
      expect(init?.headers).toMatchObject({
        Authorization: "Bearer secret-token",
        "X-Restli-Protocol-Version": "2.0.0",
        "Linkedin-Version": expect.any(String),
      });
    });

    it("gives the posts as LinkedIn sent them, fields that the site does not use included", async () => {
      const post = { ...createLinkedinPostMock(), visibility: "PUBLIC", lifecycleState: "PUBLISHED" };
      serve({ "/rest/posts": { paging: { total: 1 }, elements: [post] } });

      expect((await getLinkedinPosts({ from: 0, length: 10 })).posts).toEqual([post]);
    });

    it.each([
      { name: "on the first page of several", from: 0, total: 25, meta: { totalCount: 25, hasPrevious: false, hasNext: true } },
      { name: "in the middle", from: 10, total: 25, meta: { totalCount: 25, hasPrevious: true, hasNext: true } },
      { name: "on the last page", from: 20, total: 25, meta: { totalCount: 25, hasPrevious: true, hasNext: false } },
      { name: "when the last page is full", from: 10, total: 20, meta: { totalCount: 20, hasPrevious: true, hasNext: false } },
      { name: "when there is no post", from: 0, total: 0, meta: { totalCount: 0, hasPrevious: false, hasNext: false } },
    ])("tells where the page is $name", async ({ from, total, meta }) => {
      serve({ "/rest/posts": { paging: { total }, elements: [] } });

      expect((await getLinkedinPosts({ from, length: 10 })).meta).toEqual(meta);
    });

    it("counts the posts it received when LinkedIn gives no total", async () => {
      serve({ "/rest/posts": { elements: [createLinkedinPostMock(), createLinkedinPostMock()] } });

      expect((await getLinkedinPosts({ from: 10, length: 10 })).meta).toEqual({ totalCount: 12, hasPrevious: true, hasNext: false });
    });

    it("gives what it was asked for when the posts are the ones of a fake page", async () => {
      const { posts, meta } = createLinkedinPageMock({ from: 10, length: 10, totalCount: 25 });
      serve({ "/rest/posts": { paging: { total: meta.totalCount }, elements: posts } });

      expect(await getLinkedinPosts({ from: 10, length: 10 })).toEqual({ posts, meta });
    });
  });

  describe("the pictures, asked in cascade once the posts are known", () => {
    const image = createLinkedinPostMock({ content: { media: { id: "urn:li:image:A", altText: "Écrit pour le post" } } });
    const severalImages = createLinkedinPostMock({ content: { multiImage: { images: [{ id: "urn:li:image:B" }, { id: "urn:li:image:A" }] } } });
    const link = createLinkedinPostMock({ content: { article: { source: "https://example.com", title: "Notre article", thumbnail: "urn:li:image:C" } } });
    const video = createLinkedinPostMock({ content: { media: { id: "urn:li:video:V" } } });
    const document = createLinkedinPostMock({ content: { media: { id: "urn:li:document:D" } } });
    const plain = createLinkedinPostMock();
    const images = results({
      "urn:li:image:A": { downloadUrl: "https://media.example.com/a.jpg", altText: "Texte de l'image" },
      "urn:li:image:B": { downloadUrl: "https://media.example.com/b.jpg" },
      "urn:li:image:C": { downloadUrl: "https://media.example.com/c.jpg" },
    });
    const videos = results({ "urn:li:video:V": { thumbnail: "https://media.example.com/v.jpg", downloadUrl: "https://media.example.com/v.mp4" } });
    const serveWith = (...elements: ReturnType<typeof createLinkedinPostMock>[]) =>
      serve({ "/rest/posts": { paging: { total: elements.length }, elements }, "/rest/images": images, "/rest/videos": videos });
    const imageOf = async (...elements: ReturnType<typeof createLinkedinPostMock>[]) => {
      serveWith(...elements);

      return (await getLinkedinPosts({ from: 0, length: 10 })).posts.map(post => post.image);
    };

    it("gives the image of an image post, of the first image of a post with several, of a link, and the thumbnail of a video", async () => {
      expect(await imageOf(image, severalImages, link, video)).toEqual([
        { src: "https://media.example.com/a.jpg", alt: "Écrit pour le post" },
        { src: "https://media.example.com/b.jpg", alt: "" },
        { src: "https://media.example.com/c.jpg", alt: "Notre article" },
        { src: "https://media.example.com/v.jpg", alt: "" },
      ]);
    });

    it("describes an image with the text that the author wrote for it, then with the one of the image, else with nothing", async () => {
      const withoutText = createLinkedinPostMock({ content: { media: { id: "urn:li:image:A" } } });

      expect(await imageOf(image, withoutText, severalImages)).toEqual([
        expect.objectContaining({ alt: "Écrit pour le post" }),
        expect.objectContaining({ alt: "Texte de l'image" }),
        expect.objectContaining({ alt: "" }),
      ]);
    });

    it("asks one call for the images and one for the videos, with each URN once, written as Rest.li wants them", async () => {
      serveWith(image, severalImages, link, video);

      await getLinkedinPosts({ from: 0, length: 10 });

      expect(calls("/rest/images")).toHaveLength(1);
      expect(calls("/rest/videos")).toHaveLength(1);
      expect(new URL(calls("/rest/images")[0]).search).toBe("?ids=List(urn%3Ali%3Aimage%3AA,urn%3Ali%3Aimage%3AB,urn%3Ali%3Aimage%3AC)");
      expect(new URL(calls("/rest/videos")[0]).search).toBe("?ids=List(urn%3Ali%3Avideo%3AV)");
    });

    it("asks for no media for posts that have no image or video, a document included", async () => {
      expect(await imageOf(plain, document)).toEqual([undefined, undefined]);
      expect(calls("/rest/images")).toHaveLength(0);
      expect(calls("/rest/videos")).toHaveLength(0);
    });

    it("keeps the posts without picture, and says so, when LinkedIn refuses the call for the images, and still gives the videos", async () => {
      serve({ "/rest/posts": { paging: { total: 2 }, elements: [image, video] }, "/rest/images": forbidden(), "/rest/videos": videos });

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.map(post => post.image?.src)).toEqual([undefined, "https://media.example.com/v.jpg"]);
      expect(posts[0].commentary).toBe(image.commentary);
      expect(warn).toHaveBeenCalledWith("News: images: LinkedIn responded 403: Accessing this resource is forbidden");
    });

    it.each([
      { name: "the image is not in the answer", images: results({}) },
      { name: "the image has no address any more", images: results({ "urn:li:image:A": {} }) },
    ])("shows the post without picture when $name", async ({ images }) => {
      serve({ "/rest/posts": { paging: { total: 1 }, elements: [image] }, "/rest/images": images });

      expect((await getLinkedinPosts({ from: 0, length: 10 })).posts[0].image).toBeUndefined();
    });
  });

  describe("when LinkedIn cannot be read", () => {
    it("rejects with what LinkedIn says when it refuses the posts, and asks nothing more", async () => {
      serve({ "/rest/posts": new Response(JSON.stringify({ message: "The token used in the request has been revoked", status: 401 }), { status: 401 }) });

      await expect(getLinkedinPosts({ from: 0, length: 10 })).rejects.toThrow("LinkedIn responded 401: The token used in the request has been revoked");
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("rejects with the answer as it is when LinkedIn does not answer in JSON", async () => {
      serve({ "/rest/posts": new Response("Bad gateway", { status: 502 }) });

      await expect(getLinkedinPosts({ from: 0, length: 10 })).rejects.toThrow("LinkedIn responded 502: Bad gateway");
    });

    it.each(["LINKEDIN_ACCESS_TOKEN", "LINKEDIN_AUTHOR"])("rejects without calling LinkedIn when %s is missing", async name => {
      vi.stubEnv(name, "");

      await expect(getLinkedinPosts({ from: 0, length: 10 })).rejects.toThrow("LINKEDIN_ACCESS_TOKEN or LINKEDIN_AUTHOR is missing.");
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe("createLinkedinPageMock (the mock)", () => {
  it("makes the posts of the asked page, from the most recent to the oldest, each with its own identifier", () => {
    const { posts } = createLinkedinPageMock({ from: 0, length: 10, totalCount: 25 });

    expect(posts).toHaveLength(10);
    expect(new Set(posts.map(({ id }) => id)).size).toBe(10);
    expect(posts.map(({ createdAt }) => createdAt)).toEqual(posts.map(({ createdAt }) => createdAt).sort((a, b) => b - a));
  });

  it("makes a short last page and tells where the page is", () => {
    expect(createLinkedinPageMock({ from: 20, length: 10, totalCount: 25 })).toMatchObject({
      posts: { length: 5 },
      meta: { totalCount: 25, hasPrevious: true, hasNext: false },
    });
    expect(createLinkedinPageMock({ from: 0, length: 10, totalCount: 25 }).meta).toEqual({ totalCount: 25, hasPrevious: false, hasNext: true });
    expect(createLinkedinPageMock({ totalCount: 0 })).toEqual({ posts: [], meta: { totalCount: 0, hasPrevious: false, hasNext: false } });
  });

  it("makes a page of the posts it is given, which are all there is unless it is told otherwise", () => {
    const posts = [createLinkedinPostMock(), createLinkedinPostMock()];

    expect(createLinkedinPageMock({ posts })).toEqual({ posts, meta: { totalCount: 2, hasPrevious: false, hasNext: false } });
    expect(createLinkedinPageMock({ posts, totalCount: 30 }).meta).toEqual({ totalCount: 30, hasPrevious: false, hasNext: true });
  });

  it("replaces the fields of a post with those it is given", () => {
    expect(createLinkedinPostMock({ id: "urn:li:share:1", commentary: "Bonjour" })).toMatchObject({
      id: "urn:li:share:1",
      commentary: "Bonjour",
      createdAt: expect.any(Number),
    });
  });
});
