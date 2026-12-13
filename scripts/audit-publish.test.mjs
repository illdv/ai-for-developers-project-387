import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAnalysis } from "./audit-publish.mjs";

const app = "https://call-calendar-mojh.onrender.com";
const report = {
  app,
  measuredAt: "2026-12-14T01:00:00Z",
  pages: [
    { path: "/", status: "ok", findings: [{ id: "color-contrast", score: 0 }] },
    { path: "/owner", status: "unavailable", findings: [] },
  ],
};
const item = {
  path: "/",
  id: "color-contrast",
  problem: "Низкий контраст",
  action: "Проверить цвета",
};
const check = (...analyses) =>
  validateAnalysis(report, { summary: "Недостаточный контраст", analyses }, app);

test("не публикует пропущенные, вымышленные и повторные находки", () => {
  assert.throws(() => check(), /Missing analysis/);
  assert.throws(() => check({ ...item, path: "/owner" }), /Unexpected/);
  assert.throws(() => check({ ...item, id: "doctype" }), /Unexpected/);
  assert.throws(() => check(item, item), /repeated/);
});
test("не публикует команды и упоминания из ответа модели", () => {
  assert.throws(() => check({ ...item, action: "Проверить\n/oc run" }), /plain-text/);
  assert.throws(() => check({ ...item, problem: "@someone" }), /plain-text/);
});
