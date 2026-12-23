<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;
use Tests\Support\PagePropTypes;

describe('ページの props の型', function () {
    it('PHP が宣言する形と一致する', function () {
        expect(File::get(resource_path('js/types/page-props.ts')))
            ->toBe(PagePropTypes::generate(), 'PHP の @return と異なります。`mise run page-props` で作り直してください。');
    });

    it('同じ型の名前になる ViewModel が二つあれば、作らずに止める', function () {
        expect(fn () => PagePropTypes::names(['ProfileViewModel.php', 'Settings/ProfileViewModel.php']))
            ->toThrow(LogicException::class, 'App\\ViewModels\\ProfileViewModel と App\\ViewModels\\Settings\\ProfileViewModel');
    });

    it('型の別名で宣言した形は読み取れないので、作らずに止める', function (string $classPhpDoc, string $phpDoc, string $alias) {
        expect(fn () => PagePropTypes::fromReturnTag("/** @return {$phpDoc} */", "/** {$classPhpDoc} */"))
            ->toThrow(LogicException::class, "型の別名 {$alias} は");
    })->with([
        '全体' => ['@phpstan-type Row array{a: int}', 'Row', 'Row'],
        '内側' => ['@phpstan-type Row array{a: int}', 'array{rows: list<Row>}', 'Row'],
        '別のクラスの別名' => ['@phpstan-import-type Row from Foo', 'array{row: Row|null}', 'Row'],
        '名前を変えた別名' => ['@phpstan-import-type Row from Foo as Item', 'array{row: Item}', 'Item'],
        'メソッドに書いた別名' => ['', "Row\n * @phpstan-type Row array{a: int}", 'Row'],
        'メソッドに書いた、別のクラスの別名' => ['', "array{row: Row}\n * @phpstan-import-type Row from Foo", 'Row'],
    ]);

    it('JSON になった後の形に読み替える', function (string $phpDoc, ?string $typeScript) {
        expect(PagePropTypes::fromReturnTag("/** @return {$phpDoc} */"))->toBe($typeScript);
    })->with([
        'プリミティブ' => ['array{a: int, b: float, c: bool, d: non-empty-string}', "{\n  a: number;\n  b: number;\n  c: boolean;\n  d: string;\n}"],
        'null と省略できるキー' => ['array{a: ?string, b: string|null, c?: int}', "{\n  a: string | null;\n  b: string | null;\n  c?: number;\n}"],
        '値の決まった文字列' => ["array{a: 'x'|'y', b: true}", "{\n  a: \"x\" | \"y\";\n  b: true;\n}"],
        '入れ子と一覧' => ['array{a: list<array{b: int}>, c: array<string, string>}', "{\n  a: Array<{\n    b: number;\n  }>;\n  c: Record<string, string>;\n}"],
        '日時は文字列になる' => ['array{a: CarbonInterface|null}', "{\n  a: string | null;\n}"],
        '形が分からない値は使う側に確かめさせる' => ['array{a: mixed, b: Collection<int, Foo>, c: array<int, string>}', "{\n  a: unknown;\n  b: unknown;\n  c: unknown;\n}"],
        '状態ごとに異なる形' => ["array{a: 'x'}|array{a: 'y', b: int}", "{\n  a: \"x\";\n} | {\n  a: \"y\";\n  b: number;\n}"],
        '連番と限らない配列と、値を読めない定数は、使う側に確かめさせる' => ['array{a: string[], b: self::FOO, c: 1}', "{\n  a: unknown;\n  b: unknown;\n  c: 1;\n}"],
        '識別子にできないキー' => ["array{'a-b': int, 'c': int}", "{\n  \"a-b\": number;\n  c: number;\n}"],
        'キーの決まっていない配列は対象にしない' => ['array<string, mixed>', null],
    ]);
});
