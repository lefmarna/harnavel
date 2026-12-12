FROM php:8.5.13-fpm-bookworm AS app

COPY --from=composer/composer:2.11.4-bin /composer /usr/bin/composer

RUN apt-get update \
  && apt-get install -y \
  git \
  libfreetype6-dev \
  libicu-dev \
  libjpeg-dev \
  libonig-dev \
  libpng-dev \
  libwebp-dev \
  libzip-dev \
  mariadb-client \
  unzip \
  && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
  && pecl install pcov \
  && docker-php-ext-enable pcov \
  && docker-php-ext-install \
  bcmath \
  exif \
  gd \
  intl \
  mbstring \
  pdo_mysql \
  zip \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

# Linux の bind mount ではホスト所有のまま見え、root の Git がリポジトリを拒む。
RUN git config --system --add safe.directory /app

WORKDIR /app

# 参照アプリ生成（update-laravel-packages スキル）専用の使い捨てステージ。
FROM app AS package-reference

RUN apt-get update \
  && curl -fsSL https://deb.nodesource.com/setup_26.x -o /tmp/nodesource_setup.sh \
  && bash /tmp/nodesource_setup.sh \
  && rm /tmp/nodesource_setup.sh \
  && apt-get install -y nodejs \
  && npm install -g corepack \
  && corepack enable \
  && composer global require "laravel/installer" \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

ENV PATH=/root/.composer/vendor/bin:$PATH
