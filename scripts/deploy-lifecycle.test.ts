import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, it } from "vite-plus/test";
import { parse } from "yaml";

// XServer の上書き配備では /up だけで途中状態の安全性を証明できないため、TADR-0001 の配備契約を検証する。

const ROOT = path.resolve(import.meta.dirname, "..");
const WORKFLOW = path.join(ROOT, ".github/workflows/delivery.yml");
const QUALITY_WORKFLOW = "./.github/workflows/reusable-quality.yml";

type Step = {
  name?: string;
  run?: string;
  uses?: string;
  if?: string;
  "continue-on-error"?: boolean | string;
};
type Job = {
  needs?: string | string[];
  uses?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  steps?: Step[];
};
type Workflow = {
  concurrency?: { "cancel-in-progress"?: boolean };
  jobs?: Record<string, Job>;
};

const ORDERED = [
  "Enable maintenance mode",
  "Deploy to XServer via Rsync",
  "Run post-deploy commands",
  "Wait for OPcache revalidation",
  "Disable maintenance mode",
  "Verify release health",
];

const workflow = parse(fs.readFileSync(WORKFLOW, "utf8")) as Workflow;
const jobs = workflow.jobs ?? {};
const steps = jobs.deploy?.steps ?? [];
const quality = parse(fs.readFileSync(path.join(ROOT, QUALITY_WORKFLOW), "utf8")) as Workflow;
const qualitySteps = quality.jobs?.quality?.steps ?? [];
const uploadAt = qualitySteps.findIndex(
  (step) =>
    step.uses?.startsWith("actions/upload-artifact@") && step.name === "Upload build artifacts",
);

function indexOf(name: string): number {
  const index = steps.findIndex((step) => step.name === name);

  return index === -1 ? assert.fail(`missing step "${name}"`) : index;
}

// YAML の run: true は文字列ではなく真偽値になるため、無効化されたステップを拒否する。
function runOf(name: string): string {
  const run: unknown = steps[indexOf(name)]?.run;

  return typeof run === "string" ? run : assert.fail(`step "${name}" has no run script`);
}

function upstreamOf(job: string, seen = new Set<string>()): Set<string> {
  for (const dependency of [jobs[job]?.needs ?? []].flat()) {
    if (!seen.has(dependency)) {
      seen.add(dependency);
      upstreamOf(dependency, seen);
    }
  }

  return seen;
}

describe("配備の手順", function () {
  for (let index = 1; index < ORDERED.length; index++) {
    const before = ORDERED[index - 1] ?? "";
    const after = ORDERED[index] ?? "";

    it(`"${before}" を "${after}" より先に実行する`, function () {
      assert.ok(indexOf(before) < indexOf(after), `"${before}" must run before "${after}"`);
    });
  }

  it("新しい push で実行中の配備を取り消さない", function () {
    assert.equal(
      workflow.concurrency?.["cancel-in-progress"],
      false,
      "active deployments must not be cancelled by a newer push",
    );
  });
});

describe("配備を待たせる品質ジョブ", function () {
  it("配備は品質ジョブを待つ", function () {
    assert.ok(upstreamOf("deploy").has("quality"), 'the deploy job must wait for "quality"');
  });

  it(`品質ジョブは ${QUALITY_WORKFLOW} を実行する`, function () {
    assert.equal(
      jobs.quality?.uses,
      QUALITY_WORKFLOW,
      `the delivery quality job must run ${QUALITY_WORKFLOW}`,
    );
  });

  it("検証済みのビルドがなければ、品質ジョブ自身が E2E を実行する", function () {
    const e2e = jobs.quality?.with?.e2e;

    assert.ok(
      e2e === undefined || e2e === true,
      "the delivery quality job must run E2E itself when no verified build exists",
    );
  });

  it("品質検査が成功したときだけ、検証済みのビルドを保存する", function () {
    assert.ok(
      uploadAt !== -1 && qualitySteps[uploadAt]?.if === undefined,
      "the verified build must only be uploaded after successful quality checks",
    );
  });

  for (const command of [
    "vendor/bin/pint --test",
    "composer analyse",
    "pnpm run format:check",
    "pnpm run lint:check",
    "pnpm run types:check",
    "pnpm run test:unit",
    "composer test:coverage",
    "pnpm test:e2e",
  ]) {
    it(`検証済みのビルドは ${command} を省かずに通ったあとで保存する`, function () {
      const at = qualitySteps.findIndex(
        (step) => step.run === command || step.run?.startsWith(`${command} `),
      );
      const step = qualitySteps[at];

      assert.ok(
        !(
          at === -1 ||
          at >= uploadAt ||
          (step?.["continue-on-error"] !== undefined && step["continue-on-error"] !== false) ||
          (step?.if !== undefined && !(command === "pnpm test:e2e" && step.if === "inputs.e2e"))
        ),
        `the verified build must follow a required quality check: ${command}`,
      );
    });
  }
});

describe("配備中のメンテナンスモード", function () {
  for (const [name, expected, why] of [
    [
      "Enable maintenance mode",
      "vendor/autoload.php",
      "refuse to boot an incomplete target, leaving an existing maintenance state repairable",
    ],
    ["Deploy to XServer via Rsync", "--delete", "replace the release"],
    ["Disable maintenance mode", "artisan up", "lift maintenance"],
  ] as const) {
    it(`"${name}" は ${expected} を含む`, function () {
      assert.ok(runOf(name).includes(expected), `step "${name}" must ${why} (${expected})`);
    });
  }

  // /up はメンテナンス対象外なので、レスポンダー・描画済みテンプレート・除外設定を個別に確認する。
  const PROOF_OF_MAINTENANCE: [RegExp, string][] = [
    [/storage\/framework\/down/, "read the payload back"],
    [/maintenance\.php/, "confirm the prerendered responder is in place"],
    [/json_decode|json\.load|jq\b/, "parse the payload rather than trust its presence"],
    [/template/, "reject an empty prerendered template"],
    [/except/, "reject an exclusion list that would let requests through"],
  ];

  for (const [pattern, why] of PROOF_OF_MAINTENANCE) {
    it(`メンテナンスモードに入ったことを確かめる: ${why}`, function () {
      assert.match(jobs.deploy?.env?.MAINTENANCE_CHECK ?? "", pattern, `the check must ${why}`);
    });
  }

  for (const step of ["Enable maintenance mode", "Run post-deploy commands"]) {
    // --render が空だと配備途中の Laravel が起動してしまうため、事前描画するビュー名を必須にする。
    it(`"${step}" は名前を指定したメンテナンス画面を事前描画し、入ったことを確かめてから進む`, function () {
      assert.match(
        runOf(step),
        /artisan down[^\n]*--render=(?:'[^'\s]+'|"[^"\s]+"|[^\s'"]+)[^\n]* && \\\n\s*\$MAINTENANCE_CHECK\b/,
        `step "${step}" must prerender a named maintenance view and then run $MAINTENANCE_CHECK`,
      );
    });
  }

  it("メンテナンス中に OPcache の再検証を待つ", function () {
    assert.match(
      runOf("Wait for OPcache revalidation"),
      /\bsleep\s+[1-9]/,
      "the OPcache window must be waited out while maintenance is still active",
    );
  });
});

describe("配備後のコマンド", function () {
  function positions() {
    const postDeploy = runOf("Run post-deploy commands");

    return {
      postDeploy,
      composerAt: postDeploy.indexOf("composer"),
      downAt: postDeploy.indexOf("artisan down"),
      migrateAt: postDeploy.indexOf("artisan migrate"),
    };
  }

  it("Composer が vendor/ を書き換えたあと、メンテナンスモードに入り直してからマイグレーションする", function () {
    const { composerAt, downAt, migrateAt } = positions();

    assert.ok(
      composerAt !== -1 && downAt !== -1 && migrateAt !== -1,
      "post-deploy must install dependencies, re-enter maintenance, and migrate",
    );
    assert.ok(
      composerAt < downAt && downAt < migrateAt,
      "post-deploy must re-enter maintenance after Composer rewrites vendor/ and before migrating",
    );
  });

  it("メンテナンスモードに入れなければマイグレーションしない", function () {
    const { postDeploy, downAt, migrateAt } = positions();
    const chain = postDeploy
      .slice(downAt, migrateAt)
      .replaceAll(/'[^']*'/g, "")
      .replaceAll("&&", "")
      .replaceAll("\\\n", "");

    assert.ok(
      !/[;|&]/.test(chain) && !chain.includes("\n"),
      "a failed maintenance command must short-circuit the migration; keep the chain &&-linked",
    );
  });

  it("起動できないコードで初回の配備が失敗しても、次の配備を進められる", function () {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-first-failure-"));
    const target = path.join(tmp, "target");
    const run = (name: string) =>
      spawnSync("bash", ["-e", "-c", runOf(name)], {
        cwd: ROOT,
        env: {
          ...process.env,
          PATH: `${tmp}:${process.env.PATH}`,
          DEPLOY_DIRECTORY: target,
          MAINTENANCE_CHECK: jobs.deploy?.env?.MAINTENANCE_CHECK ?? "",
        },
      }).status;

    try {
      fs.writeFileSync(
        path.join(tmp, "ssh"),
        '#!/usr/bin/env bash\nexec bash -c "${2//\\/usr\\/bin\\/php8.5/false}"\n',
        { mode: 0o755 },
      );
      fs.writeFileSync(path.join(tmp, "sleep"), "#!/usr/bin/env bash\n", { mode: 0o755 });
      fs.mkdirSync(path.join(target, "vendor"), { recursive: true });
      fs.writeFileSync(path.join(target, "artisan"), "");
      fs.writeFileSync(path.join(target, "vendor/autoload.php"), "");

      assert.equal(run("Run post-deploy commands"), 1);
      assert.equal(run("Enable maintenance mode"), 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// リダイレクトや 204、キャッシュ応答を正常扱いにすると配備失敗を見逃すため、HTTP 200 かつオリジン応答だけを受理する。
describe("配備後のヘルスチェック", function () {
  let healthTmp: string;

  beforeAll(function () {
    healthTmp = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-health-"));
    fs.writeFileSync(
      path.join(healthTmp, "curl"),
      `#!/usr/bin/env bash
printf '%s' "$STUB_RESPONSE"
`,
      { mode: 0o755 },
    );
    fs.writeFileSync(path.join(healthTmp, "sleep"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });
  });

  afterAll(function () {
    fs.rmSync(healthTmp, { recursive: true, force: true });
  });

  for (const [label, stubResponse, shouldPass] of [
    ["HTTP 200 + DYNAMIC", "HTTP/2 200\r\ncf-cache-status: DYNAMIC\r\n\r\n200", true],
    ["HTTP 200 + BYPASS", "HTTP/2 200\r\ncf-cache-status: BYPASS\r\n\r\n200", true],
    [
      "HTTP 302 redirect (e.g. Access login)",
      "HTTP/2 302\r\ncf-cache-status: DYNAMIC\r\n\r\n302",
      false,
    ],
    ["HTTP 204", "HTTP/2 204\r\ncf-cache-status: DYNAMIC\r\n\r\n204", false],
    ["HTTP 500", "HTTP/2 500\r\ncf-cache-status: DYNAMIC\r\n\r\n500", false],
    ["HTTP 200 + HIT (cached)", "HTTP/2 200\r\ncf-cache-status: HIT\r\n\r\n200", false],
    ["HTTP 200 without cf-cache-status", "HTTP/2 200\r\n\r\n200", false],
  ] as const) {
    it(`${label} を${shouldPass ? "受理する" : "拒否する"}`, function () {
      const result = spawnSync("bash", ["-e", "-c", runOf("Verify release health")], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${healthTmp}:${process.env.PATH}`,
          HEALTHCHECK_URL: "https://example.com/up",
          STUB_RESPONSE: stubResponse,
        },
      });

      assert.equal(
        result.status === 0,
        shouldPass,
        `Verify release health should ${shouldPass ? "accept" : "reject"} ${label}`,
      );
    });
  }
});
