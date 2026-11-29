// À n'appeler que depuis Node (build, script de pré-rendu, fonction serverless) : le jeton d'accès est un secret, et api.linkedin.com
// refuse de toute façon les appels depuis un navigateur (CORS). Le jeton est un paramètre, jamais lu ici, pour ne rien embarquer dans le bundle.

const LINKEDIN_API_URL = "https://api.linkedin.com";

/** Version de l'API LinkedIn (`AAAAMM`) : LinkedIn en retire les plus anciennes, environ un an après leur sortie. */
export const LINKEDIN_VERSION = "202610";

export const LINKEDIN_DEFAULT_COUNT = 10;
export const LINKEDIN_MAX_COUNT = 100;
export const LINKEDIN_DEFAULT_LIMIT = 50;

export interface LinkedinPostsOptions {
  /** Jeton d'accès OAuth, avec le droit `r_organization_social` pour une page, et l'accès aux posts de la page. */
  accessToken: string;
  /** URN de l'auteur : `urn:li:organization:123456` pour une page, `urn:li:person:…` pour un membre. */
  author: string;
  /** Rang du premier post (à partir de 0) : la valeur `nextStart` de la page précédente. Par défaut 0. */
  start?: number;
  /** Nombre de posts demandés, de 1 à 100. Par défaut 10. */
  count?: number;
  version?: string;
  signal?: AbortSignal;
}

export interface AllLinkedinPostsOptions extends Omit<LinkedinPostsOptions, "start" | "count"> {
  /** Nombre maximal de posts, les plus récents d'abord. Par défaut 50. */
  limit?: number;
}

export interface LinkedinPost {
  /** URN du post (`urn:li:share:123…`). */
  id: string;
  /** Adresse publique du post sur LinkedIn. */
  url: string;
  /** Texte du post, sans la syntaxe LinkedIn (`#mot-clé`, mention par son nom). */
  text: string;
  /** Date de publication, au format ISO (`2026-11-24T10:30:00.000Z`) : une chaîne, pour un rendu identique au serveur et au navigateur. */
  publishedAt: string;
}

export interface LinkedinPostsPage {
  posts: LinkedinPost[];
  /** Rang du premier post de cette page. */
  start: number;
  /** Rang du premier post de la page suivante, ou `null` s'il n'y en a pas. */
  nextStart: number | null;
}

export class LinkedinApiError extends Error {
  readonly status: number;

  constructor(status: number, detail: string) {
    super(`LinkedIn a répondu ${status}${detail ? ` : ${detail}` : ""}`);
    this.name = "LinkedinApiError";
    this.status = status;
  }
}

interface RawLink {
  rel: string;
  href: string;
}

interface RawPost {
  id: string;
  commentary?: string;
  createdAt: number;
  publishedAt?: number;
}

interface RawPostsResponse {
  paging?: { links?: RawLink[] };
  elements?: RawPost[];
}

// Le texte d'un post est écrit dans le format « little text » de LinkedIn : les 15 caractères `| { } @ [ ] ( ) < > # \ * _ ~` y sont
// précédés d'un `\`, un mot-clé s'écrit `{hashtag|\#|Mot}` et une mention `@[Nom](urn:li:organization:123)`.
function decodeLittleText(commentary: string): string {
  return commentary
    .replace(/\{hashtag\|\\?[#＃]\|([^}]*)\}/g, "#$1")
    .replace(/@\[([^\]]*)\]\(urn:[^)]*\)/g, "$1")
    .replace(/\\([|{}@[\]()<>#\\*_~])/g, "$1");
}

function toPost(raw: RawPost): LinkedinPost {
  return {
    id: raw.id,
    url: `https://www.linkedin.com/feed/update/${raw.id}/`,
    text: decodeLittleText(raw.commentary ?? ""),
    publishedAt: new Date(raw.publishedAt ?? raw.createdAt).toISOString(),
  };
}

// LinkedIn peut renvoyer moins de posts que demandé alors qu'il en reste : seul le lien `next` dit s'il y a une suite.
function getNextStart(links: RawLink[] | undefined, start: number, received: number): number | null {
  const next = links?.find(link => link.rel === "next");
  if (!next) return null;

  const fromLink = Number(new URL(next.href, LINKEDIN_API_URL).searchParams.get("start"));
  const nextStart = Number.isInteger(fromLink) && fromLink > start ? fromLink : start + received;

  return nextStart > start ? nextStart : null;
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

/** Une page des posts d'un auteur LinkedIn, du plus récemment modifié au plus ancien. */
export async function getLinkedinPosts({
  accessToken,
  author,
  start = 0,
  count = LINKEDIN_DEFAULT_COUNT,
  version = LINKEDIN_VERSION,
  signal,
}: LinkedinPostsOptions): Promise<LinkedinPostsPage> {
  const firstPost = Math.max(0, Math.trunc(start));
  const url = new URL("/rest/posts", LINKEDIN_API_URL);
  url.searchParams.set("q", "author");
  url.searchParams.set("author", author);
  url.searchParams.set("start", String(firstPost));
  url.searchParams.set("count", String(Math.min(LINKEDIN_MAX_COUNT, Math.max(1, Math.trunc(count)))));
  url.searchParams.set("sortBy", "LAST_MODIFIED");

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Linkedin-Version": version,
      "X-Restli-Protocol-Version": "2.0.0",
    },
    signal,
  });

  if (!response.ok) throw new LinkedinApiError(response.status, await readErrorDetail(response));

  const { paging, elements = [] } = (await response.json()) as RawPostsResponse;

  return {
    posts: elements.map(toPost),
    start: firstPost,
    nextStart: getNextStart(paging?.links, firstPost, elements.length),
  };
}

/** Les posts d'un auteur LinkedIn, page après page, jusqu'à `limit` posts ou la dernière page. */
export async function getAllLinkedinPosts({ limit = LINKEDIN_DEFAULT_LIMIT, ...options }: AllLinkedinPostsOptions): Promise<LinkedinPost[]> {
  const posts: LinkedinPost[] = [];
  let start: number | null = 0;

  while (start !== null && posts.length < limit) {
    const page: LinkedinPostsPage = await getLinkedinPosts({ ...options, start, count: limit - posts.length });
    posts.push(...page.posts);
    start = page.nextStart;
  }

  return posts.slice(0, limit);
}
