import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

interface RenderResult {
  html: string;
  head: string;
  data: string;
  locale: string;
}

interface ServerEntry {
  render: (url: string) => Promise<RenderResult>;
  getAllRoutes: () => { path: string }[];
  getStaticData: () => Promise<Record<string, unknown>>;
  SITE_URL: string;
  NOINDEX: boolean;
}

const root = resolve(import.meta.dirname, "..");
const clientDir = join(root, "dist", "client");
const serverEntry = join(root, "dist", "server", "server.js");

/**
 * Le dossier du site publié, que le code serveur lit pour copier les images des posts LinkedIn dans le site (leurs adresses LinkedIn
 * expirent). À définir avant le premier `render()`.
 */
process.env.SITE_OUTPUT_DIR = clientDir;

const { render, getAllRoutes, getStaticData, NOINDEX, SITE_URL } = (await import(pathToFileURL(serverEntry).href)) as ServerEntry;
const template = await readFile(join(clientDir, "index.html"), "utf-8");

/**
 * Les remplacements sont des fonctions : avec une chaîne, `$&` ou `$'` dans un texte (un post LinkedIn, un prix) seraient interprétés par `replace`.
 */
function fillTemplate({ html, head, data, locale }: RenderResult): string {
  return template
    .replace('<html lang="fr">', `<html lang="${locale}">`)
    .replace("<!--app-head-->", () => head)
    .replace("<!--app-html-->", () => html)
    .replace("<!--app-data-->", () => data);
}

async function writePage(file: string, content: string) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content, "utf-8");
}

const routes = getAllRoutes();

for (const { path } of routes) {
  const file = join(clientDir, path, "index.html");
  await writePage(file, fillTemplate(await render(path)));
  console.log(`✓ ${path}`);
}

await writePage(join(clientDir, "404.html"), fillTemplate(await render("/404/")));
console.log("✓ /404.html");

/**
 * Les données que la navigation interne charge à la demande (la page d'arrivée, elle, les porte dans son HTML).
 */
for (const [file, content] of Object.entries(await getStaticData())) {
  await writePage(join(clientDir, file), JSON.stringify(content));
  console.log(`✓ ${file}`);
}

if (NOINDEX) {
  /**
   * Préprod : pas de sitemap, et pas de `Disallow` (sinon la balise noindex ne serait jamais lue).
   */
  await writePage(join(clientDir, "robots.txt"), "User-agent: *\nAllow: /\n");
  console.log("✓ robots.txt (préprod, noindex)");
} else {
  const today = new Date().toISOString().slice(0, 10);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map(({ path }) => `  <url><loc>${SITE_URL}${path}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`;
  await writePage(join(clientDir, "sitemap.xml"), sitemap);
  await writePage(join(clientDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  console.log("✓ sitemap.xml, robots.txt");
}

await rm(join(root, "dist", "server"), { recursive: true, force: true });
