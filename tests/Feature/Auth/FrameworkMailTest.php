<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;

describe('フレームワークが送るメール', function () {
    // 件名の原文は Laravel の更新で変わることがあり、訳が外れても英語のまま送られる。
    it('件名を日本語にし、本文ではアプリの表示名を名乗る', function (Closure $notification, string $subject) {
        $mail = $notification()->toMail(User::factory()->create());

        expect($mail->subject)->toBe($subject)
            ->and(html_entity_decode((string) $mail->render()))->toContain(config('app.display_name').'. All rights reserved.');
    })->with([
        'メール認証' => [fn (): VerifyEmail => new VerifyEmail, 'メールアドレスの確認'],
        'パスワード再設定' => [fn (): ResetPassword => new ResetPassword('token'), 'パスワード再設定のお知らせ'],
    ]);
});
