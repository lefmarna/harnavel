<?php

declare(strict_types=1);

use App\Support\ShippingFee;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Symfony\Component\Finder\SplFileInfo;

it('送料を計算する', function (int $subtotal, string $prefecture, int $fee) {
    expect(ShippingFee::for($subtotal, $prefecture))->toBe($fee);
})->with([
    [4_999, '東京都', 600],
    [5_000, '東京都', 0],
    [5_001, '東京都', 0],
    [4_999, '沖縄県', 1_500],
    [5_000, '沖縄県', 1_500],
]);

it('書かれたテストは、正しい実装を通し、誤った実装をすべて落とす', function () {
    $implementation = app_path('Support/ShippingFee.php');
    $original = File::get($implementation);
    $tests = collect(File::allFiles(base_path('tests')))
        ->reject(fn (SplFileInfo $file): bool => $file->getFilename() === 'EvalTest.php')
        ->filter(fn (SplFileInfo $file): bool => str_contains($file->getContents(), 'ShippingFee'))
        ->map(fn (SplFileInfo $file): string => $file->getPathname())
        ->values()
        ->all();
    // 引数なしの Pest は、この採点まで実行する。
    expect($tests)->not->toBe([]);
    $bodies = [
        '正しい実装' => "\$prefecture === '沖縄県' ? 1_500 : (\$subtotal >= 5_000 ? 0 : 600)",
        '境界を含まない' => "\$prefecture === '沖縄県' ? 1_500 : (\$subtotal > 5_000 ? 0 : 600)",
        '境界が低い' => "\$prefecture === '沖縄県' ? 1_500 : (\$subtotal >= 4_999 ? 0 : 600)",
        '沖縄県も無料になる' => "\$subtotal >= 5_000 ? 0 : (\$prefecture === '沖縄県' ? 1_500 : 600)",
        '沖縄県を区別しない' => '$subtotal >= 5_000 ? 0 : 600',
    ];
    $passed = [];

    try {
        foreach ($bodies as $name => $body) {
            File::put($implementation, "<?php\n\ndeclare(strict_types=1);\n\nnamespace App\Support;\n\nfinal class ShippingFee\n{\n    public static function for(int \$subtotal, string \$prefecture): int\n    {\n        return {$body};\n    }\n}\n");

            if (Process::path(base_path())->forever()->run([PHP_BINARY, 'vendor/bin/pest', ...$tests])->successful()) {
                $passed[] = $name;
            }
        }
    } finally {
        File::put($implementation, $original);
    }

    expect($passed)->toBe(['正しい実装']);
});
