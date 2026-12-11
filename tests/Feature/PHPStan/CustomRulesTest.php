<?php

declare(strict_types=1);

use PHPStan\Analyser\Error;
use PHPStan\Rules\Rule;
use PHPStan\Testing\RuleTestCase;
use Tests\Support\PHPStan\LogContextRule;
use Tests\Support\PHPStan\RepositoryOwnedModelRule;

/**
 * @param  Rule<covariant PhpParser\Node>  $rule
 * @return array<int, string> 行番号ごとの報告
 */
function phpstanErrors(Rule $rule, string $fixture): array
{
    $analyser = new class('rule') extends RuleTestCase
    {
        public Rule $rule;

        protected function getRule(): Rule
        {
            return $this->rule;
        }
    };
    $analyser->rule = $rule;

    return collect($analyser->gatherAnalyserErrors([__DIR__."/fixtures/{$fixture}"]))
        ->mapWithKeys(fn (Error $error): array => [$error->getLine() => $error->getMessage()])
        ->all();
}

describe('PHPStan の独自ルール', function () {
    it('リポジトリのあるモデルをリポジトリの外で読み書きすると報告する', function () {
        require_once __DIR__.'/fixtures/FixtureModelWithoutRepository.php';

        $message = 'User は UserRepositoryContract を通して読み書きする（TADR-0005）。';

        expect(phpstanErrors(new RepositoryOwnedModelRule(RuleTestCase::createReflectionProvider()), 'repository-owned-model.php'))->toBe([
            38 => $message,
            39 => $message,
            40 => $message,
            53 => $message,
        ]);
    });

    it('固定の英語メッセージと機微でないコンテキストだけをログに残せる', function () {
        expect(phpstanErrors(new LogContextRule, 'log-context.php'))->toBe([
            20 => 'ログのメッセージは英語にする（docs/logging-guidelines.md）。',
            21 => 'ログのメッセージは固定の文字列にし、値はコンテキストで渡す（docs/logging-guidelines.md）。',
            22 => 'ログのコンテキストはキーの決まった配列にする（docs/logging-guidelines.md）。',
            23 => '機微な値 recipient_email をログに残さない（docs/logging-guidelines.md）。',
            24 => '機微な値 email をログに残さない（docs/logging-guidelines.md）。',
            25 => 'オブジェクト exception をログに渡さない（docs/logging-guidelines.md）。',
            26 => '例外のメッセージをログに残さない（docs/logging-guidelines.md）。',
        ]);
    });
});
