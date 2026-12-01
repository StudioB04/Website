/**
 * @fileoverview À n'importer que depuis le serveur (build). Les adresses d'images de LinkedIn expirent : le build télécharge donc chaque image
 * dans `dist/client` et remplace seulement ces adresses (`downloadUrl` des images, `thumbnail` des vidéos) par celles des copies.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { LinkedinAsset, LinkedinBatch, LinkedinData } from "@/api";

/** Dossier des images copiées, dans le site : `https://…/images/linkedin/image-C4E10AQ….jpg`. */
export const LINKEDIN_MEDIA_FOLDER = "images/linkedin";
export const LINKEDIN_MEDIA_TIMEOUT = 20_000;
export const LINKEDIN_MEDIA_CONCURRENCY = 6;

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif" };

export interface LocalizeLinkedinMediaOptions {
  /** Dossier du site publié (`dist/client`). */
  siteDirectory: string;
  /** Slash final compris : `/` à la racine, `/Website/` sur GitHub Pages. */
  baseUrl: string;
  onWarning?: (message: string) => void;
}

type Field = "downloadUrl" | "thumbnail";

/** `urn:li:image:C4E10AQ…` donne `image-C4E10AQ…` : l'URN, réduit aux caractères sûrs dans un nom de fichier et une adresse. */
const toName = (urn: string, field: Field) => `${urn.replace(/^urn:li:/, "").replace(/[^A-Za-z0-9_-]+/g, "-")}${field === "thumbnail" ? "-thumbnail" : ""}`;

/** Sans le jeton LinkedIn : l'adresse est signée. Refuse tout ce qui n'est pas du HTTPS ou une image courante (le SVG est exclu). */
async function download(name: string, url: string, directory: string): Promise<string> {
  if (new URL(url).protocol !== "https:") throw new Error("adresse non sécurisée");

  const response = await fetch(url, { signal: AbortSignal.timeout(LINKEDIN_MEDIA_TIMEOUT) });
  if (!response.ok) throw new Error(`réponse ${response.status}`);

  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!EXTENSIONS[type]) throw new Error(`type de fichier inattendu (${type || "inconnu"})`);

  const file = `${name}.${EXTENSIONS[type]}`;
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, file), Buffer.from(await response.arrayBuffer()));

  return file;
}

/**
 * Une image qui n'a pas pu être copiée perd son adresse plutôt que de garder une adresse qui expirera. Ne lève jamais d'erreur pour une image,
 * et ne modifie pas les données reçues.
 */
export async function localizeLinkedinMedia(data: LinkedinData, { siteDirectory, baseUrl, onWarning }: LocalizeLinkedinMediaOptions): Promise<LinkedinData> {
  const directory = join(siteDirectory, LINKEDIN_MEDIA_FOLDER);
  const sources = (batch: LinkedinBatch<LinkedinAsset> | null, field: Field) =>
    Object.entries(batch?.results ?? {}).flatMap(([urn, asset]) => (asset[field] ? [{ name: toName(urn, field), url: asset[field] }] : []));

  const pending = [...sources(data.images, "downloadUrl"), ...sources(data.videos, "thumbnail")];
  const local = new Map<string, string>();
  const failures: string[] = [];

  while (pending.length > 0) {
    await Promise.all(
      pending.splice(0, LINKEDIN_MEDIA_CONCURRENCY).map(async ({ name, url }) => {
        try {
          local.set(name, `${baseUrl}${LINKEDIN_MEDIA_FOLDER}/${await download(name, url, directory)}`);
        } catch (error) {
          failures.push(`${name} : ${error instanceof Error ? error.message : String(error)}`);
        }
      }),
    );
  }

  if (failures.length > 0)
    onWarning?.(`${failures.length} image(s) n'ont pas pu être copiées dans le site, elles s'afficheront sans image (${failures.join(" ; ")}).`);

  const replace = (batch: LinkedinBatch<LinkedinAsset> | null, field: Field) =>
    batch && {
      ...batch,
      results: Object.fromEntries(
        Object.entries(batch.results).map(([urn, asset]) => [urn, asset[field] ? { ...asset, [field]: local.get(toName(urn, field)) } : asset]),
      ),
    };

  return { ...data, images: replace(data.images, "downloadUrl"), videos: replace(data.videos, "thumbnail") };
}
