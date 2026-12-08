/**
 * @fileoverview The Netlify function that serves every page. `vite build --ssr` turns it into a single file, `netlify/functions/site.js`, which
 * contains the code of the site and the `index.html` built just before by `build:client`.
 */

import template from "../../dist/client/index.html?raw";
import { NOINDEX, SITE_URL } from "@/config";
import { getAllRoutes } from "@/router";
import { createHandler } from "./handler";
import { loadLinkedinPosts } from "./linkedinPosts";
import { render } from "./render";

const handle = createHandler({ template, render, getAllRoutes, getLinkedinPosts: loadLinkedinPosts, siteUrl: SITE_URL, noindex: NOINDEX });

export default (request: Request) => handle(request);

/** The files of `dist/client` (scripts, styles, images) go before the function: `dist/client/index.html` is therefore not published. */
export const config = { path: "/*", preferStatic: true };
