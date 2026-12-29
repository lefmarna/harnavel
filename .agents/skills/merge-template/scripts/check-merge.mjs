// git がきれいにマージしたファイルも含めて、テンプレートのマージで残りやすい問題を挙げる。
import { spawnSync } from "node:child_process";

import { readmeProblems } from "../../project-docs-init/scripts/check-readme.mjs";

const ref = process.argv[2];
if (!ref) {
  throw new Error("Usage: node check-merge.mjs <template-remote>/<branch>");
}

function git(args, noMatch = 0) {
  // 利用者の表示の設定で、出力の形を変えさせない。
  const settings = ["color.diff=false", "color.grep=false", "core.quotePath=false"];
  const result = spawnSync("git", [...settings.flatMap((setting) => ["-c", setting]), ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0 && result.status !== noMatch) {
    throw new Error(`git ${args[0]}: ${result.stderr}`);
  }

  return result.stdout;
}

function records(args, noMatch) {
  return git(args, noMatch).split("\0").filter(Boolean);
}

/** 比べた先に足りない行を、ファイルごとに数える。字下げだけの違いは同じ行とみなす。 */
function missingLines(range) {
  const counts = new Map();
  let path = "";
  let inHunk = false;
  const diff = ["diff", "--no-ext-diff", "--default-prefix", "--no-renames", "--unified=0"];
  for (const row of git([...diff, ...range, "--", ".", ...unshared]).split("\n")) {
    if (row.startsWith("diff --git ")) {
      inHunk = false;
    } else if (row.startsWith("@@")) {
      inHunk = true;
    } else if (inHunk && /^[-+]/.test(row)) {
      const line = `${path}: ${row.slice(1).trim()}`;
      counts.set(line, (counts.get(line) ?? 0) + (row[0] === "-" ? 1 : -1));
    } else if (/^(--- a|\+\+\+ b)\//.test(row)) {
      // 空白を含むパスの後ろには、Git がタブを付ける。
      path = row.slice(6).replace(/\t$/, "");
    }
  }

  return counts;
}

/**
 * テンプレートの行のうち、取り込む前よりも足りなくなったもの。
 * Git は一度解消した差を次の取り込みでは知らせないので、残すかどうかはここで決める。
 */
function droppedLines() {
  // 履歴を共有しない最初の取り込みには共通祖先がないので、空のツリーと比べる。
  const base =
    git(["merge-base", range[0], merged], 1).split("\n")[0] ||
    git(["hash-object", "-t", "tree", "--stdin"]).trim();
  const before = missingLines([base, range[0]]);

  return [...missingLines([merged, ...range.slice(1)])]
    .filter(([line, count]) => count > Math.max(before.get(line) ?? 0, 0))
    .map(([line]) => line)
    .filter((line) => /[\p{L}\p{N}]/u.test(line.slice(line.indexOf(": "))));
}

// アプリが持つか、別の検査か生成で決まるファイル。
const unshared = [
  "README.md",
  "README.en.md",
  "composer.lock",
  "pnpm-lock.yaml",
  "resources/js/types/page-props.ts",
].map((path) => `:(exclude)${path}`);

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

// マージの途中なら MERGE_HEAD、直後なら HEAD^2 が取り込んだ相手。テンプレートの履歴になければ、アプリのブランチのマージ。
// 直後は、その後の未コミットの編集を混ぜないよう、コミットどうしを比べる。
const [merged, range] = records(["rev-parse", "-q", "--verify", "MERGE_HEAD"], 1).length
  ? ["MERGE_HEAD", ["HEAD"]]
  : ["HEAD^2", ["HEAD^1", "HEAD"]];
const mergesTemplate =
  spawnSync("git", ["merge-base", "--is-ancestor", merged, ref]).status === 0;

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
      hostingChanges: mergesTemplate
        ? records([
            "diff",
            "--no-renames",
            "--name-only",
            "-z",
            ...range,
            "--",
            ".htaccess*",
            "public/.htaccess",
            "public/index.php",
            "docs/infrastructure.md",
            ".github/workflows/delivery.yml",
          ])
        : [],
      droppedLines: mergesTemplate ? droppedLines() : [],
      readme: readmeProblems(),
    },
    null,
    2,
  ),
);
