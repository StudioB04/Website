/**
 * @fileoverview Fake posts for the tests, written with faker: never imported by the code of the site, which would carry faker.
 */

import type { LinkedinOriginalPost, LinkedinPage, LinkedinPost } from "@/api/Linkedin";
import { faker } from "@faker-js/faker";

/** A fake original post, as `getLinkedinPosts` gives it for a repost, with a random page, logo and text, and no image; `props` replaces them. */
export function createLinkedinOriginalPostMock(props: Partial<LinkedinOriginalPost> = {}): LinkedinOriginalPost {
  return {
    author: { name: faker.company.name(), image: faker.image.avatar() },
    text: faker.lorem.paragraph(),
    ...props,
  };
}

/**
 * A fake post, as `getLinkedinPosts` gives it, with a random identifier, date, text and hashtags (written at the end of the text); `props` replaces them.
 * A post of the type `repost` shows a fake original post.
 */
export default function createLinkedinPostMock(props: Partial<LinkedinPost> = {}): LinkedinPost {
  const id = props.id ?? `urn:li:share:${faker.string.numeric({ length: 19, allowLeadingZeros: false })}`;
  const hashtags = faker.helpers.uniqueArray(() => `#${faker.lorem.word()}`, faker.number.int({ min: 0, max: 3 }));

  return {
    id,
    type: "text",
    createdAt: faker.date.recent({ days: 365 }),
    text: [faker.lorem.paragraph(), ...hashtags].join(" "),
    hashtags,
    linkToPost: `https://www.linkedin.com/feed/update/${id}/`,
    ...(props.type === "repost" ? { originalPost: createLinkedinOriginalPostMock() } : {}),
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
    posts ??
    Array.from({ length: Math.max(0, Math.min(length, total - from)) }, () => createLinkedinPostMock()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );

  return { posts: shown, meta: { totalCount: total, hasPrevious: from > 0, hasNext: from + length < total } };
}
