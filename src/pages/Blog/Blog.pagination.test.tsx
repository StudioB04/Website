import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLinkedinData, createLinkedinPage } from "@/linkedin/linkedinPost.fixture";
import { PageDataProvider, type PageData } from "@/pageData";
import { I18nProvider, dictionaries, type Locale } from "@/i18n";
import Blog from "./Blog";

/** This file tests pagination alone: the content of a post is the business of `LinkedinPost`, replaced here by its identifier. */
vi.mock("@/components", async importOriginal => {
  const { createElement } = await import("react");

  return {
    ...(await importOriginal<typeof import("@/components")>()),
    LinkedinPost: ({ data }: { data: { id: string } }) => createElement("span", null, data.id),
  };
});

function renderBlog(data: PageData, locale: Locale = "fr") {
  return render(
    <I18nProvider locale={locale}>
      <PageDataProvider data={data}>
        <Blog />
      </PageDataProvider>
    </I18nProvider>,
  );
}

/** The server: a page of 10 posts out of `total`, at the requested rank. */
function serve(total: number) {
  fetchMock.mockImplementation(
    async input => new Response(JSON.stringify(createLinkedinPage(Number(new URL(String(input), "https://example.com").searchParams.get("start")), 10, total))),
  );
}

const fetchMock = vi.fn<typeof fetch>();
const messages = dictionaries.fr.pages.blog.pagination;
const items = () => within(screen.getByRole("list")).getAllByRole("listitem");
const ids = () => items().map(item => item.textContent);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => `urn:li:share:${from + index}`);
const previous = () => screen.getByRole("button", { name: messages.previous }) as HTMLButtonElement;
const next = () => screen.getByRole("button", { name: messages.next }) as HTMLButtonElement;
const navigation = () => screen.getByRole("navigation", { name: messages.label });

/** A click on Next, and the next page displayed once it has arrived. */
async function clickNext(firstOfNextPage: string) {
  fireEvent.click(next());
  await waitFor(() => expect(items()[0].textContent).toBe(firstOfNextPage));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Blog page pagination", () => {
  it("shows ten posts per page, and no navigation when they all fit on the first page", () => {
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 10) });

    expect(ids()).toEqual(range(1, 10));
    expect(screen.queryByRole("navigation", { name: messages.label })).toBeNull();
    expect(screen.queryByRole("button", { name: messages.next })).toBeNull();
  });

  it("starts on the first page, with the page number and the posts shown out of the total", () => {
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

    expect(ids()).toEqual(range(1, 10));
    expect(within(navigation()).getByText("Page 1 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Posts 1 à 10 sur 25")).toBeDefined();
  });

  it("disables the previous button on the first page", () => {
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

    expect(previous().disabled).toBe(true);
    expect(next().disabled).toBe(false);
  });

  it("asks the API for the next ten posts at each click on the next button, down to the last page", async () => {
    serve(25);
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

    await clickNext("urn:li:share:11");

    expect(ids()).toEqual(range(11, 20));
    expect(within(navigation()).getByText("Page 2 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Posts 11 à 20 sur 25")).toBeDefined();
    expect(previous().disabled).toBe(false);
    expect(next().disabled).toBe(false);

    await clickNext("urn:li:share:21");

    expect(ids()).toEqual(range(21, 25));
    expect(within(navigation()).getByText("Page 3 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Posts 21 à 25 sur 25")).toBeDefined();
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual(["/api/linkedin-posts?start=10", "/api/linkedin-posts?start=20"]);
  });

  it("disables the next button on the last page", async () => {
    serve(25);
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

    await clickNext("urn:li:share:11");
    await clickNext("urn:li:share:21");

    expect(next().disabled).toBe(true);
    expect(previous().disabled).toBe(false);
  });

  it("goes back to the previous posts with the previous button, without asking for them again", async () => {
    serve(25);
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });
    await clickNext("urn:li:share:11");
    await clickNext("urn:li:share:21");

    fireEvent.click(previous());
    expect(ids()).toEqual(range(11, 20));

    fireEvent.click(previous());
    expect(ids()).toEqual(range(1, 10));
    expect(previous().disabled).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("says which post it is when the last page has only one", async () => {
    serve(21);
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 21) });

    await clickNext("urn:li:share:11");
    await clickNext("urn:li:share:21");

    expect(ids()).toEqual(["urn:li:share:21"]);
    expect(within(navigation()).getByText("Page 3 sur 3")).toBeDefined();
    expect(within(navigation()).getByText("Post 21 sur 21")).toBeDefined();
  });

  it("is a navigation landmark with a name, made of two buttons", () => {
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

    expect(within(navigation()).getAllByRole("button")).toHaveLength(2);
  });

  describe("while a page loads", () => {
    it("keeps the posts, says that the news are loading, and shows the new page when it arrives", async () => {
      let answer: (response: Response) => void = () => {};
      fetchMock.mockReturnValue(new Promise<Response>(resolve => (answer = resolve)));
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

      fireEvent.click(next());

      expect(ids()).toEqual(range(1, 10));
      expect(screen.getByRole("status").textContent).toBe(dictionaries.fr.pages.blog.loading);
      expect(screen.getByRole("list").getAttribute("aria-busy")).toBe("true");

      answer(new Response(JSON.stringify(createLinkedinPage(10, 10, 25))));

      await waitFor(() => expect(ids()).toEqual(range(11, 20)));
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.getByRole("list").getAttribute("aria-busy")).toBe("false");
    });

    it("tells that the next posts could not be loaded, stays on the page, and shows them at the next click", async () => {
      fetchMock.mockResolvedValueOnce(new Response("", { status: 502 }));
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

      fireEvent.click(next());

      expect((await screen.findByRole("alert")).textContent).toBe(messages.error);
      expect(ids()).toEqual(range(1, 10));

      serve(25);
      await clickNext("urn:li:share:11");

      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  describe("focus", () => {
    it("does not move on the first display", () => {
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

      expect(document.activeElement).toBe(document.body);
    });

    it("goes to the first post of the new page, so that the keyboard does not stay under posts that are gone", async () => {
      serve(25);
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

      await clickNext("urn:li:share:11");
      await waitFor(() => expect(document.activeElement).toBe(items()[0]));
      expect(document.activeElement?.textContent).toBe("urn:li:share:11");

      await clickNext("urn:li:share:21");
      await waitFor(() => expect(document.activeElement).toBe(items()[0]));
      expect(document.activeElement?.textContent).toBe("urn:li:share:21");

      fireEvent.click(previous());
      expect(document.activeElement).toBe(items()[0]);
      expect(document.activeElement?.textContent).toBe("urn:li:share:11");
    });

    it("does not move when the next page fails to load", async () => {
      fetchMock.mockResolvedValueOnce(new Response("", { status: 502 }));
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });
      next().focus();

      fireEvent.click(next());
      await screen.findByRole("alert");

      expect(document.activeElement).toBe(next());
    });

    it("can receive it without being a stop of the tab key", () => {
      renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) });

      expect(items()[0].getAttribute("tabindex")).toBe("-1");
      expect(items()[1].hasAttribute("tabindex")).toBe(false);
    });
  });

  it("is written in the language of the page", () => {
    renderBlog({ linkedinPosts: createLinkedinPage(0, 10, 25) }, "en");

    const english = dictionaries.en.pages.blog.pagination;

    expect(within(screen.getByRole("navigation", { name: english.label })).getByText("Page 1 of 3")).toBeDefined();
    expect(screen.getByText("Posts 1 to 10 of 25")).toBeDefined();
    expect(screen.getByRole("button", { name: english.previous })).toBeDefined();
    expect(screen.getByRole("button", { name: english.next })).toBeDefined();
  });

  it("paginates the posts asked to the API, after an arrival from another page", async () => {
    serve(12);

    renderBlog({});

    expect(await screen.findByRole("list")).toBeDefined();
    expect(ids()).toEqual(range(1, 10));

    await clickNext("urn:li:share:11");

    expect(ids()).toEqual(range(11, 12));
    expect(within(navigation()).getByText("Posts 11 à 12 sur 12")).toBeDefined();
  });

  it("shows no navigation without posts", () => {
    renderBlog({ linkedinPosts: createLinkedinData([]) });

    expect(screen.queryByRole("navigation", { name: messages.label })).toBeNull();
  });
});
