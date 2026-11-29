// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ViteDevServer } from "vite";
import { loadServerEnv, pageDataMiddleware, pageDataPlugin } from "./pageDataPlugin";

const { isRunnableDevEnvironment } = vi.hoisted(() => ({ isRunnableDevEnvironment: vi.fn(() => true) }));

vi.mock("vite", async importOriginal => ({ ...(await importOriginal<typeof import("vite")>()), isRunnableDevEnvironment }));

const POSTS = {
  posts: { elements: [{ id: "urn:li:share:1", author: "urn:li:organization:2414183", commentary: "Bonjour", createdAt: 1_795_000_000_000 }] },
  images: null,
  videos: null,
  socialMetadata: null,
};
const folders: string[] = [];

async function envFolder(content: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "page-data-"));
  folders.push(folder);
  await writeFile(join(folder, ".env.local"), content);
  return folder;
}

function setup(base = "/", getStaticData: () => Promise<Record<string, unknown>> = async () => ({ "data/linkedin-posts.json": POSTS })) {
  const runner = { import: vi.fn(async () => ({ getStaticData })) };
  const server = { config: { base }, environments: { ssr: { runner } }, middlewares: { use: vi.fn() } } as unknown as ViteDevServer;
  const response = { setHeader: vi.fn(), end: vi.fn() };
  const next = vi.fn();
  const handle = (url?: string) => pageDataMiddleware(server)({ url } as IncomingMessage, response as unknown as ServerResponse, next);

  return { runner, server, response, next, handle };
}

afterEach(async () => {
  vi.unstubAllEnvs();
  isRunnableDevEnvironment.mockReturnValue(true);
  await Promise.all(folders.splice(0).map(folder => rm(folder, { recursive: true, force: true })));
});

describe("pageDataMiddleware", () => {
  it("serves the JSON file of the page data, read by the server module", async () => {
    const { runner, response, next, handle } = setup();

    await handle("/data/linkedin-posts.json");

    expect(runner.import).toHaveBeenCalledWith("/src/entry/pageData.ts");
    expect(response.setHeader).toHaveBeenCalledWith("Content-Type", "application/json");
    expect(response.end).toHaveBeenCalledWith(JSON.stringify(POSTS));
    expect(next).not.toHaveBeenCalled();
  });

  it("serves an empty list as it is", async () => {
    const { response, handle } = setup("/", async () => ({ "data/linkedin-posts.json": [] }));

    await handle("/data/linkedin-posts.json");

    expect(response.end).toHaveBeenCalledWith("[]");
  });

  it("ignores the query string", async () => {
    const { response, handle } = setup();

    await handle("/data/linkedin-posts.json?t=1");

    expect(response.end).toHaveBeenCalledWith(JSON.stringify(POSTS));
  });

  it("removes the base path of the site from the address", async () => {
    const { response, next, handle } = setup("/Website/");

    await handle("/Website/data/linkedin-posts.json");

    expect(response.end).toHaveBeenCalledWith(JSON.stringify(POSTS));
    expect(next).not.toHaveBeenCalled();
  });

  it("lets the rest of the server answer an address without the base path of the site", async () => {
    const { runner, response, next, handle } = setup("/Website/");

    await handle("/data/linkedin-posts.json");

    expect(next).toHaveBeenCalledWith();
    expect(runner.import).not.toHaveBeenCalled();
    expect(response.end).not.toHaveBeenCalled();
  });

  it.each([undefined, "/", "/en/", "/src/entry/client.tsx", "/data/linkedin-posts.txt", "/data", "/other/data/linkedin-posts.json"])(
    "lets the rest of the server answer %s",
    async url => {
      const { runner, response, next, handle } = setup();

      await handle(url);

      expect(next).toHaveBeenCalledWith();
      expect(runner.import).not.toHaveBeenCalled();
      expect(response.end).not.toHaveBeenCalled();
    },
  );

  it("lets the rest of the server answer a data file that does not exist", async () => {
    const { response, next, handle } = setup();

    await handle("/data/unknown.json");

    expect(next).toHaveBeenCalledWith();
    expect(response.end).not.toHaveBeenCalled();
  });

  it("does not take a property of Object for a data file", async () => {
    const { response, next, handle } = setup();

    await handle("/data/constructor.json");

    expect(next).toHaveBeenCalledWith();
    expect(response.end).not.toHaveBeenCalled();
  });

  it("lets the rest of the server answer when the ssr environment cannot run modules", async () => {
    isRunnableDevEnvironment.mockReturnValue(false);
    const { runner, response, next, handle } = setup();

    await handle("/data/linkedin-posts.json");

    expect(next).toHaveBeenCalledWith();
    expect(runner.import).not.toHaveBeenCalled();
    expect(response.end).not.toHaveBeenCalled();
  });

  it("passes an error to the server instead of leaving the request unanswered", async () => {
    const error = new Error("boom");
    const { response, next, handle } = setup("/", async () => Promise.reject(error));

    await handle("/data/linkedin-posts.json");

    expect(next).toHaveBeenCalledWith(error);
    expect(response.end).not.toHaveBeenCalled();
  });
});

describe("loadServerEnv", () => {
  it("reads the LINKEDIN_ variables of the env files into process.env, and nothing else", async () => {
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", undefined);
    vi.stubEnv("LINKEDIN_AUTHOR", undefined);
    vi.stubEnv("OTHER_SECRET", undefined);
    const folder = await envFolder("LINKEDIN_ACCESS_TOKEN=token-from-file\nLINKEDIN_AUTHOR=urn:li:organization:1\nOTHER_SECRET=nope\n");

    loadServerEnv("development", folder);

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBe("token-from-file");
    expect(process.env.LINKEDIN_AUTHOR).toBe("urn:li:organization:1");
    expect(process.env.OTHER_SECRET).toBeUndefined();
  });

  it("keeps a variable already defined in the shell", async () => {
    vi.stubEnv("LINKEDIN_AUTHOR", "urn:li:organization:from-shell");
    const folder = await envFolder("LINKEDIN_AUTHOR=urn:li:organization:from-file\n");

    loadServerEnv("development", folder);

    expect(process.env.LINKEDIN_AUTHOR).toBe("urn:li:organization:from-shell");
  });

  it("does nothing without env file", async () => {
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", undefined);
    const folder = await mkdtemp(join(tmpdir(), "page-data-"));
    folders.push(folder);

    loadServerEnv("development", folder);

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBeUndefined();
  });
});

describe("pageDataPlugin", () => {
  type Hooks = {
    name: string;
    apply: (config: object, env: { command: string; mode: string }) => boolean;
    configResolved: (config: { mode: string; envDir: string | false; root: string }) => void;
    configureServer: (server: ViteDevServer) => void;
  };
  const plugin = () => pageDataPlugin() as unknown as Hooks;

  it.each([
    ["serve", "development", true],
    ["serve", "production", false],
    ["serve", "test", false],
    ["build", "production", false],
    ["build", "development", false],
  ])("applies with the %s command in %s mode: %s", (command, mode, expected) => {
    expect(plugin().apply({}, { command, mode })).toBe(expected);
  });

  it("reads the env files of the env folder when there is one", async () => {
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", undefined);
    const folder = await envFolder("LINKEDIN_ACCESS_TOKEN=from-env-dir\n");

    plugin().configResolved({ mode: "development", envDir: folder, root: "/nowhere" });

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBe("from-env-dir");
  });

  it("reads the env files of the project root when Vite has no env folder", async () => {
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", undefined);
    const folder = await envFolder("LINKEDIN_ACCESS_TOKEN=from-root\n");

    plugin().configResolved({ mode: "development", envDir: false, root: folder });

    expect(process.env.LINKEDIN_ACCESS_TOKEN).toBe("from-root");
  });

  it("adds the page data middleware to the dev server", async () => {
    const { server, response, next } = setup();

    plugin().configureServer(server);

    expect(server.middlewares.use).toHaveBeenCalledOnce();
    const [middleware] = vi.mocked(server.middlewares.use).mock.calls[0] as unknown as [(...args: unknown[]) => Promise<void>];

    await middleware({ url: "/data/linkedin-posts.json" }, response, next);

    expect(response.end).toHaveBeenCalledWith(JSON.stringify(POSTS));
  });
});
