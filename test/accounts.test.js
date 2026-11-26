import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { sessionApi } from "../worker/session.js";
import { workspaceApi } from "../worker/workspace.js";
import {
  initializeWorkspace,
  importPreviousWorkspace,
  readPreviousWorkspace,
  saveWorkspace,
  state,
} from "../web/modules/workspace.js";

const origin = "https://nextrole.example";
const workspace = {
  jobs: [],
  tasks: [],
  base: "Private resume",
  variants: {},
  linkedin: "",
};

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      new URL("../drizzle/0000_workspaces.sql", import.meta.url),
      "utf8",
    ),
  );
  return {
    prepare(sql) {
      return {
        bind(...args) {
          const statement = db.prepare(sql);
          return {
            first: () => statement.get(...args),
            run: () => ({ meta: statement.run(...args) }),
          };
        },
      };
    },
  };
}

function request({
  method = "GET",
  owner,
  browserAccount = owner,
  body,
  caller = origin,
} = {}) {
  const headers = { Origin: caller, "Content-Type": "application/json" };
  if (owner) headers["oai-authenticated-user-id"] = owner;
  if (browserAccount) headers["X-NextRole-Account"] = browserAccount;
  return new Request(origin + "/api/workspace", {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
}

test("the session endpoint reports the platform account and rejects anonymous users", async () => {
  assert.equal(sessionApi(request()).status, 401);
  assert.deepEqual(await sessionApi(request({ owner: "owner-a" })).json(), {
    id: "owner-a",
    email: "",
    provider: "chatgpt",
  });
});

test("cloud workspaces reject anonymous, switched-account, cross-origin and stale writes", async () => {
  const db = database();
  const api = (options) => workspaceApi(request(options), db, origin);
  const body = { workspace, revision: 0 };
  assert.equal((await api()).status, 401);
  assert.equal(
    (await api({ method: "PUT", owner: "a", browserAccount: "b", body }))
      .status,
    409,
  );
  assert.equal(
    (
      await api({
        method: "PUT",
        owner: "a",
        caller: "https://external.example",
        body,
      })
    ).status,
    403,
  );
  assert.equal((await api({ method: "PUT", owner: "a", body })).status, 200);
  assert.equal((await api({ method: "PUT", owner: "a", body })).status, 409);
  assert.deepEqual(await (await api({ owner: "a" })).json(), {
    workspace,
    revision: 1,
  });
  assert.deepEqual(await (await api({ owner: "b" })).json(), {
    workspace: null,
    revision: 0,
  });
});

test("previous browser data imports once and stays scoped to the selected account", () => {
  const storage = new Map([["nextrole-v1", JSON.stringify(workspace)]]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  });
  try {
    initializeWorkspace("a");
    assert.notEqual(state.base, workspace.base);
    assert.deepEqual(readPreviousWorkspace(), workspace);
    assert.equal(importPreviousWorkspace(), true);
    saveWorkspace();
    initializeWorkspace("b");
    assert.equal(readPreviousWorkspace(), null);
    assert.notEqual(state.base, workspace.base);
    initializeWorkspace("a");
    assert.equal(state.base, workspace.base);
  } finally {
    delete globalThis.localStorage;
  }
});
