import { loadEnv, type Plugin } from "vite";

const POSTS_PATH = "/api/linkedin-posts";
const VARIABLES_PREFIX = "LINKEDIN_";

/**
 * Development only. `vite` has no Node server, so `/api/linkedin-posts` would not exist and the news page would have no posts: this plugin answers it
 * with the code of the real server (`createHandler` and `getLinkedinPosts`, loaded by Vite so that a change of these files is taken into account).
 * The `LINKEDIN_*` variables are read from `.env` into Node's environment, as Netlify gives them to the function. They have no `VITE_` prefix: they are
 * never sent to the browser. Variables already in the environment are kept. Not under Vitest, which starts a Vite server too: a `.env` would give
 * the token to the tests.
 */
export function linkedinDevApi(): Plugin {
  return {
    name: "linkedin-dev-api",
    apply: (_config, { command }) => command === "serve" && !process.env.VITEST,
    configureServer(server) {
      for (const [name, value] of Object.entries(loadEnv(server.config.mode, server.config.envDir, VARIABLES_PREFIX))) {
        process.env[name] ??= value;
      }

      server.middlewares.use(POSTS_PATH, async (request, response, next) => {
        try {
          const { createHandler } = (await server.ssrLoadModule("/src/server/handler.ts")) as typeof import("../../src/server/handler.ts");
          const { getLinkedinPosts } = (await server.ssrLoadModule("/src/api/Linkedin/Linkedin.ts")) as typeof import("../../src/api/Linkedin/Linkedin.ts");
          const handle = createHandler({
            template: "",
            render: () => Promise.reject(new Error("Pages are not rendered by the development API.")),
            routes: [],
            getLinkedinPosts,
            siteUrl: "http://localhost",
            noindex: false,
          });
          const answer = await handle(new Request(new URL(request.originalUrl ?? POSTS_PATH, "http://localhost"), { method: request.method }));

          response.statusCode = answer.status;
          answer.headers.forEach((value, name) => response.setHeader(name, value));
          response.end(Buffer.from(await answer.arrayBuffer()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
