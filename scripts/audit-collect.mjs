import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const app = "https://call-calendar-387-v5xs.onrender.com";
const routes = [
  {
    path: "/",
    api: "/api/event-types",
    valid: (item) => typeof item?.id === "string" && typeof item.title === "string",
  },
  {
    path: "/owner",
    api: "/api/bookings",
    valid: (item) =>
      typeof item?.eventType?.title === "string" &&
      typeof item.start === "string" &&
      typeof item.end === "string",
  },
];
const categories = ["performance", "accessibility", "best-practices"];
const metrics = ["largest-contentful-paint", "cumulative-layout-shift", "total-blocking-time"];
const navigationErrors = new Set([
  "DNS_FAILURE",
  "FAILED_DOCUMENT_REQUEST",
  "ERRORED_DOCUMENT_REQUEST",
  "INSECURE_DOCUMENT_REQUEST",
]);

async function available(path, validate, timeout = 15_000) {
  try {
    const response = await fetch(app + path, {
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return false;
    }
    if (validate) return validate(await response.json());
    return (await response.text()).includes('<div id="root">');
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError || error.name === "TimeoutError")
      return false;
    throw error;
  }
}

async function warmUp() {
  // Render может сначала отдать страницу пробуждения вместо JSON.
  const deadline = Date.now() + 120_000;
  do {
    if (await available("/api/health", (body) => body?.status === "ok", 30_000)) return true;
    await delay(5000);
  } while (Date.now() < deadline);
  return false;
}

function score(value) {
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw new Error("Invalid Lighthouse score");
  return value;
}

// Never forward selectors, text, attributes, or user-defined element names.
const tags = new Set(
  "HTML BODY MAIN HEADER FOOTER NAV SECTION ARTICLE DIV SPAN A P BUTTON LABEL INPUT TEXTAREA SELECT H1 H2 H3 H4 UL LI TABLE TH TD TIME SMALL STRONG".split(
    " ",
  ),
);

function affectedElements(audit) {
  const counts = new Map();
  for (const item of audit.details?.items ?? []) {
    const path = item.node?.path;
    if (!path) continue;
    const tag = path.slice(path.lastIndexOf(",") + 1);
    const kind = tags.has(tag) ? tag : "OTHER";
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return Object.fromEntries(counts);
}

function measure({ path, api }, spawn) {
  // В сыром отчёте есть DOM, скриншоты и данные гостей. Не пишем его даже во временный файл.
  const { status, error, stdout } = spawn(
    fileURLToPath(import.meta.resolve("lighthouse/cli/index.js")),
    [
      app + path,
      "--chrome-flags=--headless",
      "--quiet",
      "--no-enable-error-reporting",
      `--only-categories=${categories.join(",")}`,
      "--output=json",
      "--output-path=stdout",
    ],
    {
      stdio: ["ignore", "pipe", "ignore"],
      encoding: "utf8",
      maxBuffer: 64 * 1024 ** 2,
      timeout: 180_000,
    },
  );
  if (error || !stdout) throw new Error(`Lighthouse failed for ${path} (exit ${status})`);
  let result;
  try {
    result = JSON.parse(stdout);
  } catch {
    // SyntaxError от JSON.parse может содержать фрагмент входных данных.
    throw new Error(`Invalid Lighthouse JSON for ${path}`);
  }
  if (navigationErrors.has(result?.runtimeError?.code)) return null;
  if (status !== 0 || result?.runtimeError)
    throw new Error(`Lighthouse failed for ${path} (exit ${status})`);
  const { audits } = result;
  const requests = audits["network-requests"].details.items;
  if (
    result.finalDisplayedUrl !== app + path ||
    !requests.some((request) => request.url === app + api && request.statusCode === 200)
  )
    return null;

  const page = { path, status: "ok", scores: {}, metrics: {}, findings: [] };
  for (const category of categories) {
    const { score: total, auditRefs } = result.categories[category];
    page.scores[category] = score(total);
    if (category === "performance") continue;
    for (const { id, weight } of auditRefs) {
      if (!(weight > 0)) continue;
      const audit = audits[id];
      if (audit.scoreDisplayMode === "error")
        throw new Error(`Lighthouse audit failed for ${path}`);
      if (audit.scoreDisplayMode === "binary" && score(audit.score) === 0) {
        if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Invalid Lighthouse audit ID");
        page.findings.push({ id, score: 0, elements: affectedElements(audit) });
      }
    }
  }
  for (const id of metrics) {
    const { numericValue, score: value } = audits[id];
    if (!Number.isFinite(numericValue) || numericValue < 0)
      throw new Error("Invalid Lighthouse metric");
    page.metrics[id] = numericValue;
    if (score(value) < 0.5) page.findings.push({ id, score: value });
  }
  return page;
}

function html({ measuredAt, pages, training }) {
  const title = training ? "Учебный отчёт Lighthouse — все данные вымышлены" : "Аудит Lighthouse";
  const sections = pages.map(({ path, status, scores, metrics: values, findings }) => {
    const heading = `<h2>${path}</h2>`;
    if (status === "unavailable")
      return `${heading}<p>Нет данных: страница или API недоступны.</p>`;
    const issues = findings.map(({ id, score }) => `<li>${id}: ${score}</li>`).join("");
    return `${heading}<p>${categories.map((id) => `${id}: ${scores[id]}`).join(" · ")}</p>
<p>LCP: ${values["largest-contentful-paint"]} мс · CLS: ${values["cumulative-layout-shift"]} · TBT: ${values["total-blocking-time"]} мс</p>
${issues ? `<h3>Находки (оценка от 0 до 1)</h3><ul>${issues}</ul>` : "<p>Находок нет.</p>"}`;
  });
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><title>${title}</title>
<h1>${title}</h1><p>${app} · ${measuredAt}</p>${sections.join("\n")}</html>\n`;
}

function trainingPages(regression) {
  return routes.map(({ path }) => {
    if (regression && path === "/owner")
      return { path, status: "unavailable", scores: {}, findings: [] };
    return {
      path,
      status: "ok",
      scores: { performance: 1, accessibility: regression ? 0.94 : 1, "best-practices": 1 },
      metrics: {
        "largest-contentful-paint": 1000,
        "cumulative-layout-shift": 0,
        "total-blocking-time": 0,
      },
      findings: regression ? [{ id: "color-contrast", score: 0, elements: { P: 1 } }] : [],
    };
  });
}

async function measurePages(spawn) {
  const ready = await warmUp();
  const pages = [];
  for (const route of routes) {
    const { path, api, valid } = route;
    const usable =
      ready &&
      (await available(path)) &&
      (await available(api, (items) => Array.isArray(items) && items.every(valid)));
    const page = usable ? measure(route, spawn) : null;
    pages.push(page ?? { path, status: "unavailable", scores: {}, findings: [] });
  }
  return pages;
}

export async function collect({ APP_URL, RUNNER_TEMP, TRAINING, REGRESSION }, spawn = spawnSync) {
  if (APP_URL !== app) throw new Error("Unexpected APP_URL");
  if (!RUNNER_TEMP || !isAbsolute(RUNNER_TEMP)) throw new Error("Expected absolute RUNNER_TEMP");
  const report = { app, measuredAt: new Date().toISOString() };
  if (TRAINING === "true" || REGRESSION === "true") {
    report.training = true;
    report.pages = trainingPages(REGRESSION === "true");
  } else {
    report.pages = await measurePages(spawn);
  }
  const directory = join(RUNNER_TEMP, "report");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(join(directory, "report.html"), html(report));
}

if (import.meta.main) await collect(process.env);
