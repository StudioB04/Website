import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import createLinkedinPostMock, { createLinkedinPageMock } from "@/api/Linkedin/Linkedin.mock";
import { PageDataProvider, type PageData } from "@/pageData";
import { I18nProvider, dictionaries, translate, type Locale } from "@/i18n";
import { formatDate } from "@studio_b04/ds/utils";
import Blog from "./Blog";
import { forgetLinkedinPosts } from "./useLinkedinPosts";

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
const asked = () => fetchMock.mock.calls.map(([input]) => String(input));
const postedAt = (date: Date, locale: Locale = "fr") => translate(locale, "pages.blog.posted-at", { date: formatDate(date, locale) });
const shownCount = (shown: number, total: number, locale: Locale = "fr") => translate(locale, "pages.blog.shown", { shown, total });
const articles = () => screen.queryAllByRole("article");
const moreButton = () => screen.queryByRole("button", { name: dictionaries.fr.pages.blog.more });

/** What the server gives when a call does not say how many posts it wants: the page size is its choice, not the page's. */
const PAGE_SIZE = 10;

/** Answers `/api/linkedin-posts?from=…` as the server would, with `totalCount` posts in all. */
function serve(totalCount = 25) {
  fetchMock.mockImplementation(async input => {
    const { searchParams } = new URL(String(input), "https://example.com");
    const from = Number(searchParams.get("from"));
    const length = Number(searchParams.get("length") ?? PAGE_SIZE);

    return new Response(JSON.stringify(createLinkedinPageMock({ from, length, totalCount })));
  });
}

beforeEach(() => {
  forgetLinkedinPosts();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Blog page", () => {
  it("has a level 1 heading with the title of the page", () => {
    renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 1, totalCount: 1 }) });

    expect(screen.getByRole("heading", { level: 1, name: dictionaries.fr.pages.blog.title })).toBeDefined();
  });

  describe("posts", () => {
    const first = createLinkedinPostMock({ id: "urn:li:share:1", text: "Premier post", hashtags: [], createdAt: new Date(Date.UTC(2026, 10, 24, 10, 30)) });
    const second = createLinkedinPostMock({ id: "urn:li:share:2", text: "Second post", hashtags: [], createdAt: new Date(Date.UTC(2026, 10, 23, 10, 30)) });

    it("shows the date, the text and a link to LinkedIn for each post, in the order of the page", () => {
      renderBlog({ linkedinPosts: createLinkedinPageMock({ posts: [first, second] }) });

      const [one, two] = articles();

      expect(within(one).getByText(postedAt(first.createdAt)).getAttribute("datetime")).toBe("2026-11-24T10:30:00.000Z");
      expect(within(two).getByText(postedAt(second.createdAt))).toBeDefined();
      expect(one.textContent).toContain("Premier post");
      expect(two.textContent).toContain("Second post");
      expect(
        within(one)
          .getByRole("link", { name: `${postedAt(first.createdAt)} Premier post ${dictionaries.fr.pages.blog.read}` })
          .getAttribute("href"),
      ).toBe("https://www.linkedin.com/feed/update/urn:li:share:1/");
      expect(
        within(two)
          .getByRole("link", { name: `${postedAt(second.createdAt)} Second post ${dictionaries.fr.pages.blog.read}` })
          .getAttribute("href"),
      ).toBe("https://www.linkedin.com/feed/update/urn:li:share:2/");
    });

    it("shows the image that goes with a post of the type image", () => {
      const image = { url: "https://media.example.com/a.jpg", alt: "Le stand" };

      renderBlog({ linkedinPosts: createLinkedinPageMock({ posts: [{ ...first, type: "image", image }] }) });

      expect(within(articles()[0]).getByRole("img", { name: "Le stand" }).getAttribute("src")).toBe(image.url);
    });

    it("is written in the language of the page", () => {
      renderBlog({ linkedinPosts: createLinkedinPageMock({ posts: [first] }) }, "en");

      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(dictionaries.en.pages.blog.title);
      expect(within(articles()[0]).getByText(postedAt(first.createdAt, "en"))).toBeDefined();
      expect(
        within(articles()[0]).getByRole("link", { name: `${postedAt(first.createdAt, "en")} Premier post ${dictionaries.en.pages.blog.read}` }),
      ).toBeDefined();
    });

    it("lists the posts in an ordered list", () => {
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 3, totalCount: 3 }) });

      expect(screen.getByRole("list").tagName).toBe("OL");
      expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
    });

    it("does not offer more posts when all of them are shown", () => {
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 4 }) });

      expect(articles()).toHaveLength(4);
      expect(moreButton()).toBeNull();
      expect(screen.queryByText(shownCount(4, 4))).toBeNull();
    });
  });

  describe("without posts", () => {
    it.each([
      { name: "the server could not read the posts", data: { linkedinPosts: null } },
      { name: "there is no post", data: { linkedinPosts: createLinkedinPageMock({ posts: [] }) } },
    ])("says so and points to the LinkedIn page when $name", ({ data }) => {
      renderBlog(data);

      expect(screen.getByText(dictionaries.fr.pages.blog.empty)).toBeDefined();
      expect(screen.queryByRole("list")).toBeNull();
      expect(screen.getByRole("link", { name: new RegExp(dictionaries.fr.common.contact.linkedin.label) }).getAttribute("href")).toBe(
        dictionaries.fr.common.contact.linkedin.href,
      );
      expect(moreButton()).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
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
    it("asks for the first posts and shows them once loaded", async () => {
      serve(25);

      renderBlog({});

      expect(await screen.findAllByRole("article")).toHaveLength(10);
      expect(screen.queryByRole("status")).toBeNull();
      expect(asked()).toEqual(["/api/linkedin-posts?from=0"]);
    });
  });

  describe("see more", () => {
    it("tells how many posts are shown out of how many, next to a button to see more", () => {
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });

      expect(screen.getByText(shownCount(10, 25))).toBeDefined();
      expect(moreButton()).not.toBeNull();
    });

    it("loads 10 more posts under the ones shown, and tells the new count", async () => {
      serve(25);
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });
      const shown = articles().map(article => article.id);

      fireEvent.click(moreButton()!);

      await waitFor(() => expect(articles()).toHaveLength(20));
      expect(asked()).toEqual(["/api/linkedin-posts?from=10"]);
      expect(
        articles()
          .map(article => article.id)
          .slice(0, 10),
      ).toEqual(shown);
      expect(screen.getByText(shownCount(20, 25))).toBeDefined();
    });

    it("removes the button, and moves the focus to the first new post, when the last posts arrive", async () => {
      serve(14);
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 14 }) });
      const button = moreButton()!;
      button.focus();

      fireEvent.click(button);

      await waitFor(() => expect(articles()).toHaveLength(14));
      expect(moreButton()).toBeNull();
      expect(document.activeElement).toBe(screen.getAllByRole("listitem")[10]);
      expect(screen.queryByText(shownCount(14, 14))).toBeNull();
    });

    it("moves the focus to the first new post when there are still more to load", async () => {
      serve(25);
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });

      fireEvent.click(moreButton()!);

      await waitFor(() => expect(articles()).toHaveLength(20));
      expect(document.activeElement).toBe(screen.getAllByRole("listitem")[10]);
    });

    it("says that posts are loading, and disables the button, until they arrive", async () => {
      let answer: (response: Response) => void = () => {};
      fetchMock.mockReturnValue(new Promise<Response>(resolve => (answer = resolve)));
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });

      fireEvent.click(moreButton()!);

      expect(await screen.findByRole("status")).toBeDefined();
      expect(screen.getByRole("list").getAttribute("aria-busy")).toBe("true");
      expect(articles()).toHaveLength(10);
      expect((moreButton() as HTMLButtonElement).disabled).toBe(true);

      answer(new Response(JSON.stringify(createLinkedinPageMock({ from: 10, length: 10, totalCount: 25 }))));

      await waitFor(() => expect(articles()).toHaveLength(20));
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.getByRole("list").getAttribute("aria-busy")).toBe("false");
      expect((moreButton() as HTMLButtonElement).disabled).toBe(false);
    });

    it("tells that the next posts could not be loaded, keeps the ones shown and lets the visitor try again", async () => {
      fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) });

      fireEvent.click(moreButton()!);

      expect((await screen.findByRole("alert")).textContent).toBe(dictionaries.fr.pages.blog.error);
      expect(articles()).toHaveLength(10);
      expect((moreButton() as HTMLButtonElement).disabled).toBe(false);

      serve(25);
      fireEvent.click(moreButton()!);

      await waitFor(() => expect(articles()).toHaveLength(20));
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("is written in the language of the page", () => {
      renderBlog({ linkedinPosts: createLinkedinPageMock({ length: 10, totalCount: 25 }) }, "en");

      expect(screen.getByRole("button", { name: dictionaries.en.pages.blog.more })).toBeDefined();
      expect(screen.getByText(shownCount(10, 25, "en"))).toBeDefined();
    });
  });

  describe("coming back to the page", () => {
    it("shows again all the posts loaded, without a new call", async () => {
      serve(50);
      const first = renderBlog({});
      await waitFor(() => expect(articles()).toHaveLength(10));
      for (let count = 20; count <= 50; count += 10) {
        fireEvent.click(moreButton()!);
        await waitFor(() => expect(articles()).toHaveLength(count));
      }
      first.unmount();
      fetchMock.mockClear();

      renderBlog({});

      expect(articles()).toHaveLength(50);
      expect(moreButton()).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
