<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Services\Observability\ProductionExceptionNotifier;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Http\Controllers\EmailVerificationNotificationController as BaseEmailVerificationNotificationController;
use Symfony\Component\Mailer\Exception\ExceptionInterface as MailerException;
use Symfony\Component\Mime\Exception\ExceptionInterface as MimeException;

/**
 * 登録時に確認メールを送れなかった人もここで送り直すので、また失敗しても 500 にせず、元の画面で伝える。
 */
final class EmailVerificationNotificationController extends BaseEmailVerificationNotificationController
{
    public function __construct(private readonly ProductionExceptionNotifier $exceptionNotifier) {}

    public function store(Request $request): mixed
    {
        try {
            return parent::store($request);
        } catch (MailerException|MimeException $e) {
            Log::warning('Email verification mail could not be sent.', ['exception_class' => $e::class]);
            $this->exceptionNotifier->report($e, $request);

            throw ValidationException::withMessages(['verification' => __('form.email_verification.send_failed')]);
        }
    }
}
