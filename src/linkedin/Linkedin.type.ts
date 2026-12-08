/**
 * @fileoverview The types of what LinkedIn sends, under its own names (dates in milliseconds, `commentary`…). They describe the useful fields;
 * the ones they do not name are still there (`[field: string]: unknown`).
 */

export interface LinkedinRequestOptions {
  accessToken: string;
  version?: string;
  signal?: AbortSignal;
}

export interface LinkedinPostsOptions extends LinkedinRequestOptions {
  /** `urn:li:organization:123456` for a page, `urn:li:person:…` for a member. */
  author: string;
  /** Rank of the first post. */
  start?: number;
  /** From 1 to 100. */
  count?: number;
  /** Receives a message when LinkedIn refuses one of the supplementary calls (images, videos, reactions). */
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

/** An image or a video. Its URLs (`downloadUrl`, `thumbnail`) are temporary. */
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

/** The response of a batch call: the elements, the statuses and the errors, indexed by URN. */
export interface LinkedinBatch<T> {
  results: Record<string, T>;
  statuses: Record<string, unknown>;
  errors: Record<string, unknown>;
}

/** What LinkedIn answers, call by call. A field is `null` when LinkedIn refused the call. */
export interface LinkedinData {
  posts: LinkedinPostsResponse;
  images: LinkedinBatch<LinkedinAsset> | null;
  videos: LinkedinBatch<LinkedinAsset> | null;
  socialMetadata: LinkedinBatch<LinkedinSocialMetadata> | null;
}
