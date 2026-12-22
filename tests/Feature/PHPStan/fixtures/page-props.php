<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\ViewModels\PageViewModel;
use App\ViewModels\StaticPageViewModel;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\RenderContext;
use Inertia\ResponseFactory;
use Inertia\ScrollProp;

final readonly class FixtureUndeclaredPageViewModel extends PageViewModel
{
    /**
     * @return array<string, mixed>
     */
    public function toInertiaProperties(RenderContext $context): array
    {
        return [];
    }
}

final readonly class FixtureLoosePageViewModel extends PageViewModel
{
    /**
     * @param  array<string, mixed>  $party
     * @param  list<array{id: int, extra: mixed}>  $posts
     */
    public function __construct(private array $party, private array $posts) {}

    /**
     * @return array{party: array<string, mixed>, posts: list<array{id: int, extra: mixed}>|null, total: int}
     */
    public function toInertiaProperties(RenderContext $context): array
    {
        return ['party' => $this->party, 'posts' => $this->posts, 'total' => 1];
    }
}

final readonly class FixtureDeclaredPageViewModel extends PageViewModel
{
    /**
     * @param  ScrollProp<mixed>  $rows
     */
    public function __construct(private ScrollProp $rows) {}

    /**
     * @return array{rows: ScrollProp<mixed>, tags: list<string>}|array{rows: null}
     */
    public function toInertiaProperties(RenderContext $context): array
    {
        return ['rows' => $this->rows, 'tags' => []];
    }
}

function declaredPages(ResponseFactory $inertia, StaticPageViewModel $page, FixtureDeclaredPageViewModel $declared): void
{
    Inertia::render('home', $page);
    Inertia::render(props: $page, component: 'home');
    Inertia::render('home', $declared);
    $inertia->render('home', $page);
    inertia('home', $page);
    inertia()->render('home', $page);
    view('home')->with('key', 'value');
}

function undeclaredPages(ResponseFactory $inertia, StaticPageViewModel $page, PageViewModel $any): void
{
    Inertia::render('home', ['key' => 'value']);
    Inertia::render('home');
    Inertia::render(props: ['key' => 'value'], component: 'home');
    Inertia::render('home', $any);
    Inertia::render('home', new FixtureUndeclaredPageViewModel);
    $inertia->render('home', ['key' => 'value']);
    inertia('home', ['key' => 'value']);
    Route::inertia('/home', 'home', ['key' => 'value']);
    Inertia::render('home', $page)->with('key', 'value');
    Inertia::render('home', new FixtureLoosePageViewModel([], []));
}
