import { useEffect, useReducer, useRef, useState } from "react";
import type { LinkedinData } from "@/linkedin";
import { usePageData } from "@/pageData";

/** What the browser knows about the displayed page of posts, and how to change it. */
interface LinkedinPostsPage {
  /** What LinkedIn answered for this page: its posts (`posts.elements`), and the images, videos and reactions indexed by URN. */
  data: LinkedinData;
  /** Number of the displayed page, from 1, and number of pages. */
  number: number;
  pages: number;
  /** Rank of the first and last displayed posts, from 1, and total number of posts. */
  first: number;
  last: number;
  total: number;
  /** Absent on the first page. */
  previous?: () => void;
  /** Absent on the last page. Does nothing while a page is loading. */
  next?: () => void;
  /** The next page is loading: the displayed page stays in place. */
  pending: boolean;
  /** The next page could not be loaded. */
  failed: boolean;
}

export type LinkedinPostsState = { status: "loading" } | { status: "unavailable" } | ({ status: "ready" } & LinkedinPostsPage);

const POSTS_URL = "/api/linkedin-posts";

/** The pages already loaded by in-app navigation, by rank of their first post: going back to a page does not request them again. */
const loaded = new Map<number, LinkedinData>();

async function load(start: number, signal: AbortSignal): Promise<LinkedinData> {
  const response = await fetch(`${POSTS_URL}?start=${start}`, { signal });

  if (!response.ok) throw new Error(`${POSTS_URL} responded ${response.status}`);

  const data = (await response.json()) as LinkedinData | null;

  if (!data) throw new Error(`${POSTS_URL} returned no posts`);

  loaded.set(start, data);

  return data;
}

/**
 * The rank of the first post of the next page: the one LinkedIn gives in the `next` link (a page may have fewer posts than requested,
 * `start + count` would skip some). Without a link, `start + count` as long as posts remain. `undefined` on the last page.
 */
function getNextStart({ posts: { elements, paging } }: LinkedinData): number | undefined {
  const href = paging?.links?.find(({ rel }) => rel === "next")?.href;

  if (href) {
    const start = new URL(href, "https://api.linkedin.com").searchParams.get("start");

    return start !== null && /^\d+$/.test(start) ? Number(start) : undefined;
  }

  if (paging?.links) return undefined;

  const { start = 0, count = elements.length, total = 0 } = paging ?? {};

  return start + count < total ? start + count : undefined;
}

/**
 * The LinkedIn posts of the news page, one page at a time.
 * When arriving directly on the page, the first one is in its HTML (`PageData`, read by the server: this is what search engines see).
 * When arriving from another page, it is requested from `/api/linkedin-posts`, like the following ones.
 */
export function useLinkedinPosts(): LinkedinPostsState {
  const { linkedinPosts } = usePageData();
  const [starts, setStarts] = useState([0]);
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const request = useRef<AbortController | null>(null);

  const start = starts[index];
  const data = start === 0 && linkedinPosts !== undefined ? linkedinPosts : loaded.get(start);
  const needsFirstPage = linkedinPosts === undefined && !loaded.has(0);

  useEffect(() => {
    if (!needsFirstPage) return;

    const controller = new AbortController();

    load(0, controller.signal).then(rerender, () => {
      if (!controller.signal.aborted) setUnavailable(true);
    });

    return () => controller.abort();
  }, [needsFirstPage]);

  useEffect(() => () => request.current?.abort(), []);

  if (unavailable || data === null) return { status: "unavailable" };
  if (!data) return { status: "loading" };

  const { elements, paging } = data.posts;
  const nextStart = getNextStart(data);
  const number = index + 1;
  const total = paging?.total ?? start + elements.length;
  const perPage = paging?.count || elements.length || 1;

  function previous() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setFailed(false);
    setIndex(index - 1);
  }

  function next() {
    if (request.current || nextStart === undefined) return;

    if (starts[number] === nextStart) {
      setIndex(number);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setFailed(false);

    load(nextStart, controller.signal).then(
      () => {
        request.current = null;
        setStarts([...starts.slice(0, number), nextStart]);
        setIndex(number);
        setPending(false);
      },
      () => {
        if (controller.signal.aborted) return;
        request.current = null;
        setPending(false);
        setFailed(true);
      },
    );
  }

  return {
    status: "ready",
    data,
    number,
    pages: Math.max(number, Math.ceil(total / perPage)),
    first: start + 1,
    last: start + elements.length,
    total,
    previous: index > 0 ? previous : undefined,
    next: nextStart === undefined ? undefined : next,
    pending,
    failed,
  };
}
