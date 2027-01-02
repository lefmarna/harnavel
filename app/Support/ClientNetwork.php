<?php

declare(strict_types=1);

namespace App\Support;

use Symfony\Component\HttpFoundation\IpUtils;

/**
 * 接続元ごとの上限で数える単位。IPv6 では1つの契約に /64 以上が割り当てられ、その中のアドレスを
 * 利用者が自由に選べるので、アドレスごとに数えると上限を避けられる。
 */
final class ClientNetwork
{
    private const IPV6_HOST_BYTES = 8;

    public static function key(?string $ip): string
    {
        $address = (string) $ip;

        return $address === '' ? '' : IpUtils::anonymize($address, 0, self::IPV6_HOST_BYTES);
    }
}
