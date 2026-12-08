/**
 * @fileoverview Déploie le site sur Netlify depuis cette machine : `npm run deploy:preprod` ou `npm run deploy:prod`.
 *
 * Le site est construit ici, puis envoyé avec le CLI de Netlify (`netlify deploy`) : Netlify ne reconstruit rien.
 * Avant de construire, le script vérifie qu'on déploie bien ce qui est dans Git (branche `main`, rien à commiter, `main` poussée), puis il lance
 * `typecheck` et les tests. Les posts LinkedIn viennent de `LINKEDIN_ACCESS_TOKEN` et `LINKEDIN_AUTHOR`, lus dans `.env.local` et transmis à la fonction
 * avec ce seul déploiement : rien à régler dans Netlify.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

/** Nom du projet Netlify (app.netlify.com/projects/studiob04). */
export const SITE = "studiob04";

/** Variables que la fonction lit à l'exécution : le déploiement s'arrête si l'une manque, car la page Actualités serait vide. */
export const SECRETS = ["LINKEDIN_ACCESS_TOKEN", "LINKEDIN_AUTHOR"] as const;

/** Branche Git d'où l'on déploie. */
export const BRANCH = "main";

/**
 * Les deux cibles. `siteUrl` et `noindex` sont figés dans le build (`VITE_SITE_URL`, `VITE_NOINDEX`) : la préprod et la production ont chacune le leur.
 * La préprod est un déploiement « brouillon » de Netlify, avec un nom d'adresse fixe (`--alias`) : chaque déploiement remplace le précédent.
 */
export const TARGETS = {
  preprod: { label: "préprod", siteUrl: `https://preprod--${SITE}.netlify.app`, noindex: true, deployArgs: ["--alias", "preprod"] },
  prod: { label: "production", siteUrl: "https://www.studiob04.fr", noindex: false, deployArgs: ["--prod"] },
} as const;

export type TargetName = keyof typeof TARGETS;

/** Ce que le script demande à la machine. Isolé dans un objet pour que les tests le remplacent. */
export interface Io {
  /** Variables d'environnement, `.env.local` comprise. */
  env: Record<string, string | undefined>;
  /** Affiche une ligne. */
  log(message: string): void;
  /** Lance une commande en affichant sa sortie, avec des variables en plus ; renvoie son code de sortie. */
  run(command: string, args: string[], env?: Record<string, string>): number;
  /** Lance une commande et renvoie sa sortie ; lève une erreur si elle échoue. */
  read(command: string, args: string[]): string;
  /** Pose une question et renvoie la réponse. */
  ask(question: string): Promise<string>;
}

/** Une raison de ne pas déployer : son message est montré tel quel. */
export class DeployError extends Error {}

/** Lance une commande, et arrête le déploiement si elle échoue. `label` est ce qu'on montre : jamais les arguments, qui peuvent contenir un jeton. */
function runOrFail(io: Io, label: string, command: string, args: string[], env?: Record<string, string>) {
  io.log(`\n▶ ${label}`);
  if (io.run(command, args, env) !== 0) {
    throw new DeployError(`${label} a échoué : rien n'a été déployé.`);
  }
}

/** On ne déploie que du code qui est dans Git : sur `main`, sans changement en cours, et poussé. */
function checkRepository(io: Io) {
  const branch = io.read("git", ["branch", "--show-current"]);
  if (branch !== BRANCH) {
    throw new DeployError(`Tu es sur la branche « ${branch} » : on déploie depuis ${BRANCH}.`);
  }
  if (io.read("git", ["status", "--porcelain"])) {
    throw new DeployError("Des changements ne sont pas commités : commite-les avant de déployer.");
  }
  io.run("git", ["fetch", "origin", BRANCH, "--quiet"]);
  if (io.read("git", ["rev-parse", "HEAD"]) !== io.read("git", ["rev-parse", `origin/${BRANCH}`])) {
    throw new DeployError(`${BRANCH} n'est pas identique à origin/${BRANCH} : fais un push (ou un pull) avant de déployer.`);
  }
}

/** Les valeurs de `SECRETS`, ou une erreur qui nomme celles qui manquent. */
function readSecrets(io: Io) {
  const missing = SECRETS.filter(name => !io.env[name]);
  if (missing.length > 0) {
    throw new DeployError(`Il manque ${missing.join(" et ")} dans .env.local : sans eux, la page Actualités serait vide.`);
  }
  return SECRETS.map(name => [name, io.env[name] as string] as const);
}

/**
 * Déploie la cible `name` (`preprod` ou `prod`). Les étapes, dans l'ordre : Git, secrets, `typecheck`, tests, build, confirmation (production seulement), envoi.
 * @throws {DeployError} dès qu'une étape refuse : rien n'est alors envoyé à Netlify.
 */
export async function deploy(name: string | undefined, io: Io) {
  if (!name || !Object.hasOwn(TARGETS, name)) {
    throw new DeployError("Choisis la cible : `npm run deploy:preprod` ou `npm run deploy:prod`.");
  }
  const target = TARGETS[name as TargetName];

  checkRepository(io);
  const secrets = readSecrets(io);

  runOrFail(io, "Vérification des types", "npm", ["run", "typecheck"]);
  runOrFail(io, "Tests", "npm", ["run", "test:run"]);
  runOrFail(io, `Build pour ${target.label} (${target.siteUrl})`, "npm", ["run", "build"], {
    VITE_SITE_URL: target.siteUrl,
    VITE_NOINDEX: String(target.noindex),
  });

  if (name === "prod") {
    const answer = await io.ask("\nMettre ce build en production ? Taper « prod » pour confirmer : ");
    if (answer.trim() !== "prod") {
      throw new DeployError("Mise en production annulée : rien n'a été déployé.");
    }
  }

  const message = io.read("git", ["log", "-1", "--format=%h %s"]);
  const args = [
    "--yes",
    "netlify-cli",
    "deploy",
    "--no-build",
    "--site",
    SITE,
    "--dir",
    "dist/client",
    "--functions",
    "netlify/functions",
    "--message",
    message,
  ];
  runOrFail(io, `Envoi sur Netlify (${target.label})`, "npx", [
    ...args,
    ...target.deployArgs,
    ...secrets.flatMap(([key, value]) => ["--secret-env", `${key}=${value}`]),
  ]);

  io.log(
    `\n✓ ${message} : ${target.label} déployée${target.noindex ? ", non indexée par les moteurs de recherche" : ""}. L'adresse du déploiement est affichée plus haut.`,
  );
}

/** Les vraies commandes, avec les variables de `.env.local`. */
function createIo(): Io {
  if (existsSync(".env.local")) {
    process.loadEnvFile(".env.local");
  }
  return {
    env: process.env,
    log: message => console.log(message),
    run: (command, args, env = {}) => spawnSync(command, args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1,
    read(command, args) {
      const result = spawnSync(command, args, { encoding: "utf8" });
      if (result.status !== 0) {
        throw new DeployError(`« ${command} ${args.join(" ")} » a échoué : ${result.stderr.trim() || "aucune explication"}`);
      }
      return result.stdout.trim();
    },
    async ask(question) {
      const readline = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await readline.question(question);
      } finally {
        readline.close();
      }
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await deploy(process.argv[2], createIo());
  } catch (error) {
    console.error(`\n✗ ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
