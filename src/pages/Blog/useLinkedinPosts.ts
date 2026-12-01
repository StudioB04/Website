import { useEffect, useReducer, useRef, useState } from "react";
import type { LinkedinData } from "@/linkedin";
import { usePageData } from "@/pageData";

/** Ce que le navigateur sait de la page de posts affichée, et de quoi en changer. */
interface LinkedinPostsPage {
  /** Ce que LinkedIn a répondu pour cette page : ses posts (`posts.elements`), et les images, vidéos et réactions indexées par URN. */
  data: LinkedinData;
  /** Numéro de la page affichée, à partir de 1, et nombre de pages. */
  number: number;
  pages: number;
  /** Rang du premier et du dernier post affichés, à partir de 1, et nombre total de posts. */
  first: number;
  last: number;
  total: number;
  /** Absent sur la première page. */
  previous?: () => void;
  /** Absent sur la dernière page. Ne fait rien tant qu'une page est en cours de chargement. */
  next?: () => void;
  /** La page suivante est en cours de chargement : la page affichée reste en place. */
  pending: boolean;
  /** La page suivante n'a pas pu être chargée. */
  failed: boolean;
}

export type LinkedinPostsState = { status: "loading" } | { status: "unavailable" } | ({ status: "ready" } & LinkedinPostsPage);

const POSTS_URL = "/api/linkedin-posts";

/** Les pages déjà chargées par la navigation interne, par rang de leur premier post : revenir sur la page ne les redemande pas. */
const loaded = new Map<number, LinkedinData>();

async function load(start: number, signal: AbortSignal): Promise<LinkedinData> {
  const response = await fetch(`${POSTS_URL}?start=${start}`, { signal });

  if (!response.ok) throw new Error(`${POSTS_URL} a répondu ${response.status}`);

  const data = (await response.json()) as LinkedinData | null;

  if (!data) throw new Error(`${POSTS_URL} n'a pas répondu de posts`);

  loaded.set(start, data);

  return data;
}

/**
 * Le rang du premier post de la page suivante : celui que LinkedIn donne dans le lien `next` (une page peut avoir moins de posts que demandé,
 * `start + count` en sauterait). Sans lien, `start + count` tant qu'il reste des posts. `undefined` sur la dernière page.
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
 * Les posts LinkedIn de la page Actualités, une page à la fois.
 * Arrivé directement sur la page, la première est dans son HTML (`PageData`, lue par le serveur : c'est ce que voient les moteurs de recherche).
 * Arrivé d'une autre page, elle est demandée à `/api/linkedin-posts`, comme les suivantes.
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
