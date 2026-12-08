import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import createLinkedinPostMock, { createLinkedinPageMock } from "@/api/Linkedin/Linkedin.mock";
import { PAGE_DATA_ID, PageDataProvider, readPageData, renderPageData, reviveDates, usePageData } from "./pageData";

const post = createLinkedinPostMock({ id: "urn:li:share:1", text: "Bonjour", hashtags: [] });
const linkedin = createLinkedinPageMock({ posts: [post] });

function pageWith(html: string) {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = html;
  return doc;
}

describe("page data", () => {
  describe("renderPageData", () => {
    it("writes nothing when the page has no data", () => {
      expect(renderPageData({})).toBe("");
    });

    it("writes the data in a JSON script tag", () => {
      expect(renderPageData({ linkedinPosts: linkedin })).toBe(
        `<script type="application/json" id="${PAGE_DATA_ID}">${JSON.stringify({ linkedinPosts: linkedin })}</script>`,
      );
    });

    it("writes the language of the visitor alone, which every page has", () => {
      expect(renderPageData({ locale: "en" })).toBe(`<script type="application/json" id="${PAGE_DATA_ID}">{"locale":"en"}</script>`);
    });

    it("keeps a null value, which says that the posts could not be read", () => {
      expect(renderPageData({ linkedinPosts: null })).toContain('{"linkedinPosts":null}');
    });

    it("cannot be closed or broken by the text of a post", () => {
      const text = `</script><script>alert(1)</script> <!-- \u2028 \u2029 $& $' "quotes"`;

      const html = renderPageData({ linkedinPosts: createLinkedinPageMock({ posts: [{ ...post, text }] }) });
      const body = html.slice(html.indexOf(">") + 1, html.lastIndexOf("</script>"));

      expect(body).not.toContain("<");
      expect(body).not.toMatch(/[\u2028\u2029]/);
      expect(JSON.parse(body).linkedinPosts.posts[0].text).toBe(text);
    });
  });

  describe("readPageData", () => {
    it("reads what renderPageData wrote, whatever the text of the posts", () => {
      const data = { linkedinPosts: createLinkedinPageMock({ posts: [{ ...post, text: `</script> \u2028 $& "x"` }] }) };

      expect(readPageData(pageWith(renderPageData(data)))).toEqual(data);
    });

    it("gives back a Date for the date of each post, which JSON wrote as text", () => {
      const date = new Date(Date.UTC(2026, 10, 24, 10, 30));
      const html = renderPageData({ linkedinPosts: createLinkedinPageMock({ posts: [{ ...post, createdAt: date }] }) });

      expect(html).toContain('"createdAt":"2026-11-24T10:30:00.000Z"');
      expect(readPageData(pageWith(html)).linkedinPosts?.posts[0].createdAt).toEqual(date);
    });

    it("reads the language of the visitor", () => {
      expect(readPageData(pageWith(renderPageData({ locale: "en" })))).toEqual({ locale: "en" });
    });

    it("reads the document of the page by default", () => {
      document.body.innerHTML = renderPageData({ linkedinPosts: linkedin });

      expect(readPageData()).toEqual({ linkedinPosts: linkedin });

      document.body.innerHTML = "";
    });

    it("gives no data without the script tag", () => {
      expect(readPageData(pageWith(`<div id="root"></div>`))).toEqual({});
    });

    it("gives no data when the script tag is empty or not JSON", () => {
      expect(readPageData(pageWith(`<script type="application/json" id="${PAGE_DATA_ID}"></script>`))).toEqual({});
      expect(readPageData(pageWith(`<script type="application/json" id="${PAGE_DATA_ID}">{oops</script>`))).toEqual({});
    });
  });

  describe("reviveDates", () => {
    it("turns the text of a createdAt into a Date", () => {
      expect(JSON.parse('{"createdAt":"2026-11-24T10:30:00.000Z"}', reviveDates)).toEqual({ createdAt: new Date(Date.UTC(2026, 10, 24, 10, 30)) });
    });

    it("leaves the other fields as they are, a text that looks like a date included", () => {
      expect(JSON.parse('{"text":"2026-11-24T10:30:00.000Z","createdAt":null,"count":3}', reviveDates)).toEqual({
        text: "2026-11-24T10:30:00.000Z",
        createdAt: null,
        count: 3,
      });
    });
  });

  describe("PageDataProvider", () => {
    function Posts() {
      const { linkedinPosts } = usePageData();
      return <p>{linkedinPosts === undefined ? "no data" : (linkedinPosts?.posts.length ?? "unavailable")}</p>;
    }

    it("gives the data of the page to the components", () => {
      render(
        <PageDataProvider data={{ linkedinPosts: createLinkedinPageMock({ posts: [post, post] }) }}>
          <Posts />
        </PageDataProvider>,
      );

      expect(screen.getByText("2")).toBeDefined();
    });

    it("tells the components that the posts are unavailable", () => {
      render(
        <PageDataProvider data={{ linkedinPosts: null }}>
          <Posts />
        </PageDataProvider>,
      );

      expect(screen.getByText("unavailable")).toBeDefined();
    });

    it("has no data without a provider, or without the data prop", () => {
      const { unmount } = render(<Posts />);
      expect(screen.getByText("no data")).toBeDefined();
      unmount();

      render(
        <PageDataProvider>
          <Posts />
        </PageDataProvider>,
      );
      expect(screen.getByText("no data")).toBeDefined();
    });
  });
});
