import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { publishFindings } from "./audit-issues.mjs";

// Model output can describe an observation, never choose its identity, URL or destination.
function plain(text) {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 1200 ||
    /[\r\n@<>]|https?:|\]\(/i.test(text)
  ) {
    throw new Error("Expected a short plain-text explanation");
  }
}

export function validateAnalysis(report, analysis, app) {
  if (report.app !== app || !Number.isFinite(Date.parse(report.measuredAt))) {
    throw new Error("Report source or measurement date does not match");
  }
  plain(analysis.summary);
  if (
    /учебн|демонстрационн|синтетическ|вымышленн|реальн|боев(?:ой|ом)|продакш|render|training|production/iu.test(
      analysis.summary,
    )
  ) {
    throw new Error("Model must not classify the report source");
  }
  const expected = new Set();
  const paths = new Set(["/", "/owner"]);
  for (const page of report.pages) {
    if (!paths.delete(page.path) || !["ok", "unavailable"].includes(page.status)) {
      throw new Error("Invalid audit page");
    }
    if (page.status === "unavailable" && page.findings.length)
      throw new Error("Missing measurements");
    for (const finding of page.findings) {
      if (
        !/^[a-z0-9-]+$/.test(finding.id) ||
        !Number.isFinite(finding.score) ||
        finding.score < 0 ||
        finding.score > 1
      ) {
        throw new Error("Invalid Lighthouse observation");
      }
      expected.add(`${page.path}:${finding.id}`);
    }
  }
  if (paths.size) throw new Error("Incomplete page list");
  for (const item of analysis.analyses) {
    if (!expected.delete(`${item.path}:${item.id}`))
      throw new Error("Unexpected or repeated finding");
    if (
      !["new", "known", "regression"].includes(item.decision) ||
      (item.decision === "new"
        ? item.issue !== null
        : !Number.isSafeInteger(item.issue) || item.issue < 1)
    ) {
      throw new Error("Invalid issue decision");
    }
    plain(item.problem);
    plain(item.action);
  }
  if (expected.size) throw new Error("Missing analysis for a finding");
}

const marker = /<!-- audit-state:([0-9a-f]{64}) -->/;

// Date, run link and model wording change every run; only new facts deserve a history entry.
function auditState(report, issues) {
  const pages = report.pages.map(({ path, status, findings }) => ({
    path,
    status,
    findings: findings
      .map(({ id, score, elements }) => ({ id, score, elements: elements ?? {} }))
      .toSorted((a, b) => a.id.localeCompare(b.id)),
  }));
  const linked = issues.map(({ path, id, number }) => [path, id, number]).toSorted();
  const facts = JSON.stringify({ training: report.training === true, pages, linked });
  return createHash("sha256").update(facts).digest("hex");
}

// The workflow's own comments are the history; anyone else's marker is ignored.
export function historyEntry(comments, entry) {
  const own = comments.filter((comment) => comment.user?.login === "github-actions[bot]");
  const last = own.findLast((comment) => marker.test(comment.body));
  return last?.body.match(marker)[1] === entry.state
    ? null
    : `${entry.body}\n\n<!-- audit-state:${entry.state} -->`;
}

export async function journal(report, analysis, env, tracker) {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, REPLAY, APP_URL } = env;
  validateAnalysis(report, analysis, APP_URL);
  const runs = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs`;
  const runUrl = `${runs}/${GITHUB_RUN_ID}`;
  const results = await publishFindings(report, analysis.analyses, runUrl, tracker);
  const body = [
    `## ${report.training ? "Учебная проверка — не дефект приложения" : "Замер Lighthouse на Render"} · ${report.measuredAt}`,
    `${report.app} · [Прогон и отчёт](${runUrl})${REPLAY ? ` · [Повтор данных](${runs}/${REPLAY})` : ""}`,
    `**Вывод OpenCode:** ${analysis.summary}`,
    report.pages
      .map((page) =>
        page.status === "unavailable"
          ? `- \`${page.path}\`: нет данных, состояние прежних проблем неизвестно.`
          : `- \`${page.path}\`: ${page.findings.length ? page.findings.map((item) => `${item.id} (${item.score})`).join(", ") : "находок нет"}.`,
      )
      .join("\n"),
    results
      .map(
        ({ path, id, number, url, status }) =>
          `- \`${path}\` · \`${id}\` — [#${number}](${url}): ${status}`,
      )
      .join("\n"),
  ].join("\n\n");
  return { body, state: auditState(report, results) };
}

if (import.meta.main) {
  const { RUNNER_TEMP, GITHUB_REPOSITORY } = process.env;
  const load = (name) => JSON.parse(readFileSync(join(RUNNER_TEMP, "audit", name), "utf8"));
  const entry = await journal(
    load("lighthouse/report.json"),
    load("analysis/analysis.json"),
    process.env,
  );
  const issue = `repos/${GITHUB_REPOSITORY}/issues/24`;
  const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8" });
  const pages = JSON.parse(gh(`${issue}/comments?per_page=100`, "--paginate", "--slurp"));
  const comment = historyEntry(pages.flat(), entry);
  if (comment) {
    execFileSync("gh", ["api", "-X", "POST", `${issue}/comments`, "--input", "-", "--silent"], {
      input: JSON.stringify({ body: comment }),
    });
  }
  execFileSync("gh", ["api", "-X", "PATCH", issue, "--input", "-", "--silent"], {
    input: JSON.stringify({ body: entry.body }),
  });
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `${entry.body}\n\n${comment ? "Добавлено в историю журнала." : "Без новых сведений: история журнала не изменилась."}\n`,
  );
}
