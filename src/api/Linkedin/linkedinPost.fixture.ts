import type { LinkedinData, LinkedinPost } from "./Linlkedin.type";

/** Un post comme LinkedIn l'envoie : seul l'identifiant est obligatoire. */
export function createLinkedinPost(fields: Partial<LinkedinPost> & Pick<LinkedinPost, "id">): LinkedinPost {
  return { author: "urn:li:organization:2414183", createdAt: Date.UTC(2026, 10, 24, 10, 30), ...fields };
}

/** Les réponses de LinkedIn pour ces posts. Les compléments sont à `null` tant que `fields` ne les donne pas. */
export function createLinkedinData(posts: LinkedinPost[], fields: Partial<Omit<LinkedinData, "posts">> = {}): LinkedinData {
  return { posts: { elements: posts }, images: null, videos: null, socialMetadata: null, ...fields };
}
