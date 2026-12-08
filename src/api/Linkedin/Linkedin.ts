/**
 * @fileoverview To be called from Node only (serverless function): the token is a secret, and api.linkedin.com refuses calls from a browser (CORS).
 * `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_AUTHOR` come from Node's environment, never from `import.meta.env` nor from a `VITE_…` variable, which would
 * be copied into the code sent to the browser.
 */

import type { LinkedinPage, LinkedinPost } from "./Linkedin.types";

const API_URL = "https://api.linkedin.com";

/** `YYYYMM`: LinkedIn removes the oldest versions about a year after their release. */
const VERSION = "202610";

const TIMEOUT = 30_000;

interface Asset {
  downloadUrl?: string;
  thumbnail?: string;
  altText?: string;
}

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
  const response = await fetch(`${API_URL}${path}?${search}`, {
    headers: { Authorization: `Bearer ${accessToken}`, "Linkedin-Version": VERSION, "X-Restli-Protocol-Version": "2.0.0" },
    signal: AbortSignal.timeout(TIMEOUT),
  });

  if (!response.ok) throw new Error(`LinkedIn responded ${response.status}: ${await readDetail(response)}`);

  return (await response.json()) as T;
}

/** What the picture of a post is: the first of its media, its images and its link whose URN is that of an image or of a video. */
function findPicture({ content }: LinkedinPost): { urn: string; altText?: string } | undefined {
  const candidates = [content?.media, content?.multiImage?.images?.[0], { id: content?.article?.thumbnail, altText: content?.article?.title }];
  const found = candidates.find(({ id } = {}) => id?.startsWith("urn:li:image:") || id?.startsWith("urn:li:video:"));

  return found?.id ? { urn: found.id, altText: found.altText } : undefined;
}

/** The images or the videos of these URNs, in Rest.li format (`List(urn%3Ali%3Aimage%3A1,…)`: only the URNs are encoded, which `URLSearchParams` cannot do). */
async function getAssets(resource: "images" | "videos", urns: string[], accessToken: string): Promise<Record<string, Asset>> {
  if (urns.length === 0) return {};

  try {
    const { results = {} } = await request<{ results?: Record<string, Asset> }>(
      `/rest/${resource}`,
      `ids=List(${urns.map(encodeURIComponent).join(",")})`,
      accessToken,
    );

    return results;
  } catch (error) {
    console.warn(`News: ${resource}: ${error instanceof Error ? error.message : String(error)}`);

    return {};
  }
}

/**
 * A page of posts of `LINKEDIN_AUTHOR`, from the most recently modified: `length` posts (20 at most, the limit of a LinkedIn batch) from the
 * `from`th (0 for the most recent). The list comes first, then, in cascade, one call for the images and one for the videos that the posts cite
 * only by their URN: a refused call leaves the posts without picture. Rejects when the token or the author is missing, or when LinkedIn refuses the list
 * (the token lasts 60 days). Permissions that LinkedIn's documentation suggests, which only a trial confirms: `r_organization_social` for the posts,
 * `rw_ads` or `w_organization_social` for images and videos.
 */
export async function getLinkedinPosts({ from, length }: { from: number; length: number }): Promise<LinkedinPage> {
  const { LINKEDIN_ACCESS_TOKEN: accessToken, LINKEDIN_AUTHOR: author } = process.env;

  if (!accessToken || !author) throw new Error("LINKEDIN_ACCESS_TOKEN or LINKEDIN_AUTHOR is missing.");

  const search = new URLSearchParams({ q: "author", author, start: String(from), count: String(length), sortBy: "LAST_MODIFIED" }).toString();
  const { elements, paging } = await request<{ elements: LinkedinPost[]; paging?: { total?: number } }>("/rest/posts", search, accessToken);

  const pictures = elements.map(findPicture);
  const urnsOf = (type: "image" | "video") => [...new Set(pictures.flatMap(picture => (picture?.urn.startsWith(`urn:li:${type}:`) ? [picture.urn] : [])))];
  const [images, videos] = await Promise.all([getAssets("images", urnsOf("image"), accessToken), getAssets("videos", urnsOf("video"), accessToken)]);

  const totalCount = paging?.total ?? from + elements.length;

  return {
    posts: elements.map((post, index) => {
      const picture = pictures[index];
      const asset = picture && (images[picture.urn] ?? videos[picture.urn]);
      const src = picture?.urn.startsWith("urn:li:video:") ? asset?.thumbnail : asset?.downloadUrl;

      return src ? { ...post, image: { src, alt: picture?.altText ?? asset?.altText ?? "" } } : post;
    }),
    meta: { totalCount, hasPrevious: from > 0, hasNext: from + length < totalCount },
  };
}
