<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * UTF-8 として読めない文字列は、DB への保存と JSON への変換で例外になるので、500 になる前に本文なら断る。
 * クエリは外部サイトのリンクが付けた計測用の値でも画面を開けるよう、読めない部分だけを置き換える。
 */
final class RejectMalformedInput
{
    /**
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $query = $request->query->all();
        array_walk_recursive($query, function (mixed &$value): void {
            $value = is_string($value) ? mb_scrub($value, 'UTF-8') : $value;
        });
        $request->query->replace($query);

        $body = $request->request->all();
        array_walk_recursive($body, function (mixed $value): void {
            abort_if(is_string($value) && ! mb_check_encoding($value, 'UTF-8'), 400);
        });

        return $next($request);
    }
}
