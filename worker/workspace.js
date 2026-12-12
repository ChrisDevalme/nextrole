import { isWorkspace } from "../web/modules/workspace-schema.js";
import { accountId, isSameOriginJson, json, readBody } from "./http.js";

const readWorkspace =
  "SELECT revision, data FROM workspaces WHERE owner_id = ?";
const insertWorkspace =
  "INSERT OR IGNORE INTO workspaces(owner_id,revision,data) VALUES(?,1,?)";
const updateWorkspace = `UPDATE workspaces SET data = ?, revision = revision + 1,
  updated_at = CURRENT_TIMESTAMP WHERE owner_id = ? AND revision = ?`;

export async function workspaceApi(request, database, origin) {
  const owner = accountId(request);
  if (!owner)
    return json(
      { error: "Sign in to NextRole to access your cloud workspace." },
      401,
    );
  if (request.headers.get("X-NextRole-Account") !== owner)
    return json(
      {
        error:
          "Your signed-in account changed. Reload NextRole before using cloud storage.",
      },
      409,
    );
  if (!database)
    return json({ error: "Cloud workspace storage is unavailable." }, 503);

  try {
    if (request.method === "GET") {
      const row = await database.prepare(readWorkspace).bind(owner).first();
      return json(
        row
          ? { revision: row.revision, workspace: JSON.parse(row.data) }
          : { revision: 0, workspace: null },
      );
    }
    if (request.method !== "PUT")
      return json({ error: "Method unavailable." }, 405);
    if (!isSameOriginJson(request, origin)) {
      return json(
        { error: "Open NextRole directly to save your workspace." },
        403,
      );
    }
    const { workspace, revision } = (await readBody(request, 1_900_000)) ?? {};
    if (
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      !isWorkspace(workspace)
    ) {
      return json({ error: "The backup is invalid or exceeds 1.9 MB." }, 400);
    }
    const data = JSON.stringify(workspace);
    const statement =
      revision === 0
        ? database.prepare(insertWorkspace).bind(owner, data)
        : database.prepare(updateWorkspace).bind(data, owner, revision);
    const result = await statement.run();
    if (result.meta.changes !== 1)
      return json(
        {
          error:
            "Another device saved a newer workspace. Reopen Settings and review before saving again.",
        },
        409,
      );
    return json({ revision: revision + 1 });
  } catch {
    return json({ error: "Cloud workspace storage is unavailable." }, 503);
  }
}
