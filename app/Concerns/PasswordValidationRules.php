<?php

declare(strict_types=1);

namespace App\Concerns;

use Illuminate\Validation\Rules\Password;

trait PasswordValidationRules
{
    /**
     * Get the validation rules used to validate passwords.
     *
     * @return list<string|Password>
     */
    protected function passwordRules(): array
    {
        return [
            'required',
            'string',
            'confirmed',
            Password::default(),
        ];
    }

    /**
     * Get the validation rules used to validate the current password.
     *
     * @return list<string>
     */
    protected function currentPasswordRules(): array
    {
        // current_password は文字列でない値を受け取ると例外になる。
        return ['bail', 'required', 'string', 'current_password'];
    }
}
