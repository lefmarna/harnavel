<?php

declare(strict_types=1);

namespace Tests\Support\PHPStan;

use Illuminate\Contracts\Mail\MailQueue;
use Illuminate\Mail\MailManager;
use Illuminate\Mail\PendingMail;
use Illuminate\Support\Facades\Mail;
use PhpParser\Node;
use PhpParser\Node\Expr\CallLike;
use PHPStan\Analyser\Scope;
use PHPStan\Rules\Rule;
use PHPStan\Rules\RuleErrorBuilder;

/**
 * ワーカーがなくても sync 接続で黙って送られるため、応答が遅れることも、遅延の指定が無視されることも表に出ない。
 *
 * @implements Rule<CallLike>
 */
final class QueuedMailRule implements Rule
{
    private const array METHODS = ['queue', 'later', 'onqueue', 'queueon', 'lateron'];

    public function getNodeType(): string
    {
        return CallLike::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        $method = FacadeCall::method($node, $scope, Mail::class, MailManager::class, PendingMail::class, MailQueue::class);

        if (! in_array($method, self::METHODS, true)) {
            return [];
        }

        return [
            RuleErrorBuilder::message('キューワーカーがないため、応答の後に送るメールは defer() の中で send() する（docs/infrastructure.md）。')
                ->identifier('app.queuedMail')
                ->build(),
        ];
    }
}
