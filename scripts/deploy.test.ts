import { describe, expect, it } from "vitest";
import { DeployError, SECRETS, SITE, TARGETS, deploy, type Io } from "./deploy";

const TOKEN = "jeton-secret-123";
const AUTHOR = "urn:li:organization:42";

interface Call {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

interface Setup {
  /** Réponses de `git`, par arguments joints par un espace : celles qui ne sont pas données sont celles d'un dépôt en ordre. */
  git?: Record<string, string>;
  env?: Record<string, string | undefined>;
  answer?: string;
  /** Début de la commande (`npm run build`, `npx`…) qui échoue. */
  failing?: string;
}

/** Un `Io` qui note ce qu'on lui demande de lancer et ne lance rien. */
function createIo({ git = {}, env = { LINKEDIN_ACCESS_TOKEN: TOKEN, LINKEDIN_AUTHOR: AUTHOR }, answer = "prod", failing }: Setup = {}) {
  const gitAnswers: Record<string, string> = {
    "branch --show-current": "main",
    "status --porcelain": "",
    "rev-parse HEAD": "abc1234",
    "rev-parse origin/main": "abc1234",
    "log -1 --format=%h %s": "abc1234 Ajoute les actualités",
    ...git,
  };
  const calls: Call[] = [];
  const logs: string[] = [];
  const questions: string[] = [];
  const io: Io = {
    env,
    log: message => logs.push(message),
    run(command, args, env) {
      calls.push({ command, args, env });
      return failing && [command, ...args].join(" ").startsWith(failing) ? 1 : 0;
    },
    read: (_command, args) => gitAnswers[args.join(" ")] ?? "",
    async ask(question) {
      questions.push(question);
      return answer;
    },
  };
  return { io, calls, logs, questions };
}

const commands = (calls: Call[]) => calls.map(({ command, args }) => [command, ...args].join(" "));
const deployArgs = (calls: Call[]) => calls.find(({ command }) => command === "npx")?.args;

describe("deploy", () => {
  describe("target", () => {
    it.each([undefined, "", "staging", "toString"])("refuses %j and runs nothing", async name => {
      const { io, calls } = createIo();

      await expect(deploy(name, io)).rejects.toThrow(DeployError);

      expect(calls).toEqual([]);
    });
  });

  describe("the repository", () => {
    it("refuses to deploy from another branch than main", async () => {
      const { io, calls } = createIo({ git: { "branch --show-current": "feat/blog" } });

      await expect(deploy("preprod", io)).rejects.toThrow("feat/blog");

      expect(calls).toEqual([]);
    });

    it("refuses to deploy changes that are not committed", async () => {
      const { io, calls } = createIo({ git: { "status --porcelain": " M src/App.tsx" } });

      await expect(deploy("preprod", io)).rejects.toThrow("pas commités");

      expect(calls).toEqual([]);
    });

    it("refuses to deploy a main that is not the same as origin/main", async () => {
      const { io, calls } = createIo({ git: { "rev-parse origin/main": "def5678" } });

      await expect(deploy("preprod", io)).rejects.toThrow("origin/main");

      expect(commands(calls)).toEqual(["git fetch origin main --quiet"]);
    });
  });

  describe("the LinkedIn variables", () => {
    it.each(SECRETS)("refuses to deploy without %s, and says which one is missing", async name => {
      const { io, calls } = createIo({ env: { LINKEDIN_ACCESS_TOKEN: TOKEN, LINKEDIN_AUTHOR: AUTHOR, [name]: "" } });

      await expect(deploy("preprod", io)).rejects.toThrow(name);

      expect(commands(calls)).not.toContain("npm run build");
    });

    it("names both when both are missing", async () => {
      const { io } = createIo({ env: {} });

      await expect(deploy("prod", io)).rejects.toThrow(`${SECRETS[0]} et ${SECRETS[1]}`);
    });
  });

  describe("preprod", () => {
    it("checks, builds with the preprod address and no indexing, then deploys a draft under a fixed address", async () => {
      const { io, calls, questions } = createIo();

      await deploy("preprod", io);

      expect(commands(calls).slice(0, 4)).toEqual(["git fetch origin main --quiet", "npm run typecheck", "npm run test:run", "npm run build"]);
      expect(calls[3].env).toEqual({ VITE_SITE_URL: `https://preprod--${SITE}.netlify.app`, VITE_NOINDEX: "true" });
      const args = deployArgs(calls) ?? [];
      expect(args).toEqual(
        expect.arrayContaining(["netlify-cli", "deploy", "--no-build", "--site", SITE, "--dir", "dist/client", "--functions", "netlify/functions"]),
      );
      expect(args).toEqual(expect.arrayContaining(["--alias", "preprod"]));
      expect(args).not.toContain("--prod");
      expect(questions).toEqual([]);
    });

    it("sends the deployed commit as the message of the deploy", async () => {
      const { io, calls } = createIo();

      await deploy("preprod", io);

      const args = deployArgs(calls) ?? [];
      expect(args[args.indexOf("--message") + 1]).toBe("abc1234 Ajoute les actualités");
    });

    it("hands the LinkedIn variables to the function with this deploy only, as secrets", async () => {
      const { io, calls } = createIo();

      await deploy("preprod", io);

      const args = deployArgs(calls) ?? [];
      expect(args).toEqual(expect.arrayContaining(["--secret-env", `LINKEDIN_ACCESS_TOKEN=${TOKEN}`, "--secret-env", `LINKEDIN_AUTHOR=${AUTHOR}`]));
      expect(calls.filter(({ env }) => env && "LINKEDIN_ACCESS_TOKEN" in env)).toEqual([]);
    });

    it("tells that the preprod is deployed, and that it is not indexed", async () => {
      const { io, logs } = createIo();

      await deploy("preprod", io);

      expect(logs.at(-1)).toContain("abc1234 Ajoute les actualités : préprod déployée, non indexée");
    });
  });

  describe("prod", () => {
    it("builds with the real address and indexing, asks to confirm, then deploys to production", async () => {
      const { io, calls, questions } = createIo();

      await deploy("prod", io);

      const build = calls.find(({ args }) => args.join(" ") === "run build");
      expect(build?.env).toEqual({ VITE_SITE_URL: TARGETS.prod.siteUrl, VITE_NOINDEX: "false" });
      expect(questions).toHaveLength(1);
      const args = deployArgs(calls) ?? [];
      expect(args).toContain("--prod");
      expect(args).not.toContain("--alias");
    });

    it("asks the question after the build and before the upload", async () => {
      const order: string[] = [];
      const { io } = createIo();
      const { run, ask } = io;
      io.run = (command, args, env) => (order.push(command === "npx" ? "deploy" : args.join(" ")), run(command, args, env));
      io.ask = question => (order.push("question"), ask(question));

      await deploy("prod", io);

      expect(order.slice(-3)).toEqual(["run build", "question", "deploy"]);
    });

    it.each(["", "oui", "PROD", "preprod"])("deploys nothing when the answer is %j", async answer => {
      const { io, calls } = createIo({ answer });

      await expect(deploy("prod", io)).rejects.toThrow("annulée");

      expect(deployArgs(calls)).toBeUndefined();
    });

    it("accepts the answer with spaces around", async () => {
      const { io, calls } = createIo({ answer: "  prod \n" });

      await deploy("prod", io);

      expect(deployArgs(calls)).toBeDefined();
    });
  });

  describe("a failing step", () => {
    it.each([
      ["npm run typecheck", ["npm run test:run", "npm run build", "npx"]],
      ["npm run test:run", ["npm run build", "npx"]],
      ["npm run build", ["npx"]],
    ])("stops after %s and deploys nothing", async (failing, notRun) => {
      const { io, calls } = createIo({ failing });

      await expect(deploy("preprod", io)).rejects.toThrow("rien n'a été déployé");

      for (const command of notRun) {
        expect(commands(calls).some(call => call.startsWith(command))).toBe(false);
      }
    });

    it("never shows the secrets when the upload fails", async () => {
      const { io, logs } = createIo({ failing: "npx" });

      const error = await deploy("preprod", io).then(
        () => undefined,
        (reason: unknown) => reason,
      );

      expect(error).toBeInstanceOf(DeployError);
      const shown = [(error as DeployError).message, ...logs].join("\n");
      expect(shown).not.toContain(TOKEN);
      expect(shown).not.toContain(AUTHOR);
    });
  });
});
