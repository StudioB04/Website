/**
 * @fileoverview To be called from Node only (build, pre-render script, serverless function): the token is a secret, and api.linkedin.com
 * refuses calls from a browser (CORS). It is a parameter, never read here, so that nothing is embedded in the bundle.
 *
 * LinkedIn's responses are returned as they are, without conversion (types in `Linkedin.type.ts`).
 */

import type {
  LinkedinAsset,
  LinkedinBatch,
  LinkedinData,
  LinkedinPostsOptions,
  LinkedinPostsResponse,
  LinkedinRequestOptions,
  LinkedinSocialMetadata,
} from "./Linkedin.type";

const LINKEDIN_API_URL = "https://api.linkedin.com";

/** `YYYYMM`: LinkedIn removes the oldest versions about a year after their release. */
export const LINKEDIN_VERSION = "202610";

/** Posts per page of the news page: the server does not read more at a time (one page, one call to LinkedIn). */
export const LINKEDIN_DEFAULT_COUNT = 10;
export const LINKEDIN_BATCH_SIZE = 20;

export class LinkedinApiError extends Error {
  readonly status: number;

  constructor(status: number, detail: string) {
    super(`LinkedIn responded ${status}${detail ? `: ${detail}` : ""}`);
    this.name = "LinkedinApiError";
    this.status = status;
  }
}

async function readErrorDetail(response: Response): Promise<string> {
  const body = await response.text();

  try {
    const { message } = JSON.parse(body) as { message?: unknown };
    return typeof message === "string" ? message : body;
  } catch {
    return body;
  }
}

async function request(url: URL, { accessToken, version = LINKEDIN_VERSION, signal }: LinkedinRequestOptions): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, "Linkedin-Version": version, "X-Restli-Protocol-Version": "2.0.0" },
    signal,
  });

  if (!response.ok) throw new LinkedinApiError(response.status, await readErrorDetail(response));

  return response.json();
}

/** In Rest.li format: `List(urn%3Ali%3Aimage%3A1,urn%3Ali%3Aimage%3A2)`. Only the URNs are encoded, which `URLSearchParams` cannot do. */
function toList(urns: string[]): string {
  return `List(${urns.map(encodeURIComponent).join(",")})`;
}

/** In batches of {@link LINKEDIN_BATCH_SIZE} URNs: the responses of the batches are merged into one. */
async function getBatch<T>(resource: string, urns: string[], options: LinkedinRequestOptions): Promise<LinkedinBatch<T>> {
  const batch: LinkedinBatch<T> = { results: {}, statuses: {}, errors: {} };

  for (let index = 0; index < urns.length; index += LINKEDIN_BATCH_SIZE) {
    const url = new URL(`/rest/${resource}?ids=${toList(urns.slice(index, index + LINKEDIN_BATCH_SIZE))}`, LINKEDIN_API_URL);
    const response = (await request(url, options)) as Partial<LinkedinBatch<T>>;

    Object.assign(batch.results, response.results);
    Object.assign(batch.statuses, response.statuses);
    Object.assign(batch.errors, response.errors);
  }

  return batch;
}

/** A refused or failed call gives `null`, with a warning: the other data is kept. */
async function attempt<T>(label: string, read: () => Promise<T>, onWarning: LinkedinPostsOptions["onWarning"]): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    onWarning?.(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * A page of posts, from the most recently modified to the oldest, then one call per batch for what the list does not contain: the images, the
 * videos, the reactions and the comments. Likely permissions according to LinkedIn's documentation, which only a trial confirms:
 * `r_organization_social` for the posts, `rw_ads` or `w_organization_social` for images and videos, `r_organization_social_feed` for reactions.
 */
export async function getLinkedinPosts({
  author,
  start = 0,
  count = LINKEDIN_DEFAULT_COUNT,
  onWarning,
  ...options
}: LinkedinPostsOptions): Promise<LinkedinData> {
  const url = new URL("/rest/posts", LINKEDIN_API_URL);
  url.search = new URLSearchParams({ q: "author", author, start: String(start), count: String(count), sortBy: "LAST_MODIFIED" }).toString();

  const posts = (await request(url, options)) as LinkedinPostsResponse;

  const mediaIds = posts.elements.flatMap(({ content }) => [
    content?.media?.id,
    content?.article?.thumbnail,
    ...(content?.multiImage?.images ?? []).map(image => image.id),
  ]);
  const idsOf = (type: string) => [...new Set(mediaIds.filter((id): id is string => id?.startsWith(`urn:li:${type}:`) === true))];
  const postIds = posts.elements.map(post => post.id);

  const [images, videos, socialMetadata] = await Promise.all([
    attempt("Images", () => getBatch<LinkedinAsset>("images", idsOf("image"), options), onWarning),
    attempt("Videos", () => getBatch<LinkedinAsset>("videos", idsOf("video"), options), onWarning),
    attempt("Reactions and comments", () => getBatch<LinkedinSocialMetadata>("socialMetadata", postIds, options), onWarning),
  ]);

  return { posts, images, videos, socialMetadata };
}
