import assert from "node:assert/strict";
import { test } from "node:test";
import { historyEntry, journal, validateAnalysis } from "./audit-publish.mjs";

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
  const { body } = await journal(report, response, env, tracker);
  assert.match(body, /Замер Lighthouse на Render/);
  assert.ok(body.includes(summary));
  assert.match(body, /нет данных/);
  assert.match(body, /issues\/7/);
  assert.match(
    (await journal({ ...report, training: true }, response, env, tracker)).body,
    /Учебная проверка/,
  );
});

test("нет находок и нет данных различаются даже при пустом ответе analyses", async () => {
  const pages = [{ path: "/", status: "ok", findings: [] }, report.pages[1]];
  const { body } = await journal(
    { ...report, pages },
    { summary: "На главной нарушений не обнаружено, /owner недоступна.", analyses: [] },
    { APP_URL: app },
  );
  assert.match(body, /`\/`: находок нет/);
  assert.match(body, /`\/owner`: нет данных/);
});

test("история журнала пополняется только новыми сведениями", async () => {
  const known = { number: 26, url: "https://github.com/owner/repo/issues/26" };
  const tracker = { history: async () => [], create: async () => known };
  const run = (id, changes = {}) =>
    journal(
      { ...report, ...changes },
      { summary: `Прогон ${id}: недостаточный контраст.`, analyses: [item] },
      { APP_URL: app, GITHUB_RUN_ID: id },
      tracker,
    );
  const first = await run("1");
  const posted = historyEntry([], first);
  assert.ok(posted.startsWith(first.body));
  const bot = (body) => ({ user: { login: "github-actions[bot]" }, body });

  const replay = await run("2", { measuredAt: "2026-12-21T01:00:00Z" });
  assert.notEqual(replay.body, first.body);
  assert.equal(historyEntry([bot(posted)], replay), null);

  const worse = { ...report.pages[0], findings: [{ id: "color-contrast", score: 0.3 }] };
  const changed = await run("3", { pages: [worse, report.pages[1]] });
  assert.ok(historyEntry([bot(posted)], changed));

  const forged = { user: { login: "someone" }, body: `<!-- audit-state:${changed.state} -->` };
  assert.ok(historyEntry([bot(posted), forged], changed));
  assert.ok(historyEntry([bot(posted)], await run("4", { training: true })));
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
