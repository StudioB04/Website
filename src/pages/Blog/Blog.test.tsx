import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPage } from "@/linkedin/linkedinPost.fixture";
import { PageDataProvider, type PageData } from "@/pageData";
import { I18nProvider, dictionaries, type Locale } from "@/i18n";
import Blog from "./Blog";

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
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 1) });

    const heading = screen.getByRole("heading", { level: 1, name: dictionaries.fr.pages.blog.title });

    expect(heading.getAttribute("tabindex")).toBe("-1");
  });

  describe("posts", () => {
    it("shows the date, the text and a link to LinkedIn for each post, most recent first", () => {
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 2) });

      const [first, second] = articles();

      expect(within(first).getByText("24 novembre 2026").getAttribute("datetime")).toBe("2026-11-24T10:30:00.000Z");
      expect(within(second).getByText("23 novembre 2026")).toBeDefined();
      expect(first.textContent).toContain("Post 1");
      expect(second.textContent).toContain("Post 2");
      expect(within(first).getByRole("link", { name: "Lire sur LinkedIn : post du 24 novembre 2026" }).getAttribute("href")).toBe(
        "https://www.linkedin.com/feed/update/urn:li:share:1/",
      );
    });

    it("shows the images that LinkedIn answered besides the posts", () => {
      const data = createLinkedinPage(0, 10, 1, {
        images: { results: { "urn:li:image:A": { downloadUrl: "https://media.example.com/a.jpg" } }, statuses: {}, errors: {} },
      });
      data.posts.elements[0].content = { media: { id: "urn:li:image:A", altText: "Le stand" } };

      renderBlog({ linkedinPosts: data });

      expect(within(articles()[0]).getByRole("img", { name: "Le stand" }).getAttribute("src")).toBe("https://media.example.com/a.jpg");
    });

    it("is written in the language of the page", () => {
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 1) }, "en");

      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.blog.title);
      expect(within(articles()[0]).getByText("November 24, 2026")).toBeDefined();
      expect(within(articles()[0]).getByRole("link", { name: "Read on LinkedIn: post from November 24, 2026" })).toBeDefined();
    });

    it("lists the posts in an ordered list", () => {
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 3) });

      expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
    });
  });

  describe("without posts", () => {
    it.each([
      { name: "the server could not read the posts", data: { linkedinPosts: null } },
      { name: "there is no post", data: { linkedinPosts: createLinkedinData([]) } },
    ])("says so and points to the LinkedIn page when $name", ({ data }) => {
      renderBlog(data);

      expect(screen.getByText(dictionaries.fr.pages.blog.empty)).toBeDefined();
      expect(screen.queryByRole("list")).toBeNull();
      expect(screen.getByRole("link", { name: new RegExp(dictionaries.fr.common.contact.linkedin.label) }).getAttribute("href")).toBe(
        dictionaries.fr.common.contact.linkedin.href,
      );
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("says that the posts are loading while the API is asked, without telling that there is no post", () => {
      fetchMock.mockReturnValue(new Promise(() => {}));

      renderBlog({});

      expect(screen.getByRole("status").textContent).toBe(dictionaries.fr.pages.blog.loading);
      expect(screen.queryByText(dictionaries.fr.pages.blog.empty)).toBeNull();
    });

    it("says that there is no news when the API cannot give the posts", async () => {
      fetchMock.mockResolvedValue(new Response('{"error":"unavailable"}', { status: 503 }));

      renderBlog({});

      expect(await screen.findByText(dictionaries.fr.pages.blog.empty)).toBeDefined();
      expect(screen.queryByRole("status")).toBeNull();
    });
  });

  describe("arrival from another page", () => {
    it("shows the posts that the API gave once loaded", async () => {
      fetchMock.mockResolvedValue(new Response(JSON.stringify(createLinkedinPage(0, 10, 12))));

      renderBlog({});

      expect(await screen.findAllByRole("article")).toHaveLength(10);
      expect(screen.queryByRole("status")).toBeNull();
      expect(String(fetchMock.mock.calls[0][0])).toBe("/api/linkedin-posts?start=0");
    });
  });
});
