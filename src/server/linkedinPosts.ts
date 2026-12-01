/**
 * @fileoverview À n'importer que depuis le serveur : le jeton LinkedIn est lu ici dans l'environnement de Node, jamais dans `import.meta.env`
 * ni dans une variable `VITE_…`, qui seraient copiées dans le code envoyé au navigateur.
 */

import { getLinkedinPosts, LINKEDIN_DEFAULT_COUNT } from "@/linkedin";
import type { LinkedinData } from "@/linkedin";

const LINKEDIN_TIMEOUT = 30_000;

/** Une page lue est gardée 5 minutes, comme le CDN garde la réponse : le quota de LinkedIn est celui du site, pas celui de chaque visiteur. */
const KEEP_SUCCESS = 5 * 60_000;

/** Un échec est gardé moins longtemps : un jeton refusé ne doit pas être redemandé à chaque visiteur, mais un incident passager doit passer vite. */
const KEEP_FAILURE = 60_000;

/** Les pages sont demandées par `start` : sans limite, des adresses toutes différentes rempliraient la mémoire de l'instance. */
const MAX_PAGES = 20;

export interface LinkedinPage {
  /** Rang du premier post (0 pour le plus récent). */
  start?: number;
  count?: number;
}

interface Entry {
  data: Promise<LinkedinData | null>;
  expires: number;
}

const pages = new Map<string, Entry>();

/**
 * Un jeton absent ou refusé (il dure 60 jours) ne fait pas échouer la page : elle est rendue sans posts, avec un avertissement. Un
 * complément refusé (images, réactions) laisse les posts sans lui.
 */
async function read({ start = 0, count = LINKEDIN_DEFAULT_COUNT }: LinkedinPage): Promise<LinkedinData | null> {
  const { LINKEDIN_ACCESS_TOKEN: accessToken, LINKEDIN_AUTHOR: author } = process.env;

  if (!accessToken || !author) {
    console.warn("Actualités : LINKEDIN_ACCESS_TOKEN ou LINKEDIN_AUTHOR manque, la page est rendue sans posts.");
    return null;
  }

  try {
    return await getLinkedinPosts({
      accessToken,
      author,
      start,
      count,
      signal: AbortSignal.timeout(LINKEDIN_TIMEOUT),
      onWarning: message => console.warn(`Actualités : ${message}`),
    });
  } catch (error) {
    console.warn(`Actualités : les posts LinkedIn n'ont pas pu être lus (${error instanceof Error ? error.message : String(error)}).`);
    return null;
  }
}

/**
 * Une page de posts LinkedIn, ou `null` quand ils n'ont pas pu être lus. Les appels qui arrivent pendant la lecture, ou peu après, partagent
 * la même réponse : sur Netlify une instance de la fonction dure parfois des heures, et ses posts ne doivent pas rester ceux de son démarrage.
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
