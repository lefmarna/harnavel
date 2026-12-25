<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Services\Observability\ProductionExceptionNotifier;
use Illuminate\Contracts\Support\Responsable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Laravel\Fortify\Contracts\FailedPasswordResetLinkRequestResponse;
use Laravel\Fortify\Http\Controllers\PasswordResetLinkController as BasePasswordResetLinkController;
use Laravel\Fortify\Http\Requests\SendPasswordResetLinkRequest;
use Symfony\Component\Mailer\Exception\ExceptionInterface as MailerException;
use Symfony\Component\Mime\Exception\ExceptionInterface as MimeException;

/**
 * メールの送信に失敗しても、未登録のときと同じ応答を返す（TADR-0016）。
 */
final class PasswordResetLinkController extends BasePasswordResetLinkController
{
    public function __construct(private readonly ProductionExceptionNotifier $exceptionNotifier) {}

    public function store(SendPasswordResetLinkRequest $request): Responsable
    {
        try {
            return parent::store($request);
        } catch (MailerException|MimeException $e) {
            Log::warning('Password reset mail could not be sent.', ['exception_class' => $e::class]);
            $this->exceptionNotifier->report($e, $request);

            return app(FailedPasswordResetLinkRequestResponse::class, ['status' => Password::INVALID_USER]);
        }
    }
}
