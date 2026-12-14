import assert from "node:assert/strict";
import { test } from "node:test";
import { context, publishFindings } from "./audit-issues.mjs";

const app = "https://call-calendar-mojh.onrender.com";
const repo = "https://github.com/alice/calendar";
const run = `${repo}/actions/runs/99`;
const finding = { id: "color-contrast", score: 0 };
const analysis = {
  path: "/owner",
  id: finding.id,
  decision: "new",
  issue: null,
  problem: "Текст сливается с фоном.",
  action: "Увеличить контраст текста.",
};
const report = {
  app,
  measuredAt: "2026-12-10T18:00:00Z",
  pages: [
    { path: "/", status: "unavailable", scores: {}, findings: [] },
    { path: "/owner", status: "ok", findings: [finding] },
  ],
};
const issue = {
  number: 5,
  url: `${repo}/issues/5`,
  state: "OPEN",
  title: "Проверить color-contrast",
  body: "На странице `/owner`.",
};
const pr = { number: 6, url: `${repo}/pull/6`, mergedAt: "2026-12-09T14:00:00Z" };
const fixed = {
  ...issue,
  state: "CLOSED",
  stateReason: "COMPLETED",
  closedAt: "2026-12-09T14:00:01Z",
  timelineItems: { nodes: [{ closer: pr }] },
};

function tracker(...history) {
  const created = [];
  return {
    created,
    history: () => history,
    create(data) {
      const number = 30 + created.length;
      const result = { ...data, number, url: `${repo}/issues/${number}`, state: "OPEN" };
      created.push(result);
      return result;
    },
  };
}

test("same ID on two pages creates separate incoming issues; replay ignores changes to prose", async () => {
  const both = {
    ...report,
    pages: [{ path: "/", status: "ok", findings: [{ ...finding, score: 0.4 }] }, report.pages[1]],
  };
  const analyses = [{ ...analysis, path: "/" }, analysis];
  const first = tracker();
  const lines = await publishFindings(both, analyses, run, first);
  assert.equal(first.created.length, 2);
  assert.equal(first.created[0].label, "needs-triage");
  assert.match(first.created[0].body, /0\.4 из 1/);
  const owner = first.created[1];
  for (const text of [
    app + analysis.path,
    analysis.id,
    analysis.problem,
    analysis.action,
    report.measuredAt,
    run,
  ]) {
    assert.ok(owner.body.includes(text), text);
  }
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[1], {
    path: "/owner",
    id: finding.id,
    number: 31,
    url: owner.url,
    status: "создана",
  });

  const replay = tracker(
    { ...owner, title: "Переименовано", body: owner.body.split("\n")[0] },
    first.created[0],
  );
  const repeated = await publishFindings(
    both,
    analyses.map((item) => ({ ...item, problem: "Другой текст" })),
    run,
    replay,
  );
  assert.deepEqual(replay.created, []);
  assert.deepEqual(
    repeated.map((item) => [item.number, item.status]),
    [
      [30, "уже открыта"],
      [31, "уже открыта"],
    ],
  );
});

test("manual open issue wins over a newer closed match and the audit journal", async () => {
  const existing = tracker({ ...issue, number: 24, url: `${repo}/issues/24` }, fixed, {
    ...issue,
    number: 2,
    url: `${repo}/issues/2`,
    body: `На ${app}/owner.`,
  });
  const lines = await publishFindings(report, [analysis], run, existing);
  assert.deepEqual(existing.created, []);
  assert.deepEqual([lines[0].number, lines[0].status], [2, "уже открыта"]);
});

test("similar IDs, longer paths, third-party links and the journal are not duplicates", async () => {
  const existing = tracker(
    { ...issue, number: 24 },
    { ...issue, title: "color-contrast-enhanced" },
    { ...issue, title: "custom-color-contrast" },
    { ...issue, body: "/owners" },
    { ...issue, body: "/owner/settings" },
    { ...issue, body: "https://example.org/owner" },
  );
  await publishFindings(report, [analysis], run, existing);
  assert.equal(existing.created.length, 1);
});

test("root does not match /owner, slashes in URLs or a different issue's marked key", async () => {
  const root = { ...report, pages: [{ ...report.pages[1], path: "/" }] };
  const existing = tracker(
    issue,
    { ...issue, body: `${app}/owner` },
    {
      ...issue,
      body: "<!-- lighthouse:/owner:color-contrast -->\nТакже проверить `/`.",
    },
  );
  await publishFindings(root, [{ ...analysis, path: "/" }], run, existing);
  assert.equal(existing.created.length, 1);
});

test("only a fresh measurement after a closing merge creates a linked regression", async () => {
  const existing = tracker(fixed);
  const lines = await publishFindings(
    report,
    [{ ...analysis, decision: "regression", issue: 5 }],
    run,
    existing,
  );
  const [regression] = existing.created;
  assert.ok(regression.body.includes(fixed.url));
  assert.ok(regression.body.includes(pr.url));
  assert.deepEqual([lines[0].number, lines[0].status], [30, "создана регрессия"]);
  const replay = tracker(regression, fixed);
  await publishFindings(report, [analysis], run, replay);
  assert.deepEqual(replay.created, []);
});

test("a closing commit must be the merged PR's own merge commit in this repository", async () => {
  const merge = { ...pr, mergeCommit: { oid: "abc" }, baseRepository: { url: repo } };
  const closedBy = (...nodes) => ({
    ...fixed,
    timelineItems: { nodes: [{ closer: { oid: "abc", associatedPullRequests: { nodes } } }] },
  });
  const unrelated = [
    { ...merge, mergeCommit: { oid: "different" } },
    { ...merge, baseRepository: { url: "https://github.com/alice/fork" } },
    { ...merge, mergedAt: null },
  ];
  const skipped = tracker(closedBy(...unrelated));
  await publishFindings(report, [{ ...analysis, decision: "known", issue: 5 }], run, skipped);
  assert.deepEqual(skipped.created, []);
  const history = [closedBy(...unrelated, merge)];
  assert.equal(context(report, history).issues[0].pr, 6);
  const existing = tracker(...history);
  await publishFindings(report, [{ ...analysis, decision: "regression", issue: 5 }], run, existing);
  assert.ok(existing.created[0].body.includes(pr.url));
  assert.ok(existing.created[0].body.includes(fixed.url));
});

for (const [reason, change] of [
  ["manually closed after reopening", { timelineItems: { nodes: [{ closer: null }] } }],
  ["closed by a commit, not a PR", { timelineItems: { nodes: [{ closer: {} }] } }],
  ["no merge", { timelineItems: { nodes: [{ closer: { ...pr, mergedAt: null } }] } }],
  ["not planned", { stateReason: "NOT_PLANNED" }],
  ["replayed pre-fix report", { closedAt: "2026-12-11T00:00:00Z" }],
  ["same instant as closure", { closedAt: report.measuredAt }],
  [
    "same instant as merge",
    { timelineItems: { nodes: [{ closer: { ...pr, mergedAt: report.measuredAt } }] } },
  ],
]) {
  test(`no regression for ${reason}, even if an older issue was fixed`, async () => {
    const existing = tracker({ ...fixed, ...change, number: 8, url: `${repo}/issues/8` }, fixed);
    const lines = await publishFindings(report, [analysis], run, existing);
    assert.deepEqual(existing.created, []);
    assert.equal(lines[0].number, 8);
    assert.match(lines[0].status, /закрыта|замер/);
  });
}

test("training findings are marked and never deduplicate against real issues in either direction", async () => {
  const training = { ...report, training: true };
  const existing = tracker(issue);
  await publishFindings(training, [analysis], run, existing);
  const [example] = existing.created;
  assert.match(example.title, /^\[Учебная находка\]/);
  assert.match(example.body, /не подтверждённый дефект/);

  const repeated = tracker(example);
  await publishFindings(training, [analysis], run, repeated);
  assert.deepEqual(repeated.created, []);
  await publishFindings(report, [analysis], run, repeated);
  assert.equal(repeated.created.length, 1);
  assert.doesNotMatch(repeated.created[0].title, /Учебная/);
});

test("model sees matching closure metadata but not issue prose or unrelated issues", () => {
  const input = context(report, [{ ...issue, title: "Other task" }, fixed]);
  assert.deepEqual(input.issues, [
    {
      number: 5,
      path: "/owner",
      id: finding.id,
      state: "CLOSED",
      stateReason: "COMPLETED",
      closedAt: fixed.closedAt,
      pr: 6,
      mergedAt: pr.mergedAt,
    },
  ]);
  assert.deepEqual(context({ ...report, training: true }, [fixed]).issues, []);
});

test("refuse an unconfirmed regression or a hallucinated match before creating issues", async () => {
  for (const [history, proposal] of [
    [[fixed], analysis],
    [[fixed], { ...analysis, decision: "regression", issue: 42 }],
    [[], { ...analysis, decision: "known", issue: 5 }],
  ]) {
    const existing = tracker(...history);
    await assert.rejects(publishFindings(report, [proposal], run, existing), /Unconfirmed/);
    assert.deepEqual(existing.created, []);
  }
});

test("unavailable and clean pages need no issue operations", async () => {
  const empty = { ...report, pages: [report.pages[0], { ...report.pages[1], findings: [] }] };
  assert.deepEqual(await publishFindings(empty, [], run, {}), []);
});
