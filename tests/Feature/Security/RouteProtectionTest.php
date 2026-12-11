<?php

declare(strict_types=1);

use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Auth\Middleware\RedirectIfAuthenticated;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as Router;
use Illuminate\Support\Str;

describe('状態を変えるルートの保護', function () {
    it('書き込みを受け付けるルートは、ログイン・未ログインの確認か回数制限を通る', function () {
        // ミドルウェアの別名は、カーネルを作ったときにルーターへ登録される。
        app(Kernel::class);

        $routes = collect(Router::getRoutes()->getRoutes())
            ->filter(fn (Route $route): bool => array_diff($route->methods(), ['GET', 'HEAD', 'OPTIONS']) !== []);

        $unprotected = $routes->reject(fn (Route $route): bool => collect(Router::gatherRouteMiddleware($route))
            ->contains(fn (mixed $middleware): bool => is_string($middleware)
                && in_array(Str::before($middleware, ':'), [Authenticate::class, RedirectIfAuthenticated::class, ThrottleRequests::class], true)));

        expect($routes)->not->toBeEmpty()
            ->and($unprotected->map(fn (Route $route): string => implode('|', $route->methods()).' '.$route->uri())->values()->all())->toBe([]);
    });
});
