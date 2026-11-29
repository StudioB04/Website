// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPost } from "@/api";

const getAllLinkedinPosts = vi.hoisted(() => vi.fn());

vi.mock("@/api", () => ({ getAllLinkedinPosts }));

const posts: LinkedinPost[] = [{ id: "urn:li:share:1", url: "https://www.linkedin.com/feed/update/urn:li:share:1/", text: "Bonjour", publishedAt: "2026-11-24T10:30:00.000Z" }];

// Les posts sont gardés d'un appel à l'autre dans le module : chaque test le charge à neuf.
async function loadModule() {
  vi.resetModules();
  return import("./pageData");
}

beforeEach(() => {
  getAllLinkedinPosts.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "secret-token");
  vi.stubEnv("LINKEDIN_AUTHOR", "urn:li:organization:2414183");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("loadPageData", () => {
  it("gives the LinkedIn posts to the news page, read with the token and the author of the environment", async () => {
    getAllLinkedinPosts.mockResolvedValue(posts);
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: posts });
    expect(getAllLinkedinPosts).toHaveBeenCalledWith(expect.objectContaining({ accessToken: "secret-token", author: "urn:li:organization:2414183" }));
    expect(getAllLinkedinPosts.mock.calls[0][0].signal).toBeInstanceOf(AbortSignal);
  });

  it.each(["home", "legal", "print.global", null])("gives nothing to %s, and does not call LinkedIn", async pageId => {
    const { loadPageData } = await loadModule();

    expect(await loadPageData(pageId)).toEqual({});
    expect(getAllLinkedinPosts).not.toHaveBeenCalled();
  });

  it("reads the posts once for the French and the English pages", async () => {
    getAllLinkedinPosts.mockResolvedValue(posts);
    const { loadPageData } = await loadModule();

    await Promise.all([loadPageData("blog"), loadPageData("blog")]);
    await loadPageData("blog");

    expect(getAllLinkedinPosts).toHaveBeenCalledOnce();
  });

  it.each([
    { name: "token", env: "LINKEDIN_ACCESS_TOKEN" },
    { name: "author", env: "LINKEDIN_AUTHOR" },
  ])("warns and gives no posts, without calling LinkedIn, when the $name is missing", async ({ env }) => {
    vi.stubEnv(env, "");
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: null });
    expect(getAllLinkedinPosts).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("LINKEDIN_ACCESS_TOKEN ou LINKEDIN_AUTHOR manque"));
  });

  it("warns with the reason and gives no posts when LinkedIn refuses the request, so the build goes on", async () => {
    getAllLinkedinPosts.mockRejectedValue(new Error("LinkedIn a répondu 401 : The token is expired"));
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: null });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("LinkedIn a répondu 401 : The token is expired"));
  });

  it("warns even when the failure is not an Error", async () => {
    getAllLinkedinPosts.mockRejectedValue("timeout");
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: null });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("(timeout)"));
  });
});

describe("getStaticData", () => {
  it("publishes the posts as a JSON file for the navigation inside the site", async () => {
    getAllLinkedinPosts.mockResolvedValue(posts);
    const { getStaticData } = await loadModule();

    expect(await getStaticData()).toEqual({ "data/linkedin-posts.json": posts });
  });

  it("publishes an empty list when the posts could not be read, so that the navigation does not look for a missing file", async () => {
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "");
    const { getStaticData } = await loadModule();

    expect(await getStaticData()).toEqual({ "data/linkedin-posts.json": [] });
  });

  it("reuses the posts already read for the pages", async () => {
    getAllLinkedinPosts.mockResolvedValue(posts);
    const { getStaticData, loadPageData } = await loadModule();

    await loadPageData("blog");
    await getStaticData();

    expect(getAllLinkedinPosts).toHaveBeenCalledOnce();
  });
});
