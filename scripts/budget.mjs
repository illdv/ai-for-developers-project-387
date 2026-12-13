import { readFileSync } from "node:fs";

const { NUMBER, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
const seen = new Map();
for (const line of readFileSync(0, "utf8").trim().split("\n")) {
  const [id, title, attempt] = JSON.parse(line);
  if (title !== `opencode PR ${NUMBER}`) continue;
  if (!Number.isSafeInteger(attempt) || attempt < 1) throw new Error("Invalid run attempt");
  // New runs can move page boundaries during pagination.
  seen.set(String(id), Math.max(seen.get(String(id)) ?? 0, attempt));
}
if (seen.get(GITHUB_RUN_ID) !== Number(GITHUB_RUN_ATTEMPT)) {
  throw new Error("Current attempt missing from Actions history");
}
let total = 0;
for (const count of seen.values()) total += count;
console.error(`PR #${NUMBER}: ${total}/5`);
console.log(`allowed=${total <= 5}`);
