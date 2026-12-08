/**
 * @fileoverview Deploys the site to Netlify from this machine: `npm run deploy:preprod` or `npm run deploy:prod`.
 *
 * The site is built here, then uploaded with the Netlify CLI (`netlify deploy`): Netlify builds nothing.
 * Before building, the script checks that what gets deployed is what is in Git (branch `main`, nothing to commit, `main` pushed), then runs
 * `typecheck` and the tests. The LinkedIn posts come from `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_AUTHOR`, read from `.env.local` and handed to the function
 * with this deploy only: nothing to set in Netlify.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

/** Name of the Netlify project (app.netlify.com/projects/studiob04). */
export const SITE = "studiob04";

/** Variables the function reads at run time: the deploy stops if one is missing, because the news page would be empty. */
export const SECRETS = ["LINKEDIN_ACCESS_TOKEN", "LINKEDIN_AUTHOR"] as const;

/** Git branch the deploys start from. */
export const BRANCH = "main";

/**
 * The two targets. `siteUrl` and `noindex` are frozen into the build (`VITE_SITE_URL`, `VITE_NOINDEX`): preprod and production each have their own.
 * Preprod is a Netlify draft deploy under a fixed address (`--alias`): each deploy replaces the previous one.
 */
export const TARGETS = {
  preprod: { label: "preprod", siteUrl: `https://preprod--${SITE}.netlify.app`, noindex: true, deployArgs: ["--alias", "preprod"] },
  prod: { label: "production", siteUrl: "https://www.studiob04.fr", noindex: false, deployArgs: ["--prod"] },
} as const;

export type TargetName = keyof typeof TARGETS;

/** What the script asks of the machine. Kept in one object so the tests can replace it. */
export interface Io {
  /** Environment variables, `.env.local` included. */
  env: Record<string, string | undefined>;
  /** Prints a line. */
  log(message: string): void;
  /** Runs a command and prints its output, with extra variables; returns its exit code. */
  run(command: string, args: string[], env?: Record<string, string>): number;
  /** Runs a command and returns its output; throws if it fails. */
  read(command: string, args: string[]): string;
  /** Asks a question and returns the answer. */
  ask(question: string): Promise<string>;
}

/** A reason not to deploy: its message is shown as it is. */
export class DeployError extends Error {}

/** Runs a command, and stops the deploy if it fails. `label` is what gets printed: never the arguments, which can hold a token. */
function runOrFail(io: Io, label: string, command: string, args: string[], env?: Record<string, string>) {
  io.log(`\n▶ ${label}`);
  if (io.run(command, args, env) !== 0) {
    throw new DeployError(`${label} failed: nothing was deployed.`);
  }
}

/** Only code that is in Git gets deployed: on `main`, with no change in progress, and pushed. */
function checkRepository(io: Io) {
  const branch = io.read("git", ["branch", "--show-current"]);
  if (branch !== BRANCH) {
    throw new DeployError(`You are on branch "${branch}": deploys start from ${BRANCH}.`);
  }
  if (io.read("git", ["status", "--porcelain"])) {
    throw new DeployError("There are uncommitted changes: commit them before deploying.");
  }
  io.run("git", ["fetch", "origin", BRANCH, "--quiet"]);
  if (io.read("git", ["rev-parse", "HEAD"]) !== io.read("git", ["rev-parse", `origin/${BRANCH}`])) {
    throw new DeployError(`${BRANCH} is not the same as origin/${BRANCH}: push (or pull) before deploying.`);
  }
}

/** The values of `SECRETS`, or an error naming the ones that are missing. */
function readSecrets(io: Io) {
  const missing = SECRETS.filter(name => !io.env[name]);
  if (missing.length > 0) {
    throw new DeployError(`Missing ${missing.join(" and ")} in .env.local: without them the news page would have no posts.`);
  }
  return SECRETS.map(name => [name, io.env[name] as string] as const);
}

/**
 * Deploys the target `name` (`preprod` or `prod`). The steps, in order: Git, secrets, `typecheck`, tests, build, confirmation (production only), upload.
 * @throws {DeployError} as soon as a step refuses: nothing is then sent to Netlify.
 */
export async function deploy(name: string | undefined, io: Io) {
  if (!name || !Object.hasOwn(TARGETS, name)) {
    throw new DeployError("Choose a target: `npm run deploy:preprod` or `npm run deploy:prod`.");
  }
  const target = TARGETS[name as TargetName];

  checkRepository(io);
  const secrets = readSecrets(io);

  runOrFail(io, "Type check", "npm", ["run", "typecheck"]);
  runOrFail(io, "Tests", "npm", ["run", "test:run"]);
  runOrFail(io, `Build for ${target.label} (${target.siteUrl})`, "npm", ["run", "build"], {
    VITE_SITE_URL: target.siteUrl,
    VITE_NOINDEX: String(target.noindex),
  });

  if (name === "prod") {
    const answer = await io.ask('\nPut this build in production? Type "prod" to confirm: ');
    if (answer.trim() !== "prod") {
      throw new DeployError("Production deploy cancelled: nothing was deployed.");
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
  runOrFail(io, `Upload to Netlify (${target.label})`, "npx", [
    ...args,
    ...target.deployArgs,
    ...secrets.flatMap(([key, value]) => ["--secret-env", `${key}=${value}`]),
  ]);

  io.log(`\n✓ ${message}: ${target.label} deployed${target.noindex ? ", not indexed by search engines" : ""}. The deploy address is printed above.`);
}

/** The real commands, with the variables of `.env.local`. */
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
        throw new DeployError(`"${command} ${args.join(" ")}" failed: ${result.stderr.trim() || "no details"}`);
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
