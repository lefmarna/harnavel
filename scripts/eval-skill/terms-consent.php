<?php

declare(strict_types=1);

use App\Models\User;
use Database\Factories\UserFactory;

it('利用規約に同意したときだけ登録でき、同意した日時を残す', function () {
    $this->freezeSecond();
    $input = [
        'name' => 'たろう',
        'email' => 'taro@example.com',
        'password' => UserFactory::DEFAULT_PASSWORD,
        'password_confirmation' => UserFactory::DEFAULT_PASSWORD,
    ];

    $this->post(route('register.store'), $input)->assertSessionHasErrors('terms');
    $this->post(route('register.store'), [...$input, 'terms' => '0'])->assertSessionHasErrors('terms');
    expect(User::query()->count())->toBe(0);

    $this->post(route('register.store'), [...$input, 'terms' => 'on'])->assertSessionHasNoErrors();
    expect((string) User::query()->sole()->getAttribute('terms_accepted_at'))->toBe((string) now());
});
