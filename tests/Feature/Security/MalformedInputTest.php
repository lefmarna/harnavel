<?php

declare(strict_types=1);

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

    it('文字コードの壊れた入力は 400 で断る', function (string $method, string $routeName) {
        $this->call($method, route($routeName), ['name' => "\xFF"])->assertBadRequest();
    })->with([
        'クエリ文字列' => ['GET', 'login'],
        'フォーム' => ['POST', 'register.store'],
    ]);
});
