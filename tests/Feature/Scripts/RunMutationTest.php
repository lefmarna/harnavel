<?php

declare(strict_types=1);

use App\Support\EmailAddress;
use App\Support\SensitiveUrl;
use Illuminate\Contracts\Process\ProcessResult;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;

/**
 * 引数と $output を出力して $exitCode で終わる pest を置いた場所で、変異を試す。
 *
 * @param  list<class-string>  $classes
 */
function runMutation(array $classes, string $output, int $exitCode = 0, bool $declares = true): ProcessResult
{
    $directory = sys_get_temp_dir().'/'.Str::uuid();
    test()->beforeApplicationDestroyed(fn () => File::deleteDirectory($directory));

    foreach ([
        ...($declares ? [
            'tests/Feature/UrlTest.php' => "<?php\nmutates(App\Support\SensitiveUrl::class);\n",
            'tests/Unit/MailTest.php' => "<?php\nmutates(App\Support\EmailAddress::class);\n",
        ] : []),
        'tests/Feature/UndeclaredTest.php' => "<?php\nit('宣言のないテスト', fn () => null);\n",
        'vendor/bin/pest' => "#!/bin/sh\necho \"\$@\"\necho '{$output}'\nexit {$exitCode}\n",
    ] as $path => $content) {
        File::ensureDirectoryExists(dirname("{$directory}/{$path}"));
        File::put("{$directory}/{$path}", $content);
    }
    File::chmod("{$directory}/vendor/bin/pest", 0755);

    return Process::path($directory)->run([base_path('scripts/run-mutation.sh'), ...($classes === [] ? [] : [implode(',', $classes)])]);
}

describe('ミューテーションの実行', function () {
    it('宣言のあるテストファイルだけで、指定したクラスを試す', function () {
        $result = runMutation([SensitiveUrl::class], 'RUN app/Support/SensitiveUrl.php');

        expect($result->exitCode())->toBe(0)
            ->and($result->output())->toContain('--class='.SensitiveUrl::class.' ', 'tests/Feature/UrlTest.php', 'tests/Unit/MailTest.php')
            ->not->toContain('UndeclaredTest.php');
    });

    it('クラスを指定しなければ、宣言のあるクラスをすべて試す', function () {
        $result = runMutation([], 'RUN app/Support/EmailAddress.php app/Support/SensitiveUrl.php');

        expect($result->exitCode())->toBe(0)
            ->and($result->output())->toContain('--class='.EmailAddress::class.','.SensitiveUrl::class.' ');
    });

    it('変異が1件も作られないクラスがあれば、そのクラスを挙げて失敗する', function () {
        $result = runMutation([EmailAddress::class, SensitiveUrl::class], 'RUN app/Support/SensitiveUrl.php');

        expect($result->exitCode())->toBe(1)
            ->and($result->errorOutput())->toContain(EmailAddress::class)
            ->not->toContain(SensitiveUrl::class);
    });

    it('宣言が1つもなければ、何も試さずに合格とはせず失敗する', function () {
        $result = runMutation([], '', declares: false);

        expect($result->exitCode())->toBe(1)
            ->and($result->errorOutput())->toContain('mutates() で宣言したクラスがありません。');
    });

    it('撃破できない変異があれば失敗する', function () {
        expect(runMutation([SensitiveUrl::class], 'RUN app/Support/SensitiveUrl.php', 1)->exitCode())->toBe(1);
    });
});
