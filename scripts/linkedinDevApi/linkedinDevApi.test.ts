// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ConfigEnv, UserConfig, ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHandler } from "../../src/server/handler.ts";
import { linkedinDevApi } from "./linkedinDevApi.ts";

type Middleware = (request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) => Promise<void>;

const folders: string[] = [];
const VARIABLES = ["LINKEDIN_ACCESS_TOKEN", "LINKEDIN_AUTHOR", "NOT_LINKEDIN"] as const;
const initialEnv = Object.fromEntries(VARIABLES.map(name => [name, process.env[name]]));

/** A folder with a `.env` file: the `LINKEDIN_*` variables are read, the others are not. */
function createEnvDir(content: string): string {
  const folder = mkdtempSync(join(tmpdir(), "linkedin-dev-api-"));
  folders.push(folder);
  writeFileSync(join(folder, ".env"), content);

  return folder;
}

/** Starts the plugin on a fake Vite server: returns the middleware, the path it listens to and the modules loaded by Vite. By default, LinkedIn cannot be read. */
function start(envDir: string, getLinkedinPosts = vi.fn().mockRejectedValue(new Error("LINKEDIN_ACCESS_TOKEN is missing"))) {
  const use = vi.fn();
  const ssrLoadModule = vi.fn((path: string) => Promise.resolve(path === "/src/server/handler.ts" ? { createHandler } : { getLinkedinPosts }));
  const configureServer = linkedinDevApi().configureServer as (server: ViteDevServer) => void;

  configureServer({ config: { mode: "development", envDir }, middlewares: { use }, ssrLoadModule } as unknown as ViteDevServer);

  return { path: use.mock.calls[0][0] as string, middleware: use.mock.calls[0][1] as Middleware, ssrLoadModule, getLinkedinPosts };
}

/** Sends a request to the middleware and gives what it wrote: the status, the headers and the body. */
async function send(middleware: Middleware, url: string, method = "GET") {
  const headers = new Map<string, string>();
  let body = "";
  const response = {
    statusCode: 0,
    setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
    end: (chunk: Buffer) => {
      body = chunk.toString("utf8");
    },
  };
  const next = vi.fn();

  await middleware({ url: "/", originalUrl: url, method } as unknown as IncomingMessage, response as unknown as ServerResponse, next);

  return { status: response.statusCode, headers, body, next };
}

/** Puts back the variables as the tests found them: `process.env` itself stays the real one. */
function setVariables(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

beforeEach(() => {
  setVariables(Object.fromEntries(VARIABLES.map(name => [name, undefined])));
});

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  setVariables(initialEnv);
});

describe("linkedinDevApi", () => {
  describe("apply", () => {
    const apply = linkedinDevApi().apply as (config: UserConfig, env: ConfigEnv) => boolean;
    const env = (command: ConfigEnv["command"]): ConfigEnv => ({ command, mode: "development" });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("runs in development", () => {
      vi.stubEnv("VITEST", "");

      expect(apply({}, env("serve"))).toBe(true);
    });

    it("never runs in a build", () => {
      vi.stubEnv("VITEST", "");

      expect(apply({}, env("build"))).toBe(false);
    });

    it("does not run under Vitest, or the .env file would give the token to the tests", () => {
      expect(process.env.VITEST).toBeTruthy();
      expect(apply({}, env("serve"))).toBe(false);
    });
  });

  it("answers /api/linkedin-posts", () => {
    expect(start(createEnvDir("")).path).toBe("/api/linkedin-posts");
  });

  it("gives the LINKEDIN_* variables of .env to Node, and only those", () => {
    start(createEnvDir("LINKEDIN_ACCESS_TOKEN=token-of-the-file\nLINKEDIN_AUTHOR=urn:li:organization:1\nNOT_LINKEDIN=other\n"));

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBe("token-of-the-file");
    expect(process.env.LINKEDIN_AUTHOR).toBe("urn:li:organization:1");
    expect(process.env.NOT_LINKEDIN).toBeUndefined();
  });

  it("keeps a variable that is already in the environment", () => {
    process.env.LINKEDIN_ACCESS_TOKEN = "token-of-the-environment";
    start(createEnvDir("LINKEDIN_ACCESS_TOKEN=token-of-the-file\n"));

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBe("token-of-the-environment");
  });

  it("works without a .env file", () => {
    start(join(tmpdir(), "linkedin-dev-api-missing"));

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBeUndefined();
  });

  it("answers with the posts of the real server, with the page asked for", async () => {
    const data = { posts: [], meta: { totalCount: 10, hasPrevious: true, hasNext: false } };
    const { middleware, getLinkedinPosts } = start(createEnvDir(""), vi.fn().mockResolvedValue(data));
    const answer = await send(middleware, "/api/linkedin-posts?from=10&length=5");

    expect(getLinkedinPosts).toHaveBeenCalledWith({ from: 10, length: 5 });
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(JSON.parse(answer.body)).toEqual(data);
  });

  it("answers 503 when the posts cannot be read (token missing, expired or refused)", async () => {
    const answer = await send(start(createEnvDir("")).middleware, "/api/linkedin-posts?from=0");

    expect(answer.status).toBe(503);
    expect(JSON.parse(answer.body)).toEqual({ error: "unavailable" });
  });

  it("answers 400 for a page that makes no sense, without reading the posts", async () => {
    const { middleware, getLinkedinPosts } = start(createEnvDir(""));
    const answer = await send(middleware, "/api/linkedin-posts?length=500");

    expect(answer.status).toBe(400);
    expect(getLinkedinPosts).not.toHaveBeenCalled();
  });

  it("answers 405 to a method other than GET and HEAD, and nothing in the body to a HEAD", async () => {
    const { middleware } = start(createEnvDir(""));

    expect((await send(middleware, "/api/linkedin-posts", "POST")).status).toBe(405);
    expect((await send(middleware, "/api/linkedin-posts", "HEAD")).body).toBe("");
  });

  it("loads the server code with Vite on every request, so that a change is taken into account", async () => {
    const { middleware, ssrLoadModule } = start(createEnvDir(""));
    await send(middleware, "/api/linkedin-posts");
    await send(middleware, "/api/linkedin-posts");

    expect(ssrLoadModule.mock.calls.filter(([path]) => path === "/src/api/Linkedin/Linkedin.ts")).toHaveLength(2);
  });

  it("gives an error to Vite when the server code cannot be loaded", async () => {
    const { middleware, ssrLoadModule } = start(createEnvDir(""));
    const error = new Error("syntax error");
    ssrLoadModule.mockRejectedValue(error);
    const answer = await send(middleware, "/api/linkedin-posts");

    expect(answer.next).toHaveBeenCalledWith(error);
  });
});
