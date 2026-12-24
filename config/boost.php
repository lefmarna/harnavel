<?php

declare(strict_types=1);

return [
    // Docker 越しの実行・自動整形・XServer 配備と食い違う指示と、静的解析やスキルと重なる指示を、生成ガイドラインから除く。
    'guidelines' => [
        'exclude' => ['deployments', 'inertia-laravel/core', 'pest/core', 'php', 'pint/core'],
    ],

    'rules' => [
        'enabled' => false,
    ],

    // 規約を記録する rules を使わないため、そのためのスキルも要らない。
    'skills' => [
        'exclude' => ['infer-conventions'],
    ],

    'agents' => array_fill_keys(
        ['antigravity', 'codex', 'claude_code', 'cursor', 'copilot', 'opencode', 'junie'],
        ['guidelines_path' => 'docs/generated/boost.md'],
    ),
];
