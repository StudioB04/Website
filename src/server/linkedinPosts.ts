/**
 * @fileoverview To import from the server only: the LinkedIn token is read here from Node's environment, never from `import.meta.env`
 * nor from a `VITE_…` variable, which would be copied into the code sent to the browser.
 */

import { getLinkedinPosts, LINKEDIN_DEFAULT_COUNT } from "@/linkedin";
import type { LinkedinData } from "@/linkedin";

const LINKEDIN_TIMEOUT = 30_000;

/** A page read is kept for 5 minutes, like the CDN keeps the response: the LinkedIn quota is the site's, not that of each visitor. */
const KEEP_SUCCESS = 5 * 60_000;

/** A failure is kept for less time: a refused token must not be requested again for every visitor, but a passing incident should clear quickly. */
const KEEP_FAILURE = 60_000;

/** The pages are requested by `start`: without a limit, all-different addresses would fill the memory of the instance. */
const MAX_PAGES = 20;

export interface LinkedinPage {
  /** Rank of the first post (0 for the most recent). */
  start?: number;
  count?: number;
}

interface Entry {
  data: Promise<LinkedinData | null>;
  expires: number;
}

const pages = new Map<string, Entry>();

/**
 * A missing or refused token (it lasts 60 days) does not make the page fail: it is rendered without posts, with a warning. A
 * refused supplement (images, reactions) leaves the posts without it.
 */
async function read({ start = 0, count = LINKEDIN_DEFAULT_COUNT }: LinkedinPage): Promise<LinkedinData | null> {
  const { LINKEDIN_ACCESS_TOKEN: accessToken, LINKEDIN_AUTHOR: author } = process.env;

  if (!accessToken || !author) {
    console.warn("News: LINKEDIN_ACCESS_TOKEN or LINKEDIN_AUTHOR is missing, the page is rendered without posts.");
    return null;
  }

  try {
    return await getLinkedinPosts({
      accessToken,
      author,
      start,
      count,
      signal: AbortSignal.timeout(LINKEDIN_TIMEOUT),
      onWarning: message => console.warn(`News: ${message}`),
    });
  } catch (error) {
    console.warn(`News: the LinkedIn posts could not be read (${error instanceof Error ? error.message : String(error)}).`);
    return null;
  }
}

/**
 * A page of LinkedIn posts, or `null` when they could not be read. Calls that arrive during the read, or shortly after, share
 * the same response: on Netlify a function instance sometimes lasts hours, and its posts must not stay those of its startup.
 */
export function loadLinkedinPosts(page: LinkedinPage = {}): Promise<LinkedinData | null> {
  const { start = 0, count = LINKEDIN_DEFAULT_COUNT } = page;
  const key = `${start}:${count}`;
  const kept = pages.get(key);

  if (kept && kept.expires > Date.now()) return kept.data;

  const entry: Entry = { data: read(page), expires: Number.POSITIVE_INFINITY };

  pages.delete(key);
  pages.set(key, entry);

  if (pages.size > MAX_PAGES) pages.delete(pages.keys().next().value as string);

  void entry.data.then(data => {
    entry.expires = Date.now() + (data ? KEEP_SUCCESS : KEEP_FAILURE);
  });

  return entry.data;
}
