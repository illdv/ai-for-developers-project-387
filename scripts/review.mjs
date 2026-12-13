import { execFileSync } from "node:child_process";

const { GITHUB_REPOSITORY: repo, NUMBER: number, SHA: sha } = process.env;
function api(path, filter, paginate = false) {
  const args = ["api", `repos/${repo}/${path}`, "--jq", filter];
  if (paginate) args.push("--paginate");
  const options = { encoding: "utf8", maxBuffer: 16 * 1024 ** 2 };
  const output = execFileSync("gh", args, options).trim();
  return paginate ? output.split("\n").flatMap((page) => JSON.parse(page)) : JSON.parse(output);
}

const pr = `pulls/${number}`;
const info = api(pr, "{title,body,html_url,head:.head.sha,author:.user.login}");
if (info.head !== sha) throw new Error("PR head changed");
const body = info.body ?? "";
const links = [
  ...body.matchAll(
    /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)(?:#issuecomment-(\d+))?/g,
  ),
].filter((match) => match[1] === repo);
const issues = new Set(links.map((match) => match[2]));
for (const match of body.matchAll(/(?:^|\s|\()#(\d+)\b/g)) issues.add(match[1]);
const approvals = new Set(links.map((match) => match[3]).filter(Boolean));
function linked(ids, path, filter) {
  if (ids.size > 20) throw new Error("Too many review references");
  return Array.from(ids, (id) => {
    try {
      return api(`${path}/${id}`, filter);
    } catch (error) {
      if (error.stdout?.includes('"status":"404"')) return { id, unavailable: true };
      throw error;
    }
  });
}
const context = {
  repo,
  info,
  issues: linked(issues, "issues", "{html_url,title,body,state}"),
  approvals: linked(approvals, "issues/comments", "{html_url,author:.user.login,body,updated_at}"),
  discussion: api(
    `issues/${number}/comments?per_page=100`,
    "[.[]|{html_url,author:.user.login,body}]",
    true,
  ),
  inline: api(
    `${pr}/comments?per_page=100`,
    "[.[]|{html_url,author:.user.login,body,path,line,commit_id}]",
    true,
  ),
  commits: api(`${pr}/commits?per_page=100`, "[.[]|{sha,message:.commit.message}]", true),
  changes: api(`${pr}/files?per_page=100`, "[.[]|{filename,status,patch}]", true),
  checks: api(
    `commits/${sha}/check-runs?per_page=100`,
    '[.check_runs[]|select(.name != "review")|{name,status,conclusion,html_url}]',
  ),
  statuses: api(`commits/${sha}/status`, "[.statuses[]|{context,state,target_url}]"),
  runs: api(
    `actions/runs?head_sha=${sha}`,
    '[.workflow_runs[]|select(.name != "review")|{name,status,conclusion,html_url}]',
  ),
};
console.log(JSON.stringify(context));
