import assert from "node:assert/strict";
import { test } from "node:test";
import { journal, validateAnalysis } from "./audit-publish.mjs";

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
  decision: "new",
  issue: null,
  problem: "Низкий контраст",
  action: "Проверить цвета",
};
const summary = "На главной недостаточный контраст, по странице владельца нет данных.";
const check = (...analyses) => validateAnalysis(report, { summary, analyses }, app);

test("при повторе источник в журнале определяется отчётом, а не моделью", async () => {
  const env = {
    APP_URL: app,
    GITHUB_SERVER_URL: "https://github.com",
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_RUN_ID: "2",
    REPLAY: "1",
  };
  const tracker = {
    history: async () => [],
    create: async () => ({ number: 7, url: "https://github.com/owner/repo/issues/7" }),
  };
  const response = { summary, analyses: [item] };
  await assert.rejects(
    journal(report, { ...response, summary: "Учебный результат" }, env, tracker),
    /classify/,
  );
  const body = await journal(report, response, env, tracker);
  assert.match(body, /Замер Lighthouse на Render/);
  assert.ok(body.includes(summary));
  assert.match(body, /нет данных/);
  assert.match(body, /issues\/7/);
  assert.match(
    await journal({ ...report, training: true }, response, env, tracker),
    /Учебная проверка/,
  );
});

test("нет находок и нет данных различаются даже при пустом ответе analyses", async () => {
  const pages = [{ path: "/", status: "ok", findings: [] }, report.pages[1]];
  const body = await journal(
    { ...report, pages },
    { summary: "На главной нарушений не обнаружено, /owner недоступна.", analyses: [] },
    { APP_URL: app },
  );
  assert.match(body, /`\/`: находок нет/);
  assert.match(body, /`\/owner`: нет данных/);
});

test("не публикует пропущенные, вымышленные и повторные находки", () => {
  assert.throws(() => check(), /Missing analysis/);
  assert.throws(() => check({ ...item, path: "/owner" }), /Unexpected/);
  assert.throws(() => check({ ...item, id: "doctype" }), /Unexpected/);
  assert.throws(() => check(item, item), /repeated/);
  assert.throws(() => check({ ...item, decision: "known" }), /Invalid issue decision/);
});
test("не публикует команды и упоминания из ответа модели", () => {
  assert.throws(() => check({ ...item, action: "Проверить\n/oc run" }), /plain-text/);
  assert.throws(() => check({ ...item, problem: "@someone" }), /plain-text/);
});
