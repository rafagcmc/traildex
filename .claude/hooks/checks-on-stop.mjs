// Stop hook: before Claude ends its turn, run the Checks from AGENTS.md
// if the working tree has changes to app code. A failing check blocks the
// stop and its output goes back to Claude so it can fix the problem.
import { readFileSync } from "node:fs";
import { execSync, spawnSync } from "node:child_process";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
let input = "";
for await (const chunk of process.stdin) input += chunk;
const { stop_hook_active } = JSON.parse(input || "{}");

// Already continuing because of this hook: let Claude stop instead of looping.
if (stop_hook_active) process.exit(0);

const status = execSync("git status --porcelain", { cwd: root, encoding: "utf8" });
const appChanged = status
  .split("\n")
  .some((line) => /^.. (src\/|index\.html|vite\.config\.js|package(-lock)?\.json)/.test(line));
if (!appChanged) process.exit(0);

// Same source of truth as the verifier: the Checks table in AGENTS.md.
const agents = readFileSync(`${root}/AGENTS.md`, "utf8");
const section = agents.split("## Checks")[1]?.split("\n## ")[0] ?? "";
const commands = [...section.matchAll(/^\|\s*\d+\s*\|\s*`([^`]+)`/gm)].map((m) => m[1]);

for (const command of commands) {
  const run = spawnSync(command, { cwd: root, shell: true, encoding: "utf8", env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" } });
  if (run.status !== 0) {
    const output = `${run.stdout}${run.stderr}`.replace(/\x1b\[[0-9;]*m/g, "").trim().split("\n").slice(-20).join("\n");
    const reason = `Check failed: ${command} (exit=${run.status})\n${output}`;
    process.stdout.write(JSON.stringify({ decision: "block", reason }));
    process.exit(0);
  }
}
process.exit(0);
