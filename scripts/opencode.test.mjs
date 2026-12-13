import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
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
for (const [author, actor, head, expected] of [
  [owner, owner, repository, true],
  ["opencode-agent[bot]", "opencode-agent[bot]", repository, true],
  ["other[bot]", owner, repository, false],
  [owner, "outsider", repository, false],
  [owner, owner, "outsider/calendar", false],
]) {
  test(`review: ${author} / ${actor} / ${head}`, () => {
    const github = {
      repository,
      repository_owner: owner,
      triggering_actor: actor,
      event: { pull_request: { user: { login: author }, head: { repo: { full_name: head } } } },
    };
    assert.equal(allows(review.jobs.review.if, { github }), expected);
  });
}

for (const [attempt, expected] of [
  [2, "true"],
  [3, "false"],
  [4, null],
]) {
  test(`shared budget: current attempt ${attempt}, three older attempts`, () => {
    const history = [
      [5, "opencode PR 4", Math.min(attempt, 3)],
      [4, "opencode PR 41", 5],
      [3, "opencode", 10],
      [2, "opencode PR 4", 2],
      [2, "opencode PR 4", 2],
      [1, "opencode PR 4", 1],
    ];
    const result = spawnSync(process.execPath, ["scripts/budget.mjs"], {
      input: history.map((row) => JSON.stringify(row)).join("\n"),
      env: { NUMBER: "4", GITHUB_RUN_ID: "5", GITHUB_RUN_ATTEMPT: String(attempt) },
      encoding: "utf8",
    });
    if (expected === null) {
      assert.match(result.stderr, /Current attempt missing/);
      assert.notEqual(result.status, 0);
    } else {
      assert.equal(result.status, 0);
      assert.equal(result.stdout.trim(), `allowed=${expected}`);
    }
  });
}
