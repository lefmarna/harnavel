<?php

declare(strict_types=1);

use App\Mail\EmailChangedMail;
use App\Mail\VerifyNewEmailMail;

describe('メールアドレス変更のメール', function () {
    beforeEach(function () {
        config(['app.display_name' => 'Test App']);
    });

    it('確認メールは、確認用のリンクと有効期間を伝える', function () {
        $url = 'https://example.com/verify?expires=1&signature=a';

        (new VerifyNewEmailMail($url))
            ->assertHasSubject('【Test App】メールアドレス変更の確認')
            ->assertSeeInHtml('href="'.e($url).'"', false)
            ->assertSeeInHtml('URLの有効期間は1時間です。');
    });

    it('変更の通知は、アドレスを元に戻すためのプロフィール設定へのリンクを載せる', function () {
        (new EmailChangedMail)
            ->assertHasSubject('【Test App】メールアドレスが変更されました')
            ->assertSeeInHtml('href="'.settingsUrl('profile').'"', false);
    });
});
