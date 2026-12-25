<?php

declare(strict_types=1);

use App\Http\Middleware\HandleInertiaRequests;
use App\Models\User;
use Illuminate\Support\Facades\Password;

describe('形式の崩れた入力', function () {
    it('認証の入力欄に文字列以外が届いたら検証エラーを返す', function (string $routeName, string $field) {
        $user = User::factory()->create();

        $this->post(route($routeName), [
            'name' => 'たろう',
            'email' => $user->email,
            'token' => Password::createToken($user),
            'password' => 'new-password1',
            'password_confirmation' => 'new-password1',
            $field => ['value'],
        ])->assertSessionHasErrors($field);
    })->with([
        '会員登録のメールアドレス' => ['register.store', 'email'],
        'パスワード再設定のメールアドレス' => ['password.update', 'email'],
        'パスワード再設定のトークン' => ['password.update', 'token'],
    ]);

    it('文字コードの壊れたフォームは 400 で断る', function () {
        $this->post(route('register.store'), ['name' => "\xFF"])->assertBadRequest();
    });

    it('文字コードの壊れた計測用のクエリが付いていても画面を開く', function () {
        $this->get('/?utm_campaign=%83%65%83%58%83%67')->assertOk();
    });

    it('クエリの読めない部分だけを置き換えて画面へ渡す', function () {
        $this->get('/reset-password/token?email=owner%FF%40example.com', [
            'X-Inertia' => 'true',
            'X-Inertia-Version' => (string) app(HandleInertiaRequests::class)->version(request()),
        ])->assertOk()->assertJsonPath('props.email', 'owner?@example.com');
    });
});
