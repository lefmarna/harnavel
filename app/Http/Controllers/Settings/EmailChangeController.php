<?php

declare(strict_types=1);

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\Account\EmailChangeService;
use App\Support\SignedPayloadLink;
use App\ViewModels\Auth\EmailLinkPageViewModel;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * メールで届いたリンクの画面。メールソフトの先読みで実行されないよう、GET では確認画面だけを返し、POST で実行する。
 * リンクを受け取れたことがアドレスの所有を示すので、ログインは求めない。
 */
class EmailChangeController extends Controller
{
    private const string COPY_KEY = 'pages.auth.email_change.verify';

    public function __construct(private readonly EmailChangeService $emailChangeService) {}

    public function verify(Request $request): Response
    {
        $payload = $this->readPayload($request);

        return $this->page($payload === null
            ? EmailLinkPageViewModel::error(self::COPY_KEY)
            : EmailLinkPageViewModel::confirm(self::COPY_KEY, $request->fullUrl(), $payload['to']));
    }

    public function complete(Request $request, string $userId): RedirectResponse
    {
        $payload = $this->readPayload($request);

        $confirmed = $payload !== null
            && $this->emailChangeService->confirm($userId, $payload['from'], $payload['to'], $payload['state']);

        return redirect()->route($confirmed ? 'email-change.completed' : 'email-change.failed');
    }

    public function completed(): Response
    {
        return $this->page(EmailLinkPageViewModel::success(self::COPY_KEY));
    }

    public function failed(): Response
    {
        return $this->page(EmailLinkPageViewModel::error(self::COPY_KEY));
    }

    /**
     * @return array{from: string, to: string, state: string}|null
     */
    private function readPayload(Request $request): ?array
    {
        /** @var array{from: string, to: string, state: string}|null */
        return SignedPayloadLink::read($request, ['from', 'to', 'state']);
    }

    private function page(EmailLinkPageViewModel $viewModel): Response
    {
        return Inertia::render('auth/email-change/verify', $viewModel);
    }
}
