// git がきれいにマージしたファイルも含めて、テンプレートのマージで残りやすい問題を挙げる。
import { spawnSync } from "node:child_process";

import { readmeProblems } from "../../project-docs-init/scripts/check-readme.mjs";

const ref = process.argv[2];
if (!ref) {
  throw new Error("Usage: node check-merge.mjs <template-remote>/<branch>");
}

function records(args, noMatch = 0) {
  const result = spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0 && result.status !== noMatch) {
    throw new Error(`git ${args[0]}: ${result.stderr}`);
  }

  return result.stdout.split("\0").filter(Boolean);
}

const unstagedDeletions = new Set(records(["ls-files", "--deleted", "-z"]));
const kept = new Set(records(["ls-files", "-z"])).difference(unstagedDeletions);
const template = new Set(records(["ls-tree", "-r", "--name-only", "-z", ref]));
const deleted = records([
  "log",
  "--no-renames",
  "--diff-filter=D",
  "--name-only",
  "--pretty=format:",
  "-z",
  ref,
]);

console.log(
  JSON.stringify(
    {
      templateLeftovers: [...new Set(deleted)]
        .filter((path) => kept.has(path) && !template.has(path))
        .toSorted(),
      conflictMarkers: records(
        ["grep", "-nI", "-E", "^([<>|]{7}( |$)|={7}$)", "--", ".", ":(exclude)docs/generated/**"],
        1,
      )
        .flatMap((output) => output.split("\n").filter(Boolean))
        .map((line) => line.split(":", 2).join(":")),
      changedSkills: records([
        "diff",
        "--no-renames",
        "--diff-filter=MDT",
        "--name-only",
        "-z",
        ref,
        "--",
        ".claude/skills",
        ".agents/skills",
      ]),
      readme: readmeProblems(),
    },
    null,
    2,
  ),
);
