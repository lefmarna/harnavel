<?php

declare(strict_types=1);

use App\Support\EmailAddress;
use App\Support\SensitiveUrl;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;

it('変更したクラスと、変更したテストが変更の前後に宣言するクラスだけを、ミューテーションの対象に選ぶ', function (array $changed, array $classes) {
    $directory = sys_get_temp_dir().'/'.Str::uuid();
    $this->beforeApplicationDestroyed(fn () => File::deleteDirectory($directory));
    $put = function (string $path, string $code) use ($directory): void {
        File::ensureDirectoryExists(dirname("{$directory}/{$path}"));
        File::put("{$directory}/{$path}", "<?php\n{$code}\n");
    };
    $put('tests/Feature/UrlTest.php', 'use App\Support\SensitiveUrl; mutates(SensitiveUrl::class);');
    $put('tests/Feature/MailTest.php', 'mutates(App\Support\EmailAddress::class, App\Support\SensitiveUrl::class);');
    $put('tests/Feature/日本語Test.php', 'mutates(App\Support\EmailAddress::class);');
    $put('tests/Feature/WithdrawnTest.php', "it('宣言をやめた', fn () => null);");
    $put('before/tests/Feature/WithdrawnTest.php', 'mutates(App\Support\EmailAddress::class);');
    $put('before/tests/Feature/DeletedTest.php', 'mutates(App\Support\SensitiveUrl::class, App\Support\Deleted::class);');

    $result = Process::path($directory)
        ->input(implode("\0", $changed)."\0")
        ->run([PHP_BINARY, base_path('scripts/changed-mutation-classes.php'), 'before']);

    expect([$result->exitCode(), $result->errorOutput(), $result->output()])->toBe([0, '', implode(',', $classes)]);
})->with([
    '宣言のあるクラス' => [['app/Support/SensitiveUrl.php', 'README.md'], [SensitiveUrl::class]],
    '宣言のないクラス' => [['app/Support/GoogleOAuth.php'], []],
    '宣言を持つテスト' => [['tests/Feature/MailTest.php'], [EmailAddress::class, SensitiveUrl::class]],
    '日本語の名前のテスト' => [['tests/Feature/日本語Test.php'], [EmailAddress::class]],
    '宣言をやめたテスト' => [['tests/Feature/WithdrawnTest.php'], [EmailAddress::class]],
    '消したテストと、一緒に消したクラス' => [['tests/Feature/DeletedTest.php', 'app/Support/Deleted.php'], [SensitiveUrl::class]],
    '変更なし' => [[], []],
]);
