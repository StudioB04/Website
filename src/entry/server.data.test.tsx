// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPost } from "@/api";
import { createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import type { PageData } from "@/data";
import { dictionaries } from "@/i18n";
import { render } from "./server";

const loadPageData = vi.hoisted(() => vi.fn<(pageId: string | null) => Promise<PageData>>());

vi.mock("./pageData", () => ({ loadPageData, getStaticData: vi.fn() }));

const posts: LinkedinPost[] = [
  createLinkedinPost({ id: "urn:li:share:1", url: "https://www.linkedin.com/feed/update/urn:li:share:1/", text: "Nouveau stand pour un salon", publishedAt: "2026-11-24T10:30:00.000Z" }),
  createLinkedinPost({ id: "urn:li:share:2", url: "https://www.linkedin.com/feed/update/urn:li:share:2/", text: "Prix : $& 100 € </script>", publishedAt: "2026-11-20T08:00:00.000Z" }),
];

function dataOf(data: string): PageData {
  return JSON.parse(data.slice(data.indexOf(">") + 1, data.lastIndexOf("</script>"))) as PageData;
}

beforeEach(() => {
  loadPageData.mockReset();
  loadPageData.mockImplementation(async pageId => (pageId === "blog" ? { linkedinPosts: posts } : {}));
});

describe("entry-server and the data of the pages", () => {
  it("asks for the data of the page it renders", async () => {
    await render("/actualites/");
    await render("/en/legal-notice/");
    await render("/404/");

    expect(loadPageData.mock.calls.map(([pageId]) => pageId)).toEqual(["blog", "legal", null]);
  });

  it("writes the posts of LinkedIn in the HTML of the news page, for the search engines", async () => {
    const { html, locale } = await render("/actualites/");

    expect(locale).toBe("fr");
    expect(html).toContain(dictionaries.fr.pages.blog.title);
    expect(html).toContain("Nouveau stand pour un salon");
    expect(html).toContain("Mardi 24 Novembre 2026");
    expect(html).toContain('href="https://www.linkedin.com/feed/update/urn:li:share:1/"');
  });

  it("writes them in English on the English page", async () => {
    const { html } = await render("/en/actuality/");

    expect(html).toContain(dictionaries.en.pages.blog.title);
    expect(html).toContain("Tuesday, November 24, 2026");
  });

  it("gives the same posts as a script tag, for the hydration, safe whatever the text of a post", async () => {
    const { data } = await render("/actualites/");

    expect(data).toMatch(/^<script type="application\/json" id="page-data">/);
    expect(data.slice(data.indexOf(">") + 1, data.lastIndexOf("</script>"))).not.toContain("<");
    expect(dataOf(data)).toEqual({ linkedinPosts: posts });
  });

  it("has no data script on the other pages", async () => {
    expect((await render("/mentions-legales/")).data).toBe("");
    expect((await render("/404/")).data).toBe("");
  });

  it("renders the news page without posts when the build could not read them, and says so in the data", async () => {
    loadPageData.mockResolvedValue({ linkedinPosts: null });

    const { html, data } = await render("/actualites/");

    expect(html).toContain(dictionaries.fr.pages.blog.empty);
    expect(html).not.toContain("<article");
    expect(dataOf(data)).toEqual({ linkedinPosts: null });
  });
});
