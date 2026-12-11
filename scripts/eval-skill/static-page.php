<?php

declare(strict_types=1);

it('ログインしていなくても開ける', function () {
    $this->get('/about')->assertOk();
});
