import type { LinkedinData, LinkedinPost } from "./Linkedin.type";

/** A post as LinkedIn sends it: only the identifier is required. */
export function createLinkedinPost(fields: Partial<LinkedinPost> & Pick<LinkedinPost, "id">): LinkedinPost {
  return { author: "urn:li:organization:2414183", createdAt: Date.UTC(2026, 10, 24, 10, 30), ...fields };
}

/** LinkedIn's responses for these posts. The supplements are `null` unless `fields` provides them. */
export function createLinkedinData(posts: LinkedinPost[], fields: Partial<Omit<LinkedinData, "posts">> = {}): LinkedinData {
  return { posts: { elements: posts }, images: null, videos: null, socialMetadata: null, ...fields };
}

/**
 * A LinkedIn page: `count` posts starting at rank `start` out of `total`, with `prev` and `next` links when there are posts before and
 * after. The posts are `urn:li:share:<rank>` (ranks from 1), from the most recent to the oldest, with the text `Post <rank>`.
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
