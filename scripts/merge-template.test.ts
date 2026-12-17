import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { it, onTestFinished } from "vite-plus/test";

const skills = path.resolve(import.meta.dirname, "../.agents/skills");
const checkMerge = path.join(skills, "merge-template/scripts/check-merge.mjs");

const scaffold = `<!-- app:overview:start -->
# {{PROJECT_NAME}}
<!-- app:overview:end -->

共通の文章

<!-- app:development:start -->
{{APP_DEVELOPMENT_NOTES}}
<!-- app:development:end -->

<!-- app:notices:start -->
{{APP_NOTICES}}
<!-- app:notices:end -->
`;
const readme = scaffold
  .replace("{{PROJECT_NAME}}", "アプリ")
  .replace("{{APP_DEVELOPMENT_NOTES}}", "固有の手順（{{DEPLOY_HOST}} はアプリの記法）")
  .replace("{{APP_NOTICES}}\n", "");

function repositories() {
  const root = mkdtempSync(path.join(tmpdir(), "harnavel-merge-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  const template = path.join(root, "template");
  const app = path.join(root, "app");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
      cwd,
      env,
      stdio: "pipe",
    });
  const write = (cwd: string, files: Record<string, string>) => {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFileSync(path.join(cwd, file), content);
    }
    git(cwd, "add", "-A");
    git(cwd, "commit", "--allow-empty", "-m", "変更");
  };

  mkdirSync(template);
  git(template, "init", "-b", "main");
  write(template, {
    "消した ファイル": "template",
    移す前: "移しても同じ内容だと、Git は名前の変更とみなす",
    戻したファイル: "template",
    ".agents/skills/shared/SKILL.md": "共通の手順\n",
    ".agents/skills/project-docs-init/assets/README.md": scaffold,
  });
  git(root, "clone", "-q", "-o", "template", template, app);
  git(template, "rm", "消した ファイル", "戻したファイル");
  git(template, "mv", "移す前", "移した後");
  write(template, {});
  write(template, { 戻したファイル: "template" });
  git(app, "fetch", "-q", "template");

  return {
    app,
    write: (files: Record<string, string>) => write(app, files),
    check: () =>
      JSON.parse(
        execFileSync(process.execPath, [checkMerge, "template/main"], {
          cwd: app,
          env,
          encoding: "utf8",
        }),
      ) as Record<string, string[]>,
  };
}

it("テンプレートのマージで残った問題を挙げる", function () {
  const { app, write, check } = repositories();

  write({
    "README.md": readme.replace("共通の文章", "書き換えた文章"),
    "app.txt": "<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> template/main\n",
    ".agents/skills/shared/SKILL.md": "共通の手順\n\n",
    ".agents/skills/app-only/SKILL.md": "アプリだけのスキル\n",
  });

  const problems = check();
  assert.deepEqual(problems.templateLeftovers, ["消した ファイル", "移す前"].toSorted());
  rmSync(path.join(app, "移す前"));
  assert.deepEqual(check().templateLeftovers, ["消した ファイル"]);
  assert.deepEqual(problems.conflictMarkers, ["app.txt:1", "app.txt:3", "app.txt:5"]);
  assert.deepEqual(problems.changedSkills, [".agents/skills/shared/SKILL.md"]);
  assert.deepEqual(problems.readme, ["README.md:5: 「書き換えた文章」は、雛形では「共通の文章」"]);
});

it("README のブロックが欠ける・重なる・雛形のまま残ることを見つける", function () {
  const { write, check } = repositories();
  const problems = (content: string) => {
    write({ "README.md": content });

    return check().readme;
  };

  assert.deepEqual(problems(readme), []);
  assert.deepEqual(problems(readme.replace("アプリ", "{{PROJECT_NAME}}")), [
    "雛形の穴埋めが残っています: {{PROJECT_NAME}}",
  ]);
  assert.deepEqual(problems(readme.replace("<!-- app:notices:end -->\n", "")), [
    "app:notices のブロックが1組ではありません",
  ]);
  assert.deepEqual(problems(`${readme}<!-- app:notices:start -->\n<!-- app:notices:end -->\n`), [
    "app:notices のブロックが1組ではありません",
  ]);
  assert.deepEqual(problems(`${readme}追記\n`), ["README.md:13: 「追記」は、雛形では「」"]);
  assert.deepEqual(problems(readme.replace("共通の文章\n", "")), [
    "README.md:5: 「」は、雛形では「共通の文章」",
  ]);
});
