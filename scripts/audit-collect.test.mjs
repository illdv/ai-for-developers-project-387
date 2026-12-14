import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collect } from "./audit-collect.mjs";

const app = "https://call-calendar-387-v5xs.onrender.com";
const privateText = "guest@example.org";
const shell = '<div id="root"></div>';
const unavailable = (path) => ({ path, status: "unavailable", scores: {}, findings: [] });

async function setup(t, overrides = {}) {
  const directory = await mkdtemp(join(tmpdir(), "audit-test-"));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const responses = {
    "/api/health": { status: "ok" },
    "/": shell,
    "/owner": shell,
    "/api/event-types": [{ id: "intro", title: privateText }],
    "/api/bookings": [],
    ...overrides,
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    const response = responses[new URL(url).pathname];
    if (response instanceof Response) return response;
    return typeof response === "string" ? new Response(response) : Response.json(response);
  });
  return {
    run: (spawn, training, regression) =>
      collect(
        { APP_URL: app, RUNNER_TEMP: directory, TRAINING: training, REGRESSION: regression },
        spawn,
      ),
    json: async () => JSON.parse(await readFile(join(directory, "report/report.json"), "utf8")),
    html: () => readFile(join(directory, "report/report.html"), "utf8"),
  };
}

test("Аудит 387 не обращается к деплою первого проекта", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected network request"));
  await assert.rejects(
    collect({ APP_URL: "https://call-calendar-mojh.onrender.com" }),
    /Unexpected APP_URL/,
  );
  assert.equal(fetch.mock.callCount(), 0);
});

function lighthouse(url) {
  const failed = {
    scoreDisplayMode: "binary",
    score: 0,
    details: {
      items: [
        { node: { path: "0,HTML,1,BODY,3,P", snippet: privateText, selector: privateText } },
        { node: { path: "0,HTML,1,BODY,4,P", nodeLabel: privateText } },
        { node: { path: `0,HTML,1,BODY,5,${privateText}` } },
      ],
    },
  };
  return {
    finalDisplayedUrl: url,
    categories: {
      performance: { score: 0.6 },
      accessibility: {
        score: 0.91,
        auditRefs: [
          { id: "color-contrast", weight: 7 },
          { id: "ignored", weight: 0 },
          { id: "manual", weight: 1 },
        ],
      },
      "best-practices": {
        score: 0.95,
        auditRefs: [
          { id: "doctype", weight: 1 },
          { id: "charset", weight: 1 },
        ],
      },
    },
    audits: {
      "network-requests": {
        details: {
          items: [
            {
              url: app + (url === app + "/" ? "/api/event-types" : "/api/bookings"),
              statusCode: 200,
            },
            { url: app + "/?guest=" + privateText },
          ],
        },
      },
      "color-contrast": failed,
      ignored: failed,
      manual: { scoreDisplayMode: "manual", score: 0 },
      doctype: failed,
      charset: { scoreDisplayMode: "binary", score: 1 },
      "largest-contentful-paint": { score: 0.49, numericValue: 4011.73 },
      "cumulative-layout-shift": { score: 0.5, numericValue: 0.25 },
      "total-blocking-time": { score: 0, numericValue: 3500 },
      "speed-index": { score: 0, numericValue: 30_000 },
    },
  };
}

const success = (result) => ({ status: 0, stdout: JSON.stringify(result) });

test("Учебный пример исправлен, регрессия возвращает контраст и моделирует отсутствие данных", async (t) => {
  const audit = await setup(t);
  await audit.run(() => assert.fail("Учебный режим не запускает Lighthouse"), "true");
  assert.equal(fetch.mock.callCount(), 0);
  const report = await audit.json();
  assert.equal(report.training, true);
  assert.deepEqual(
    report.pages.map(({ path, findings }) => ({ path, findings })),
    [
      { path: "/", findings: [] },
      { path: "/owner", findings: [] },
    ],
  );
  assert.match(await audit.html(), /Учебный отчёт Lighthouse — все данные вымышлены/);
  await audit.run(undefined, "false", "true");
  const regression = await audit.json();
  assert.equal(regression.training, true);
  assert.deepEqual(regression.pages[0].findings, [
    { id: "color-contrast", score: 0, elements: { P: 1 } },
  ]);
  assert.deepEqual(regression.pages[1], unavailable("/owner"));
  assert.equal(fetch.mock.callCount(), 0);
  await audit.run((_, [url]) => success(lighthouse(url)), "false");
  assert.equal((await audit.json()).training, undefined);
  assert.doesNotMatch(await audit.html(), /Учебный/);
});

test("Сохраняет только оценки, метрики и значимые находки, включая страницу без встреч", async (t) => {
  const audit = await setup(t);
  await audit.run((_, [url]) => success(lighthouse(url)));
  const report = await audit.json();
  assert.equal(report.app, app);
  assert.equal(new Date(report.measuredAt).toISOString(), report.measuredAt);
  assert.deepEqual(
    report.pages,
    ["/", "/owner"].map((path) => ({
      path,
      status: "ok",
      scores: { performance: 0.6, accessibility: 0.91, "best-practices": 0.95 },
      metrics: {
        "largest-contentful-paint": 4011.73,
        "cumulative-layout-shift": 0.25,
        "total-blocking-time": 3500,
      },
      findings: [
        { id: "color-contrast", score: 0, elements: { P: 2, OTHER: 1 } },
        { id: "doctype", score: 0, elements: { P: 2, OTHER: 1 } },
        { id: "largest-contentful-paint", score: 0.49 },
        { id: "total-blocking-time", score: 0 },
      ],
    })),
  );
  const html = await audit.html();
  assert.match(html, /color-contrast/);
  assert.ok(!html.includes(privateText));
  assert.ok(!JSON.stringify(report).includes(privateText));
});

test("HTTP-ошибка и сломанный API не становятся чистым отчётом", async (t) => {
  const audit = await setup(t, {
    "/": new Response(shell, { status: 503 }),
    "/api/bookings": [{ guestEmail: privateText }],
  });
  await audit.run(() => assert.fail("Не запускаем Lighthouse для недоступной страницы"));
  assert.deepEqual((await audit.json()).pages, [unavailable("/"), unavailable("/owner")]);
  assert.match(await audit.html(), /Нет данных/);
});

test("Сбой API при навигации после успешной предварительной проверки влияет только на один маршрут", async (t) => {
  const audit = await setup(t);
  await audit.run((_, [url]) => {
    const result = lighthouse(url);
    if (url.endsWith("/owner")) result.audits["network-requests"].details.items[0].statusCode = 502;
    return success(result);
  });
  const [main, owner] = (await audit.json()).pages;
  assert.equal(main.status, "ok");
  assert.deepEqual(owner, unavailable("/owner"));
});

test("Lighthouse: ошибка документа означает отсутствие данных, ошибка протокола прерывает сбор", async (t) => {
  const audit = await setup(t);
  const failure = (code) => ({
    status: 1,
    stdout: JSON.stringify({ runtimeError: { code, message: privateText } }),
  });
  await audit.run(() => failure("ERRORED_DOCUMENT_REQUEST"));
  assert.deepEqual((await audit.json()).pages, [unavailable("/"), unavailable("/owner")]);
  await assert.rejects(
    audit.run(() => failure("PROTOCOL_TIMEOUT")),
    /^Error: Lighthouse failed for \/ \(exit 1\)$/,
  );
});

test("Некорректный вывод не раскрывает фрагмент JSON и не подменяет пропущенную метрику нулём", async (t) => {
  const audit = await setup(t);
  await assert.rejects(
    audit.run(() => ({ status: 0, stdout: privateText })),
    /^Error: Invalid Lighthouse JSON for \/$/,
  );
  const result = lighthouse(app + "/");
  result.audits["cumulative-layout-shift"].score = null;
  await assert.rejects(
    audit.run(() => success(result)),
    /Invalid Lighthouse score/,
  );
});
