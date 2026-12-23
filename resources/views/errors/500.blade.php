@php
    $requestId = request()->attributes->get('request_id');
    $displayRequestId = is_string($requestId) && $requestId !== '' ? $requestId : __('errors.reference_id_unavailable');
    $appName = config('app.name', 'Laravel');
@endphp
<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ __('errors.500.title') }} - {{ $appName }}</title>
    @include('errors.partials.style')
</head>
<body>
    <main>
        <h1>{{ __('errors.500.title') }}</h1>
        <p>{{ __('errors.500.body') }}</p>
        <p>{{ __('errors.reference_id') }}: <code>{{ $displayRequestId }}</code></p>
        {{-- SPA 遷移では、Inertia がこの HTML を sandbox 付きの iframe に重ねて表示し、リンクでの移動を許さない。 --}}
        @if (request()->header('X-Inertia'))
            <p>{{ __('errors.close_overlay') }}</p>
        @else
            <p><a href="{{ url('/') }}">{{ __('errors.back_home') }}</a></p>
        @endif
    </main>
</body>
</html>
