import { fileURLToPath } from "node:url";
import { build } from "esbuild";

export async function jobImportBundle() {
  const result = await build({
    stdin: {
      contents:
        'export { readSheet } from "read-excel-file/browser"; export { parse } from "papaparse";',
      resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify: true,
    write: false,
  });
  return result.outputFiles[0].text;
}
