import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPost } from "@/api";
import { createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import { PageDataProvider, type PageData } from "@/data";
import { I18nProvider, dictionaries, type Locale } from "@/i18n";
import Blog from "./Blog";

function makePosts(count: number): LinkedinPost[] {
  return Array.from({ length: count }, (_, index) => createLinkedinPost({
    id: `urn:li:share:${index + 1}`,
    url: `https://www.linkedin.com/feed/update/urn:li:share:${index + 1}/`,
    text: `Post ${index + 1}\nsur deux lignes`,
    publishedAt: new Date(Date.UTC(2026, 10, 24 - index, 10, 30)).toISOString(),
  }));
}

function renderBlog(data: PageData, locale: Locale = "fr") {
  return render(
    <I18nProvider locale={locale}>
      <PageDataProvider data={data}>
        <Blog />
      </PageDataProvider>
    </I18nProvider>,
  );
}

const fetchMock = vi.fn<typeof fetch>();
const articles = () => screen.queryAllByRole("article");

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Blog page", () => {
  it("has a focusable level 1 heading, as the focus goes there after a navigation", () => {
    renderBlog({ linkedinPosts: makePosts(1) });

    const heading = screen.getByRole("heading", { level: 1, name: dictionaries.fr.pages.blog.title });

    expect(heading.getAttribute("tabindex")).toBe("-1");
  });

  describe("posts", () => {
    it("shows the date, the text and a link to LinkedIn for each post, most recent first", () => {
      renderBlog({ linkedinPosts: makePosts(2) });

      const [first, second] = articles();

      expect(within(first).getByText("Mardi 24 Novembre 2026").getAttribute("datetime")).toBe("2026-11-24T10:30:00.000Z");
      expect(within(second).getByText("Lundi 23 Novembre 2026")).toBeDefined();
      expect(first.textContent).toContain("Post 1");
      expect(second.textContent).toContain("Post 2");
      expect(first.querySelector("p.whitespace-pre-line")?.textContent).toBe("Post 1\nsur deux lignes");
    });

    it("opens each post on LinkedIn in a new tab, with a link name that tells the posts apart", () => {
      renderBlog({ linkedinPosts: makePosts(2) });

      const link = within(articles()[0]).getByRole("link", { name: "Lire sur LinkedIn : post du Mardi 24 Novembre 2026" });

      expect(link.getAttribute("href")).toBe("https://www.linkedin.com/feed/update/urn:li:share:1/");
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link.textContent).toContain(dictionaries.fr.pages.blog.read);
    });

    it("is written in the language of the page", () => {
      renderBlog({ linkedinPosts: makePosts(1) }, "en");

      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.blog.title);
      expect(within(articles()[0]).getByText("Tuesday, November 24, 2026")).toBeDefined();
      expect(within(articles()[0]).getByRole("link", { name: "Read on LinkedIn: post from Tuesday, November 24, 2026" })).toBeDefined();
    });

    it("lists the posts in an ordered list", () => {
      renderBlog({ linkedinPosts: makePosts(3) });

      expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
    });
  });

  describe("without posts", () => {
    it.each([
      { name: "the build could not read the posts", data: { linkedinPosts: null } },
      { name: "there is no post", data: { linkedinPosts: [] } },
    ])("says so and points to the LinkedIn page when $name", ({ data }) => {
      renderBlog(data);

      expect(screen.getByText(dictionaries.fr.pages.blog.empty)).toBeDefined();
      expect(screen.queryByRole("list")).toBeNull();
      expect(screen.getByRole("link", { name: new RegExp(dictionaries.fr.common.contact.linkedin.label) }).getAttribute("href")).toBe(
        dictionaries.fr.common.contact.linkedin.href,
      );
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("says that the posts are loading while the file of the build is asked, without telling that there is no post", () => {
      fetchMock.mockReturnValue(new Promise(() => {}));

      renderBlog({});

      expect(screen.getByRole("status").textContent).toBe(dictionaries.fr.pages.blog.loading);
      expect(screen.queryByText(dictionaries.fr.pages.blog.empty)).toBeNull();
    });
  });

  describe("arrival from another page", () => {
    it("shows the posts of the JSON file once loaded", async () => {
      fetchMock.mockResolvedValue(new Response(JSON.stringify(makePosts(12))));

      renderBlog({});

      expect(await screen.findAllByRole("article")).toHaveLength(10);
      expect(screen.queryByRole("status")).toBeNull();
    });
  });
});
