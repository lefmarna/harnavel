<?php

declare(strict_types=1);

namespace App\ViewModels\Auth;

use App\ViewModels\PageViewModel;
use Inertia\RenderContext;

final readonly class EmailLinkPageViewModel extends PageViewModel
{
    /**
     * @param  string  $copyKey  confirm・success・error ごとの title と description を持つ翻訳キー
     * @param  'success'|'error'|array{actionUrl: string, email: string}  $state  確認を求める画面だけが、実行先とアドレスを持つ
     */
    private function __construct(
        private string $copyKey,
        private string|array $state,
    ) {}

    public static function confirm(string $copyKey, string $actionUrl, string $email): self
    {
        return new self($copyKey, ['actionUrl' => $actionUrl, 'email' => $email]);
    }

    public static function success(string $copyKey): self
    {
        return new self($copyKey, 'success');
    }

    public static function error(string $copyKey): self
    {
        return new self($copyKey, 'error');
    }

    /**
     * @return array{
     *     status: 'confirm',
     *     actionUrl: string,
     *     email: string,
     *     seo: array{title: string, description: string, robots: string}
     * }|array{
     *     status: 'success'|'error',
     *     seo: array{title: string, description: string, robots: string}
     * }
     */
    public function toInertiaProperties(RenderContext $context): array
    {
        return is_array($this->state)
            ? ['status' => 'confirm', ...$this->state, 'seo' => $this->seo('confirm')]
            : ['status' => $this->state, 'seo' => $this->seo($this->state)];
    }

    /**
     * @return array{title: string, description: string, robots: string}
     */
    private function seo(string $status): array
    {
        return $this->noIndexSeo(
            __("{$this->copyKey}.{$status}.title"),
            __("{$this->copyKey}.{$status}.description"),
        );
    }
}
