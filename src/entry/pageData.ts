import { getAllLinkedinPosts } from "@/api";
import type { LinkedinPost } from "@/api";
import type { PageData } from "@/data";

// À n'importer que depuis le serveur (entry/server.tsx, donc au build) : le jeton LinkedIn est lu ici dans l'environnement de Node,
// jamais dans `import.meta.env` ni dans une variable `VITE_…`, qui seraient copiées dans le code envoyé au navigateur.
const LINKEDIN_TIMEOUT = 15_000;

// Les posts sont lus une seule fois par build : `render()` est appelée pour chaque adresse (français et anglais).
let linkedinPosts: Promise<LinkedinPost[] | null> | undefined;

// Un jeton absent ou refusé (il dure 60 jours) ne doit pas bloquer le déploiement : la page est générée sans posts, avec un avertissement.
async function readLinkedinPosts(): Promise<LinkedinPost[] | null> {
  const { LINKEDIN_ACCESS_TOKEN: accessToken, LINKEDIN_AUTHOR: author } = process.env;

  if (!accessToken || !author) {
    console.warn("Actualités : LINKEDIN_ACCESS_TOKEN ou LINKEDIN_AUTHOR manque, la page est générée sans posts.");
    return null;
  }

  try {
    return await getAllLinkedinPosts({ accessToken, author, signal: AbortSignal.timeout(LINKEDIN_TIMEOUT) });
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
