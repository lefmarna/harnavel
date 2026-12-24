<?php

declare(strict_types=1);

use App\Models\User;
use App\ViewModels\Auth\ConfirmPasswordPageViewModel;
use App\ViewModels\Auth\LoginPageViewModel;
use App\ViewModels\Auth\ResetPasswordPageViewModel;
use App\ViewModels\Auth\StatusPageViewModel;
use Inertia\Testing\AssertableInertia;

mutates(ConfirmPasswordPageViewModel::class, LoginPageViewModel::class, ResetPasswordPageViewModel::class, StatusPageViewModel::class);

it('認証画面は、機能の有無と直前の操作の結果を noindex で画面へ渡す', function (
    string $routeName,
    array $parameters,
    ?array $user,
    array $expectedProps,
) {
    config()->set('services.google.client_id', null);

    if ($user !== null) {
        $this->actingAs(User::factory()->create($user));
    }

    $this->withSession(['error' => 'エラーです。', 'status' => '送信しました。'])
        ->get(route($routeName, $parameters))
        ->assertInertia(fn (AssertableInertia $page) => $page->whereAll([
            ...$expectedProps,
            'seo.robots' => 'noindex, nofollow',
        ]));
})->with([
    'ログイン' => ['login', [], null, [
        'canResetPassword' => true,
        'canRegister' => true,
        'canGoogleLogin' => false,
        'error' => 'エラーです。',
        'status' => '送信しました。',
    ]],
    'パスワード再設定' => ['password.reset', ['token' => 'test-token', 'email' => 'user@example.com'], null, [
        'token' => 'test-token',
        'email' => 'user@example.com',
    ]],
    'パスワード再設定リンク送信' => ['password.request', [], null, ['status' => '送信しました。']],
    'メール認証' => ['verification.notice', [], ['email_verified_at' => null], ['status' => '送信しました。']],
    'パスワード確認' => ['password.confirm', [], [], [
        'hasPasskeys' => false,
        'canConfirmWithGoogle' => false,
        'error' => 'エラーです。',
    ]],
]);
