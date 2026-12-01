// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPost } from "@/linkedin/linkedinPost.fixture";
import type { LinkedinData } from "@/linkedin";
import type { PageData } from "@/pageData";
import { dictionaries } from "@/i18n";
import { render } from "./render";

const loadLinkedinPosts = vi.hoisted(() => vi.fn<() => Promise<LinkedinData | null>>());

vi.mock("./linkedinPosts", () => ({ loadLinkedinPosts }));

const linkedin = createLinkedinData([
  createLinkedinPost({ id: "urn:li:share:1", commentary: "Nouveau stand pour un salon", createdAt: Date.UTC(2026, 10, 24, 10, 30) }),
  createLinkedinPost({ id: "urn:li:share:2", commentary: "Prix : $& 100 € </script>", createdAt: Date.UTC(2026, 10, 20, 8, 0) }),
]);

function dataOf(data: string): PageData {
  return JSON.parse(data.slice(data.indexOf(">") + 1, data.lastIndexOf("</script>"))) as PageData;
}

beforeEach(() => {
  loadLinkedinPosts.mockReset();
  loadLinkedinPosts.mockResolvedValue(linkedin);
});

describe("render and the data of the pages", () => {
  it("reads the posts of LinkedIn for the news page only, in French or in English", async () => {
    await render("/blog/");
    await render("/en/blog/");
    expect(loadLinkedinPosts).toHaveBeenCalledTimes(2);

    loadLinkedinPosts.mockClear();
    await render("/en/legal/");
    await render("/404/");
    expect(loadLinkedinPosts).not.toHaveBeenCalled();
  });

  it("writes the posts of LinkedIn in the HTML of the news page, for the search engines", async () => {
    const { html, locale } = await render("/blog/");

    expect(locale).toBe("fr");
    expect(html).toContain(dictionaries.fr.pages.blog.title);
    expect(html).toContain("Nouveau stand pour un salon");
    expect(html).toContain("24 novembre 2026");
    expect(html).toContain('href="https://www.linkedin.com/feed/update/urn:li:share:1/"');
    expect(html).toContain(dictionaries.fr.pages.blog.read);
  });

  it("writes them in English on the English page", async () => {
    const { html } = await render("/en/blog/");

    expect(html).toContain(dictionaries.en.pages.blog.title);
    expect(html).toContain("November 24, 2026");
  });

  it("gives the same posts as a script tag, for the hydration, safe whatever the text of a post", async () => {
    const { data } = await render("/blog/");

    expect(data).toMatch(/^<script type="application\/json" id="page-data">/);
    expect(data.slice(data.indexOf(">") + 1, data.lastIndexOf("</script>"))).not.toContain("<");
    expect(dataOf(data)).toEqual({ linkedinPosts: linkedin });
  });

  it("has no data script on the other pages", async () => {
    expect((await render("/legal/")).data).toBe("");
    expect((await render("/404/")).data).toBe("");
  });

  it("renders the news page without posts when the server could not read them, and says so in the data", async () => {
    loadLinkedinPosts.mockResolvedValue(null);

    const { html, data } = await render("/blog/");

    expect(html).toContain(dictionaries.fr.pages.blog.empty);
    expect(html).not.toContain("<article");
    expect(dataOf(data)).toEqual({ linkedinPosts: null });
  });
});
