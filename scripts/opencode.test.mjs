import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { data, Evaluator, Lexer, Parser } from "@actions/expressions";
import { parse } from "yaml";

const workflow = parse(readFileSync(".github/workflows/opencode.yml", "utf8"));
const job = workflow.jobs.opencode;
const origin = job.steps.find((step) => step.id === "origin");
const checkout = job.steps.find((step) => step.uses?.startsWith("actions/checkout@"));
const agent = job.steps.find((step) => step.id === "agent");
const owner = "alice";
const repository = "alice/calendar";

// Evaluate the workflow conditions, not a JS translation of the access policy.
function allows(condition, context) {
  if (!condition) return true;
  const tokens = new Lexer(`!!(${condition})`).lex().tokens;
  const expression = new Parser(tokens, Object.keys(context), []).parse();
  const values = JSON.parse(JSON.stringify(context), data.reviver);
  return new Evaluator(expression, values).evaluate().value;
}

test("only new discussion and diff comments trigger the workflow", () => {
  assert.deepEqual(workflow.on, {
    issue_comment: { types: ["created"] },
    pull_request_review_comment: { types: ["created"] },
  });
});

const triage = parse(readFileSync(".github/workflows/triage.yml", "utf8"));

test("triage only runs on opening an issue, not edits or label changes", () => {
  assert.deepEqual(triage.on, { issues: { types: ["opened"] } });
});

for (const [login, type, actor, labels, expected] of [
  [owner, "User", owner, [], true],
  [owner, "User", owner, ["enhancement", "needs-triage"], true],
  [owner, "User", owner, ["enhancement", "ready-for-agent"], false],
  [owner, "User", owner, ["ready-for-human", "bug"], false],
  ["outsider", "User", owner, [], false],
  [owner, "Bot", owner, [], false],
  [owner, "User", "outsider", [], false],
]) {
  test(`triage: ${login} (${type}), triggered by ${actor}, labels: ${labels.join(", ")}`, () => {
    const github = {
      repository_owner: owner,
      triggering_actor: actor,
      event: { issue: { user: { login, type }, labels: labels.map((name) => ({ name })) } },
    };
    assert.equal(allows(triage.jobs.triage.if, { github }), expected);
  });
}

for (const [body, login, type, actor, expected] of [
  ["/oc explain this issue", owner, "User", owner, true],
  ["/opencode", owner, "User", owner, true],
  ["/opencode review", owner, "User", owner, true],
  ["/oc", owner, "User", owner, true],
  ["/oc", "outsider", "User", owner, false],
  ["/oc", owner, "Bot", owner, false],
  ["/oc", owner, "User", "outsider", false],
  ["please try /oc", owner, "User", owner, false],
  ["/october", owner, "User", owner, false],
  ["/opencode-test", owner, "User", owner, false],
]) {
  test(`${login} (${type}), triggered by ${actor}: ${body}`, () => {
    const github = {
      repository_owner: owner,
      triggering_actor: actor,
      event: { comment: { body, user: { login, type } } },
    };
    assert.equal(allows(job.if, { github }), expected);
  });
}

test("issue commands need no PR lookup", () => {
  const github = { repository, event: { issue: { number: 3 } } };
  assert.equal(allows(origin.if, { github }), false);
  assert.equal(allows(checkout.if, { github, steps: {} }), true);
  assert.equal(allows(agent.if, { github, steps: {} }), true);
});

for (const [channel, event] of Object.entries({
  discussion: {
    issue: {
      number: 4,
      pull_request: { url: "https://api.github.com/repos/alice/calendar/pulls/4" },
    },
  },
  diff: { pull_request: { number: 4 } },
})) {
  test(`${channel}: require a confirmed same-repository head before using the model key`, () => {
    const github = { repository, event };
    assert.equal(allows(origin.if, { github }), true);
    for (const head_repo of [repository, "outsider/calendar", undefined]) {
      const steps = {
        origin: { outputs: { head_repo } },
        budget: { outputs: { allowed: "true" } },
      };
      assert.equal(allows(checkout.if, { github, steps }), head_repo === repository);
      assert.equal(allows(agent.if, { github, steps }), head_repo === repository);
      steps.budget.outputs.allowed = "false";
      assert.equal(allows(agent.if, { github, steps }), false);
    }
  });
}

const review = parse(readFileSync(".github/workflows/review.yml", "utf8"));
const releaseBot = "github-actions[bot]";
const releaseBranch = "release-please--branches--main--components--call-calendar";
for (const [author, actor, head, expected, ref = "feature"] of [
  [releaseBot, releaseBot, repository, true, releaseBranch],
  [releaseBot, owner, repository, true, releaseBranch],
  [releaseBot, releaseBot, repository, false],
  [releaseBot, owner, repository, false, `${releaseBranch}-copy`],
  [releaseBot, owner, "outsider/calendar", false, releaseBranch],
  [releaseBot, "outsider", repository, false, releaseBranch],
  ["other[bot]", owner, repository, false, releaseBranch],
  [owner, owner, repository, true],
  ["opencode-agent[bot]", "opencode-agent[bot]", repository, true],
  ["other[bot]", owner, repository, false],
  [owner, "outsider", repository, false],
  [owner, owner, "outsider/calendar", false],
]) {
  test(`review: ${author} / ${actor} / ${head} / ${ref}`, () => {
    const github = {
      repository,
      repository_owner: owner,
      triggering_actor: actor,
      event: {
        pull_request: { user: { login: author }, head: { ref, repo: { full_name: head } } },
      },
    };
    assert.equal(allows(review.jobs.review.if, { github }), expected);
  });
}

function budget(history, attempt = 1) {
  return spawnSync(process.execPath, ["scripts/budget.mjs"], {
    input: history.map((row) => JSON.stringify(row)).join("\n"),
    env: { NUMBER: "4", GITHUB_RUN_ID: "5", GITHUB_RUN_ATTEMPT: String(attempt) },
    encoding: "utf8",
  });
}

for (const [attempt, expected] of [
  [1, true],
  [2, true],
  [3, false],
]) {
  test(`shared budget: ${attempt} current plus three older attempts`, () => {
    const result = budget(
      [
        [5, "opencode PR 4", attempt],
        [4, "opencode PR 41", 5],
        [3, "opencode", 10],
        [2, "opencode PR 4", 2],
        [2, "opencode PR 4", 1],
        [1, "opencode PR 4", 1],
      ],
      attempt,
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), `allowed=${expected}`);
  });
}

test("the sixth attempt of a single run is denied even across overlapping pages", () => {
  const result = budget(
    [
      [5, "opencode PR 4", 5],
      [5, "opencode PR 4", 6],
    ],
    6,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "allowed=false");
});

for (const [id, title, count] of [
  [4, "opencode PR 4", 1],
  [5, "opencode PR 41", 1],
  [5, "opencode PR 4", 2],
  [5, "opencode PR 4", 0],
  [5, "opencode PR 4", 1.5],
  [5, "opencode PR 4", null],
]) {
  test(`missing or inconsistent history blocks admission: ${id}, ${title}, ${count}`, () => {
    const result = budget([[id, title, count]]);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, "");
  });
}

const classify = job.steps.find((step) => step.id === "result");
for (const [allowed, status, reason] of [
  ["false", "", "limit_exhausted"],
  ["", "", "infra"],
  ["true", "", "infra"],
  ["true", "124", "timeout"],
  ["true", "137", "timeout"],
  ["true", "1", "agent_failed"],
  ["true", "0", ""],
]) {
  test(`PR report: allowed=${allowed}, status=${status} → ${reason || "no report"}`, (t) => {
    const dir = mkdtempSync(join(tmpdir(), "opencode-"));
    t.after(() => rmSync(dir, { recursive: true }));
    const output = join(dir, "output");
    writeFileSync(output, "");
    const result = spawnSync("bash", ["-ec", classify.run], {
      env: { ALLOWED: allowed, STATUS: status, GITHUB_OUTPUT: output },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(output, "utf8").trim(), reason ? `reason=${reason}` : "");
  });
}
