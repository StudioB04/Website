import { isRunnableDevEnvironment, loadEnv } from "vite";
import type { Connect, Plugin, ViteDevServer } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";

type PageDataModule = typeof import("../src/entry/pageData");

const PAGE_DATA_MODULE = "/src/entry/pageData.ts";
const DATA_FOLDER = "data/";
const SERVER_ENV_PREFIX = "LINKEDIN_";

/**
 * Lit dans les fichiers `.env*` les variables que le serveur lit lui-même dans `process.env`, comme `npm run prerender` le fait avec `--env-file`.
 * Seules celles préfixées `LINKEDIN_` : Vite ne copie dans le navigateur que les `VITE_…`, le jeton n'y arrive donc jamais.
 * Une variable déjà définie dans le shell est conservée.
 */
export function loadServerEnv(mode: string, envDir: string): void {
  for (const [name, value] of Object.entries(loadEnv(mode, envDir, SERVER_ENV_PREFIX))) {
    process.env[name] ??= value;
  }
}

/**
 * Sert les fichiers `data/….json` que le build écrit à côté des pages (`getStaticData()`), car `npm run dev` ne pré-rend rien :
 * sans eux, la page Actualités chargée depuis une autre page, ou en rechargeant la page, n'y trouverait que le HTML de l'application.
 * Les adresses qui ne sont pas un de ces fichiers passent au reste du serveur.
 */
export function pageDataMiddleware(server: ViteDevServer) {
  const { base } = server.config;

  return async (request: IncomingMessage, response: ServerResponse, next: Connect.NextFunction): Promise<void> => {
    const [pathname = ""] = (request.url ?? "").split("?", 1);
    const file = pathname.startsWith(base) ? pathname.slice(base.length) : "";

    if (!file.startsWith(DATA_FOLDER) || !file.endsWith(".json")) {
      next();
      return;
    }

    try {
      const environment = server.environments.ssr;

      if (!isRunnableDevEnvironment(environment)) {
        next();
        return;
      }

      const { getStaticData } = await environment.runner.import<PageDataModule>(PAGE_DATA_MODULE);
      const data = await getStaticData();

      if (!Object.hasOwn(data, file)) {
        next();
        return;
      }

      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(data[file]));
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Pour `npm run dev` seulement (ni build, ni preview, ni tests) : les posts LinkedIn sont lus au premier besoin, une seule fois par lancement
 * du serveur. Après avoir changé le jeton dans `.env.local`, relancer `npm run dev`.
 */
export function pageDataPlugin(): Plugin {
  return {
    name: "studiob04:page-data",
    apply: (_config, { command, mode }) => command === "serve" && mode === "development",
    configResolved(config) {
      loadServerEnv(config.mode, config.envDir || config.root);
    },
    configureServer(server) {
      server.middlewares.use(pageDataMiddleware(server));
    },
  };
}
