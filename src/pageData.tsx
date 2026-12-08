import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n";
import type { LinkedinPage } from "@/api/Linkedin";

/** The data the server read to render a page: the browser reads it again before hydration, to render exactly the same page. */
export interface PageData {
  /** The language of the page. On the home, which has one address for every language, the server chose it from the cookie or the browser. */
  locale?: Locale;
  /** The first page of LinkedIn posts: `null` when the server could not read it, absent when the landing page is not the news page. */
  linkedinPosts?: LinkedinPage | null;
}

export const PAGE_DATA_ID = "page-data";

const PageDataContext = createContext<PageData>({});

export function PageDataProvider({ data = {}, children }: { data?: PageData; children: ReactNode }) {
  return <PageDataContext.Provider value={data}>{children}</PageDataContext.Provider>;
}

export function usePageData(): PageData {
  return useContext(PageDataContext);
}

/**
 * The page data, in a <script> tag that the browser does not read as code: `<` and the Unicode line separators
 * are written there as \uXXXX, so that a post text can neither close the tag nor break the line.
 */
export function renderPageData(data: PageData): string {
  if (Object.keys(data).length === 0) return "";

  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return `<script type="application/json" id="${PAGE_DATA_ID}">${json}</script>`;
}

/**
 * A reviver for `JSON.parse` that gives back a `Date` where JSON wrote one as text: the `createdAt` of the LinkedIn posts, the only dates the
 * server sends, which `JSON.stringify` writes as ISO strings.
 */
export function reviveDates(key: string, value: unknown): unknown {
  return key === "createdAt" && typeof value === "string" ? new Date(value) : value;
}

/**
 * The data of the HTML rendered by the server, to read before hydration: the browser must render exactly what the server rendered.
 * Without a tag, or with an unreadable tag (dev server, which renders nothing), the page has no data.
 */
export function readPageData(doc: Document = document): PageData {
  const text = doc.getElementById(PAGE_DATA_ID)?.textContent;
  if (!text) return {};

  try {
    return JSON.parse(text, reviveDates) as PageData;
  } catch {
    return {};
  }
}
