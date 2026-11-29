import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LINKEDIN_BATCH_SIZE, LINKEDIN_STATISTICS_BATCH_SIZE, LINKEDIN_VERSION, enrichLinkedinPosts, getAllLinkedinPosts } from "./Linlkedin";
import type { LinkedinImage, LinkedinPost } from "./Linlkedin";
import { createLinkedinPost } from "./linkedinPost.fixture";

const author = "urn:li:organization:2414183";
const accessToken = "secret-token";

const fetchMock = vi.fn<typeof fetch>();

/**
 * Fait répondre `fetch` selon le chemin demandé : un objet est la réponse JSON, une `Response` est rendue telle quelle (copiée à chaque appel).
 * Un chemin absent de la table répond 404.
 */
function serve(routes: Record<string, unknown>) {
  fetchMock.mockImplementation(async input => {
    const { pathname } = new URL(String(input));
    if (!(pathname in routes)) return new Response("", { status: 404 });

    const reply = routes[pathname];
    return reply instanceof Response ? reply.clone() : new Response(JSON.stringify(reply));
  });
}

function calls(pathname: string): string[] {
  return fetchMock.mock.calls.map(([input]) => String(input)).filter(url => new URL(url).pathname === pathname);
}

const image = (id: string, alt: string | null = null): LinkedinImage => ({ id, url: null, alt, aspectRatio: null });
const share = (id: number, fields: Partial<LinkedinPost> = {}) => createLinkedinPost({ id: `urn:li:share:${id}`, ...fields });
const forbidden = () => new Response(JSON.stringify({ message: "Accessing this resource is forbidden", status: 403 }), { status: 403 });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("enrichLinkedinPosts", () => {
  describe("images", () => {
    it("asks the images by their URN in one call, as a Rest.li list with encoded URNs", async () => {
      serve({ "/rest/images": { results: {} } });

      await enrichLinkedinPosts([share(1, { images: [image("urn:li:image:A"), image("urn:li:image:B")] })], { accessToken, author });

      expect(calls("/rest/images")).toEqual(["https://api.linkedin.com/rest/images?ids=List(urn%3Ali%3Aimage%3AA,urn%3Ali%3Aimage%3AB)"]);
    });

    it("gives each image its address, its ratio and its alternative text", async () => {
      serve({
        "/rest/images": {
          results: {
            "urn:li:image:A": { downloadUrl: "https://media.licdn.com/a.jpg", altText: "Texte de LinkedIn", aspectRatioWidth: 4, aspectRatioHeight: 3, status: "AVAILABLE" },
          },
        },
      });

      const [post] = await enrichLinkedinPosts([share(1, { images: [image("urn:li:image:A")] })], { accessToken, author });

      expect(post.images).toEqual([{ id: "urn:li:image:A", url: "https://media.licdn.com/a.jpg", alt: "Texte de LinkedIn", aspectRatio: { width: 4, height: 3 } }]);
    });

    it("keeps the alternative text of the author over the one of the image", async () => {
      serve({ "/rest/images": { results: { "urn:li:image:A": { downloadUrl: "https://media.licdn.com/a.jpg", altText: "Texte de l'image" } } } });

      const [post] = await enrichLinkedinPosts([share(1, { images: [image("urn:li:image:A", "Texte de l'auteur")] })], { accessToken, author });

      expect(post.images[0].alt).toBe("Texte de l'auteur");
    });

    it("leaves an image without address when LinkedIn gives none for it (missing, or not ready)", async () => {
      serve({ "/rest/images": { results: { "urn:li:image:B": { status: "PROCESSING", downloadUrl: "", aspectRatioWidth: 0, aspectRatioHeight: 9 } } } });

      const [post] = await enrichLinkedinPosts([share(1, { images: [image("urn:li:image:A"), image("urn:li:image:B")] })], { accessToken, author });

      expect(post.images).toEqual([image("urn:li:image:A"), image("urn:li:image:B")]);
    });

    it("asks every image once, whatever the number of posts that show it, and not the thumbnail of a video", async () => {
      serve({ "/rest/images": { results: {} } });
      const video = { id: "urn:li:video:V", title: null, thumbnail: image("urn:li:video:V:thumbnail"), durationMs: null, aspectRatio: null };

      await enrichLinkedinPosts([share(1, { images: [image("urn:li:image:A")] }), share(2, { images: [image("urn:li:image:A")], video })], { accessToken, author });

      expect(calls("/rest/images")).toHaveLength(1);
      expect(calls("/rest/images")[0]).toContain("ids=List(urn%3Ali%3Aimage%3AA)");
    });

    it("fills the thumbnail of an article", async () => {
      serve({ "/rest/images": { results: { "urn:li:image:T": { downloadUrl: "https://media.licdn.com/t.jpg" } } } });
      const article = { url: "https://exemple.fr", title: "Titre", description: "", image: image("urn:li:image:T") };

      const [post] = await enrichLinkedinPosts([share(1, { article })], { accessToken, author });

      expect(post.article?.image?.url).toBe("https://media.licdn.com/t.jpg");
    });

    it(`splits the images in calls of ${LINKEDIN_BATCH_SIZE}`, async () => {
      serve({ "/rest/images": { results: {} } });
      const images = Array.from({ length: LINKEDIN_BATCH_SIZE + 5 }, (_, index) => image(`urn:li:image:${index}`));

      await enrichLinkedinPosts([share(1, { images })], { accessToken, author });

      expect(calls("/rest/images").map(url => decodeURIComponent(url).split("urn:li:image:").length - 1)).toEqual([LINKEDIN_BATCH_SIZE, 5]);
    });

    it("asks nothing when no post has an image", async () => {
      serve({ "/rest/socialMetadata": { results: {} }, "/rest/organizationalEntityShareStatistics": { elements: [] } });

      await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(calls("/rest/images")).toEqual([]);
      expect(calls("/rest/videos")).toEqual([]);
    });
  });

  describe("videos", () => {
    const video = { id: "urn:li:video:V1", title: "La démo", thumbnail: null, durationMs: null, aspectRatio: null };

    it("asks the videos by their URN in one call", async () => {
      serve({ "/rest/videos": { results: {} } });

      await enrichLinkedinPosts([share(1, { video })], { accessToken, author });

      expect(calls("/rest/videos")).toEqual(["https://api.linkedin.com/rest/videos?ids=List(urn%3Ali%3Avideo%3AV1)"]);
    });

    it("gives the video its duration, its ratio and a thumbnail named after it", async () => {
      serve({
        "/rest/videos": {
          results: { "urn:li:video:V1": { status: "AVAILABLE", duration: 32_066, aspectRatioWidth: 16, aspectRatioHeight: 9, thumbnail: "https://media.licdn.com/v.jpg", downloadUrl: "https://dms.licdn.com/x" } },
        },
      });

      const [post] = await enrichLinkedinPosts([share(1, { video })], { accessToken, author });

      expect(post.video).toEqual({
        id: "urn:li:video:V1",
        title: "La démo",
        durationMs: 32_066,
        aspectRatio: { width: 16, height: 9 },
        thumbnail: { id: "urn:li:video:V1:thumbnail", url: "https://media.licdn.com/v.jpg", alt: null, aspectRatio: { width: 16, height: 9 } },
      });
    });

    it("has no thumbnail, duration or ratio when LinkedIn gives none", async () => {
      serve({ "/rest/videos": { results: { "urn:li:video:V1": { status: "PROCESSING" } } } });

      const [post] = await enrichLinkedinPosts([share(1, { video })], { accessToken, author });

      expect(post.video).toEqual(video);
    });

    it("keeps a video LinkedIn does not know as it is", async () => {
      serve({ "/rest/videos": { results: {} } });

      const [post] = await enrichLinkedinPosts([share(1, { video })], { accessToken, author });

      expect(post.video).toEqual(video);
    });
  });

  describe("reactions and comments", () => {
    const metadata = {
      reactionSummaries: { LIKE: { reactionType: "LIKE", count: 12 }, PRAISE: { reactionType: "PRAISE", count: 3 }, EMPATHY: { reactionType: "EMPATHY", count: 0 } },
      commentsState: "OPEN",
      commentSummary: { count: 5, topLevelCount: 3 },
      entity: "urn:li:share:1",
    };

    it("asks the social metadata of all the posts in one call", async () => {
      serve({ "/rest/socialMetadata": { results: {} } });

      await enrichLinkedinPosts([share(1), createLinkedinPost({ id: "urn:li:ugcPost:2" })], { accessToken, author });

      expect(calls("/rest/socialMetadata")).toEqual(["https://api.linkedin.com/rest/socialMetadata?ids=List(urn%3Ali%3Ashare%3A1,urn%3Ali%3AugcPost%3A2)"]);
    });

    it("gives the total and the count of each type of reaction, without the types nobody used", async () => {
      serve({ "/rest/socialMetadata": { results: { "urn:li:share:1": metadata } } });

      const [post] = await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(post.reactions).toEqual({ total: 15, byType: { LIKE: 12, PRAISE: 3 } });
    });

    it("gives the comments with and without the replies, and whether they are open", async () => {
      serve({ "/rest/socialMetadata": { results: { "urn:li:share:1": metadata } } });

      const [post] = await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(post.comments).toEqual({ total: 5, topLevel: 3, state: "OPEN" });
    });

    it("counts zero reactions and zero comments for a post nobody reacted to", async () => {
      serve({ "/rest/socialMetadata": { results: { "urn:li:share:1": { entity: "urn:li:share:1" } } } });

      const [post] = await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(post.reactions).toEqual({ total: 0, byType: {} });
      expect(post.comments).toEqual({ total: 0, topLevel: 0, state: null });
    });

    it("names a type after its key when the summary does not repeat it, and ignores a count that is not a number", async () => {
      serve({ "/rest/socialMetadata": { results: { "urn:li:share:1": { reactionSummaries: { INTEREST: { count: 2 }, MAYBE: { reactionType: "MAYBE" } } } } } });

      const [post] = await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(post.reactions).toEqual({ total: 2, byType: { INTEREST: 2 } });
    });

    it("leaves reactions and comments empty for a post LinkedIn gives nothing about", async () => {
      serve({ "/rest/socialMetadata": { results: { "urn:li:share:2": metadata } } });

      const [post] = await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(post).toMatchObject({ reactions: null, comments: null });
    });

    it(`splits the posts in calls of ${LINKEDIN_BATCH_SIZE}`, async () => {
      serve({ "/rest/socialMetadata": { results: {} } });

      await enrichLinkedinPosts(Array.from({ length: LINKEDIN_BATCH_SIZE + 1 }, (_, index) => share(index)), { accessToken, author });

      expect(calls("/rest/socialMetadata")).toHaveLength(2);
    });
  });

  describe("statistics", () => {
    const path = "/rest/organizationalEntityShareStatistics";

    it("asks the statistics of the shares and of the UGC posts of the page, in the same call", async () => {
      serve({ [path]: { elements: [] } });

      await enrichLinkedinPosts([share(1), createLinkedinPost({ id: "urn:li:ugcPost:2" })], { accessToken, author });

      expect(calls(path)).toEqual([
        `https://api.linkedin.com${path}?q=organizationalEntity&organizationalEntity=urn%3Ali%3Aorganization%3A2414183&shares=List(urn%3Ali%3Ashare%3A1)&ugcPosts=List(urn%3Ali%3AugcPost%3A2)`,
      ]);
    });

    it("leaves out the list of a kind of post there is none of", async () => {
      serve({ [path]: { elements: [] } });

      await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(calls(path)[0]).not.toContain("ugcPosts");
    });

    it("gives the impressions, the clicks, the shares and the engagement of each post", async () => {
      serve({
        [path]: {
          elements: [
            { share: "urn:li:share:1", totalShareStatistics: { impressionCount: 5287, uniqueImpressionsCount: 4100, clickCount: 78, shareCount: 5, likeCount: 14, commentCount: 24, engagement: 0.0228 } },
            { ugcPost: "urn:li:ugcPost:2", totalShareStatistics: { impressionCount: 10, clickCount: 1 } },
          ],
        },
      });

      const posts = await enrichLinkedinPosts([share(1), createLinkedinPost({ id: "urn:li:ugcPost:2" })], { accessToken, author });

      expect(posts[0].statistics).toEqual({ impressions: 5287, uniqueImpressions: 4100, clicks: 78, shares: 5, engagement: 0.0228 });
      expect(posts[1].statistics).toEqual({ impressions: 10, uniqueImpressions: 0, clicks: 1, shares: 0, engagement: 0 });
    });

    it("counts zero for a post LinkedIn leaves out because nothing happened on it", async () => {
      serve({ [path]: { elements: [{ share: "urn:li:share:1" }] } });

      const posts = await enrichLinkedinPosts([share(1), share(2)], { accessToken, author });

      const zero = { impressions: 0, uniqueImpressions: 0, clicks: 0, shares: 0, engagement: 0 };
      expect(posts.map(post => post.statistics)).toEqual([zero, zero]);
    });

    it(`splits the posts in calls of ${LINKEDIN_STATISTICS_BATCH_SIZE}`, async () => {
      serve({ [path]: { elements: [] } });

      await enrichLinkedinPosts(Array.from({ length: LINKEDIN_STATISTICS_BATCH_SIZE + 1 }, (_, index) => share(index)), { accessToken, author });

      expect(calls(path)).toHaveLength(2);
    });

    it("reads no statistics for the posts of a member: only a page has them", async () => {
      serve({ "/rest/socialMetadata": { results: {} } });

      const [post] = await enrichLinkedinPosts([share(1)], { accessToken, author: "urn:li:person:abc" });

      expect(calls(path)).toEqual([]);
      expect(post.statistics).toBeNull();
    });

    it("reads no statistics for a post that is neither a share nor a UGC post", async () => {
      serve({ "/rest/socialMetadata": { results: {} } });

      await enrichLinkedinPosts([createLinkedinPost({ id: "urn:li:groupPost:1" })], { accessToken, author });

      expect(calls(path)).toEqual([]);
    });
  });

  describe("requests", () => {
    it("sends the token, the version and the signal on every request", async () => {
      serve({ "/rest/images": { results: {} }, "/rest/videos": { results: {} }, "/rest/socialMetadata": { results: {} }, "/rest/organizationalEntityShareStatistics": { elements: [] } });
      const { signal } = new AbortController();
      const video = { id: "urn:li:video:V", title: null, thumbnail: null, durationMs: null, aspectRatio: null };

      await enrichLinkedinPosts([share(1, { images: [image("urn:li:image:A")], video })], { accessToken, author, version: "202601", signal });

      expect(fetchMock).toHaveBeenCalledTimes(4);
      for (const [, init] of fetchMock.mock.calls) {
        expect(init?.headers).toEqual({ Authorization: "Bearer secret-token", "Linkedin-Version": "202601", "X-Restli-Protocol-Version": "2.0.0" });
        expect(init?.signal).toBe(signal);
      }
    });

    it("uses the current version of the API by default", async () => {
      serve({ "/rest/socialMetadata": { results: {} }, "/rest/organizationalEntityShareStatistics": { elements: [] } });

      await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ "Linkedin-Version": LINKEDIN_VERSION });
    });

    it("asks nothing for no post", async () => {
      expect(await enrichLinkedinPosts([], { accessToken, author })).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("result", () => {
    it("gives the posts in the same order, and leaves the ones it receives unchanged", async () => {
      serve({ "/rest/socialMetadata": { results: { "urn:li:share:2": { commentSummary: { count: 1, topLevelCount: 1 } } } }, "/rest/organizationalEntityShareStatistics": { elements: [] } });
      const posts = [share(3), share(2), share(1)];

      const enriched = await enrichLinkedinPosts(posts, { accessToken, author });

      expect(enriched.map(post => post.id)).toEqual(["urn:li:share:3", "urn:li:share:2", "urn:li:share:1"]);
      expect(enriched[1].comments).not.toBeNull();
      expect(posts.every(post => post.comments === null && post.statistics === null)).toBe(true);
    });
  });

  describe("when LinkedIn refuses or fails", () => {
    const imagePost = () => share(1, { images: [image("urn:li:image:A")] });
    const allRoutes = {
      "/rest/images": { results: { "urn:li:image:A": { downloadUrl: "https://media.licdn.com/a.jpg" } } },
      "/rest/socialMetadata": { results: { "urn:li:share:1": { commentSummary: { count: 2, topLevelCount: 2 } } } },
      "/rest/organizationalEntityShareStatistics": { elements: [{ share: "urn:li:share:1", totalShareStatistics: { impressionCount: 9 } }] },
    };

    it("warns with what was refused and why, and says the token probably lacks a right when it is a 403", async () => {
      serve({ ...allRoutes, "/rest/images": forbidden() });
      const onWarning = vi.fn();

      await enrichLinkedinPosts([imagePost()], { accessToken, author, onWarning });

      expect(onWarning).toHaveBeenCalledOnce();
      expect(onWarning).toHaveBeenCalledWith("Images : LinkedIn a répondu 403 : Accessing this resource is forbidden (le jeton n'a sans doute pas le droit de lire ces données)");
    });

    it("keeps everything else when one kind of data is refused", async () => {
      serve({ ...allRoutes, "/rest/images": forbidden() });

      const [post] = await enrichLinkedinPosts([imagePost()], { accessToken, author, onWarning: vi.fn() });

      expect(post.images[0].url).toBeNull();
      expect(post.comments).toEqual({ total: 2, topLevel: 2, state: null });
      expect(post.statistics?.impressions).toBe(9);
    });

    it.each([
      { path: "/rest/images", label: "Images" },
      { path: "/rest/socialMetadata", label: "Réactions et commentaires" },
      { path: "/rest/organizationalEntityShareStatistics", label: "Statistiques" },
    ])("names $label when its call is refused", async ({ path, label }) => {
      serve({ ...allRoutes, [path]: forbidden() });
      const onWarning = vi.fn();

      await enrichLinkedinPosts([imagePost()], { accessToken, author, onWarning });

      expect(onWarning).toHaveBeenCalledOnce();
      expect(onWarning.mock.calls[0][0]).toMatch(new RegExp(`^${label} : `));
    });

    it("names the videos when their call is refused", async () => {
      serve({ ...allRoutes, "/rest/videos": forbidden() });
      const onWarning = vi.fn();
      const video = { id: "urn:li:video:V", title: null, thumbnail: null, durationMs: null, aspectRatio: null };

      const [post] = await enrichLinkedinPosts([share(1, { video })], { accessToken, author, onWarning });

      expect(onWarning).toHaveBeenCalledWith(expect.stringMatching(/^Vidéos : /));
      expect(post.video).toEqual(video);
    });

    it("does not blame the token for another status", async () => {
      serve({ ...allRoutes, "/rest/socialMetadata": new Response("Bad gateway", { status: 502 }) });
      const onWarning = vi.fn();

      await enrichLinkedinPosts([share(1)], { accessToken, author, onWarning });

      expect(onWarning).toHaveBeenCalledWith("Réactions et commentaires : LinkedIn a répondu 502 : Bad gateway");
    });

    it("warns about a failure that is not an answer of LinkedIn (network down, timeout)", async () => {
      fetchMock.mockRejectedValue(new TypeError("fetch failed"));
      const onWarning = vi.fn();

      await enrichLinkedinPosts([share(1)], { accessToken, author, onWarning });

      expect(onWarning).toHaveBeenCalledWith("Réactions et commentaires : fetch failed");
      expect(onWarning).toHaveBeenCalledWith("Statistiques : fetch failed");
    });

    it("warns even when the failure is not an Error", async () => {
      fetchMock.mockRejectedValue("timeout");
      const onWarning = vi.fn();

      await enrichLinkedinPosts([share(1)], { accessToken, author, onWarning });

      expect(onWarning).toHaveBeenCalledWith("Réactions et commentaires : timeout");
    });

    it("keeps quiet, and still gives the posts, when nobody listens to the warnings", async () => {
      fetchMock.mockRejectedValue(new TypeError("fetch failed"));

      const posts = await enrichLinkedinPosts([share(1)], { accessToken, author });

      expect(posts).toHaveLength(1);
      expect(posts[0]).toMatchObject({ reactions: null, comments: null, statistics: null });
    });
  });
});

describe("getAllLinkedinPosts with the enrichment", () => {
  const postsPath = "/rest/posts";
  const rawPost = { id: "urn:li:share:1", author, commentary: "Bonjour", createdAt: 1_700_000_000_000, content: { media: { id: "urn:li:image:A", altText: "Un stand" } } };
  const routes = {
    [postsPath]: { paging: { links: [] }, elements: [rawPost] },
    "/rest/images": { results: { "urn:li:image:A": { downloadUrl: "https://media.licdn.com/a.jpg" } } },
    "/rest/socialMetadata": { results: { "urn:li:share:1": { reactionSummaries: { LIKE: { reactionType: "LIKE", count: 4 } } } } },
    "/rest/organizationalEntityShareStatistics": { elements: [] },
  };

  it("gives the posts with their images, reactions and statistics, by default", async () => {
    serve(routes);

    const [post] = await getAllLinkedinPosts({ accessToken, author });

    expect(post.text).toBe("Bonjour");
    expect(post.images[0]).toMatchObject({ url: "https://media.licdn.com/a.jpg", alt: "Un stand" });
    expect(post.reactions).toEqual({ total: 4, byType: { LIKE: 4 } });
    expect(post.statistics).not.toBeNull();
  });

  it("asks only the posts when the enrichment is turned off", async () => {
    serve(routes);

    const [post] = await getAllLinkedinPosts({ accessToken, author, enrich: false });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(post).toMatchObject({ reactions: null, statistics: null });
    expect(post.images[0].url).toBeNull();
  });

  it("passes the warnings on, and still gives the posts", async () => {
    serve({ ...routes, "/rest/images": forbidden() });
    const onWarning = vi.fn();

    const posts = await getAllLinkedinPosts({ accessToken, author, onWarning });

    expect(posts).toHaveLength(1);
    expect(onWarning).toHaveBeenCalledWith(expect.stringMatching(/^Images : LinkedIn a répondu 403/));
  });

  it("asks nothing more when the author has no post", async () => {
    serve({ [postsPath]: { elements: [] } });

    expect(await getAllLinkedinPosts({ accessToken, author })).toEqual([]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not enrich a post list that failed", async () => {
    serve({ ...routes, [postsPath]: new Response(JSON.stringify({ message: "expired" }), { status: 401 }) });

    await expect(getAllLinkedinPosts({ accessToken, author })).rejects.toThrow("LinkedIn a répondu 401 : expired");
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
