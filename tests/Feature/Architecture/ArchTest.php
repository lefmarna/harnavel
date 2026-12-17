<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

arch('PHP の危険な構文とデバッグ関数を使わない')
    ->preset()
    ->php();

arch('セキュリティ上危険な関数を使わない')
    ->preset()
    ->security();

arch('Laravel のデバッグ関数を残さない')
    ->expect(['dd'])
    ->not->toBeUsed();

arch('App 配下は env() を直接呼ばない')
    ->expect(['env'])
    ->not->toBeUsedIn('App');

arch('App 配下は ShouldQueue を実装しない')
    ->expect('App')
    ->not->toImplement('Illuminate\Contracts\Queue\ShouldQueue');

// 待たずに実行できるジョブは、Bus::dispatchSync() か defer() で動かす。
arch('App 配下はキューへ積まない')
    ->expect('App')
    ->not->toUse(['dispatch', 'Illuminate\Support\Facades\Queue', 'Illuminate\Contracts\Queue']);

arch('App 配下は strict types を宣言する')
    ->expect('App')
    ->toUseStrictTypes();

arch('コントローラは Controller サフィックスを持つ')
    ->expect('App\Http\Controllers')
    ->toHaveSuffix('Controller');

arch('フォームリクエストは Request サフィックスを持ち FormRequest を継承する')
    ->expect('App\Http\Requests')
    ->toHaveSuffix('Request')
    ->toExtend('Illuminate\Foundation\Http\FormRequest');

arch('Actions・Services・Repositories・Models・Params・ViewModels はコントローラに依存しない')
    ->expect('App\Http\Controllers')
    ->not->toBeUsedIn(['App\Actions', 'App\Services', 'App\Repositories', 'App\Models', 'App\Params', 'App\ViewModels']);

arch('Params は final readonly class で Params サフィックスを持つ')
    ->expect('App\Params')
    ->classes()
    ->toBeReadonly()
    ->toBeFinal()
    ->toHaveSuffix('Params');

arch('Params は HTTP リクエストやセッションに依存しない')
    ->expect('App\Params')
    ->not->toUse([
        'Illuminate\Contracts\Session',
        'Illuminate\Foundation\Http\FormRequest',
        'Illuminate\Http\Request',
        'Illuminate\Session',
        'Session',
        'session',
    ]);

arch('リポジトリの実装は契約を通してだけ使う')
    ->expect('App\Repositories')
    ->classes()
    ->toOnlyBeUsedIn(['App\Repositories', 'App\Providers']);

arch('モデルはサービス・リポジトリ・HTTP 層に依存しない')
    ->expect('App\Models')
    ->not->toUse(['App\Services', 'App\Repositories', 'App\Http']);

arch('フォームリクエストはコントローラからのみ使用される')
    ->expect('App\Http\Requests')
    ->toOnlyBeUsedIn('App\Http\Controllers');

// 配備は composer install --no-dev で行うため、使うと本番でだけクラスが見つからない。
it('App 配下は開発用の依存を使わない', function () {
    $development = [
        base_path('tests/'),
        ...collect(File::json(base_path('composer.lock'))['packages-dev'])
            ->map(fn (array $package): string => base_path("vendor/{$package['name']}/")),
    ];

    $used = collect(File::allFiles(app_path()))
        ->flatMap(fn (SplFileInfo $file): array => array_filter(
            PhpToken::tokenize(File::get($file->getPathname())),
            fn (PhpToken $token): bool => $token->is([T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED]),
        ))
        ->map(fn (PhpToken $token): string => ltrim($token->text, '\\'))
        ->unique()
        ->filter(fn (string $name): bool => class_exists($name) || interface_exists($name) || trait_exists($name))
        ->filter(fn (string $class): bool => Str::startsWith((string) new ReflectionClass($class)->getFileName(), $development))
        ->values()
        ->all();

    expect($used)->toBe([]);
});
