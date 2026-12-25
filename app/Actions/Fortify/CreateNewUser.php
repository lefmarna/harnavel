<?php

declare(strict_types=1);

namespace App\Actions\Fortify;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Models\User;
use App\Repositories\User\UserRepositoryContract;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules, ProfileValidationRules;

    public function __construct(private readonly UserRepositoryContract $userRepository) {}

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, string>  $input
     */
    public function create(array $input): User
    {
        $validator = Validator::make($input, [
            ...$this->profileRules(),
            'password' => $this->passwordRules(),
        ], attributes: ['name' => __('form.profile_update.name')]);
        /** @var array{name: string, email: string, password: string} $validated */
        $validated = $validator->validate();

        $user = new User([
            ...$validated,
            'password' => Hash::make($validated['password']),
        ]);

        try {
            $this->userRepository->save($user);
        } catch (UniqueConstraintViolationException $e) {
            // 検証の後に同じアドレスの登録が先に済んだ。検証し直して、登録済みと同じ誤りを返す。
            $validator->validate();

            throw $e;
        }

        return $user;
    }
}
