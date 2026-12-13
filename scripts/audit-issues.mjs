import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
const journalNumber = 24;
const trainingTitle = "[Учебная находка]";

// A PR mentioning an issue isn't proof of a fix. Ask GitHub what actually closed it last.
const historyQuery = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 100, after: $endCursor, states: [OPEN, CLOSED], orderBy: {field: CREATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number url title body state stateReason closedAt
        timelineItems(last: 1, itemTypes: [CLOSED_EVENT]) {
          nodes { ... on ClosedEvent { closer { ... on PullRequest { number url mergedAt } } } }
        }
      }
    }
  }
}`;

async function api(...args) {
  if (!process.env.GH_TOKEN) throw new Error("Missing GH_TOKEN");
  const { stdout } = await exec("gh", ["api", ...args], { maxBuffer: 16 * 1024 ** 2 });
  return JSON.parse(stdout);
}

const github = {
  async history() {
    const [owner, name] = process.env.GITHUB_REPOSITORY.split("/");
    const pages = await api(
      "graphql",
      "--paginate",
      "--slurp",
      "-f",
      `query=${historyQuery}`,
      "-f",
      `owner=${owner}`,
      "-f",
      `name=${name}`,
    );
    return pages.flatMap((page) => page.data.repository.issues.nodes);
  },
  async create({ title, body, label }) {
    const issue = await api(
      `repos/${process.env.GITHUB_REPOSITORY}/issues`,
      "-f",
      `title=${title}`,
      "-f",
      `body=${body}`,
      "-f",
      `labels[]=${label}`,
    );
    return { number: issue.number, url: issue.html_url };
  },
};

function previousIssue(history, report, { path, id }, key) {
  const audit = new RegExp(`(?<![\\p{L}\\p{N}_-])${RegExp.escape(id)}(?![\\p{L}\\p{N}_-])`, "u");
  const page = new RegExp(
    `(?<![\\p{L}\\p{N}_./-])(?:${RegExp.escape(report.app)})?${RegExp.escape(path)}(?![\\p{L}\\p{N}_/-]|\\.\\S)`,
    "u",
  );
  let latest;
  for (const issue of history) {
    if (issue.number === journalNumber) continue;
    const marker = issue.body.match(/<!-- lighthouse:(\S+) -->/);
    if (marker) {
      if (marker[1] !== key) continue;
    } else {
      if (issue.title.startsWith(trainingTitle) !== (report.training === true)) continue;
      const text = `${issue.title}\n${issue.body}`;
      if (!audit.test(text) || !page.test(text)) continue;
    }
    if (issue.state === "OPEN") return issue;
    latest ??= issue;
  }
  return latest;
}

function publication(history, report, analysis, runUrl) {
  const { app, measuredAt } = report;
  const { path, id, problem, action } = analysis;
  const training = report.training === true;
  const key = `${training ? "training:" : ""}${path}:${id}`;
  const previous = previousIssue(history, report, analysis, key);
  if (previous?.state === "OPEN") return { issue: previous, status: "уже открыта" };

  const pr = previous?.timelineItems.nodes[0]?.closer;
  if (previous) {
    if (previous.stateReason !== "COMPLETED" || !pr?.mergedAt) {
      return { issue: previous, status: "закрыта без подтверждённого исправления через PR" };
    }
    const fixedAt = Math.max(Date.parse(pr.mergedAt), Date.parse(previous.closedAt));
    if (!(Date.parse(measuredAt) > fixedAt)) {
      return { issue: previous, status: "замер не позднее исправления" };
    }
  }

  const page = report.pages.find((entry) => entry.path === path);
  const { score } = page.findings.find((finding) => finding.id === id);
  const body = [
    `<!-- lighthouse:${key} -->`,
    ...(training
      ? ["**Учебная находка по подготовленному отчёту. Это не подтверждённый дефект приложения.**"]
      : []),
    `Lighthouse: [${app}${path}](${app}${path}), \`${id}\` — ${score} из 1.`,
    `**Проблема:** ${problem}`,
    `**Предлагаемое действие:** ${action}`,
    `Замер: ${measuredAt}. [Прогон с отчётом](${runUrl}).`,
  ];
  if (previous) {
    body.push(
      `Регрессия: [задача #${previous.number}](${previous.url}), [исправляющий PR #${pr.number}](${pr.url}).`,
    );
  }
  return {
    status: previous ? "создана регрессия" : "создана",
    create: {
      title: `${training ? `${trainingTitle} ` : ""}Lighthouse: ${previous ? "регрессия " : ""}${id} на ${path}`,
      body: body.join("\n\n"),
      label: "needs-triage",
    },
  };
}

export async function publishFindings(report, analyses, runUrl, tracker = github) {
  if (!analyses.length) return [];
  const history = await tracker.history();
  const lines = [];
  for (const analysis of analyses) {
    const plan = publication(history, report, analysis, runUrl);
    const issue = plan.issue ?? (await tracker.create(plan.create));
    lines.push(
      `- \`${analysis.path}\` · \`${analysis.id}\` — [#${issue.number}](${issue.url}): ${plan.status}`,
    );
  }
  return lines;
}
