// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinApiPost } from "@/api/Linkedin";
import { getLinkedinPosts } from "./Linkedin";
import createLinkedinPostMock, { createLinkedinOriginalPostMock, createLinkedinPageMock } from "./Linkedin.mock";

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

let rank = 0;
/** A post as LinkedIn sends it. */
const rawPost = (props: Partial<LinkedinApiPost> = {}): LinkedinApiPost => ({
  id: `urn:li:share:${++rank}`,
  author,
  commentary: "Bonjour",
  createdAt: Date.UTC(2026, 5, 1),
  ...props,
});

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

    it("gives each post ready to be shown, without the fields that the site does not use", async () => {
      serve({
        "/rest/posts": {
          paging: { total: 1 },
          elements: [
            rawPost({
              id: "urn:li:share:1",
              commentary: "Salon\n\n{hashtag|\\#|Lille} {hashtag|\\#|Nord}",
              createdAt: Date.UTC(2026, 0, 5),
              publishedAt: Date.UTC(2026, 0, 6),
              visibility: "PUBLIC",
              lifecycleState: "PUBLISHED",
            }),
          ],
        },
      });

      expect((await getLinkedinPosts({ from: 0, length: 10 })).posts).toStrictEqual([
        {
          id: "urn:li:share:1",
          type: "text",
          createdAt: new Date(Date.UTC(2026, 0, 6)),
          text: "Salon",
          hashtags: ["#Lille", "#Nord"],
          linkToPost: "https://www.linkedin.com/feed/update/urn:li:share:1/",
        },
      ]);
    });

    it("dates the post with the day it was published, else with the day it was created", async () => {
      serve({
        "/rest/posts": {
          paging: { total: 2 },
          elements: [rawPost({ createdAt: Date.UTC(2026, 0, 5), publishedAt: Date.UTC(2026, 0, 6) }), rawPost({ createdAt: Date.UTC(2026, 0, 5) })],
        },
      });

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.map(post => post.createdAt)).toEqual([new Date(Date.UTC(2026, 0, 6)), new Date(Date.UTC(2026, 0, 5))]);
    });

    it("gives the address of the post on LinkedIn", async () => {
      serve({ "/rest/posts": { paging: { total: 1 }, elements: [rawPost({ id: "urn:li:ugcPost:7000000000000000001" })] } });

      expect((await getLinkedinPosts({ from: 0, length: 10 })).posts[0].linkToPost).toBe(
        "https://www.linkedin.com/feed/update/urn:li:ugcPost:7000000000000000001/",
      );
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
      serve({ "/rest/posts": { elements: [rawPost(), rawPost()] } });

      expect((await getLinkedinPosts({ from: 10, length: 10 })).meta).toEqual({ totalCount: 12, hasPrevious: true, hasNext: false });
    });
  });

  describe("the type, from what the post contains", () => {
    it.each([
      { name: "a text alone", props: {}, type: "text" },
      { name: "a content that is empty", props: { content: {} }, type: "text" },
      { name: "an image", props: { content: { media: { id: "urn:li:image:A" } } }, type: "image" },
      { name: "several images", props: { content: { multiImage: { images: [{ id: "urn:li:image:A" }, { id: "urn:li:image:B" }] } } }, type: "image" },
      { name: "a video", props: { content: { media: { id: "urn:li:video:V" } } }, type: "video" },
      { name: "a repost", props: { reshareContext: { parent: "urn:li:share:9", root: "urn:li:share:9" } }, type: "repost" },
      {
        name: "a repost, whatever it contains",
        props: { reshareContext: { parent: "urn:li:share:9" }, content: { media: { id: "urn:li:image:A" } } },
        type: "repost",
      },
      { name: "a link", props: { content: { article: { source: "https://example.com", title: "Notre article" } } }, type: "other" },
      { name: "a document", props: { content: { media: { id: "urn:li:document:D" } } }, type: "other" },
      { name: "a content that is not known", props: { content: { poll: { question: "?" } } }, type: "other" },
    ])("tells $type for $name", async ({ props, type }) => {
      serve({ "/rest/posts": { paging: { total: 1 }, elements: [rawPost(props)] } });

      expect((await getLinkedinPosts({ from: 0, length: 10 })).posts[0].type).toBe(type);
    });
  });

  describe("the text and the hashtags, written the way LinkedIn writes them", () => {
    const textOf = async (commentary?: string, others: Record<string, unknown> = {}) => {
      serve({ ...others, "/rest/posts": { paging: { total: 1 }, elements: [rawPost({ commentary })] } });

      return (await getLinkedinPosts({ from: 0, length: 10 })).posts[0];
    };

    it("leaves a plain text and its line breaks as they are", async () => {
      expect(await textOf("Nouveau stand\npour un salon")).toMatchObject({ text: "Nouveau stand\npour un salon", hashtags: [] });
    });

    it("takes the hashtags that end the post out of its text, and lists them", async () => {
      expect(await textOf("Salon à Lille\n\n{hashtag|\\#|Salon} {hashtag|\\#|Lille}\n")).toMatchObject({
        text: "Salon à Lille",
        hashtags: ["#Salon", "#Lille"],
      });
    });

    it("writes a hashtag of the body in bold, without its #, and does not list it", async () => {
      expect(await textOf("Salon {hashtag|\\#|Salon} et {hashtag|\\#|Lille} demain")).toMatchObject({
        text: "Salon **Salon** et **Lille** demain",
        hashtags: [],
      });
    });

    it("keeps the hashtags of the body in the text, and lists only the ones that end the post", async () => {
      expect(await textOf("{hashtag|\\#|Stand} à Lille et {hashtag|\\#|Salon} bientôt\n\n{hashtag|\\#|Nord} {hashtag|\\#|Hauts}")).toMatchObject({
        text: "**Stand** à Lille et **Salon** bientôt",
        hashtags: ["#Nord", "#Hauts"],
      });
    });

    it("keeps a single hashtag at the end in the text, like a hashtag of the body", async () => {
      expect(await textOf("Salon {hashtag|\\#|Lille}")).toMatchObject({ text: "Salon **Lille**", hashtags: [] });
    });

    it("keeps in the text the hashtags that something follows, even when they are together", async () => {
      expect(await textOf("{hashtag|\\#|Lille} {hashtag|\\#|Salon} à bientôt")).toMatchObject({ text: "**Lille** **Salon** à bientôt", hashtags: [] });
    });

    it("lists each hashtag of the end once, whatever its case, with the spelling of the first", async () => {
      expect(await textOf("Salon\n\n{hashtag|\\#|Lille} {hashtag|\\#|LILLE} {hashtag|\\#|Salon} {hashtag|\\#|lille}")).toMatchObject({
        text: "Salon",
        hashtags: ["#Lille", "#Salon"],
      });
    });

    it("lists each hashtag once, in the order of the text", async () => {
      expect((await textOf("{hashtag|\\#|Lille} {hashtag|\\#|Salon} {hashtag|\\#|Lille}")).hashtags).toEqual(["#Lille", "#Salon"]);
    });

    it("does not list as a hashtag what is only written with a #", async () => {
      expect(await textOf("Stand n°1 #Lille")).toMatchObject({ text: "Stand n°1 #Lille", hashtags: [] });
    });

    it("writes a mention of a page in bold, as a link to its LinkedIn page that opens in a new tab", async () => {
      expect((await textOf("Merci @[AdSystem](urn:li:organization:123)")).text).toBe("Merci [\\*\\*AdSystem\\*\\*](!!https://www.linkedin.com/company/123)");
    });

    it("escapes in the name of a mention what Markdown would read as a style, once LinkedIn's own backslashes are removed", async () => {
      expect((await textOf("Merci @[A\\_B](urn:li:organization:12)")).text).toBe("Merci [\\*\\*A\\_B\\*\\*](!!https://www.linkedin.com/company/12)");
    });

    describe("a member that is mentioned", () => {
      const merci = "Merci @[Marie Dupont](urn:li:person:abc)";

      it("is written in bold, as a link to its profile, when LinkedIn gives its vanity name", async () => {
        const post = await textOf(merci, { "/rest/people": { results: { "(id:abc)": { vanityName: "marie-dupont" } } } });

        expect(post.text).toBe("Merci [\\*\\*Marie Dupont\\*\\*](!!https://www.linkedin.com/in/marie-dupont)");
      });

      it("is written in bold, without link, when LinkedIn gives no vanity name", async () => {
        const post = await textOf(merci, { "/rest/people": { results: { "(id:abc)": { localizedFirstName: "Marie" } } } });

        expect(post.text).toBe("Merci **Marie Dupont**");
      });

      it("is written in bold, without link, and the refusal is told, when LinkedIn refuses the members", async () => {
        expect((await textOf(merci, { "/rest/people": forbidden() })).text).toBe("Merci **Marie Dupont**");
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("News: people:"));
      });

      it("is asked once, for the members of all the posts together and each one once", async () => {
        serve({
          "/rest/people": { results: {} },
          "/rest/posts": {
            paging: { total: 2 },
            elements: [
              rawPost({ commentary: "@[Marie](urn:li:person:abc) et @[Marie](urn:li:person:abc)" }),
              rawPost({ commentary: "@[Paul](urn:li:person:def) et @[AdSystem](urn:li:organization:1)" }),
            ],
          },
        });

        await getLinkedinPosts({ from: 0, length: 10 });

        expect(calls("/rest/people")).toHaveLength(1);
        expect(new URL(calls("/rest/people")[0]).searchParams.get("ids")).toBe("List((id:abc),(id:def))");
      });

      it("is not asked when only pages are mentioned", async () => {
        await textOf("Merci @[AdSystem](urn:li:organization:123)");

        expect(calls("/rest/people")).toHaveLength(0);
      });
    });

    it("removes the backslash that protects a reserved character, and keeps the character", async () => {
      expect((await textOf("Prix \\(HT\\) : 100 \\* 2 \\\\ \\#1")).text).toBe("Prix (HT) : 100 * 2 \\ #1");
    });

    it("does not touch a text with $ signs or <", async () => {
      expect((await textOf("Prix : $& 100 € </script> $' $1")).text).toBe("Prix : $& 100 € </script> $' $1");
    });

    describe("the addresses", () => {
      it("writes an address as a Markdown link that opens in a new tab", async () => {
        expect((await textOf("Le programme : https://lnkd.in/eWjDZmhv")).text).toBe("Le programme : [https://lnkd.in/eWjDZmhv](!!https://lnkd.in/eWjDZmhv)");
      });

      it("writes each address of the text, http ones included, whatever comes around", async () => {
        expect((await textOf("https://lnkd.in/a\nhttp://example.com/b et https://lnkd.in/c")).text).toBe(
          "[https://lnkd.in/a](!!https://lnkd.in/a)\n[http://example.com/b](!!http://example.com/b) et [https://lnkd.in/c](!!https://lnkd.in/c)",
        );
      });

      it("keeps the query and the anchor of an address in the link", async () => {
        expect((await textOf("https://example.com/a?b=1&c=2#d")).text).toBe("[https://example.com/a?b=1&c=2#d](!!https://example.com/a?b=1&c=2#d)");
      });

      it("leaves the punctuation that ends a sentence outside of the link", async () => {
        expect((await textOf("Voir https://lnkd.in/a. Puis (https://lnkd.in/b), https://lnkd.in/c!")).text).toBe(
          "Voir [https://lnkd.in/a](!!https://lnkd.in/a). Puis ([https://lnkd.in/b](!!https://lnkd.in/b)), [https://lnkd.in/c](!!https://lnkd.in/c)!",
        );
      });

      it("keeps the parentheses that belong to the address, written as percent codes so that they cannot close the link", async () => {
        expect((await textOf("https://fr.wikipedia.org/wiki/Lille_(ville)")).text).toBe(
          "[https://fr.wikipedia.org/wiki/Lille\\_(ville)](!!https://fr.wikipedia.org/wiki/Lille_%28ville%29)",
        );
      });

      it("escapes in the label what Markdown would read as a style, once LinkedIn's own backslashes are removed", async () => {
        expect((await textOf("https://example.com/a\\_b\\_c*d")).text).toBe("[https://example.com/a\\_b\\_c\\*d](!!https://example.com/a_b_c*d)");
      });

      it("writes an address that follows a hashtag or a mention next to it", async () => {
        expect((await textOf("{hashtag|\\#|Lille} @[AdSystem](urn:li:organization:1) https://lnkd.in/a")).text).toBe(
          "**Lille** [\\*\\*AdSystem\\*\\*](!!https://www.linkedin.com/company/1) [https://lnkd.in/a](!!https://lnkd.in/a)",
        );
      });

      it("does not write as an address what only looks like the start of one", async () => {
        expect((await textOf("Le protocole https:// et le site lnkd.in/abc sans http")).text).toBe("Le protocole https:// et le site lnkd.in/abc sans http");
      });
    });

    it("keeps the brackets of something that is not a mention", async () => {
      expect((await textOf("[sic] et @[sans urn](x)")).text).toBe("[sic] et @[sans urn](x)");
    });

    it.each([
      { name: "empty", commentary: "" },
      { name: "missing", commentary: undefined },
    ])("gives an empty text and no hashtag when the text is $name", async ({ commentary }) => {
      expect(await textOf(commentary)).toMatchObject({ text: "", hashtags: [] });
    });
  });

  describe("the pictures, asked in cascade once the posts are known", () => {
    const image = rawPost({ content: { media: { id: "urn:li:image:A", altText: "Écrit pour le post" } } });
    const severalImages = rawPost({ content: { multiImage: { images: [{ id: "urn:li:image:B" }, { id: "urn:li:image:A" }] } } });
    const link = rawPost({ content: { article: { source: "https://example.com", title: "Notre article", thumbnail: "urn:li:image:C" } } });
    const video = rawPost({ content: { media: { id: "urn:li:video:V" } } });
    const document = rawPost({ content: { media: { id: "urn:li:document:D" } } });
    const plain = rawPost();
    const images = results({
      "urn:li:image:A": { downloadUrl: "https://media.example.com/a.jpg", altText: "Texte de l'image" },
      "urn:li:image:B": { downloadUrl: "https://media.example.com/b.jpg" },
      "urn:li:image:C": { downloadUrl: "https://media.example.com/c.jpg" },
    });
    const videos = results({ "urn:li:video:V": { thumbnail: "https://media.example.com/v.jpg", downloadUrl: "https://media.example.com/v.mp4" } });
    const serveWith = (...elements: LinkedinApiPost[]) =>
      serve({ "/rest/posts": { paging: { total: elements.length }, elements }, "/rest/images": images, "/rest/videos": videos });
    const imageOf = async (...elements: LinkedinApiPost[]) => {
      serveWith(...elements);

      return (await getLinkedinPosts({ from: 0, length: 10 })).posts.map(post => post.image);
    };

    it("gives the image of an image post, of the first image of a post with several, of a link, and the thumbnail of a video", async () => {
      expect(await imageOf(image, severalImages, link, video)).toEqual([
        { url: "https://media.example.com/a.jpg", alt: "Écrit pour le post" },
        { url: "https://media.example.com/b.jpg", alt: "" },
        { url: "https://media.example.com/c.jpg", alt: "Notre article" },
        { url: "https://media.example.com/v.jpg", alt: "" },
      ]);
    });

    it("describes an image with the text that the author wrote for it, then with the one of the image, else with nothing", async () => {
      const withoutText = rawPost({ content: { media: { id: "urn:li:image:A" } } });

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

      expect(posts.map(post => post.image?.url)).toEqual([undefined, "https://media.example.com/v.jpg"]);
      expect(posts[0]).not.toHaveProperty("image");
      expect(posts[0].text).toBe(image.commentary);
      expect(warn).toHaveBeenCalledWith("News: images: LinkedIn responded 403: Accessing this resource is forbidden");
    });

    it.each([
      { name: "the image is not in the answer", images: results({}) },
      { name: "the image has no address any more", images: results({ "urn:li:image:A": {} }) },
    ])("shows the post without picture when $name", async ({ images }) => {
      serve({ "/rest/posts": { paging: { total: 1 }, elements: [image] }, "/rest/images": images });

      expect((await getLinkedinPosts({ from: 0, length: 10 })).posts[0]).not.toHaveProperty("image");
    });
  });

  describe("the original post of a repost, asked in cascade once the reposts are known", () => {
    const page = "urn:li:organization:71079214";
    const member = "urn:li:person:hxpoxSoVOZ";
    const repostOf = (urn: string, props: Partial<LinkedinApiPost> = {}) =>
      rawPost({ commentary: "Merci du partage", reshareContext: { parent: urn, root: urn }, ...props });
    const original = (props: Partial<LinkedinApiPost> = {}) => rawPost({ author: page, commentary: "Le texte du post d'origine", ...props });

    /** What LinkedIn answers to each call: the reposts for the list (a call with `q=author`), the originals for a batch (a call with `ids`). */
    function serveReposts(reposts: LinkedinApiPost[], originals: Record<string, LinkedinApiPost>, others: Record<string, unknown> = {}) {
      serve({
        ...others,
        "/rest/posts": { paging: { total: reposts.length }, elements: reposts },
      });
      const list = fetchMock.getMockImplementation()!;

      fetchMock.mockImplementation(async (input, init) => {
        const url = new URL(String(input));

        if (url.pathname === "/rest/posts" && url.searchParams.has("ids"))
          return new Response(JSON.stringify({ results: originals, statuses: {}, errors: {} }));

        return list(input, init);
      });
    }

    const organizations = {
      results: {
        "71079214": { localizedName: "DesignGouv", logoV2: { cropped: "urn:li:digitalmediaAsset:LOGO", original: "urn:li:digitalmediaAsset:LOGO-ORIGINAL" } },
      },
    };
    const people = {
      results: {
        "(id:hxpoxSoVOZ)": { localizedFirstName: "Simon", localizedLastName: "Vandaele", profilePicture: { displayImage: "urn:li:digitalmediaAsset:FACE" } },
      },
    };
    const images = results({
      "urn:li:image:LOGO": { downloadUrl: "https://media.example.com/logo.png" },
      "urn:li:image:FACE": { downloadUrl: "https://media.example.com/face.jpg" },
      "urn:li:image:PHOTO": { downloadUrl: "https://media.example.com/photo.jpg", altText: "Une photo" },
    });
    const first = async () => (await getLinkedinPosts({ from: 0, length: 10 })).posts[0];

    it("gives the post that a repost shows: who wrote it, with the logo of the page, its text, and its image", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts(
        [repost],
        { "urn:li:share:100": original({ content: { media: { id: "urn:li:image:PHOTO", altText: "Écrit pour le post" } } }) },
        {
          "/rest/organizationsLookup": organizations,
          "/rest/images": images,
        },
      );

      expect((await first()).originalPost).toStrictEqual({
        author: { name: "DesignGouv", image: "https://media.example.com/logo.png" },
        text: "Le texte du post d'origine",
        image: { url: "https://media.example.com/photo.jpg", alt: "Écrit pour le post" },
      });
    });

    it("keeps the text of the repost as it is, and the type of repost", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts([repost], { "urn:li:share:100": original() }, { "/rest/organizationsLookup": organizations, "/rest/images": images });

      expect(await first()).toMatchObject({ type: "repost", text: "Merci du partage" });
    });

    it("writes the text of the original post like the text of any post: hashtags, mentions and addresses", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts(
        [repost],
        { "urn:li:share:100": original({ commentary: "Bravo @[Translucide](urn:li:organization:1) {hashtag|\\#|A11Y} https://lnkd.in/a" }) },
        {
          "/rest/organizationsLookup": organizations,
        },
      );

      expect((await first()).originalPost?.text).toBe(
        "Bravo [\\*\\*Translucide\\*\\*](!!https://www.linkedin.com/company/1) **A11Y** [https://lnkd.in/a](!!https://lnkd.in/a)",
      );
    });

    it("writes a member mentioned in the original post as a link to its profile", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts(
        [repost],
        { "urn:li:share:100": original({ commentary: "Merci @[Marie Dupont](urn:li:person:abc)" }) },
        {
          "/rest/organizationsLookup": organizations,
          "/rest/people": { results: { "(id:abc)": { vanityName: "marie-dupont" } } },
        },
      );

      expect((await first()).originalPost?.text).toBe("Merci [\\*\\*Marie Dupont\\*\\*](!!https://www.linkedin.com/in/marie-dupont)");
    });

    it("gives the name and the profile picture of a member who wrote the post, first name first", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts([repost], { "urn:li:share:100": original({ author: member }) }, { "/rest/people": people, "/rest/images": images });

      expect((await first()).originalPost?.author).toEqual({ name: "Simon Vandaele", image: "https://media.example.com/face.jpg" });
      expect(new URL(calls("/rest/people")[0]).search).toBe("?ids=List((id:hxpoxSoVOZ))");
    });

    it("gives the post of a page and the post of a member apart, each with its own author", async () => {
      const reposts = [repostOf("urn:li:share:100"), repostOf("urn:li:share:200")];
      serveReposts(
        reposts,
        { "urn:li:share:100": original(), "urn:li:share:200": original({ author: member }) },
        {
          "/rest/organizationsLookup": organizations,
          "/rest/people": people,
          "/rest/images": images,
        },
      );

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.map(post => post.originalPost?.author.name)).toEqual(["DesignGouv", "Simon Vandaele"]);
    });

    it("gives the image of the original post when it is a link, or the thumbnail when it is a video", async () => {
      const reposts = [repostOf("urn:li:share:100"), repostOf("urn:li:share:200")];
      serveReposts(
        reposts,
        {
          "urn:li:share:100": original({ content: { article: { source: "https://example.com", title: "Notre article", thumbnail: "urn:li:image:PHOTO" } } }),
          "urn:li:share:200": original({ content: { media: { id: "urn:li:video:V" } } }),
        },
        {
          "/rest/organizationsLookup": organizations,
          "/rest/images": images,
          "/rest/videos": results({ "urn:li:video:V": { thumbnail: "https://media.example.com/v.jpg" } }),
        },
      );

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.map(post => post.originalPost?.image)).toEqual([
        { url: "https://media.example.com/photo.jpg", alt: "Notre article" },
        { url: "https://media.example.com/v.jpg", alt: "" },
      ]);
    });

    it("gives the original post without image, and an author without picture, when the post has no picture and LinkedIn gives no logo", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts([repost], { "urn:li:share:100": original() }, { "/rest/organizationsLookup": { results: { "71079214": { localizedName: "DesignGouv" } } } });

      const { originalPost } = await first();

      expect(originalPost).toStrictEqual({ author: { name: "DesignGouv" }, text: "Le texte du post d'origine" });
    });

    it("shows the first post of the chain of reshares (the root), else the post that was reshared", async () => {
      const reposts = [
        rawPost({ reshareContext: { parent: "urn:li:share:100", root: "urn:li:share:1" } }),
        rawPost({ reshareContext: { parent: "urn:li:share:200" } }),
      ];
      serveReposts(
        reposts,
        { "urn:li:share:1": original({ commentary: "La racine" }), "urn:li:share:200": original({ commentary: "Le parent" }) },
        {
          "/rest/organizationsLookup": organizations,
        },
      );

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.map(post => post.originalPost?.text)).toEqual(["La racine", "Le parent"]);
    });

    it("asks once for the posts that several reposts show, and once for the authors that several posts share, with the URNs written as Rest.li wants them", async () => {
      const reposts = [repostOf("urn:li:share:100"), repostOf("urn:li:share:100"), repostOf("urn:li:share:200")];
      serveReposts(reposts, { "urn:li:share:100": original(), "urn:li:share:200": original() }, { "/rest/organizationsLookup": organizations });

      await getLinkedinPosts({ from: 0, length: 10 });

      const batches = calls("/rest/posts").filter(url => new URL(url).searchParams.has("ids"));

      expect(batches.map(url => new URL(url).search)).toEqual(["?ids=List(urn%3Ali%3Ashare%3A100,urn%3Ali%3Ashare%3A200)"]);
      expect(calls("/rest/organizationsLookup").map(url => new URL(url).search)).toEqual(["?ids=List(71079214)"]);
      expect(calls("/rest/people")).toHaveLength(0);
    });

    it("asks nothing more than the list when there is no repost", async () => {
      serve({ "/rest/posts": { paging: { total: 1 }, elements: [rawPost()] } });

      await getLinkedinPosts({ from: 0, length: 10 });

      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("asks for the images of the posts, of the original posts and of the logos all together", async () => {
      const repost = repostOf("urn:li:share:100", { content: undefined });
      const own = rawPost({ content: { media: { id: "urn:li:image:OWN" } } });
      serveReposts(
        [own, repost],
        { "urn:li:share:100": original({ content: { media: { id: "urn:li:image:PHOTO" } } }) },
        {
          "/rest/organizationsLookup": organizations,
          "/rest/images": images,
        },
      );

      await getLinkedinPosts({ from: 0, length: 10 });

      expect(calls("/rest/images").map(url => new URL(url).search)).toEqual([
        "?ids=List(urn%3Ali%3Aimage%3AOWN,urn%3Ali%3Aimage%3APHOTO,urn%3Ali%3Aimage%3ALOGO)",
      ]);
    });

    it("asks in several calls when there are more than 20 images, and gives them all", async () => {
      const reposts = Array.from({ length: 25 }, (_, index) => repostOf(`urn:li:share:${index}`));
      const originals = Object.fromEntries(
        reposts.map((_, index) => [`urn:li:share:${index}`, original({ content: { media: { id: `urn:li:image:P${index}` } } })]),
      );
      serveReposts(reposts, originals, { "/rest/organizationsLookup": organizations });
      const imagesOf = (input: unknown) => [...new URL(String(input)).searchParams.get("ids")!.matchAll(/urn:li:image:(\w+)/g)].map(([, id]) => id);
      const list = fetchMock.getMockImplementation()!;

      fetchMock.mockImplementation(async (input, init) => {
        if (new URL(String(input)).pathname !== "/rest/images") return list(input, init);

        return new Response(
          JSON.stringify(
            results(Object.fromEntries(imagesOf(input).map(id => [`urn:li:image:${id}`, { downloadUrl: `https://media.example.com/${id}.jpg` }]))),
          ),
        );
      });

      const { posts } = await getLinkedinPosts({ from: 0, length: 25 });

      expect(calls("/rest/images").map(url => imagesOf(url).length)).toEqual([20, 6]);
      expect(posts.map(post => post.originalPost?.image?.url)).toEqual(reposts.map((_, index) => `https://media.example.com/P${index}.jpg`));
    });

    it("gives the repost without original post when LinkedIn does not let the token read it", async () => {
      const reposts = [repostOf("urn:li:share:100"), repostOf("urn:li:share:403")];
      serveReposts(reposts, { "urn:li:share:100": original() }, { "/rest/organizationsLookup": organizations });

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts[0]).toHaveProperty("originalPost");
      expect(posts[1]).not.toHaveProperty("originalPost");
      expect(posts[1]).toMatchObject({ type: "repost", text: "Merci du partage" });
    });

    it.each([
      {
        name: "LinkedIn refuses the call for the original posts",
        refuse: "/rest/posts",
        warning: "News: original posts: LinkedIn responded 403: Accessing this resource is forbidden",
      },
      {
        name: "LinkedIn refuses the call for the pages",
        refuse: "/rest/organizationsLookup",
        warning: "News: organizations: LinkedIn responded 403: Accessing this resource is forbidden",
      },
    ])("gives the reposts without original post, and says so, when $name", async ({ refuse, warning }) => {
      const repost = repostOf("urn:li:share:100");
      serveReposts([repost], { "urn:li:share:100": original() }, { "/rest/organizationsLookup": organizations });
      const list = fetchMock.getMockImplementation()!;

      fetchMock.mockImplementation(async (input, init) => {
        const url = new URL(String(input));
        const refused = refuse === "/rest/posts" ? url.pathname === refuse && url.searchParams.has("ids") : url.pathname === refuse;

        return refused ? forbidden() : list(input, init);
      });

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts).toHaveLength(1);
      expect(posts[0]).not.toHaveProperty("originalPost");
      expect(warn).toHaveBeenCalledWith(warning);
    });

    it("gives the reposts without original post when the author is not in the answer or has no name", async () => {
      const reposts = [repostOf("urn:li:share:100"), repostOf("urn:li:share:200")];
      serveReposts(
        reposts,
        { "urn:li:share:100": original(), "urn:li:share:200": original({ author: member }) },
        {
          "/rest/organizationsLookup": { results: { "71079214": { localizedName: "" } } },
          "/rest/people": { results: { "(id:hxpoxSoVOZ)": {} } },
        },
      );

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.map(post => post.originalPost)).toEqual([undefined, undefined]);
    });

    it("keeps the original post, without logo, when LinkedIn refuses the images", async () => {
      const repost = repostOf("urn:li:share:100");
      serveReposts([repost], { "urn:li:share:100": original() }, { "/rest/organizationsLookup": organizations, "/rest/images": forbidden() });

      expect((await first()).originalPost).toStrictEqual({ author: { name: "DesignGouv" }, text: "Le texte du post d'origine" });
    });

    it("does not give an original post to the posts that are not reposts", async () => {
      serveReposts([rawPost(), rawPost({ content: { media: { id: "urn:li:image:PHOTO" } } })], {}, { "/rest/images": images });

      const { posts } = await getLinkedinPosts({ from: 0, length: 10 });

      expect(posts.every(post => !("originalPost" in post))).toBe(true);
    });
  });

  describe("the version of the API", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.resetModules();
    });

    it.each([
      { name: "in December", today: new Date(2026, 11, 8), version: "202611" },
      { name: "in March", today: new Date(2026, 2, 31), version: "202602" },
      { name: "in January, which is the previous year's December", today: new Date(2027, 0, 1), version: "202612" },
    ])("asks for the version of the previous month $name ($version)", async ({ today, version }) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(today);
      vi.resetModules();
      const { getLinkedinPosts: freshGetLinkedinPosts } = await import("./Linkedin");
      serve({ "/rest/posts": { paging: { total: 0 }, elements: [] } });

      await freshGetLinkedinPosts({ from: 0, length: 10 });

      expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ "Linkedin-Version": version });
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
    const times = posts.map(({ createdAt }) => createdAt.getTime());

    expect(times).toEqual([...times].sort((a, b) => b - a));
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

  it("makes a post as the API gives it: a text, its hashtags at the end of it, a date, the address of the post", () => {
    const post = createLinkedinPostMock();

    expect(post).toMatchObject({ type: "text", createdAt: expect.any(Date), text: expect.any(String), hashtags: expect.any(Array) });
    expect(post).not.toHaveProperty("image");
    expect(post.linkToPost).toBe(`https://www.linkedin.com/feed/update/${post.id}/`);
    post.hashtags.forEach(hashtag => expect(post.text).toContain(hashtag));
  });

  it("replaces the fields of a post with those it is given, and the address follows the identifier", () => {
    expect(createLinkedinPostMock({ id: "urn:li:share:1", text: "Bonjour", type: "video" })).toMatchObject({
      id: "urn:li:share:1",
      type: "video",
      text: "Bonjour",
      linkToPost: "https://www.linkedin.com/feed/update/urn:li:share:1/",
    });
  });

  it("makes an original post: a page with a logo, a text and no image, which `props` replaces", () => {
    const originalPost = createLinkedinOriginalPostMock();

    expect(originalPost).toMatchObject({ author: { name: expect.any(String), image: expect.any(String) }, text: expect.any(String) });
    expect(originalPost).not.toHaveProperty("image");
    expect(createLinkedinOriginalPostMock({ text: "Bonjour", image: { url: "https://media.example.com/a.jpg", alt: "" } })).toMatchObject({
      text: "Bonjour",
      image: { url: "https://media.example.com/a.jpg", alt: "" },
    });
  });

  it("makes an original post for a repost only, unless it is given one", () => {
    expect(createLinkedinPostMock({ type: "repost" })).toHaveProperty("originalPost.author.name");
    expect(createLinkedinPostMock({ type: "image" })).not.toHaveProperty("originalPost");
    expect(createLinkedinPostMock({ type: "repost", originalPost: createLinkedinOriginalPostMock({ text: "Mon texte" }) }).originalPost?.text).toBe(
      "Mon texte",
    );
  });
});
