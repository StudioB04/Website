/**
 * @fileoverview À n'importer que depuis le serveur (entry/server.tsx, donc au build) : le jeton LinkedIn est lu ici dans l'environnement
 * de Node, jamais dans `import.meta.env` ni dans une variable `VITE_…`, qui seraient copiées dans le code envoyé au navigateur.
 */

import { getAllLinkedinPosts } from "@/api";
import type { LinkedinPost } from "@/api";
import { BASE_URL } from "@/config";
import type { PageData } from "@/data";
import { localizeLinkedinMedia } from "./linkedinMedia";

/** Durée maximale de la lecture des posts et de leurs compléments (images, réactions, statistiques), en millisecondes. */
const LINKEDIN_TIMEOUT = 30_000;

/**
 * Les posts sont lus une seule fois par build : `render()` est appelée pour chaque adresse (français et anglais).
 */
let linkedinPosts: Promise<LinkedinPost[] | null> | undefined;

/**
 * Lit les posts de LinkedIn, avec leurs compléments.
 *
 * Un jeton absent ou refusé (il dure 60 jours) ne doit pas bloquer le déploiement : la page est générée sans posts, avec un
 * avertissement. De même, un complément refusé (images, réactions, statistiques) laisse les posts sans ce complément, avec un avertissement.
 *
 * Quand `SITE_OUTPUT_DIR` est défini (le script de pré-rendu y met le dossier du site publié), les images sont copiées dans le site : leurs
 * adresses LinkedIn expirent. Sans lui (serveur de développement, tests), les posts gardent les adresses de LinkedIn.
 */
async function readLinkedinPosts(): Promise<LinkedinPost[] | null> {
  const { LINKEDIN_ACCESS_TOKEN: accessToken, LINKEDIN_AUTHOR: author, SITE_OUTPUT_DIR: siteDirectory } = process.env;

  if (!accessToken || !author) {
    console.warn("Actualités : LINKEDIN_ACCESS_TOKEN ou LINKEDIN_AUTHOR manque, la page est générée sans posts.");
    return null;
  }

  const onWarning = (message: string) => console.warn(`Actualités : ${message}`);

  try {
    const posts = await getAllLinkedinPosts({ accessToken, author, signal: AbortSignal.timeout(LINKEDIN_TIMEOUT), onWarning });

    return siteDirectory ? await localizeLinkedinMedia(posts, { siteDirectory, baseUrl: BASE_URL, onWarning }) : posts;
  } catch (error) {
    console.warn(`Actualités : les posts LinkedIn n'ont pas pu être lus (${error instanceof Error ? error.message : String(error)}), la page est générée sans posts.`);
    return null;
  }
}

export function loadLinkedinPosts(): Promise<LinkedinPost[] | null> {
  return (linkedinPosts ??= readLinkedinPosts());
}

/** Les données dont la page `pageId` a besoin pour être pré-rendue (`null` : adresse sans page). */
export async function loadPageData(pageId: string | null): Promise<PageData> {
  return pageId === "blog" ? { linkedinPosts: await loadLinkedinPosts() } : {};
}

/**
 * Les fichiers JSON que le build publie à côté des pages, pour la navigation interne : adresse dans `dist/client` → contenu.
 * Sans posts (jeton absent ou refusé), le fichier existe quand même, avec une liste vide : le navigateur n'y cherche pas une adresse en 404.
 */
export async function getStaticData(): Promise<Record<string, unknown>> {
  return { "data/linkedin-posts.json": (await loadLinkedinPosts()) ?? [] };
}
