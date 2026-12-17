/**
 * @fileoverview To be called from Node only (serverless function): the token is a secret, and api.linkedin.com refuses calls from a browser (CORS).
 * `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_AUTHOR` come from Node's environment, never from `import.meta.env` nor from a `VITE_…` variable, which would
 * be copied into the code sent to the browser.
 */

import type {
  LinkedinApiOrganization,
  LinkedinApiPerson,
  LinkedinApiPost,
  LinkedinAsset,
  LinkedinAuthor,
  LinkedinOriginalPost,
  LinkedinPage,
  LinkedinPost,
} from "@/api/Linkedin";

/**
 * Posts per page of the news page: the server writes this many in the HTML of the page, and `/api/linkedin-posts` gives this many when the call does not say
 * how many it wants (each "Voir plus" of the page). 20 at most (`MAX_LENGTH` of the API). Only the server reads it: the browser never imports a value
 * from this file (it would carry the code that reads LinkedIn), which is why the page does not say how many posts it wants.
 */
export const LINKEDIN_PAGE_SIZE = 20;

/** The most identifiers that LinkedIn accepts in a batch (`ids=List(…)`): more are asked in several calls. */
const BATCH_SIZE = 20;

/**
 * `YYYYMM` of the previous month. LinkedIn refuses the version of the current month until it is active (in December 2026, `202612` answered 426 and
 * `202611` answered 200), and it keeps a version active for about a year after its release.
 */
const lastMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
const VERSION = `${lastMonth.getFullYear()}${String(lastMonth.getMonth() + 1).padStart(2, "0")}`;

async function readDetail(response: Response): Promise<string> {
  const body = await response.text();

  try {
    const { message } = JSON.parse(body) as { message?: unknown };
    return typeof message === "string" ? message : body;
  } catch {
    return body;
  }
}

async function request<T>(path: string, search: string, accessToken: string): Promise<T> {
  const response = await fetch(`https://api.linkedin.com${path}?${search}`, {
    headers: { Authorization: `Bearer ${accessToken}`, "Linkedin-Version": VERSION, "X-Restli-Protocol-Version": "2.0.0" },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) throw new Error(`LinkedIn responded ${response.status}: ${await readDetail(response)}`);

  return (await response.json()) as T;
}

/** What the picture of a post is: the first of its media, its images and its link whose URN is that of an image or of a video. */
function findPicture({ content }: LinkedinApiPost): { urn: string; altText?: string } | undefined {
  const candidates = [content?.media, content?.multiImage?.images?.[0], { id: content?.article?.thumbnail, altText: content?.article?.title }];
  const found = candidates.find(({ id } = {}) => id?.startsWith("urn:li:image:") || id?.startsWith("urn:li:video:"));

  return found?.id ? { urn: found.id, altText: found.altText } : undefined;
}

/**
 * Reads `ids` with `read`, `BATCH_SIZE` at a time and all the batches together, and gives what they answered, key by key. A refused batch is told (`News: label: …`)
 * and gives nothing: what the other batches answered is kept.
 */
async function readInBatches<T>(label: string, ids: string[], read: (batch: string[]) => Promise<Record<string, T>>): Promise<Record<string, T>> {
  const batches = Array.from({ length: Math.ceil(ids.length / BATCH_SIZE) }, (_, index) => ids.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE));

  const answers = await Promise.all(
    batches.map(async batch => {
      try {
        return await read(batch);
      } catch (error) {
        console.warn(`News: ${label}: ${error instanceof Error ? error.message : String(error)}`);

        return {};
      }
    }),
  );

  return Object.assign({}, ...answers) as Record<string, T>;
}

/** The images or the videos of these URNs, in Rest.li format (`List(urn%3Ali%3Aimage%3A1,…)`: only the URNs are encoded, which `URLSearchParams` cannot do). */
function getAssets(resource: "images" | "videos", urns: string[], accessToken: string): Promise<Record<string, LinkedinAsset>> {
  return readInBatches(resource, urns, async batch => {
    const { results = {} } = await request<{ results?: Record<string, LinkedinAsset> }>(
      `/rest/${resource}`,
      `ids=List(${batch.map(encodeURIComponent).join(",")})`,
      accessToken,
    );

    return results;
  });
}

/**
 * The posts of these URNs, which the reposts show. LinkedIn answers each one apart: the ones it refuses (403) or cannot find (500 for a post that has been
 * removed) are not in the answer.
 */
function getOriginalPosts(urns: string[], accessToken: string): Promise<Record<string, LinkedinApiPost>> {
  return readInBatches("original posts", urns, async batch => {
    const { results = {} } = await request<{ results?: Record<string, LinkedinApiPost> }>(
      "/rest/posts",
      `ids=List(${batch.map(encodeURIComponent).join(",")})`,
      accessToken,
    );

    return results;
  });
}

/** An image URN of the form that the images call wants: LinkedIn gives the logos and the profile pictures in the legacy form, with the same identifier. */
function toImageUrn(urn?: string): string | undefined {
  return urn?.replace?.("urn:li:digitalmediaAsset:", "urn:li:image:");
}

/** The members of these identifiers, key by identifier (LinkedIn keys its answer `(id:…)`). The ones that LinkedIn refuses are not in the answer. */
async function getPeople(ids: string[], accessToken: string): Promise<Record<string, LinkedinApiPerson>> {
  const people = await readInBatches("people", ids, async batch => {
    const { results = {} } = await request<{ results?: Record<string, LinkedinApiPerson> }>(
      "/rest/people",
      `ids=List(${batch.map(id => `(id:${id})`).join(",")})`,
      accessToken,
    );

    return results;
  });

  return Object.fromEntries(Object.entries(people).map(([key, person]) => [/^\(id:(.*)\)$/.exec(key)?.[1] ?? key, person]));
}

/** A mention in a commentary: `@[Name](urn:li:organization:123)`, or `urn:li:person:…` for a member. Its groups are the name, the type and the identifier. */
const MENTION = /@\[([^\]]*)\]\(urn:li:([^:)]*):([^)]*)\)/g;

/**
 * The vanity name of the members that these commentaries mention with an `@`, key by identifier: it ends the address of their profile (`linkedin.com/in/<vanity
 * name>`), which the URN of a member does not give. The members that LinkedIn refuses, or that have no vanity name, are not in the answer.
 */
async function getVanityNames(commentaries: (string | undefined)[], accessToken: string): Promise<Record<string, string>> {
  const mentions = commentaries.flatMap(commentary => [...(commentary ?? "").matchAll(MENTION)]);
  const ids = [...new Set(mentions.flatMap(([, , type, id]) => (type === "person" ? [id] : [])))];
  const people = await getPeople(ids, accessToken);

  return Object.fromEntries(Object.entries(people).flatMap(([id, { vanityName }]) => (vanityName ? [[id, vanityName]] : [])));
}

/**
 * The name and the picture (logo or profile picture) of these authors, whose URN is `urn:li:organization:…` for a page and `urn:li:person:…` for a member. The
 * ones that LinkedIn refuses, or that have no name, are not in the answer.
 */
async function getAuthors(urns: string[], accessToken: string): Promise<Record<string, LinkedinAuthor>> {
  const idsOf = (type: "organization" | "person") => urns.flatMap(urn => (urn.startsWith(`urn:li:${type}:`) ? [urn.slice(`urn:li:${type}:`.length)] : []));

  const [organizations, people] = await Promise.all([
    readInBatches("organizations", idsOf("organization"), async batch => {
      const { results = {} } = await request<{ results?: Record<string, LinkedinApiOrganization> }>(
        "/rest/organizationsLookup",
        `ids=List(${batch.join(",")})`,
        accessToken,
      );

      return results;
    }),
    getPeople(idsOf("person"), accessToken),
  ]);

  const authors: Record<string, LinkedinAuthor> = {};

  Object.entries(organizations).forEach(([id, { localizedName, logoV2 }]) => {
    if (localizedName) authors[`urn:li:organization:${id}`] = { name: localizedName, imageUrn: toImageUrn(logoV2?.cropped ?? logoV2?.original) };
  });

  Object.entries(people).forEach(([id, { localizedFirstName = "", localizedLastName = "", profilePicture }]) => {
    const name = `${localizedFirstName} ${localizedLastName}`.trim();

    if (name) authors[`urn:li:person:${id}`] = { name, imageUrn: toImageUrn(profilePicture?.displayImage) };
  });

  return authors;
}

/** What the post is about, from its content: a repost, a video, one or several images, nothing but text, or something else (link, document, poll…). */
function getType({ content, reshareContext }: LinkedinApiPost): LinkedinPost["type"] {
  if (reshareContext) return "repost";
  if (content?.media?.id?.startsWith("urn:li:video:")) return "video";
  if (content?.media?.id?.startsWith("urn:li:image:") || content?.multiImage) return "image";

  return content && Object.keys(content).length > 0 ? "other" : "text";
}

/**
 * The text as a reader sees it on LinkedIn, with its addresses as Markdown links. LinkedIn writes it in its "little text format": a hashtag is
 * `{hashtag|\#|Name}`, a mention is `@[Name](urn:li:organization:123)` (`urn:li:person:…` for a member) and a reserved character is preceded by a `\`. A
 * real post, read in December 2026, confirmed this syntax. A mention is written in bold, like a hashtag of the body; a mention of a page is also a link to
 * its LinkedIn page, opened in a new tab. A member is a link to its profile when `vanityNames` (key by identifier) has its vanity name, and only in bold
 * otherwise. The bold of a link is written `\*\*`: the Markdown of the design system gives the label of a link to `Link`, which writes it itself, and a label that
 * is already formatted makes it fail.
 */
function getText(commentary = "", vanityNames: Record<string, string> = {}): string {
  return commentary
    .replace(/\{hashtag\|\\#\|([^}]*)\}/g, "**$1**")
    .replace(/\\([\s\S])/g, "$1")
    .replace(/https?:\/\/[^\s<>"]+/g, url => {
      let end = "";

      while (/[.,;:!?'»…\]}]$/.test(url) || (url.endsWith(")") && !url.includes("("))) {
        end = url.slice(-1) + end;
        url = url.slice(0, -1);
      }

      const label = url.replace(/[\\`*_[\]]/g, "\\$&");
      const href = url.replace(/[()]/g, character => (character === "(" ? "%28" : "%29"));

      return `[${label}](!!${href})${end}`;
    })
    .replace(MENTION, (_mention, name: string, type: string, id: string) => {
      const label = name.replace(/[\\`*_[\]]/g, "\\$&");
      const paths: Record<string, string | undefined> = {
        organization: `company/${encodeURIComponent(id)}`,
        person: vanityNames[id] && `in/${encodeURIComponent(vanityNames[id])}`,
      };

      return paths[type] ? `[\\*\\*${label}\\*\\*](!!https://www.linkedin.com/${paths[type]})` : `**${label}**`;
    });
}

/**
 * The group of two hashtags or more that ends a commentary, taken out of it: the hashtags, `#` included and each once whatever its case (the first
 * spelling wins), and the commentary without them. A single hashtag at the end is not a group, it stays in the commentary like the hashtags of its body.
 */
function splitTrailingHashtags(commentary = ""): { commentary: string; hashtags: string[] } {
  const group = commentary.match(/(?:\{hashtag\|\\#\|[^}]+\}\s*){2,}$/)?.[0];

  if (!group) return { commentary, hashtags: [] };

  const names = [...group.matchAll(/\{hashtag\|\\#\|([^}]+)\}/g)].map(([, name]) => name);
  const hashtags = names.filter((name, index) => names.findIndex(other => other.toLowerCase() === name.toLowerCase()) === index);

  return { commentary: commentary.slice(0, -group.length).trimEnd(), hashtags: hashtags.map(name => `#${name}`) };
}

/** The image of a post once the assets are known: its picture, or the thumbnail of its video. Nothing when the post has none, or LinkedIn did not give it. */
function getImage(post: LinkedinApiPost, assets: Record<string, LinkedinAsset>): LinkedinPost["image"] {
  const picture = findPicture(post);
  const asset = picture && assets[picture.urn];
  const url = picture?.urn.startsWith("urn:li:video:") ? asset?.thumbnail : asset?.downloadUrl;

  return url ? { url, alt: picture?.altText ?? asset?.altText ?? "" } : undefined;
}

/** The post that a repost shows, ready to be shown. Nothing when LinkedIn did not let the token read the post, or did not give the name of its author. */
function getOriginalPost(
  { reshareContext }: LinkedinApiPost,
  originals: Record<string, LinkedinApiPost>,
  authors: Record<string, LinkedinAuthor>,
  assets: Record<string, LinkedinAsset>,
  vanityNames: Record<string, string>,
): LinkedinOriginalPost | undefined {
  const original = originals[reshareContext?.root ?? reshareContext?.parent ?? ""];
  const author = original && authors[original.author];

  if (!original || !author) return undefined;

  const logo = author.imageUrn && assets[author.imageUrn]?.downloadUrl;
  const image = getImage(original, assets);

  return {
    author: { name: author.name, ...(logo ? { image: logo } : {}) },
    text: getText(original.commentary, vanityNames),
    ...(image ? { image } : {}),
  };
}

/**
 * A page of posts of `LINKEDIN_AUTHOR`, from the most recently modified: `length` posts (20 at most, the limit of the API) from the `from`th (0 for the most
 * recent). The list comes first. Then, in cascade, only for the reposts: the posts that they show, then the name and the logo or profile picture of their
 * authors, and at the same time the vanity name of the members that the texts mention with an `@`, for the address of their profile. Last, one call for the
 * images and one for the videos that all these posts and authors cite only by their URN (more calls beyond 20 of them). A refused call leaves what it was for
 * without picture, or the repost without `originalPost`, or a member in bold without link. Rejects when the token or the author is missing, or when LinkedIn
 * refuses the list (the token lasts 60 days).
 *
 * A trial in December 2026 showed that the token reads the posts of other authors (pages and members), their logos and their profile pictures, with
 * `r_organization_social` for the posts; LinkedIn still refuses a few posts (403, or 500 when a post is gone), which are then reposts without `originalPost`.
 *
 * Each post is given ready to be shown, as a `LinkedinPost`: its type, its date, its image, its text without LinkedIn's syntax, its hashtags, its address and,
 * for a repost, the post that it shows. Two hashtags or more that end the text are taken out of it and are the only ones that `hashtags` gives; the other
 * hashtags stay in the text, without their `#`.
 */
export async function getLinkedinPosts({ from, length }: { from: number; length: number }): Promise<LinkedinPage> {
  const { LINKEDIN_ACCESS_TOKEN: accessToken, LINKEDIN_AUTHOR: author } = process.env;

  if (!accessToken || !author) throw new Error("LINKEDIN_ACCESS_TOKEN or LINKEDIN_AUTHOR is missing.");

  const search = new URLSearchParams({ q: "author", author, start: String(from), count: String(length), sortBy: "LAST_MODIFIED" }).toString();
  const { elements, paging } = await request<{ elements: LinkedinApiPost[]; paging?: { total?: number } }>("/rest/posts", search, accessToken);

  const originalUrns = [...new Set(elements.flatMap(({ reshareContext }) => reshareContext?.root ?? reshareContext?.parent ?? []))];
  const originals = await getOriginalPosts(originalUrns, accessToken);
  const [authors, vanityNames] = await Promise.all([
    getAuthors([...new Set(Object.values(originals).map(original => original.author))], accessToken),
    getVanityNames(
      [...elements, ...Object.values(originals)].map(({ commentary }) => commentary),
      accessToken,
    ),
  ]);

  const urns = [...elements, ...Object.values(originals)].map(post => findPicture(post)?.urn).concat(Object.values(authors).map(({ imageUrn }) => imageUrn));
  const urnsOf = (type: "image" | "video") => [...new Set(urns.filter((urn): urn is string => urn?.startsWith(`urn:li:${type}:`) ?? false))];
  const [images, videos] = await Promise.all([getAssets("images", urnsOf("image"), accessToken), getAssets("videos", urnsOf("video"), accessToken)]);
  const assets = { ...images, ...videos };

  const totalCount = paging?.total ?? from + elements.length;

  return {
    posts: elements.map(post => {
      const { commentary, hashtags } = splitTrailingHashtags(post.commentary);
      const image = getImage(post, assets);
      const originalPost = getOriginalPost(post, originals, authors, assets, vanityNames);

      return {
        id: post.id,
        type: getType(post),
        createdAt: new Date(post.publishedAt ?? post.createdAt),
        ...(image ? { image } : {}),
        text: getText(commentary, vanityNames),
        hashtags,
        linkToPost: `https://www.linkedin.com/feed/update/${post.id}/`,
        ...(originalPost ? { originalPost } : {}),
      };
    }),
    meta: { totalCount, hasPrevious: from > 0, hasNext: from + length < totalCount },
  };
}
