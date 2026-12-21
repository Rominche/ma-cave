import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./app.js";

test("GET /health répond ok avec la version", async () => {
  const app = buildApp({ version: "abc123" });
  const res = await app.inject({ method: "GET", url: "/health" });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { status: "ok", service: "ma-cave-api", version: "abc123" });
  await app.close();
});

test("version « dev » par défaut", async () => {
  const app = buildApp();
  const res = await app.inject({ method: "GET", url: "/health" });
  assert.equal(res.json().version, "dev");
  await app.close();
});

test("route inconnue : 404", async () => {
  const app = buildApp();
  const res = await app.inject({ method: "GET", url: "/nexiste-pas" });
  assert.equal(res.statusCode, 404);
  await app.close();
});
