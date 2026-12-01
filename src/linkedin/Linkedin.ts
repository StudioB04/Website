/**
 * @fileoverview À n'appeler que depuis Node (build, script de pré-rendu, fonction serverless) : le jeton est un secret, et api.linkedin.com
 * refuse les appels depuis un navigateur (CORS). Il est un paramètre, jamais lu ici, pour ne rien embarquer dans le bundle.
 *
 * Les réponses de LinkedIn sont rendues telles quelles, sans conversion (types dans `Linkedin.type.ts`).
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

/** `AAAAMM` : LinkedIn retire les versions les plus anciennes, environ un an après leur sortie. */
export const LINKEDIN_VERSION = "202610";

/** Posts par page de la page Actualités : le serveur n'en lit pas davantage à la fois (une page, un appel à LinkedIn). */
export const LINKEDIN_DEFAULT_COUNT = 10;
export const LINKEDIN_BATCH_SIZE = 20;

export class LinkedinApiError extends Error {
  readonly status: number;

  constructor(status: number, detail: string) {
    super(`LinkedIn a répondu ${status}${detail ? ` : ${detail}` : ""}`);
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

/** Au format Rest.li : `List(urn%3Ali%3Aimage%3A1,urn%3Ali%3Aimage%3A2)`. Seuls les URN sont encodés, ce que `URLSearchParams` ne sait pas faire. */
function toList(urns: string[]): string {
  return `List(${urns.map(encodeURIComponent).join(",")})`;
}

/** Par lots de {@link LINKEDIN_BATCH_SIZE} URN : les réponses des lots sont réunies en une seule. */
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

/** Un appel refusé ou en échec donne `null`, avec un avertissement : les autres données restent. */
async function attempt<T>(label: string, read: () => Promise<T>, onWarning: LinkedinPostsOptions["onWarning"]): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    onWarning?.(`${label} : ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * Une page de posts, du plus récemment modifié au plus ancien, puis un appel par lot pour ce que la liste ne contient pas : les images, les
 * vidéos, les réactions et les commentaires. Droits probables d'après la documentation de LinkedIn, que seul un essai confirme :
 * `r_organization_social` pour les posts, `rw_ads` ou `w_organization_social` pour les images et vidéos, `r_organization_social_feed` pour les réactions.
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
    attempt("Vidéos", () => getBatch<LinkedinAsset>("videos", idsOf("video"), options), onWarning),
    attempt("Réactions et commentaires", () => getBatch<LinkedinSocialMetadata>("socialMetadata", postIds, options), onWarning),
  ]);

  return { posts, images, videos, socialMetadata };
}
