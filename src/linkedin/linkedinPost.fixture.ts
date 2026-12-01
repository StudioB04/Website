import type { LinkedinData, LinkedinPost } from "./Linkedin.type";

/** Un post comme LinkedIn l'envoie : seul l'identifiant est obligatoire. */
export function createLinkedinPost(fields: Partial<LinkedinPost> & Pick<LinkedinPost, "id">): LinkedinPost {
  return { author: "urn:li:organization:2414183", createdAt: Date.UTC(2026, 10, 24, 10, 30), ...fields };
}

/** Les réponses de LinkedIn pour ces posts. Les compléments sont à `null` tant que `fields` ne les donne pas. */
export function createLinkedinData(posts: LinkedinPost[], fields: Partial<Omit<LinkedinData, "posts">> = {}): LinkedinData {
  return { posts: { elements: posts }, images: null, videos: null, socialMetadata: null, ...fields };
}

/**
 * Une page de LinkedIn : `count` posts à partir du rang `start` sur `total`, avec les liens `prev` et `next` quand il y a des posts avant et
 * après. Les posts sont `urn:li:share:<rang>` (rangs à partir de 1), du plus récent au plus ancien, de texte `Post <rang>`.
 */
export function createLinkedinPage(start: number, count: number, total: number, fields: Partial<Omit<LinkedinData, "posts">> = {}): LinkedinData {
  const length = Math.max(0, Math.min(count, total - start));
  const elements = Array.from({ length }, (_, index) =>
    createLinkedinPost({
      id: `urn:li:share:${start + index + 1}`,
      commentary: `Post ${start + index + 1}`,
      createdAt: Date.UTC(2026, 10, 24, 10, 30) - (start + index) * 86_400_000,
    }),
  );
  const link = (rel: string, from: number) => ({
    rel,
    href: `/rest/posts?author=urn%3Ali%3Aorganization%3A2414183&count=${count}&q=author&sortBy=LAST_MODIFIED&start=${from}`,
  });
  const links = [...(start > 0 ? [link("prev", Math.max(0, start - count))] : []), ...(start + count < total ? [link("next", start + count)] : [])];

  return { posts: { paging: { start, count, total, links }, elements }, images: null, videos: null, socialMetadata: null, ...fields };
}
