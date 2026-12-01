// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPost } from "@/linkedin/linkedinPost.fixture";
import type { getLinkedinPosts as GetLinkedinPosts } from "@/linkedin";

const getLinkedinPosts = vi.hoisted(() => vi.fn<typeof GetLinkedinPosts>());

vi.mock("@/linkedin", async importOriginal => ({ ...(await importOriginal<typeof import("@/linkedin")>()), getLinkedinPosts }));

const data = createLinkedinData([createLinkedinPost({ id: "urn:li:share:1", commentary: "Un" })]);
const MINUTE = 60_000;

// Les pages lues sont gardées dans le module : chaque test le charge à neuf.
async function load() {
  vi.resetModules();
  return (await import("./linkedinPosts")).loadLinkedinPosts;
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "secret-token");
  vi.stubEnv("LINKEDIN_AUTHOR", "urn:li:organization:123");
  getLinkedinPosts.mockReset();
  getLinkedinPosts.mockResolvedValue(data);
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  warn.mockRestore();
});

describe("loadLinkedinPosts", () => {
  it("reads the page of posts with the token and the author of the environment", async () => {
    const loadLinkedinPosts = await load();

    await expect(loadLinkedinPosts({ start: 10, count: 5 })).resolves.toBe(data);

    expect(getLinkedinPosts).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "secret-token", author: "urn:li:organization:123", start: 10, count: 5 }),
    );
  });

  it("reads the first posts, as many as a page of the news page, when it is asked for nothing in particular", async () => {
    const { LINKEDIN_DEFAULT_COUNT } = await import("@/linkedin");
    const loadLinkedinPosts = await load();

    await loadLinkedinPosts();

    expect(getLinkedinPosts).toHaveBeenCalledWith(expect.objectContaining({ start: 0, count: LINKEDIN_DEFAULT_COUNT }));
  });

  it("gives up the request to LinkedIn after a while, and turns its warnings into console warnings", async () => {
    const loadLinkedinPosts = await load();

    await loadLinkedinPosts();

    const { signal, onWarning } = getLinkedinPosts.mock.calls[0][0];
    expect(signal).toBeInstanceOf(AbortSignal);

    onWarning?.("Images : refusé");
    expect(warn).toHaveBeenCalledWith("Actualités : Images : refusé");
  });

  it.each(["LINKEDIN_ACCESS_TOKEN", "LINKEDIN_AUTHOR"])("gives null, with a warning and without asking LinkedIn, when %s is missing", async name => {
    vi.stubEnv(name, "");
    const loadLinkedinPosts = await load();

    await expect(loadLinkedinPosts()).resolves.toBeNull();

    expect(getLinkedinPosts).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("LINKEDIN_ACCESS_TOKEN ou LINKEDIN_AUTHOR manque"));
  });

  it("gives null, with a warning that does not contain the token, when LinkedIn refuses", async () => {
    getLinkedinPosts.mockRejectedValue(new Error("LinkedIn a répondu 401 : token expiré"));
    const loadLinkedinPosts = await load();

    await expect(loadLinkedinPosts()).resolves.toBeNull();

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("401"));
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret-token");
  });

  describe("memory", () => {
    it("shares the answer between the calls made while it is read, and for five minutes after", async () => {
      const loadLinkedinPosts = await load();

      const [first, second] = await Promise.all([loadLinkedinPosts(), loadLinkedinPosts()]);
      vi.advanceTimersByTime(5 * MINUTE - 1);
      const third = await loadLinkedinPosts();

      expect([first, second, third]).toEqual([data, data, data]);
      expect(getLinkedinPosts).toHaveBeenCalledOnce();
    });

    it("reads the posts again after five minutes, so that an instance that lasts does not keep the posts of its start", async () => {
      const loadLinkedinPosts = await load();
      await loadLinkedinPosts();

      vi.advanceTimersByTime(5 * MINUTE + 1);
      await loadLinkedinPosts();

      expect(getLinkedinPosts).toHaveBeenCalledTimes(2);
    });

    it("keeps a page apart from the others", async () => {
      const loadLinkedinPosts = await load();

      await loadLinkedinPosts({ start: 0 });
      await loadLinkedinPosts({ start: 10 });
      await loadLinkedinPosts({ start: 0 });
      await loadLinkedinPosts();

      expect(getLinkedinPosts.mock.calls.map(([options]) => options.start)).toEqual([0, 10]);
    });

    it("keeps a failure for one minute only, so a refused token is not asked again for every visitor", async () => {
      getLinkedinPosts.mockRejectedValueOnce(new Error("LinkedIn a répondu 500"));
      const loadLinkedinPosts = await load();

      await expect(loadLinkedinPosts()).resolves.toBeNull();
      vi.advanceTimersByTime(MINUTE - 1);
      await expect(loadLinkedinPosts()).resolves.toBeNull();
      expect(getLinkedinPosts).toHaveBeenCalledOnce();

      vi.advanceTimersByTime(2);
      await expect(loadLinkedinPosts()).resolves.toBe(data);
      expect(getLinkedinPosts).toHaveBeenCalledTimes(2);
    });

    it("forgets the oldest pages, so that addresses that are all different do not fill the memory", async () => {
      const loadLinkedinPosts = await load();

      for (let start = 0; start <= 20; start++) await loadLinkedinPosts({ start });
      getLinkedinPosts.mockClear();

      await loadLinkedinPosts({ start: 20 });
      expect(getLinkedinPosts).not.toHaveBeenCalled();

      await loadLinkedinPosts({ start: 0 });
      expect(getLinkedinPosts).toHaveBeenCalledOnce();
    });
  });
});
