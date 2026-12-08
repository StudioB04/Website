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
  /** Added by `getLinkedinPosts`: its image, the first one of its images, or the thumbnail of its link or of its video. Absent when LinkedIn gives none. */
  image?: { src: string; alt: string };
  [field: string]: unknown;
}

export interface LinkedinMeta {
  /** Number of posts of the author, all pages together. */
  totalCount: number;
  hasPrevious: boolean;
  hasNext: boolean;
}

/** A page of posts, from the most recently modified to the oldest. */
export interface LinkedinPage {
  posts: LinkedinPost[];
  meta: LinkedinMeta;
}
