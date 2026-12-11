import { execFileSync } from "node:child_process";

const [remote, ...apps] = process.argv.slice(2);
if (!remote || apps.length === 0) {
  throw new Error("Usage: node inventory.mjs <template-remote> <app-path>...");
}

function git(app, ...args) {
  return execFileSync("git", ["-C", app, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function records(app, ...args) {
  return git(app, ...args)
    .split("\0")
    .slice(0, -1);
}

const templatePaths = new Set(records(".", "ls-files", "-z"));
const repositories = new Set();
const trackedDrift = [];
const additions = [];
const upstream = remote + "/main";

for (const app of apps) {
  const repository = git(app, "rev-parse", "--path-format=absolute", "--git-common-dir").trimEnd();
  if (repositories.has(repository)) {
    continue;
  }
  repositories.add(repository);

  const diff = ["diff", "--no-renames", "-z"];
  const changes = records(app, ...diff, "--raw", "--no-abbrev", upstream, "HEAD", "--");
  const sharedPaths = [];
  const appOnly = [];
  for (let i = 0; i < changes.length; i += 2) {
    const path = changes[i + 1];
    const [, mode, , blob, status] = changes[i].split(" ");
    if (templatePaths.has(path)) {
      sharedPaths.push(path);
    } else if (status === "A" && mode !== "160000") {
      appOnly.push({ app, path, blob });
    }
  }
  trackedDrift.push({ app, paths: sharedPaths });

  if (appOnly.length === 0) {
    continue;
  }

  // 共通祖先のあるアプリでは、本家で削除された旧ファイルを新規追加から除く。
  let base;
  try {
    base = git(app, "merge-base", upstream, "HEAD").trim();
  } catch (error) {
    if (error.status !== 1) {
      throw error;
    }
  }
  const introduced =
    base && new Set(records(app, ...diff, "--name-only", "--diff-filter=A", base, "HEAD", "--"));
  for (const file of appOnly) {
    if (!introduced || introduced.has(file.path)) {
      additions.push(file);
    }
  }
}

function matchesAcrossApps(field) {
  const groups = Map.groupBy(additions, (file) => file[field]);
  return [...groups.values()].filter((files) => new Set(files.map((file) => file.app)).size > 1);
}

const samePath = matchesAcrossApps("path");
const sameContent = matchesAcrossApps("blob").filter(
  (files) => new Set(files.map((file) => file.path)).size > 1,
);
console.log(JSON.stringify({ trackedDrift, samePath, sameContent }, null, 2));
