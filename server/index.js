import { jobImportBundle } from "../scripts/job-import-bundle.js";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { isWorkspace } from "../web/modules/workspace.js";

const root = fileURLToPath(new URL("../web/", import.meta.url));
const dataDir = fileURLToPath(new URL("../.nextrole/", import.meta.url));
const port = Number(process.env.NEXTROLE_PORT || 4173);
const origin = "http://localhost:" + port;
const owner = "local-owner";
const limit = 2_000_000;
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(resolve(dataDir, "workspace.sqlite"));
db.exec(
  readFileSync(
    new URL("../drizzle/0000_workspaces.sql", import.meta.url),
    "utf8",
  ),
);
const read = db.prepare(
  "SELECT revision, data FROM workspaces WHERE owner_id = ?",
);
const insert = db.prepare(
  "INSERT OR IGNORE INTO workspaces(owner_id,revision,data) VALUES(?,1,?)",
);
const update =
  db.prepare(`UPDATE workspaces SET data = ?, revision = revision + 1,
  updated_at = CURRENT_TIMESTAMP WHERE owner_id = ? AND revision = ?`);

function json(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}

async function workspaceApi(req, res) {
  if (req.method === "GET") {
    const row = read.get(owner);
    return json(
      res,
      200,
      row
        ? { revision: row.revision, workspace: JSON.parse(row.data) }
        : { revision: 0, workspace: null },
    );
  }
  if (req.method !== "PUT")
    return json(res, 405, { error: "Method unavailable" });
  if (
    req.headers.origin !== origin ||
    req.headers["content-type"] !== "application/json"
  ) {
    return json(res, 403, { error: "Open NextRole at " + origin });
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit)
      return json(res, 413, { error: "Workspace exceeds 2 MB" });
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks));
  } catch {
    return json(res, 400, { error: "Invalid JSON" });
  }
  const { revision, workspace } = value ?? {};
  if (
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !isWorkspace(workspace)
  ) {
    return json(res, 400, { error: "Invalid workspace" });
  }
  const data = JSON.stringify(workspace);
  const result =
    revision === 0
      ? insert.run(owner, data)
      : update.run(data, owner, revision);
  if (result.changes !== 1)
    return json(res, 409, { error: "Workspace revision changed" });
  return json(res, 200, { revision: revision + 1 });
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};
const importScript = await jobImportBundle();
createServer(async (req, res) => {
  try {
    if (req.headers.host !== "localhost:" + port)
      return json(res, 403, { error: "Open NextRole at " + origin });
    const path = new URL(req.url, origin).pathname;
    if (path === "/api/workspace") return await workspaceApi(req, res);
    if (req.method !== "GET")
      return json(res, 405, { error: "Method unavailable" });
    if (path === "/vendor/job-import.js") {
      res.writeHead(200, { "Content-Type": mime[".js"] });
      return res.end(importScript);
    }
    const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    const type = mime[extname(file)];
    if (
      !file.startsWith(resolve(root) + sep) ||
      !type ||
      !(await stat(file).catch(() => null))?.isFile()
    ) {
      return json(res, 404, { error: "File unavailable" });
    }
    res.writeHead(200, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
    });
    createReadStream(file).pipe(res);
  } catch {
    if (!res.headersSent) json(res, 500, { error: "Local server error" });
    else res.end();
  }
}).listen(port, "127.0.0.1", () =>
  console.log("NextRole is ready at " + origin),
);
