// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPage } from "@/api/Linkedin";
import createLinkedinPostMock, { createLinkedinPageMock } from "@/api/Linkedin/Linkedin.mock";
import type { PageData } from "@/pageData";
import { LINKEDIN_PAGE_SIZE } from "@/api/Linkedin";
import { dictionaries, translate } from "@/i18n";
import { formatDate } from "@studio_b04/ds/utils";
import { render } from "./render";

const getLinkedinPosts = vi.hoisted(() => vi.fn<(page: { from: number; length: number }) => Promise<LinkedinPage>>());

vi.mock("@/api/Linkedin", async importOriginal => ({ ...(await importOriginal<typeof import("@/api/Linkedin")>()), getLinkedinPosts }));

const linkedin = createLinkedinPageMock({
  posts: [
    createLinkedinPostMock({ id: "urn:li:share:1", text: "Nouveau stand pour un salon", createdAt: new Date(Date.UTC(2026, 10, 24, 10, 30)) }),
    createLinkedinPostMock({ id: "urn:li:share:2", text: "Prix : $& 100 € </script>", createdAt: new Date(Date.UTC(2026, 10, 20, 8, 0)) }),
  ],
});

const postedAt = (locale: "fr" | "en") => translate(locale, "pages.blog.posted-at", { date: formatDate(linkedin.posts[0].createdAt, locale) });

function dataOf(data: string): PageData {
  return JSON.parse(data.slice(data.indexOf(">") + 1, data.lastIndexOf("</script>"))) as PageData;
}

beforeEach(() => {
  getLinkedinPosts.mockReset();
  getLinkedinPosts.mockResolvedValue(linkedin);
});

describe("render and the data of the pages", () => {
  it("reads the posts of LinkedIn for the news page only, in French or in English", async () => {
    await render("/actualites", "fr");
    await render("/actualites", "en");
    expect(getLinkedinPosts).toHaveBeenCalledTimes(2);
    expect(getLinkedinPosts).toHaveBeenCalledWith({ from: 0, length: LINKEDIN_PAGE_SIZE });

    getLinkedinPosts.mockClear();
    await render("/mentions-legales", "en");
    await render("/404");
    expect(getLinkedinPosts).not.toHaveBeenCalled();
  });

  it("writes the posts of LinkedIn in the HTML of the news page, for the search engines", async () => {
    const { html, locale } = await render("/actualites");

    expect(locale).toBe("fr");
    expect(html).toContain(dictionaries.fr.pages.blog.title);
    expect(html).toContain("Nouveau stand pour un salon");
    expect(html).toContain(postedAt("fr"));
    expect(html).toContain('href="https://www.linkedin.com/feed/update/urn:li:share:1/"');
    expect(html).toContain(dictionaries.fr.pages.blog.read);
  });

  it("writes them in English for an English visitor", async () => {
    const { html } = await render("/actualites", "en");

    expect(html).toContain(dictionaries.en.pages.blog.title);
    expect(html).toContain(postedAt("en"));
  });

  it("gives the same posts as a script tag, for the hydration, safe whatever the text of a post", async () => {
    const { data } = await render("/actualites");

    expect(data).toMatch(/^<script type="application\/json" id="page-data">/);
    expect(data.slice(data.indexOf(">") + 1, data.lastIndexOf("</script>"))).not.toContain("<");
    expect(dataOf(data)).toEqual(JSON.parse(JSON.stringify({ locale: "fr", linkedinPosts: linkedin })));
  });

  it("only gives the language of the visitor to the browser on the other pages, the not found page included", async () => {
    expect(dataOf((await render("/mentions-legales", "en")).data)).toEqual({ locale: "en" });
    expect(dataOf((await render("/", "fr")).data)).toEqual({ locale: "fr" });
    expect(dataOf((await render("/404", "en")).data)).toEqual({ locale: "en" });
  });

  it("renders the news page without posts when the server could not read them, and says so in the data", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    getLinkedinPosts.mockRejectedValue(new Error("LinkedIn responded 401: token expired"));

    const { html, data } = await render("/actualites");
    expect(warn).toHaveBeenCalledWith("News: the LinkedIn posts could not be read (LinkedIn responded 401: token expired).");

    expect(html).toContain(dictionaries.fr.pages.blog.empty);
    expect(html).not.toContain("<article");
    expect(dataOf(data)).toEqual({ locale: "fr", linkedinPosts: null });
  });
});
