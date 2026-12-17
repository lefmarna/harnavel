<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;

describe('サービスコンテナ登録の実在検証', function () {
    it('Contract は singleton 登録され対応する実装へ解決される', function (string $pattern) {
        $files = glob(app_path($pattern));

        expect($files)->not->toBeFalse()
            ->and($files)->not->toBeEmpty("No contract files matched {$pattern}.");

        foreach ($files as $file) {
            $class = 'App\\'.str_replace(
                [app_path().DIRECTORY_SEPARATOR, DIRECTORY_SEPARATOR, '.php'],
                ['', '\\', ''],
                $file,
            );

            expect(interface_exists($class))->toBeTrue("Contract {$class} should be an interface.")
                ->and(app()->bound($class))->toBeTrue("Contract {$class} should be bound.");

            expect(app()->make($class))
                ->toBeInstanceOf($class)
                ->toBe(app()->make($class), "Binding for {$class} should be shared (singleton).");
        }
    })->with([
        'Repositories' => 'Repositories/*/*RepositoryContract.php',
        'Services' => 'Services/*/*ServiceContract.php',
    ]);

    it('Repositories に置くクラスはすべて契約を実装する', function () {
        foreach (File::allFiles(app_path('Repositories')) as $file) {
            $class = 'App\\Repositories\\'.str_replace(['/', '.php'], ['\\', ''], $file->getRelativePathname());

            expect(str_ends_with($class, 'RepositoryContract') || preg_grep('/RepositoryContract$/', class_implements($class)))
                ->toBeTruthy("{$class} should implement its <Model>RepositoryContract.");
        }
    });

    // 名前がずれたモデルは、RepositoryOwnedModelRule の対象から黙って外れる。
    it('リポジトリの契約は、同じ名前のモデルの下に置く', function () {
        foreach (File::glob(app_path('Repositories/*/*RepositoryContract.php')) as $file) {
            $model = basename(dirname($file));

            expect(class_exists("App\\Models\\{$model}"))->toBeTrue("App\\Models\\{$model} should exist.")
                ->and(basename($file))->toBe("{$model}RepositoryContract.php");
        }
    });
});
