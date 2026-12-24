import path from "node:path";

import inertia from "@inertiajs/vite";
import { wayfinder } from "@laravel/vite-plugin-wayfinder";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import laravel from "laravel-vite-plugin";
import { defineConfig, lazyPlugins, loadEnv } from "vite-plus";

const isCI = !!process.env.CI;

const wayfinderGenerateCommand = isCI
  ? "php artisan wayfinder:generate"
  : "docker compose exec -T app php artisan wayfinder:generate";

const parsePort = (value: string | undefined, fallback: number): number => {
  const port = Number.parseInt(value ?? "", 10);

  return Number.isNaN(port) ? fallback : port;
};

export default defineConfig(({ mode }) => {
  const isTest = mode === "test";
  const env = loadEnv(mode, process.cwd(), "");
  const vitePort = parsePort(env.VITE_PORT, 5173);

  return {
    ...(isTest
      ? {
          resolve: {
            alias: {
              "@": path.resolve(import.meta.dirname, "resources/js"),
            },
          },
        }
      : {}),
    test: {
      environment: "node",
      include: [
        "resources/js/**/*.test.{cts,mts,ts,tsx}",
        "scripts/**/*.test.{cts,mts,ts}",
        "e2e/**/*.test.{cts,mts,ts}",
      ],
    },
    staged: {
      "*.php": [
        ["sh .vite-hooks/wayfinder", "docker compose exec -T app vendor/bin/pint --format=agent"],
      ],
      "*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}": "vp lint --fix --no-error-on-unmatched-pattern",
      "*.{cjs,css,cts,html,js,json,jsonc,jsx,md,mjs,mts,toml,ts,tsx,yaml,yml}":
        "vp fmt --no-error-on-unmatched-pattern",
      // 全体検証を staged の外へ出すと、未ステージ差分の復元後に検証してしまう。
      "*": () => "pnpm check:hooks",
    },
    server: {
      port: vitePort,
      strictPort: true,
      watch: {
        ignored: ["**/.agents/**", "**/.claude/**", "**/vendor/**", "**/playwright-report/**"],
      },
    },
    optimizeDeps: {
      entries: ["resources/js/app.tsx", "resources/js/pages/**/*.tsx"],
    },
    plugins: lazyPlugins(() =>
      // テスト実行時は CI で laravel プラグインが dev サーバー起動を拒み、wayfinder が Artisan を呼ぶのを避ける。
      isTest
        ? [react({ compiler: true })]
        : [
            laravel({
              input: ["resources/css/app.css", "resources/js/app.tsx"],
              refresh: true,
            }),
            // 既定では app.tsx を SSR エントリとみなして dev サーバーが読み込もうとする。
            inertia({ ssr: false }),
            react({ compiler: true }),
            tailwindcss(),
            wayfinder({
              formVariants: true,
              command: wayfinderGenerateCommand,
            }),
          ],
    ),
    lint: {
      categories: {
        correctness: "error",
      },
      plugins: ["import", "jsx-a11y", "typescript", "unicorn", "oxc", "react", "vitest"],
      options: {
        reportUnusedDisableDirectives: "error",
      },
      rules: {
        "eslint/no-fallthrough": "error",
        "import/default": "off",
        "import/namespace": "off",
        "import/no-cycle": "error",
        // 正しい ARIA の部品や props で中身を渡す部品にも反応するため、外す。
        "jsx-a11y/control-has-associated-label": "off",
        "jsx-a11y/heading-has-content": "off",
        "jsx-a11y/interactive-supports-focus": "off",
        "jsx-a11y/no-autofocus": "off",
        "jsx-a11y/no-noninteractive-element-interactions": "off",
        "jsx-a11y/no-noninteractive-element-to-interactive-role": "off",
        "jsx-a11y/no-redundant-roles": "off",
        "jsx-a11y/prefer-tag-over-role": "off",
        "jsx-a11y/tabindex-no-positive": "off",
        "react/no-danger": "error",
        "react/rules-of-hooks": "error",
        "react/capitalized-calls": "warn",
        "typescript/ban-ts-comment": "error",
        "typescript/no-empty-object-type": "error",
        "typescript/no-explicit-any": "error",
        "typescript/no-misused-promises": [
          "error",
          {
            checksVoidReturn: {
              attributes: false,
            },
          },
        ],
        "typescript/no-unsafe-assignment": "error",
        "typescript/no-unsafe-argument": "error",
        "typescript/no-unsafe-call": "error",
        "typescript/no-unsafe-function-type": "error",
        "typescript/no-unsafe-member-access": "error",
        "typescript/no-unsafe-return": "error",
        "typescript/switch-exhaustiveness-check": "error",
        "typescript/no-useless-default-assignment": "off",
        // ループで題名を変数から渡すテストにも反応するため、外す。
        "vitest/valid-title": "off",
      },
      overrides: [
        {
          // 入口のファイルに部品を置くと、Fast Refresh が自分自身を import する。ファイルを編集した後は、その URL に
          // 時刻が付いて Blade の @vite の URL とずれ、画面が二重に起動する。
          files: ["resources/js/app.tsx"],
          rules: {
            "react/only-export-components": "error",
          },
        },
        {
          files: ["resources/js/**/*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}"],
          env: {
            browser: true,
          },
          rules: {
            "import/no-nodejs-modules": "error",
          },
        },
        {
          files: ["resources/js/**/*.test.{cts,mts,ts,tsx}"],
          env: {
            node: true,
          },
          rules: {
            "import/no-nodejs-modules": "off",
          },
        },
        {
          files: [
            "scripts/**/*.{cjs,cts,js,mjs,mts,ts,tsx}",
            "e2e/**/*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}",
            "*.config.{cjs,cts,js,mjs,mts,ts}",
          ],
          env: {
            node: true,
          },
        },
        {
          files: ["**/*.{js,mjs,cjs}"],
          rules: {
            "typescript/no-unsafe-assignment": "off",
            "typescript/no-unsafe-argument": "off",
            "typescript/no-unsafe-call": "off",
            "typescript/no-unsafe-member-access": "off",
            "typescript/no-unsafe-return": "off",
          },
        },
      ],
    },
    fmt: {
      sortImports: true,
      sortTailwindcss: {
        stylesheet: "resources/css/app.css",
        functions: ["clsx", "cn", "cva"],
      },
      ignorePatterns: [
        "/boost.json",
        ".agents/skills/**",
        ".claude/skills/**",
        ".kiro/**/*.md",
        "docs/generated/**/*.md",
        "resources/js/types/page-props.ts",
        "storage/inertia-devtools/",
      ],
      overrides: [
        {
          files: ["*.md"],
          options: {
            embeddedLanguageFormatting: "off",
          },
        },
      ],
    },
  };
});
