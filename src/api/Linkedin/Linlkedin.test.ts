import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LINKEDIN_BATCH_SIZE, LINKEDIN_DEFAULT_COUNT, LINKEDIN_VERSION, LinkedinApiError, getLinkedinPosts } from "./Linlkedin";
import { createLinkedinPost } from "./linkedinPost.fixture";

const author = "urn:li:organization:2414183";
const accessToken = "secret-token";
const options = { accessToken, author };

const fetchMock = vi.fn<typeof fetch>();

/** Fait répondre `fetch` selon le chemin demandé : un objet est la réponse JSON, une `Response` est rendue telle quelle. Un chemin absent répond 404. */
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

const post = createLinkedinPost({
  id: "urn:li:share:1",
  commentary: "Bonjour",
  content: {
    multiImage: { images: [{ id: "urn:li:image:A" }, { id: "urn:li:image:B" }] },
    article: { source: "https://example.com", thumbnail: "urn:li:image:C" },
  },
});
const videoPost = createLinkedinPost({ id: "urn:li:ugcPost:2", content: { media: { id: "urn:li:video:V", title: "Salon" } } });
const documentPost = createLinkedinPost({ id: "urn:li:share:3", content: { media: { id: "urn:li:document:D" } } });
const batch = (results: Record<string, unknown>) => ({ results, statuses: {}, errors: {} });

const routes = {
  "/rest/posts": { paging: { start: 0, count: 50, total: 3 }, elements: [post, videoPost, documentPost] },
  "/rest/images": batch({ "urn:li:image:A": { downloadUrl: "https://media.licdn.com/a.jpg" } }),
  "/rest/videos": batch({ "urn:li:video:V": { thumbnail: "https://media.licdn.com/v.jpg", duration: 1234 } }),
  "/rest/socialMetadata": batch({ "urn:li:share:1": { commentSummary: { count: 2 } } }),
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getLinkedinPosts", () => {
  describe("the posts", () => {
    it("asks the posts of the author, most recently modified first, from the first one", async () => {
      serve(routes);

      await getLinkedinPosts(options);

      const url = new URL(calls("/rest/posts")[0]);
      expect(url.origin).toBe("https://api.linkedin.com");
      expect(Object.fromEntries(url.searchParams)).toEqual({ q: "author", author, start: "0", count: String(LINKEDIN_DEFAULT_COUNT), sortBy: "LAST_MODIFIED" });
    });

    it("asks the page it is given", async () => {
      serve(routes);

      await getLinkedinPosts({ ...options, start: 30, count: 5 });

      expect(Object.fromEntries(new URL(calls("/rest/posts")[0]).searchParams)).toMatchObject({ start: "30", count: "5" });
    });

    it("sends the token, the version and the signal on every request", async () => {
      serve(routes);
      const { signal } = new AbortController();

      await getLinkedinPosts({ ...options, version: "202601", signal });

      expect(fetchMock).toHaveBeenCalledTimes(4);
      for (const [, init] of fetchMock.mock.calls) {
        expect(init?.headers).toEqual({ Authorization: "Bearer secret-token", "Linkedin-Version": "202601", "X-Restli-Protocol-Version": "2.0.0" });
        expect(init?.signal).toBe(signal);
      }
    });

    it("uses the current version of the API by default", async () => {
      serve(routes);

      await getLinkedinPosts(options);

      expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ "Linkedin-Version": LINKEDIN_VERSION });
    });

    it("gives the answer of LinkedIn as it is, without converting anything", async () => {
      serve(routes);

      const data = await getLinkedinPosts(options);

      expect(data).toEqual({
        posts: routes["/rest/posts"],
        images: routes["/rest/images"],
        videos: routes["/rest/videos"],
        socialMetadata: routes["/rest/socialMetadata"],
      });
    });

    it("keeps the fields it does not know", async () => {
      serve({ ...routes, "/rest/posts": { elements: [{ id: "urn:li:share:9", author, createdAt: 1, distribution: { feedDistribution: "MAIN_FEED" } }] } });

      const { posts } = await getLinkedinPosts(options);

      expect(posts.elements[0].distribution).toEqual({ feedDistribution: "MAIN_FEED" });
    });
  });

  describe("the images, videos, reactions and comments", () => {
    it("asks the images of the posts by their URN: the image, the images of a gallery and the thumbnail of a link, once each", async () => {
      serve(routes);

      await getLinkedinPosts(options);

      expect(calls("/rest/images")).toEqual(["https://api.linkedin.com/rest/images?ids=List(urn%3Ali%3Aimage%3AC,urn%3Ali%3Aimage%3AA,urn%3Ali%3Aimage%3AB)"]);
    });

    it("asks the videos by their URN, and the reactions by the URN of the posts", async () => {
      serve(routes);

      await getLinkedinPosts(options);

      expect(calls("/rest/videos")).toEqual(["https://api.linkedin.com/rest/videos?ids=List(urn%3Ali%3Avideo%3AV)"]);
      expect(calls("/rest/socialMetadata")).toEqual([
        "https://api.linkedin.com/rest/socialMetadata?ids=List(urn%3Ali%3Ashare%3A1,urn%3Ali%3AugcPost%3A2,urn%3Ali%3Ashare%3A3)",
      ]);
    });

    it("asks nothing for the media a post does not have", async () => {
      serve({ ...routes, "/rest/posts": { elements: [documentPost] } });

      await getLinkedinPosts(options);

      expect(calls("/rest/images")).toEqual([]);
      expect(calls("/rest/videos")).toEqual([]);
    });

    it("asks nothing more when there is no post", async () => {
      serve({ "/rest/posts": { elements: [] } });

      const data = await getLinkedinPosts(options);

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(data).toEqual({ posts: { elements: [] }, images: batch({}), videos: batch({}), socialMetadata: batch({}) });
    });

    it("asks by batches, and gives their answers together", async () => {
      const posts = Array.from({ length: LINKEDIN_BATCH_SIZE + 1 }, (_, index) => createLinkedinPost({ id: `urn:li:share:${index}` }));
      fetchMock.mockImplementation(async input => {
        const url = new URL(String(input));
        if (url.pathname === "/rest/posts") return new Response(JSON.stringify({ elements: posts }));

        const ids = url.search.slice("?ids=List(".length, -1).split(",").map(decodeURIComponent);
        return new Response(JSON.stringify({ results: Object.fromEntries(ids.map(id => [id, { entity: id }])), statuses: { [ids[0]]: 200 }, errors: {} }));
      });

      const { socialMetadata } = await getLinkedinPosts(options);

      expect(calls("/rest/socialMetadata")).toHaveLength(2);
      expect(Object.keys(socialMetadata?.results ?? {})).toHaveLength(LINKEDIN_BATCH_SIZE + 1);
      expect(Object.keys(socialMetadata?.statuses ?? {})).toHaveLength(2);
    });
  });

  describe("when LinkedIn refuses or fails", () => {
    it("gives null for what was refused and keeps the rest, and says what and why", async () => {
      serve({ ...routes, "/rest/images": forbidden() });
      const onWarning = vi.fn();

      const data = await getLinkedinPosts({ ...options, onWarning });

      expect(data.images).toBeNull();
      expect(data.videos).toEqual(routes["/rest/videos"]);
      expect(data.socialMetadata).toEqual(routes["/rest/socialMetadata"]);
      expect(onWarning).toHaveBeenCalledOnce();
      expect(onWarning).toHaveBeenCalledWith("Images : LinkedIn a répondu 403 : Accessing this resource is forbidden");
    });

    it.each([
      { path: "/rest/videos", label: "Vidéos" },
      { path: "/rest/socialMetadata", label: "Réactions et commentaires" },
    ])("names $label when its call is refused", async ({ path, label }) => {
      serve({ ...routes, [path]: forbidden() });
      const onWarning = vi.fn();

      await getLinkedinPosts({ ...options, onWarning });

      expect(onWarning).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^${label} : `)));
    });

    it("warns about a failure that is not an answer of LinkedIn (network down, timeout)", async () => {
      fetchMock.mockImplementation(async input => {
        if (new URL(String(input)).pathname === "/rest/posts") return new Response(JSON.stringify(routes["/rest/posts"]));
        throw "timeout";
      });
      const onWarning = vi.fn();

      const data = await getLinkedinPosts({ ...options, onWarning });

      expect(onWarning).toHaveBeenCalledWith("Images : timeout");
      expect(data).toMatchObject({ images: null, videos: null, socialMetadata: null });
    });

    it("keeps quiet, and still gives the posts, when nobody listens to the warnings", async () => {
      serve({ ...routes, "/rest/images": forbidden() });

      expect((await getLinkedinPosts(options)).posts.elements).toHaveLength(3);
    });

    it("fails when the posts themselves are refused, without asking anything more", async () => {
      serve({ ...routes, "/rest/posts": new Response(JSON.stringify({ message: "expired" }), { status: 401 }) });

      const error = await getLinkedinPosts(options).catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(LinkedinApiError);
      expect(error).toMatchObject({ status: 401, message: "LinkedIn a répondu 401 : expired" });
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("gives the body of an answer that is not JSON, or nothing when there is none", async () => {
      serve({ "/rest/posts": new Response("Bad gateway", { status: 502 }) });
      await expect(getLinkedinPosts(options)).rejects.toThrow("LinkedIn a répondu 502 : Bad gateway");

      serve({ "/rest/posts": new Response('{"code":"X"}', { status: 500 }) });
      await expect(getLinkedinPosts(options)).rejects.toThrow('LinkedIn a répondu 500 : {"code":"X"}');

      serve({ "/rest/posts": new Response("", { status: 403 }) });
      await expect(getLinkedinPosts(options)).rejects.toThrow(/^LinkedIn a répondu 403$/);
    });
  });
});
