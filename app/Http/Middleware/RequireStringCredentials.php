<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\Response;

/**
 * Fortify は入力を検証する前に文字列として扱い、配列が届くと 500 を返すので、先に形式を確かめる。
 */
final class RequireStringCredentials
{
    private const array FIELDS = ['email', 'password', 'token'];

    /**
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        Validator::make($request->only(self::FIELDS), array_fill_keys(self::FIELDS, 'nullable|string'))->validate();

        return $next($request);
    }
}
