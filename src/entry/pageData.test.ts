// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";

const getLinkedinPosts = vi.hoisted(() => vi.fn());
const localizeLinkedinMedia = vi.hoisted(() => vi.fn());

vi.mock("@/api", () => ({ getLinkedinPosts }));
vi.mock("./linkedinMedia", () => ({ localizeLinkedinMedia }));

const data = createLinkedinData([createLinkedinPost({ id: "urn:li:share:1", commentary: "Bonjour" })]);

// Les posts sont gardés d'un appel à l'autre dans le module : chaque test le charge à neuf.
async function loadModule() {
  vi.resetModules();
  return import("./pageData");
}

beforeEach(() => {
  getLinkedinPosts.mockReset();
  localizeLinkedinMedia.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "secret-token");
  vi.stubEnv("SITE_OUTPUT_DIR", "");
  vi.stubEnv("LINKEDIN_AUTHOR", "urn:li:organization:2414183");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("loadPageData", () => {
  it("gives the LinkedIn posts to the news page, read with the token and the author of the environment", async () => {
    getLinkedinPosts.mockResolvedValue(data);
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: data });
    expect(getLinkedinPosts).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "secret-token", author: "urn:li:organization:2414183", onWarning: expect.any(Function) }),
    );
    expect(getLinkedinPosts.mock.calls[0][0].signal).toBeInstanceOf(AbortSignal);
  });

  it.each(["home", "legal", "print.global", null])("gives nothing to %s, and does not call LinkedIn", async pageId => {
    const { loadPageData } = await loadModule();

    expect(await loadPageData(pageId)).toEqual({});
    expect(getLinkedinPosts).not.toHaveBeenCalled();
  });

  it("reads the posts once for the French and the English pages", async () => {
    getLinkedinPosts.mockResolvedValue(data);
    const { loadPageData } = await loadModule();

    await Promise.all([loadPageData("blog"), loadPageData("blog")]);
    await loadPageData("blog");

    expect(getLinkedinPosts).toHaveBeenCalledOnce();
  });

  it.each([
    { name: "token", env: "LINKEDIN_ACCESS_TOKEN" },
    { name: "author", env: "LINKEDIN_AUTHOR" },
  ])("warns and gives no posts, without calling LinkedIn, when the $name is missing", async ({ env }) => {
    vi.stubEnv(env, "");
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: null });
    expect(getLinkedinPosts).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("LINKEDIN_ACCESS_TOKEN ou LINKEDIN_AUTHOR manque"));
  });

  it("keeps the images at the addresses of LinkedIn when there is no site folder to copy them to (dev server, tests)", async () => {
    getLinkedinPosts.mockResolvedValue(data);
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: data });
    expect(localizeLinkedinMedia).not.toHaveBeenCalled();
  });

  it("copies the images into the site folder, and gives the data that points to the copies", async () => {
    vi.stubEnv("SITE_OUTPUT_DIR", "/projet/dist/client");
    const localized = { ...data, images: { results: { "urn:li:image:A": { downloadUrl: "/images/linkedin/image-A.jpg" } }, statuses: {}, errors: {} } };
    getLinkedinPosts.mockResolvedValue(data);
    localizeLinkedinMedia.mockResolvedValue(localized);
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: localized });
    expect(localizeLinkedinMedia).toHaveBeenCalledWith(data, { siteDirectory: "/projet/dist/client", baseUrl: "/", onWarning: expect.any(Function) });
  });

  it("copies the images once for the French and the English pages", async () => {
    vi.stubEnv("SITE_OUTPUT_DIR", "/projet/dist/client");
    getLinkedinPosts.mockResolvedValue(data);
    localizeLinkedinMedia.mockResolvedValue(data);
    const { loadPageData } = await loadModule();

    await Promise.all([loadPageData("blog"), loadPageData("blog")]);

    expect(localizeLinkedinMedia).toHaveBeenCalledOnce();
  });

  it("warns about what LinkedIn refuses to give besides the posts (images, reactions, comments), and still gives the posts", async () => {
    getLinkedinPosts.mockImplementation(async ({ onWarning }: { onWarning: (message: string) => void }) => {
      onWarning("Images : LinkedIn a répondu 403");
      return data;
    });
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: data });
    expect(console.warn).toHaveBeenCalledWith("Actualités : Images : LinkedIn a répondu 403");
  });

  it("warns about the images that could not be copied into the site, and still gives the posts", async () => {
    vi.stubEnv("SITE_OUTPUT_DIR", "/projet/dist/client");
    getLinkedinPosts.mockResolvedValue(data);
    localizeLinkedinMedia.mockImplementation(async (received: unknown, { onWarning }: { onWarning: (message: string) => void }) => {
      onWarning("1 image(s) n'ont pas pu être copiées dans le site");
      return received;
    });
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: data });
    expect(console.warn).toHaveBeenCalledWith("Actualités : 1 image(s) n'ont pas pu être copiées dans le site");
  });

  it("warns with the reason and gives no posts when LinkedIn refuses the request, so the build goes on", async () => {
    getLinkedinPosts.mockRejectedValue(new Error("LinkedIn a répondu 401 : The token is expired"));
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: null });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("LinkedIn a répondu 401 : The token is expired"));
  });

  it("warns even when the failure is not an Error", async () => {
    getLinkedinPosts.mockRejectedValue("timeout");
    const { loadPageData } = await loadModule();

    expect(await loadPageData("blog")).toEqual({ linkedinPosts: null });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("(timeout)"));
  });
});

describe("getStaticData", () => {
  it("publishes the posts as a JSON file for the navigation inside the site", async () => {
    getLinkedinPosts.mockResolvedValue(data);
    const { getStaticData } = await loadModule();

    expect(await getStaticData()).toEqual({ "data/linkedin-posts.json": data });
  });

  it("publishes null when the posts could not be read, so that the navigation does not look for a missing file", async () => {
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "");
    const { getStaticData } = await loadModule();

    expect(await getStaticData()).toEqual({ "data/linkedin-posts.json": null });
  });

  it("reuses the posts already read for the pages", async () => {
    getLinkedinPosts.mockResolvedValue(data);
    const { getStaticData, loadPageData } = await loadModule();

    await loadPageData("blog");
    await getStaticData();

    expect(getLinkedinPosts).toHaveBeenCalledOnce();
  });
});
