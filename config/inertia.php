<?php

declare(strict_types=1);

return [

    // キーを消すと inertia-laravel 既定の ssr.enabled=true がマージされるため明示的に無効化する。
    'ssr' => [
        'enabled' => false,
    ],

    'pages' => [

        'paths' => [
            resource_path('js/pages'),
        ],

        'extensions' => [
            'js',
            'jsx',
            'svelte',
            'ts',
            'tsx',
            'vue',
        ],

    ],

    'testing' => [
        'ensure_pages_exist' => true,
    ],

    'history' => [
        'encrypt' => true,
    ],

];
