<?php

declare(strict_types=1);

namespace App\ViewModels;

use Inertia\RenderContext;

final readonly class ServerErrorPageViewModel extends PageViewModel
{
    public function __construct(
        private ?string $requestId,
    ) {}

    /**
     * @return array{
     *     requestId: string|null,
     *     seo: array{title: string, description: string, robots: string}
     * }
     */
    public function toInertiaProperties(RenderContext $context): array
    {
        return [
            'requestId' => $this->requestId,
            'seo' => $this->noIndexSeo(__('errors.500.title'), __('errors.500.body')),
        ];
    }
}
