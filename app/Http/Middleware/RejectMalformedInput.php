<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * UTF-8 として読めない文字列は、DB への保存と JSON への変換で例外になるので、500 になる前に断る。
 */
final class RejectMalformedInput
{
    /**
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $input = [$request->query->all(), $request->request->all()];
        array_walk_recursive($input, function (mixed $value): void {
            abort_if(is_string($value) && ! mb_check_encoding($value, 'UTF-8'), 400);
        });

        return $next($request);
    }
}
