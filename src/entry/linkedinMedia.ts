/**
 * @fileoverview À n'importer que depuis le serveur (build) : copie dans le site les images des posts LinkedIn.
 *
 * LinkedIn ne donne que des adresses temporaires, qui expirent : une page publiée avec elles perdrait ses images après quelques jours.
 * Le build télécharge donc chaque image dans `dist/client`, et les posts pointent vers ces copies.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getLinkedinPostImages, mapLinkedinPostImages } from "@/api";
import type { LinkedinPost } from "@/api";

/** Dossier des images copiées, dans le site : `https://…/images/linkedin/image-C4E10AQ….jpg`. */
export const LINKEDIN_MEDIA_FOLDER = "images/linkedin";

/** Durée maximale du téléchargement d'une image, en millisecondes. */
export const LINKEDIN_MEDIA_TIMEOUT = 20_000;

/** Nombre d'images téléchargées en même temps. */
export const LINKEDIN_MEDIA_CONCURRENCY = 6;

/** Nombre d'images nommées dans l'avertissement : au-delà, le message ne dirait plus rien de plus. */
const MAX_NAMED_FAILURES = 3;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
};

export interface LocalizeLinkedinMediaOptions {
  /** Dossier du site publié (`dist/client`) : les images sont copiées dans son sous-dossier {@link LINKEDIN_MEDIA_FOLDER}. */
  siteDirectory: string;
  /** Début de l'adresse publique du site, slash final compris : `/` à la racine, `/Website/` sur GitHub Pages. */
  baseUrl: string;
  /** Reçoit un message quand des images n'ont pas pu être copiées. */
  onWarning?: (message: string) => void;
}

/**
 * Le nom du fichier d'une image : son URN, réduit aux caractères sûrs dans un nom de fichier et une adresse.
 *
 * @param id URN de l'image, par exemple `urn:li:image:C4E10AQFn10iWtKexVA`.
 * @param extension Extension du fichier, sans le point.
 * @returns `image-C4E10AQFn10iWtKexVA.jpg`.
 */
function toFileName(id: string, extension: string): string {
  return `${id.replace(/^urn:li:/, "").replace(/[^A-Za-z0-9_-]+/g, "-")}.${extension}`;
}

/**
 * Télécharge une image dans le dossier du site.
 *
 * La requête ne porte pas le jeton LinkedIn : l'adresse est signée, et le jeton n'a rien à faire chez le serveur d'images.
 *
 * @param id URN de l'image, dont le nom du fichier est tiré.
 * @param url Adresse temporaire de l'image, donnée par LinkedIn.
 * @param directory Dossier où écrire le fichier, créé s'il n'existe pas.
 * @returns Le nom du fichier écrit.
 * @throws {Error} Quand l'adresse n'est pas en HTTPS, que le serveur refuse, ou que le fichier n'est pas une image courante.
 */
async function downloadImage(id: string, url: string, directory: string): Promise<string> {
  if (new URL(url).protocol !== "https:") throw new Error("adresse non sécurisée");

  const response = await fetch(url, { signal: AbortSignal.timeout(LINKEDIN_MEDIA_TIMEOUT) });
  if (!response.ok) throw new Error(`réponse ${response.status}`);

  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  const extension = EXTENSIONS[type];
  if (!extension) throw new Error(`type de fichier inattendu (${type || "inconnu"})`);

  const file = toFileName(id, extension);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, file), Buffer.from(await response.arrayBuffer()));

  return file;
}

/**
 * Copie dans le site les images des posts, et fait pointer les posts vers ces copies.
 *
 * Une image qui n'a pas pu être copiée perd son adresse (`url` à `null`), plutôt que de garder une adresse qui expirera : la page
 * s'affiche sans elle. Les images sans adresse restent telles quelles. Cette fonction ne lève jamais d'erreur pour une image.
 *
 * @param posts Les posts, avec les adresses temporaires de LinkedIn.
 * @returns Les mêmes posts, dont les images pointent vers `{baseUrl}images/linkedin/…`. Les posts reçus ne sont pas modifiés.
 */
export async function localizeLinkedinMedia(posts: LinkedinPost[], { siteDirectory, baseUrl, onWarning }: LocalizeLinkedinMediaOptions): Promise<LinkedinPost[]> {
  const remote = new Map<string, string>();
  for (const { id, url } of posts.flatMap(getLinkedinPostImages)) {
    if (url) remote.set(id, url);
  }

  const directory = join(siteDirectory, LINKEDIN_MEDIA_FOLDER);
  const local = new Map<string, string>();
  const failures: string[] = [];
  const pending = [...remote];

  while (pending.length > 0) {
    await Promise.all(
      pending.splice(0, LINKEDIN_MEDIA_CONCURRENCY).map(async ([id, url]) => {
        try {
          local.set(id, `${baseUrl}${LINKEDIN_MEDIA_FOLDER}/${await downloadImage(id, url, directory)}`);
        } catch (error) {
          failures.push(`${id} : ${error instanceof Error ? error.message : String(error)}`);
        }
      }),
    );
  }

  if (failures.length > 0) {
    const named = failures.slice(0, MAX_NAMED_FAILURES).join(" ; ");
    const others = failures.length > MAX_NAMED_FAILURES ? ` ; et ${failures.length - MAX_NAMED_FAILURES} autre(s)` : "";
    onWarning?.(`${failures.length} image(s) n'ont pas pu être copiées dans le site, elles s'afficheront sans image (${named}${others}).`);
  }

  return posts.map(post => mapLinkedinPostImages(post, image => ({ ...image, url: local.get(image.id) ?? null })));
}
