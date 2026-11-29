import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinPost } from "@/api";
import { createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import { PageDataProvider, type PageData } from "@/data";
import { I18nProvider, dictionaries, type Locale } from "@/i18n";
import Blog from "./Blog";

// Ce fichier teste la pagination seule : le contenu d'un post est l'affaire de `LinkedinPost`, remplacé ici par son identifiant.
vi.mock("@/components", async () => {
  const { createElement } = await import("react");

  return { LinkedinPost: ({ data }: { data: { id: string } }) => createElement("span", null, data.id) };
});

function makePosts(count: number): LinkedinPost[] {
  return Array.from({ length: count }, (_, index) => createLinkedinPost({
    id: `post-${index + 1}`,
    url: `https://www.linkedin.com/feed/update/urn:li:share:${index + 1}/`,
    text: `Post ${index + 1}`,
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
const messages = dictionaries.fr.pages.blog.pagination;
const items = () => within(screen.getByRole("list")).getAllByRole("listitem");
const ids = () => items().map(item => item.textContent);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => `post-${from + index}`);
const previous = () => screen.getByRole("button", { name: messages.previous }) as HTMLButtonElement;
const next = () => screen.getByRole("button", { name: messages.next }) as HTMLButtonElement;
const navigation = () => screen.getByRole("navigation", { name: messages.label });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Blog page pagination", () => {
  it("shows ten posts per page, and no navigation when they all fit on the first page", () => {
    renderBlog({ linkedinPosts: makePosts(10) });

    expect(ids()).toEqual(range(1, 10));
    expect(screen.queryByRole("navigation", { name: messages.label })).toBeNull();
    expect(screen.queryByRole("button", { name: messages.next })).toBeNull();
  });

  it("starts on the first page, with the page number and the posts shown out of the total", () => {
    renderBlog({ linkedinPosts: makePosts(25) });

    expect(ids()).toEqual(range(1, 10));
    expect(within(navigation()).getByText("Page 1 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Posts 1 à 10 sur 25")).toBeDefined();
  });

  it("disables the previous button on the first page", () => {
    renderBlog({ linkedinPosts: makePosts(25) });

    expect(previous().disabled).toBe(true);
    expect(next().disabled).toBe(false);
  });

  it("shows the next ten posts at each click on the next button, down to the last page", () => {
    renderBlog({ linkedinPosts: makePosts(25) });

    fireEvent.click(next());

    expect(ids()).toEqual(range(11, 20));
    expect(within(navigation()).getByText("Page 2 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Posts 11 à 20 sur 25")).toBeDefined();
    expect(previous().disabled).toBe(false);
    expect(next().disabled).toBe(false);

    fireEvent.click(next());

    expect(ids()).toEqual(range(21, 25));
    expect(within(navigation()).getByText("Page 3 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Posts 21 à 25 sur 25")).toBeDefined();
  });

  it("disables the next button on the last page", () => {
    renderBlog({ linkedinPosts: makePosts(25) });

    fireEvent.click(next());
    fireEvent.click(next());

    expect(next().disabled).toBe(true);
    expect(previous().disabled).toBe(false);
  });

  it("goes back to the previous posts with the previous button", () => {
    renderBlog({ linkedinPosts: makePosts(25) });
    fireEvent.click(next());
    fireEvent.click(next());

    fireEvent.click(previous());
    expect(ids()).toEqual(range(11, 20));

    fireEvent.click(previous());
    expect(ids()).toEqual(range(1, 10));
    expect(previous().disabled).toBe(true);
  });

  it("says which post it is when the last page has only one", () => {
    renderBlog({ linkedinPosts: makePosts(21) });

    fireEvent.click(next());
    fireEvent.click(next());

    expect(ids()).toEqual(["post-21"]);
    expect(within(navigation()).getByText("Page 3 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Post 21 sur 21")).toBeDefined();
  });

  it("is a navigation landmark with a name, made of two buttons", () => {
    renderBlog({ linkedinPosts: makePosts(25) });

    expect(within(navigation()).getAllByRole("button")).toHaveLength(2);
  });

  describe("focus", () => {
    it("does not move on the first display", () => {
      renderBlog({ linkedinPosts: makePosts(25) });

      expect(document.activeElement).toBe(document.body);
    });

    it("goes to the first post of the new page, so that the keyboard does not stay under posts that are gone", () => {
      renderBlog({ linkedinPosts: makePosts(25) });

      fireEvent.click(next());
      expect(document.activeElement).toBe(items()[0]);
      expect(document.activeElement?.textContent).toBe("post-11");

      fireEvent.click(next());
      expect(document.activeElement).toBe(items()[0]);
      expect(document.activeElement?.textContent).toBe("post-21");

      fireEvent.click(previous());
      expect(document.activeElement).toBe(items()[0]);
      expect(document.activeElement?.textContent).toBe("post-11");
    });

    it("can receive it without being a stop of the tab key", () => {
      renderBlog({ linkedinPosts: makePosts(25) });

      expect(items()[0].getAttribute("tabindex")).toBe("-1");
    });
  });

  it("is written in the language of the page", () => {
    renderBlog({ linkedinPosts: makePosts(25) }, "en");

    const english = dictionaries.en.pages.blog.pagination;

    expect(within(screen.getByRole("navigation", { name: english.label })).getByText("Page 1 of 3")).toBeDefined();
    expect(screen.getByText("Posts 1 to 10 of 25")).toBeDefined();
    expect(screen.getByRole("button", { name: english.previous })).toBeDefined();
    expect(screen.getByRole("button", { name: english.next })).toBeDefined();
  });

  it("paginates the posts loaded from the JSON file of the build, after an arrival from another page", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(makePosts(12))));

    renderBlog({});

    expect(await screen.findByRole("list")).toBeDefined();
    expect(ids()).toEqual(range(1, 10));

    fireEvent.click(next());

    expect(ids()).toEqual(range(11, 12));
    expect(within(navigation()).getByText("Posts 11 à 12 sur 12")).toBeDefined();
  });

  it("shows no navigation without posts", () => {
    renderBlog({ linkedinPosts: [] });

    expect(screen.queryByRole("navigation", { name: messages.label })).toBeNull();
  });
});
