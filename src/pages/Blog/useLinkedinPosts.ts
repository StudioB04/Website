import { useEffect, useState } from "react";
import type { LinkedinPage } from "@/api/Linkedin";
import { reviveDates, usePageData } from "@/pageData";

const POSTS_URL = "/api/linkedin-posts";

/**
 * The posts loaded so far, one batch after the other, kept as long as the visitor stays on the site: coming back to the news page shows them again
 * without a new call. A new visit of the site (reloading the page) starts again with the first page, which the server wrote in the HTML.
 */
let loaded: LinkedinPage | undefined;

/** Forgets the posts loaded so far: for the tests, which share this module. */
export function forgetLinkedinPosts() {
  loaded = undefined;
}

async function load(from: number): Promise<LinkedinPage> {
  const response = await fetch(`${POSTS_URL}?from=${from}`);

  if (!response.ok) throw new Error(`${POSTS_URL} responded ${response.status}`);

  return JSON.parse(await response.text(), reviveDates) as LinkedinPage;
}

/**
 * The LinkedIn posts of the news page: a first batch, then another one each time the visitor asks for more with `loadMore`. The page never says how many posts it
 * wants: the server decides (`LINKEDIN_PAGE_SIZE`), and a value imported from the server code would carry it into the browser.
 * When arriving directly on the page, the first ones are in its HTML (`PageData`, read by the server: this is what search engines see).
 * Otherwise, they are requested from `/api/linkedin-posts`, like the following ones.
 */
export function useLinkedinPosts() {
  const { linkedinPosts } = usePageData();
  /** `undefined` while the first posts are loading, `null` when LinkedIn could not be read. */
  const [page, setPage] = useState<LinkedinPage | null | undefined>(loaded ?? linkedinPosts);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (page === undefined) {
      let ignore = false;

      load(0).then(
        first => {
          loaded = first;
          if (!ignore) setPage(first);
        },
        () => {
          if (!ignore) setPage(null);
        },
      );

      return () => {
        ignore = true;
      };
    }

    if (page) loaded = page;
  }, [page]);

  function loadMore() {
    if (!page || pending) return;

    setPending(true);
    setFailed(false);

    load(page.posts.length).then(
      more => {
        const known = new Set(page.posts.map(({ id }) => id));

        /** A post published since the last call moves the ranks: the posts already shown are not shown twice. */
        setPage({ posts: [...page.posts, ...more.posts.filter(({ id }) => !known.has(id))], meta: more.meta });
        setPending(false);
      },
      () => {
        setPending(false);
        setFailed(true);
      },
    );
  }

  return {
    /** Loading the first posts. */
    loading: page === undefined,
    posts: page?.posts ?? [],
    totalCount: page?.meta.totalCount ?? 0,
    /** Absent when all the posts are shown. */
    loadMore: page?.meta.hasNext ? loadMore : undefined,
    /** More posts are loading: the ones shown stay in place. */
    pending,
    /** The last request for more posts failed. */
    failed,
  };
}
