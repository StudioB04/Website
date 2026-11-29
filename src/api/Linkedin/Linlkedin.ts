/**
 * @fileoverview À n'appeler que depuis Node (build, script de pré-rendu, fonction serverless) : le jeton d'accès est un secret, et
 * api.linkedin.com refuse de toute façon les appels depuis un navigateur (CORS). Le jeton est un paramètre, jamais lu ici, pour ne rien
 * embarquer dans le bundle.
 *
 * Un post se lit en deux temps. `getLinkedinPosts` lit une page de la liste : texte, dates, et les identifiants des médias, mais pas leurs
 * adresses. `enrichLinkedinPosts` complète avec ce que la liste ne contient pas : adresses des images, miniature et durée des vidéos,
 * réactions, commentaires et statistiques. `getAllLinkedinPosts` fait les deux.
 *
 * Chaque complément est un appel à part, qui demande ses propres droits sur le jeton : s'il est refusé, les posts gardent leurs autres
 * données et le champ concerné reste vide (`null`, ou `url` à `null` pour une image), avec un avertissement.
 */

const LINKEDIN_API_URL = "https://api.linkedin.com";

/** Version de l'API LinkedIn (`AAAAMM`) : LinkedIn en retire les plus anciennes, environ un an après leur sortie. */
export const LINKEDIN_VERSION = "202610";

export const LINKEDIN_DEFAULT_COUNT = 10;
export const LINKEDIN_MAX_COUNT = 100;
export const LINKEDIN_DEFAULT_LIMIT = 50;

/** Nombre maximal d'éléments demandés dans un même appel groupé (images, vidéos, réactions). */
export const LINKEDIN_BATCH_SIZE = 20;

/** Nombre maximal de posts demandés dans un même appel de statistiques : LinkedIn ne renvoie que les posts qui ont eu de l'activité, et pagine. */
export const LINKEDIN_STATISTICS_BATCH_SIZE = 10;

export interface LinkedinRequestOptions {
  /**
   * Jeton d'accès OAuth, avec le droit `r_organization_social` pour une page, et l'accès aux posts de la page.
   *
   * Les adresses des images et des vidéos, les réactions et les statistiques demandent des droits en plus, que LinkedIn n'accorde pas à
   * toutes les applications : voir `enrichLinkedinPosts`.
   */
  accessToken: string;
  /** Version de l'API (`AAAAMM`). Par défaut {@link LINKEDIN_VERSION}. */
  version?: string;
  signal?: AbortSignal;
}

export interface LinkedinPostsOptions extends LinkedinRequestOptions {
  /** URN de l'auteur : `urn:li:organization:123456` pour une page, `urn:li:person:…` pour un membre. */
  author: string;
  /** Rang du premier post (à partir de 0) : la valeur `nextStart` de la page précédente. Par défaut 0. */
  start?: number;
  /** Nombre de posts demandés, de 1 à 100. Par défaut 10. */
  count?: number;
}

export interface LinkedinEnrichOptions extends LinkedinRequestOptions {
  /** URN de l'auteur des posts : les statistiques ne se lisent que pour une page (`urn:li:organization:…`). */
  author: string;
  /** Reçoit un message à chaque complément que LinkedIn refuse ou qui échoue. Sans lui, l'échec passe sous silence. */
  onWarning?: (message: string) => void;
}

export interface AllLinkedinPostsOptions extends Omit<LinkedinPostsOptions, "start" | "count">, Pick<LinkedinEnrichOptions, "onWarning"> {
  /** Nombre maximal de posts, les plus récents d'abord. Par défaut 50. */
  limit?: number;
  /** Compléter les posts (images, vidéos, réactions, statistiques) : un appel de plus par type de complément. Par défaut `true`. */
  enrich?: boolean;
}

/** Le rapport largeur / hauteur d'un média, pour réserver sa place avant son chargement. */
export interface LinkedinAspectRatio {
  width: number;
  height: number;
}

export interface LinkedinImage {
  /** URN de l'image (`urn:li:image:…`). Pour la miniature d'une vidéo : l'URN de la vidéo suivi de `:thumbnail`. */
  id: string;
  /**
   * Adresse de l'image, ou `null` tant qu'`enrichLinkedinPosts` ne l'a pas lue, ou quand LinkedIn ne la donne pas.
   *
   * Cette adresse est temporaire : LinkedIn la fait expirer. Le build la remplace par un fichier copié dans le site.
   */
  url: string | null;
  /** Texte alternatif saisi par l'auteur, ou `null` s'il n'en a pas écrit. */
  alt: string | null;
  aspectRatio: LinkedinAspectRatio | null;
}

export interface LinkedinVideo {
  /** URN de la vidéo (`urn:li:video:…`). */
  id: string;
  title: string | null;
  /** Miniature de la vidéo. La vidéo elle-même n'est pas reprise : son adresse est temporaire et LinkedIn n'en autorise pas la rediffusion. */
  thumbnail: LinkedinImage | null;
  /** Durée en millisecondes, ou `null` tant qu'`enrichLinkedinPosts` ne l'a pas lue. */
  durationMs: number | null;
  aspectRatio: LinkedinAspectRatio | null;
}

/** Un document (PDF, présentation) : seul son titre est repris, il se lit sur LinkedIn. */
export interface LinkedinDocument {
  /** URN du document (`urn:li:document:…`). */
  id: string;
  title: string | null;
}

/** Un lien partagé, tel que LinkedIn l'affiche sous le texte du post. */
export interface LinkedinArticle {
  /** Adresse de la page partagée. */
  url: string;
  title: string;
  description: string;
  /** Vignette de la page. */
  image: LinkedinImage | null;
}

export interface LinkedinPollOption {
  text: string;
  /** Nombre de votes, ou `null` quand LinkedIn ne le donne pas. */
  votes: number | null;
}

export interface LinkedinPoll {
  question: string;
  options: LinkedinPollOption[];
  /** Nombre de personnes qui ont voté, ou `null` quand LinkedIn ne le donne pas. */
  voters: number | null;
}

/** Un repartage : le post d'origine n'est pas lu, seule son adresse est donnée. */
export interface LinkedinReshare {
  /** URN du post repartagé. */
  parent: string;
  /** URN du tout premier post de la chaîne de repartages (le même que `parent` pour un premier repartage). */
  root: string;
  /** Adresse publique du post repartagé. */
  url: string;
}

export interface LinkedinReactions {
  /** Nombre total de réactions. */
  total: number;
  /**
   * Nombre de réactions par type : `LIKE` (J'aime), `PRAISE` (Bravo), `APPRECIATION` (Soutien), `EMPATHY` (Adoré), `INTEREST` (Instructif)
   * et `MAYBE` (Curieux). Un type sans réaction est absent.
   */
  byType: Record<string, number>;
}

export interface LinkedinComments {
  /** Nombre total de commentaires, réponses comprises. */
  total: number;
  /** Nombre de commentaires, sans les réponses. */
  topLevel: number;
  /** `OPEN` quand les commentaires sont ouverts, `CLOSED` quand l'auteur les a fermés. `null` quand LinkedIn ne le dit pas. */
  state: string | null;
}

export interface LinkedinStatistics {
  /** Nombre d'affichages du post. */
  impressions: number;
  /** Nombre de personnes qui ont vu le post. */
  uniqueImpressions: number;
  /** Nombre de clics sur le post (lien, image, « voir plus »…). */
  clicks: number;
  /** Nombre de repartages. */
  shares: number;
  /** Clics, réactions, commentaires et partages, divisés par les affichages (0,02 : 2 %). */
  engagement: number;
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
  /** Date de création, au format ISO. */
  createdAt: string;
  /** Date de la dernière modification, au format ISO. */
  modifiedAt: string;
  /** `true` quand l'auteur a modifié le post depuis sa publication. */
  isEdited: boolean;
  /** URN de l'auteur : la page (`urn:li:organization:…`) ou le membre (`urn:li:person:…`). */
  author: string;
  /** Qui peut voir le post (`PUBLIC`, `CONNECTIONS`…), ou `null` quand LinkedIn ne le dit pas. */
  visibility: string | null;
  /** `true` pour un contenu sponsorisé, qui n'apparaît pas forcément sur le fil de la page : à écarter d'une liste d'actualités. */
  isSponsored: boolean;
  /** Les images du post (une, ou plusieurs pour un post multi-images). Vide s'il n'y en a pas. */
  images: LinkedinImage[];
  video: LinkedinVideo | null;
  document: LinkedinDocument | null;
  article: LinkedinArticle | null;
  poll: LinkedinPoll | null;
  reshare: LinkedinReshare | null;
  /** `null` tant qu'`enrichLinkedinPosts` ne l'a pas lu, ou quand LinkedIn le refuse. */
  reactions: LinkedinReactions | null;
  /** `null` tant qu'`enrichLinkedinPosts` ne l'a pas lu, ou quand LinkedIn le refuse. */
  comments: LinkedinComments | null;
  /** `null` tant qu'`enrichLinkedinPosts` ne l'a pas lu, ou quand LinkedIn le refuse. Réservé aux posts d'une page. */
  statistics: LinkedinStatistics | null;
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

interface RawMedia {
  id?: string;
  title?: string;
  altText?: string;
}

interface RawPost {
  id: string;
  author?: string;
  commentary?: string;
  createdAt: number;
  publishedAt?: number;
  lastModifiedAt?: number;
  visibility?: string;
  lifecycleStateInfo?: { isEditedByAuthor?: boolean };
  adContext?: { isDsc?: boolean };
  reshareContext?: { parent?: string; root?: string };
  content?: {
    media?: RawMedia;
    multiImage?: { images?: RawMedia[] };
    article?: { source?: string; title?: string; description?: string; thumbnail?: string };
    poll?: { question?: string; options?: { text?: string; voteCount?: number }[]; uniqueVotersCount?: number };
  };
}

interface RawPostsResponse {
  paging?: { links?: RawLink[] };
  elements?: RawPost[];
}

/** Une image ou une vidéo lue par son URN. */
interface RawAsset {
  downloadUrl?: string;
  altText?: string;
  aspectRatioWidth?: number;
  aspectRatioHeight?: number;
  thumbnail?: string;
  duration?: number;
}

interface RawSocialMetadata {
  reactionSummaries?: Record<string, { reactionType?: string; count?: number }>;
  commentsState?: string;
  commentSummary?: { count?: number; topLevelCount?: number };
}

interface RawStatistics {
  impressionCount?: number;
  uniqueImpressionsCount?: number;
  clickCount?: number;
  shareCount?: number;
  engagement?: number;
}

interface RawStatisticsResponse {
  elements?: { share?: string; ugcPost?: string; totalShareStatistics?: RawStatistics }[];
}

interface RawBatchResponse<T> {
  results?: Record<string, T>;
}

/**
 * Retire d'un texte de post la syntaxe du format « little text » de LinkedIn.
 *
 * Dans ce format, les 15 caractères `| { } @ [ ] ( ) < > # \ * _ ~` sont précédés d'un `\`, un mot-clé s'écrit `{hashtag|\#|Mot}` et une
 * mention `@[Nom](urn:li:organization:123)`.
 *
 * @param commentary Le texte du post tel que LinkedIn le renvoie.
 * @returns Le texte lisible : `#Mot` pour un mot-clé, le nom seul pour une mention, sans les `\` d'échappement.
 */
function decodeLittleText(commentary: string): string {
  return commentary
    .replace(/\{hashtag\|\\?[#＃]\|([^}]*)\}/g, "#$1")
    .replace(/@\[([^\]]*)\]\(urn:[^)]*\)/g, "$1")
    .replace(/\\([|{}@[\]()<>#\\*_~])/g, "$1");
}

/**
 * Dit si une valeur est l'URN d'un type donné.
 *
 * @param value La valeur lue dans la réponse de LinkedIn, de forme non garantie.
 * @param type Le type d'URN : `image` pour `urn:li:image:…`.
 */
function isUrn(value: unknown, type: string): value is string {
  return typeof value === "string" && value.startsWith(`urn:li:${type}:`);
}

function toIsoDate(milliseconds: number): string {
  return new Date(milliseconds).toISOString();
}

/**
 * Le rapport largeur / hauteur d'un média.
 *
 * @param width Largeur du rapport (16 pour du 16/9), ou une valeur absente ou inutilisable.
 * @param height Hauteur du rapport (9 pour du 16/9).
 * @returns Le rapport, ou `null` si l'une des deux valeurs manque ou n'est pas un nombre positif.
 */
function toAspectRatio(width: unknown, height: unknown): LinkedinAspectRatio | null {
  return typeof width === "number" && typeof height === "number" && width > 0 && height > 0 ? { width, height } : null;
}

function toImage(id: string, alt: string | undefined): LinkedinImage {
  return { id, url: null, alt: alt || null, aspectRatio: null };
}

function toArticle(raw: NonNullable<RawPost["content"]>["article"]): LinkedinArticle | null {
  if (typeof raw?.source !== "string") return null;

  return {
    url: raw.source,
    title: raw.title ?? "",
    description: raw.description ?? "",
    image: isUrn(raw.thumbnail, "image") ? toImage(raw.thumbnail, undefined) : null,
  };
}

function toPoll(raw: NonNullable<RawPost["content"]>["poll"]): LinkedinPoll | null {
  if (typeof raw?.question !== "string") return null;

  return {
    question: raw.question,
    options: (raw.options ?? []).map(option => ({ text: option.text ?? "", votes: typeof option.voteCount === "number" ? option.voteCount : null })),
    voters: typeof raw.uniqueVotersCount === "number" ? raw.uniqueVotersCount : null,
  };
}

function toReshare(raw: RawPost["reshareContext"]): LinkedinReshare | null {
  if (typeof raw?.parent !== "string") return null;

  return { parent: raw.parent, root: raw.root ?? raw.parent, url: `https://www.linkedin.com/feed/update/${raw.parent}/` };
}

/**
 * Un post tel que la liste de LinkedIn le donne : sans adresse d'image, ni réactions, ni statistiques, qui viennent d'autres appels.
 *
 * @param raw Le post dans la réponse de LinkedIn.
 */
function toPost(raw: RawPost): LinkedinPost {
  const { content = {} } = raw;
  const mediaId = content.media?.id;

  return {
    id: raw.id,
    url: `https://www.linkedin.com/feed/update/${raw.id}/`,
    text: decodeLittleText(raw.commentary ?? ""),
    publishedAt: toIsoDate(raw.publishedAt ?? raw.createdAt),
    createdAt: toIsoDate(raw.createdAt),
    modifiedAt: toIsoDate(raw.lastModifiedAt ?? raw.publishedAt ?? raw.createdAt),
    isEdited: raw.lifecycleStateInfo?.isEditedByAuthor === true,
    author: raw.author ?? "",
    visibility: raw.visibility ?? null,
    isSponsored: raw.adContext?.isDsc === true,
    images: [
      ...(isUrn(mediaId, "image") ? [toImage(mediaId, content.media?.altText)] : []),
      ...(content.multiImage?.images ?? []).flatMap(image => (isUrn(image.id, "image") ? [toImage(image.id, image.altText)] : [])),
    ],
    video: isUrn(mediaId, "video") ? { id: mediaId, title: content.media?.title || null, thumbnail: null, durationMs: null, aspectRatio: null } : null,
    document: isUrn(mediaId, "document") ? { id: mediaId, title: content.media?.title || null } : null,
    article: toArticle(content.article),
    poll: toPoll(content.poll),
    reshare: toReshare(raw.reshareContext),
    reactions: null,
    comments: null,
    statistics: null,
  };
}

/**
 * Toutes les images d'un post, à plat : ses images, la vignette de son article, la miniature de sa vidéo.
 *
 * @param post Le post.
 */
export function getLinkedinPostImages(post: LinkedinPost): LinkedinImage[] {
  return [...post.images, ...(post.article?.image ? [post.article.image] : []), ...(post.video?.thumbnail ? [post.video.thumbnail] : [])];
}

/**
 * Un post dont chaque image (voir `getLinkedinPostImages`) est remplacée par le résultat de `mapImage`. Le post reçu n'est pas modifié.
 *
 * @param post Le post.
 * @param mapImage Reçoit une image et rend l'image à mettre à sa place.
 */
export function mapLinkedinPostImages(post: LinkedinPost, mapImage: (image: LinkedinImage) => LinkedinImage): LinkedinPost {
  return {
    ...post,
    images: post.images.map(mapImage),
    article: post.article && { ...post.article, image: post.article.image && mapImage(post.article.image) },
    video: post.video && { ...post.video, thumbnail: post.video.thumbnail && mapImage(post.video.thumbnail) },
  };
}

/**
 * Rang du premier post de la page suivante.
 *
 * LinkedIn peut renvoyer moins de posts que demandé alors qu'il en reste : seul le lien `next` dit s'il y a une suite.
 *
 * @param links Les liens de pagination de la réponse.
 * @param start Rang du premier post de la page reçue.
 * @param received Nombre de posts de la page reçue.
 * @returns Le rang de la page suivante, ou `null` s'il n'y en a pas ou si elle ne ferait pas avancer.
 */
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

/**
 * Un appel GET à l'API LinkedIn.
 *
 * @param url L'adresse complète, paramètres compris.
 * @returns Le corps de la réponse, lu comme du JSON.
 * @throws {LinkedinApiError} Quand LinkedIn répond autre chose qu'un succès.
 */
async function requestLinkedin(url: URL, { accessToken, version = LINKEDIN_VERSION, signal }: LinkedinRequestOptions): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Linkedin-Version": version,
      "X-Restli-Protocol-Version": "2.0.0",
    },
    signal,
  });

  if (!response.ok) throw new LinkedinApiError(response.status, await readErrorDetail(response));

  return response.json();
}

/** Une page des posts d'un auteur LinkedIn, du plus récemment modifié au plus ancien. Les posts n'ont pas encore leurs compléments : voir `enrichLinkedinPosts`. */
export async function getLinkedinPosts({ author, start = 0, count = LINKEDIN_DEFAULT_COUNT, ...options }: LinkedinPostsOptions): Promise<LinkedinPostsPage> {
  const firstPost = Math.max(0, Math.trunc(start));
  const url = new URL("/rest/posts", LINKEDIN_API_URL);
  url.searchParams.set("q", "author");
  url.searchParams.set("author", author);
  url.searchParams.set("start", String(firstPost));
  url.searchParams.set("count", String(Math.min(LINKEDIN_MAX_COUNT, Math.max(1, Math.trunc(count)))));
  url.searchParams.set("sortBy", "LAST_MODIFIED");

  const { paging, elements = [] } = (await requestLinkedin(url, options)) as RawPostsResponse;

  return {
    posts: elements.map(toPost),
    start: firstPost,
    nextStart: getNextStart(paging?.links, firstPost, elements.length),
  };
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function chunk<T>(values: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(values.length / size) }, (_, index) => values.slice(index * size, (index + 1) * size));
}

/**
 * La liste d'URN d'un appel groupé, au format Rest.li : `List(urn%3Ali%3Aimage%3A1,urn%3Ali%3Aimage%3A2)`.
 *
 * Les parenthèses et les virgules restent telles quelles, seuls les URN sont encodés : c'est ce que LinkedIn attend, et un
 * `URLSearchParams` encoderait tout.
 */
function toList(urns: string[]): string {
  return `List(${urns.map(encodeURIComponent).join(",")})`;
}

/**
 * Lit des éléments par leur URN, avec des appels groupés de {@link LINKEDIN_BATCH_SIZE} éléments au plus.
 *
 * @param resource La ressource, après `/rest/` : `images`, `videos` ou `socialMetadata`.
 * @param urns Les URN à lire.
 * @returns Les éléments trouvés, par URN. Un URN que LinkedIn ne trouve pas ou refuse d'ouvrir est absent.
 */
async function getBatch<T>(resource: string, urns: string[], options: LinkedinRequestOptions): Promise<Map<string, T>> {
  const found = new Map<string, T>();

  for (const part of chunk(urns, LINKEDIN_BATCH_SIZE)) {
    const url = new URL(`/rest/${resource}?ids=${toList(part)}`, LINKEDIN_API_URL);
    const { results = {} } = (await requestLinkedin(url, options)) as RawBatchResponse<T>;

    for (const [urn, element] of Object.entries(results)) found.set(urn, element);
  }

  return found;
}

/**
 * Lit les statistiques de posts d'une page, avec des appels de {@link LINKEDIN_STATISTICS_BATCH_SIZE} posts au plus.
 *
 * LinkedIn n'inclut pas dans sa réponse les posts sans affichage ni action : ils sont comptés à zéro.
 *
 * @param author URN de la page.
 * @param ids URN des posts (`urn:li:share:…` ou `urn:li:ugcPost:…`).
 * @returns Les statistiques de chaque post de `ids`.
 */
async function getStatistics(author: string, ids: string[], options: LinkedinRequestOptions): Promise<Map<string, LinkedinStatistics>> {
  const statistics = new Map<string, LinkedinStatistics>();

  for (const part of chunk(ids, LINKEDIN_STATISTICS_BATCH_SIZE)) {
    const shares = part.filter(id => isUrn(id, "share"));
    const ugcPosts = part.filter(id => isUrn(id, "ugcPost"));
    const query = ["q=organizationalEntity", `organizationalEntity=${encodeURIComponent(author)}`];
    if (shares.length > 0) query.push(`shares=${toList(shares)}`);
    if (ugcPosts.length > 0) query.push(`ugcPosts=${toList(ugcPosts)}`);

    const url = new URL(`/rest/organizationalEntityShareStatistics?${query.join("&")}`, LINKEDIN_API_URL);
    const { elements = [] } = (await requestLinkedin(url, options)) as RawStatisticsResponse;
    const received = new Map<string, RawStatistics>();

    for (const { share, ugcPost, totalShareStatistics } of elements) {
      const id = share ?? ugcPost;
      if (id) received.set(id, totalShareStatistics ?? {});
    }

    for (const id of part) {
      const total = received.get(id) ?? {};
      statistics.set(id, {
        impressions: total.impressionCount ?? 0,
        uniqueImpressions: total.uniqueImpressionsCount ?? 0,
        clicks: total.clickCount ?? 0,
        shares: total.shareCount ?? 0,
        engagement: total.engagement ?? 0,
      });
    }
  }

  return statistics;
}

/**
 * Exécute un complément, sans jamais lever d'erreur : un refus de LinkedIn est signalé par `onWarning` et le complément est ignoré.
 *
 * @param label Ce que le complément lit, en tête du message d'avertissement.
 * @param urns Les URN à lire. Sans URN, rien n'est demandé.
 * @param read Fait l'appel.
 * @param fallback Ce que le complément donne quand il est ignoré.
 */
async function readSupplement<T>(label: string, urns: string[], read: () => Promise<T>, fallback: T, onWarning: ((message: string) => void) | undefined): Promise<T> {
  if (urns.length === 0) return fallback;

  try {
    return await read();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const hint = error instanceof LinkedinApiError && error.status === 403 ? " (le jeton n'a sans doute pas le droit de lire ces données)" : "";
    onWarning?.(`${label} : ${reason}${hint}`);
    return fallback;
  }
}

/**
 * Remplit une image avec ce que LinkedIn dit d'elle.
 *
 * @param image L'image du post, sans adresse.
 * @param asset L'image lue par son URN, ou `undefined` si LinkedIn n'a rien donné.
 */
function fillImage(image: LinkedinImage, asset: RawAsset | undefined): LinkedinImage {
  if (!asset) return image;

  return {
    ...image,
    url: asset.downloadUrl || image.url,
    alt: image.alt ?? (asset.altText || null),
    aspectRatio: toAspectRatio(asset.aspectRatioWidth, asset.aspectRatioHeight) ?? image.aspectRatio,
  };
}

/**
 * Remplit une vidéo avec ce que LinkedIn dit d'elle : durée, rapport, miniature.
 *
 * @param video La vidéo du post.
 * @param asset La vidéo lue par son URN, ou `undefined` si LinkedIn n'a rien donné.
 */
function fillVideo(video: LinkedinVideo, asset: RawAsset | undefined): LinkedinVideo {
  if (!asset) return video;

  const aspectRatio = toAspectRatio(asset.aspectRatioWidth, asset.aspectRatioHeight);

  return {
    ...video,
    durationMs: typeof asset.duration === "number" ? asset.duration : null,
    aspectRatio,
    thumbnail: asset.thumbnail ? { id: `${video.id}:thumbnail`, url: asset.thumbnail, alt: null, aspectRatio } : null,
  };
}

function toReactions(raw: RawSocialMetadata): LinkedinReactions {
  const byType: Record<string, number> = {};

  for (const [type, { reactionType = type, count }] of Object.entries(raw.reactionSummaries ?? {})) {
    if (typeof count === "number" && count > 0) byType[reactionType] = count;
  }

  return { total: Object.values(byType).reduce((sum, count) => sum + count, 0), byType };
}

function toComments(raw: RawSocialMetadata): LinkedinComments {
  return { total: raw.commentSummary?.count ?? 0, topLevel: raw.commentSummary?.topLevelCount ?? 0, state: raw.commentsState ?? null };
}

/**
 * Complète des posts avec ce que la liste de LinkedIn ne donne pas, en un appel par type de complément (jamais un par post).
 *
 * - Images : adresse de téléchargement, texte alternatif, rapport largeur / hauteur. Droit probable : `rw_ads` ou `w_organization_social`.
 * - Vidéos : durée, rapport, miniature. Mêmes droits.
 * - Réactions et commentaires : totaux, réactions par type, commentaires ouverts ou fermés.
 * - Statistiques : affichages, clics, partages, engagement. Réservées aux posts d'une page, et demandent un droit d'administrateur de la page.
 *
 * Les droits sont ceux que la documentation de LinkedIn indique, pas ceux qu'une application obtient d'office : seul l'essai le dit. Un
 * complément refusé est signalé par `onWarning` et laisse ses champs vides, sans toucher aux autres.
 *
 * @param posts Les posts de `getLinkedinPosts`.
 * @returns Les mêmes posts, dans le même ordre, complétés. Les posts reçus ne sont pas modifiés.
 */
export async function enrichLinkedinPosts(posts: LinkedinPost[], { author, onWarning, ...options }: LinkedinEnrichOptions): Promise<LinkedinPost[]> {
  const imageIds = unique(posts.flatMap(getLinkedinPostImages).flatMap(image => (isUrn(image.id, "image") ? [image.id] : [])));
  const videoIds = unique(posts.flatMap(post => (post.video ? [post.video.id] : [])));
  const postIds = posts.map(post => post.id);
  const statisticsIds = author.startsWith("urn:li:organization:") ? postIds.filter(id => isUrn(id, "share") || isUrn(id, "ugcPost")) : [];

  const [images, videos, socialMetadata, statistics] = await Promise.all([
    readSupplement("Images", imageIds, () => getBatch<RawAsset>("images", imageIds, options), new Map<string, RawAsset>(), onWarning),
    readSupplement("Vidéos", videoIds, () => getBatch<RawAsset>("videos", videoIds, options), new Map<string, RawAsset>(), onWarning),
    readSupplement("Réactions et commentaires", postIds, () => getBatch<RawSocialMetadata>("socialMetadata", postIds, options), new Map<string, RawSocialMetadata>(), onWarning),
    readSupplement("Statistiques", statisticsIds, () => getStatistics(author, statisticsIds, options), new Map<string, LinkedinStatistics>(), onWarning),
  ]);

  return posts.map(post => {
    const filled = mapLinkedinPostImages(post, image => fillImage(image, images.get(image.id)));
    const metadata = socialMetadata.get(post.id);

    return {
      ...filled,
      video: filled.video && fillVideo(filled.video, videos.get(filled.video.id)),
      reactions: metadata ? toReactions(metadata) : post.reactions,
      comments: metadata ? toComments(metadata) : post.comments,
      statistics: statistics.get(post.id) ?? post.statistics,
    };
  });
}

/** Les posts d'un auteur LinkedIn, page après page, jusqu'à `limit` posts ou la dernière page, puis complétés (voir `enrichLinkedinPosts`). */
export async function getAllLinkedinPosts({ limit = LINKEDIN_DEFAULT_LIMIT, enrich = true, onWarning, ...options }: AllLinkedinPostsOptions): Promise<LinkedinPost[]> {
  const posts: LinkedinPost[] = [];
  let start: number | null = 0;

  while (start !== null && posts.length < limit) {
    const page: LinkedinPostsPage = await getLinkedinPosts({ ...options, start, count: limit - posts.length });
    posts.push(...page.posts);
    start = page.nextStart;
  }

  const all = posts.slice(0, limit);

  return enrich && all.length > 0 ? enrichLinkedinPosts(all, { ...options, onWarning }) : all;
}
