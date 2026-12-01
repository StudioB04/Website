/**
 * @fileoverview Les types de ce que LinkedIn envoie, sous ses noms (dates en millisecondes, `commentary`…). Ils décrivent les champs utiles ;
 * ceux qu'ils ne nomment pas sont quand même là (`[field: string]: unknown`).
 */

export interface LinkedinRequestOptions {
  accessToken: string;
  version?: string;
  signal?: AbortSignal;
}

export interface LinkedinPostsOptions extends LinkedinRequestOptions {
  /** `urn:li:organization:123456` pour une page, `urn:li:person:…` pour un membre. */
  author: string;
  /** Rang du premier post. */
  start?: number;
  /** De 1 à 100. */
  count?: number;
  /** Reçoit un message quand LinkedIn refuse un des appels de complément (images, vidéos, réactions). */
  onWarning?: (message: string) => void;
}

export interface LinkedinPost {
  id: string;
  author: string;
  commentary?: string;
  createdAt: number;
  publishedAt?: number;
  lastModifiedAt?: number;
  visibility?: string;
  lifecycleState?: string;
  content?: {
    media?: { id?: string; title?: string; altText?: string };
    multiImage?: { images?: { id?: string; altText?: string }[] };
    article?: { source?: string; title?: string; description?: string; thumbnail?: string };
    [field: string]: unknown;
  };
  reshareContext?: { parent?: string; root?: string };
  [field: string]: unknown;
}

export interface LinkedinPostsResponse {
  paging?: { start?: number; count?: number; total?: number; links?: { rel: string; href: string }[] };
  elements: LinkedinPost[];
}

/** Une image ou une vidéo. Ses adresses (`downloadUrl`, `thumbnail`) sont temporaires. */
export interface LinkedinAsset {
  downloadUrl?: string;
  thumbnail?: string;
  duration?: number;
  altText?: string;
  aspectRatioWidth?: number;
  aspectRatioHeight?: number;
  [field: string]: unknown;
}

export interface LinkedinSocialMetadata {
  reactionSummaries?: Record<string, { reactionType?: string; count?: number }>;
  commentsState?: string;
  commentSummary?: { count?: number; topLevelCount?: number };
  [field: string]: unknown;
}

/** La réponse d'un appel par lot : les éléments, les statuts et les erreurs, indexés par URN. */
export interface LinkedinBatch<T> {
  results: Record<string, T>;
  statuses: Record<string, unknown>;
  errors: Record<string, unknown>;
}

/** Ce que LinkedIn répond, appel par appel. Un champ est `null` quand LinkedIn a refusé l'appel. */
export interface LinkedinData {
  posts: LinkedinPostsResponse;
  images: LinkedinBatch<LinkedinAsset> | null;
  videos: LinkedinBatch<LinkedinAsset> | null;
  socialMetadata: LinkedinBatch<LinkedinSocialMetadata> | null;
}
