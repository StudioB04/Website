import { useEffect, useState } from "react";
import type { LinkedinData, LinkedinPost } from "@/api";
import { BASE_URL } from "@/config";
import { usePageData } from "@/data";

/** `posts` sont les posts de LinkedIn tels quels (`elements`) ; `images`, `videos` et `socialMetadata` sont ses autres réponses, indexées par URN. */
export type LinkedinPostsState = { status: "loading" } | ({ status: "ready"; posts: LinkedinPost[] } & Omit<LinkedinData, "posts">) | { status: "unavailable" };

// Les posts déjà chargés par la navigation interne : revenir sur la page ne les redemande pas.
let loaded: LinkedinData | undefined;

const ready = ({ posts, ...rest }: LinkedinData): LinkedinPostsState => ({ status: "ready", posts: posts.elements, ...rest });

/**
 * Les posts LinkedIn de la page Actualités.
 * Arrivé directement sur la page, ils sont dans son HTML (`PageData`, lus au build : c'est ce que voient les moteurs de recherche).
 * Arrivé d'une autre page, ils sont chargés dans `data/linkedin-posts.json`, que le build écrit à côté des pages.
 */
export function useLinkedinPosts(): LinkedinPostsState {
  const { linkedinPosts } = usePageData();
  const [fetched, setFetched] = useState<LinkedinPostsState>(loaded ? ready(loaded) : { status: "loading" });
  const needsFetch = linkedinPosts === undefined && fetched.status === "loading";

  useEffect(() => {
    if (!needsFetch) return;

    const controller = new AbortController();

    fetch(`${BASE_URL}data/linkedin-posts.json`, { signal: controller.signal })
      .then(response => (response.ok ? (response.json() as Promise<LinkedinData | null>) : Promise.reject(new Error(String(response.status)))))
      .then(data => {
        loaded = data ?? undefined;
        setFetched(data ? ready(data) : { status: "unavailable" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFetched({ status: "unavailable" });
      });

    return () => controller.abort();
  }, [needsFetch]);

  if (linkedinPosts === null) return { status: "unavailable" };
  if (linkedinPosts) return ready(linkedinPosts);

  return fetched;
}
