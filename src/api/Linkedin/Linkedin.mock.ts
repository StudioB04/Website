/**
 * @fileoverview Fake posts for the tests, written with faker: never imported by the code of the site, which would carry faker.
 */

import { faker } from "@faker-js/faker";
import type { LinkedinPage, LinkedinPost } from "@/api/Linkedin";

/** A fake post, with a random identifier, author, text and date; `props` replaces them. */
export default function createLinkedinPostMock(props: Partial<LinkedinPost> = {}): LinkedinPost {
  return {
    id: `urn:li:share:${faker.string.numeric({ length: 19, allowLeadingZeros: false })}`,
    author: `urn:li:organization:${faker.string.numeric({ length: 8, allowLeadingZeros: false })}`,
    commentary: faker.lorem.paragraph(),
    createdAt: faker.date.recent({ days: 365 }).getTime(),
    ...props,
  };
}

/**
 * A page, as `getLinkedinPosts` gives it: `length` fake posts from the `from`th out of `totalCount` (25 by default), from the most recent to the oldest.
 * With `posts`, these are the posts of the page, and `totalCount` is where they end.
 */
export function createLinkedinPageMock({
  from = 0,
  length = 10,
  totalCount,
  posts,
}: { from?: number; length?: number; totalCount?: number; posts?: LinkedinPost[] } = {}): LinkedinPage {
  const total = totalCount ?? (posts ? from + posts.length : 25);
  const shown =
    posts ?? Array.from({ length: Math.max(0, Math.min(length, total - from)) }, () => createLinkedinPostMock()).sort((a, b) => b.createdAt - a.createdAt);

  return { posts: shown, meta: { totalCount: total, hasPrevious: from > 0, hasNext: from + length < total } };
}
