import { jobImportBundle } from "./job-import-bundle.js";
import { readFile, readdir } from "node:fs/promises";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../", import.meta.url);
const client = new URL("web/", root);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

async function assetPaths(directory = "") {
  const entries = await readdir(new URL(directory, client), {
    withFileTypes: true,
  });
  const paths = await Promise.all(
    entries.map((entry) => {
      const path = directory + entry.name;
      return entry.isDirectory() ? assetPaths(path + "/") : [path];
    }),
  );
  return paths
    .flat()
    .filter((path) => Object.hasOwn(types, extname(path)))
    .sort();
}

const assets = Object.fromEntries(
  await Promise.all(
    (await assetPaths()).map(async (path) => [
      path === "index.html" ? "/" : "/" + path,
      {
        type: types[extname(path)],
        body: await readFile(new URL(path, client), "utf8"),
      },
    ]),
  ),
);

const authClient = await build({
  stdin: {
    contents: 'export { AuthClient } from "@supabase/auth-js";',
    resolveDir: fileURLToPath(root),
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  write: false,
});
assets["/vendor/auth-client.js"] = {
  type: types[".js"],
  body: authClient.outputFiles[0].text,
};

assets["/vendor/job-import.js"] = {
  type: types[".js"],
  body: await jobImportBundle(),
};

await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ["worker/index.js"],
  outfile: "dist/server/index.js",
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  plugins: [
    {
      name: "nextrole-assets",
      setup(build) {
        build.onResolve({ filter: /^\.\/assets\.js$/ }, () => ({
          path: "nextrole-assets",
          namespace: "nextrole",
        }));
        build.onLoad({ filter: /.*/, namespace: "nextrole" }, () => ({
          contents: "export const assets = " + JSON.stringify(assets),
        }));
      },
    },
  ],
});
