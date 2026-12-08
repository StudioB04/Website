/** The post that a repost shows, ready to be shown like a `LinkedinPost`. */
export interface LinkedinOriginalPost {
  /** Who wrote the post: a page or a member. */
  author: {
    name: string;
    /** The address of its logo (a page) or of its profile picture (a member). Absent when LinkedIn gives none. */
    image?: string;
  };
  /** The text, written like the text of a `LinkedinPost`. Empty when the post has no text. */
  text: string;
  /** The image of the post, found like the image of a `LinkedinPost`. Absent when the post has none. */
  image?: { url: string; alt: string };
}

/** A post, ready to be shown: `getLinkedinPosts` does all the work of reading what LinkedIn sends. */
export interface LinkedinPost {
  id: string;
  /** From the content of the post: a repost of another post, a video, one or several images, only text, or something else (link, document, poll…). */
  type: "text" | "image" | "video" | "repost" | "other";
  /** When the post was published (`publishedAt`, else `createdAt` of LinkedIn). */
  createdAt: Date;
  /** The image of the post: its first image, or the thumbnail of its video or of its link. Absent when the post has none. */
  image?: { url: string; alt: string };
  /** The text as a reader sees it on LinkedIn, hashtags included (`#Salon`), its addresses written as Markdown links that open in a new tab (`[url](!!url)`). Empty when the post has no text. */
  text: string;
  /** The hashtags of the text, `#` included, each once. */
  hashtags: string[];
  /** The address of the post on LinkedIn. */
  linkToPost: string;
  /** The post that the repost shows (the first one of the chain of reshares). Absent for the other types, and when LinkedIn does not let the token read it or its author. */
  originalPost?: LinkedinOriginalPost;
}

/** A post as LinkedIn sends it: what `getLinkedinPosts` reads, and turns into a `LinkedinPost`. */
export interface LinkedinApiPost {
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

export interface LinkedinAsset {
  downloadUrl?: string;
  thumbnail?: string;
  altText?: string;
}

/** What LinkedIn tells of a page that is not administered by the token: only its name and its logo (an image URN of the legacy form, `urn:li:digitalmediaAsset:…`). */
export interface LinkedinApiOrganization {
  localizedName?: string;
  logoV2?: { cropped?: string; original?: string };
}

/** What LinkedIn tells of a member: the first name, the last name and the profile picture (an image URN of the legacy form, `urn:li:digitalmediaAsset:…`). */
export interface LinkedinApiPerson {
  localizedFirstName?: string;
  localizedLastName?: string;
  profilePicture?: { displayImage?: string };
}

/** The author of an original post, as `getLinkedinPosts` keeps it until the pictures are known. */
export interface LinkedinAuthor {
  name: string;
  /** The URN of its logo or of its profile picture, written as an image (`urn:li:image:…`). */
  imageUrn?: string;
}
