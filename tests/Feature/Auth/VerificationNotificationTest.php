<?php

declare(strict_types=1);

use App\Models\User;
use App\Services\Observability\ProductionExceptionNotifier;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mime\Exception\RfcComplianceException;

describe('メール認証通知', function () {
    it('未認証ユーザーへ認証通知を送信できる', function () {
        Notification::fake();

        $user = User::factory()->unverified()->create();

        $this->actingAs($user)
            ->post(route('verification.send'))
            ->assertRedirect(route('home'));

        Notification::assertSentTo($user, VerifyEmail::class);
    });

    it('認証メールを送れなければ元の画面で伝え、個人情報を含めずに失敗を記録して Discord へ知らせる', function (Throwable $exception) {
        config(['mail.default' => 'failing', 'mail.mailers.failing' => ['transport' => 'failing']]);
        Mail::extend('failing', fn () => throw $exception);
        Exceptions::fake();
        Log::spy();
        $this->mock(ProductionExceptionNotifier::class)
            ->shouldReceive('report')->once()->with($exception, Mockery::type(Request::class));

        $this->actingAs(User::factory()->unverified()->create())
            ->from(route('verification.notice'))
            ->post(route('verification.send'))
            ->assertRedirect(route('verification.notice'))
            ->assertSessionHasErrors(['verification' => '認証メールを送信できませんでした。時間をおいて再度お試しください。'])
            ->assertSessionMissing('status');

        Exceptions::assertNothingReported();
        Log::shouldHaveReceived('warning')->with('Email verification mail could not be sent.', [
            'exception_class' => $exception::class,
        ])->once();
    })->with([
        'メールサーバーの失敗' => fn () => new TransportException('550 <user@example.com> User unknown'),
        'メール作成の例外' => fn () => new RfcComplianceException('failure'),
    ]);
});
