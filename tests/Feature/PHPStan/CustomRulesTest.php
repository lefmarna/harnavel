<?php

declare(strict_types=1);

use PHPStan\Analyser\Error;
use PHPStan\Rules\Rule;
use PHPStan\Testing\RuleTestCase;
use Tests\Support\PHPStan\LogContextRule;
use Tests\Support\PHPStan\PagePropsRule;
use Tests\Support\PHPStan\QueuedMailRule;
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
            42 => $message,
            43 => $message,
            44 => $message,
            54 => $message,
            55 => $message,
            56 => $message,
            57 => $message,
            58 => $message,
            59 => $message,
            60 => $message,
            61 => $message,
            72 => $message,
        ]);
    });

    it('固定の英語メッセージと機微でないコンテキストだけをログに残せる', function () {
        expect(phpstanErrors(new LogContextRule, 'log-context.php'))->toBe([
            21 => 'ログのメッセージは英語にする（docs/logging-guidelines.md）。',
            22 => 'ログのメッセージは固定の文字列にし、値はコンテキストで渡す（docs/logging-guidelines.md）。',
            23 => 'ログのコンテキストはキーの決まった配列にする（docs/logging-guidelines.md）。',
            24 => '機微な値 recipient_email をログに残さない（docs/logging-guidelines.md）。',
            25 => '機微な値 email をログに残さない（docs/logging-guidelines.md）。',
            26 => 'オブジェクト exception をログに渡さない（docs/logging-guidelines.md）。',
            27 => '例外のメッセージをログに残さない（docs/logging-guidelines.md）。',
            38 => 'ログのメッセージは固定の文字列にし、値はコンテキストで渡す（docs/logging-guidelines.md）。',
            39 => '例外のメッセージをログに残さない（docs/logging-guidelines.md）。',
            40 => 'ログのメッセージは英語にする（docs/logging-guidelines.md）。',
            41 => '機微な値 email をログに残さない（docs/logging-guidelines.md）。',
            42 => 'ログのメッセージは固定の文字列にし、値はコンテキストで渡す（docs/logging-guidelines.md）。',
            43 => 'ログのメッセージは固定の文字列にし、値はコンテキストで渡す（docs/logging-guidelines.md）。',
            44 => '機微な値 email をログに残さない（docs/logging-guidelines.md）。',
            45 => '機微な値 email をログに残さない（docs/logging-guidelines.md）。',
            46 => 'オブジェクト user をログに渡さない（docs/logging-guidelines.md）。',
            53 => '機微な値 name をログに残さない（docs/logging-guidelines.md）。',
            54 => '機微な値 name をログに残さない（docs/logging-guidelines.md）。',
            55 => '機微な値 email をログに残さない（docs/logging-guidelines.md）。',
        ]);
    });

    it('ワーカーを前提にしたメールの送信を報告する', function () {
        $message = 'キューワーカーがないため、応答の後に送るメールは defer() の中で send() する（docs/infrastructure.md）。';

        expect(phpstanErrors(new QueuedMailRule, 'queued-mail.php'))->toBe([
            19 => $message,
            20 => $message,
            21 => $message,
            22 => $message,
            23 => $message,
            24 => $message,
        ]);
    });

    it('画面に渡せるのは、props の形を内側まで宣言した PageViewModel だけ', function () {
        require_once __DIR__.'/fixtures/page-props.php';

        $message = 'Inertia の画面には、@return で props の形を宣言した PageViewModel だけを渡す（TADR-0005）。';

        expect(phpstanErrors(new PagePropsRule, 'page-props.php'))->toBe([
            72 => $message,
            73 => $message,
            74 => $message,
            75 => $message,
            76 => $message,
            77 => $message,
            78 => $message,
            79 => $message,
            80 => $message,
            81 => 'FixtureLoosePageViewModel の @return で、party.*、posts.*.extra の形も宣言する（TADR-0005）。',
        ]);
    });
});
