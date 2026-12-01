/**
 * @fileoverview La fonction Netlify qui sert toutes les pages. `vite build --ssr` en fait un seul fichier, `netlify/functions/site.js`, qui
 * contient le code du site et l'`index.html` construit juste avant par `build:client`.
 */

import template from "../../dist/client/index.html?raw";
import { NOINDEX, SITE_URL } from "@/config";
import { getAllRoutes } from "@/router";
import { createHandler } from "./handler";
import { loadLinkedinPosts } from "./linkedinPosts";
import { render } from "./render";

const handle = createHandler({ template, render, getAllRoutes, getLinkedinPosts: loadLinkedinPosts, siteUrl: SITE_URL, noindex: NOINDEX });

export default (request: Request) => handle(request);

/** Les fichiers de `dist/client` (scripts, styles, images) passent avant la fonction : `dist/client/index.html` n'est donc pas publié. */
export const config = { path: "/*", preferStatic: true };
