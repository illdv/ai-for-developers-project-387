# Changelog

## [1.2.1](https://github.com/illdv/ai-for-developers-project-387/compare/v1.2.0...v1.2.1) (2026-12-14)


### Bug Fixes

* контраст AA и единственный main на страницах ([#49](https://github.com/illdv/ai-for-developers-project-387/issues/49)) ([60bee2f](https://github.com/illdv/ai-for-developers-project-387/commit/60bee2fabf005935dc6b35c1a3b4fb8c8ade383a)), closes [#48](https://github.com/illdv/ai-for-developers-project-387/issues/48) [#26](https://github.com/illdv/ai-for-developers-project-387/issues/26) [#27](https://github.com/illdv/ai-for-developers-project-387/issues/27) [#28](https://github.com/illdv/ai-for-developers-project-387/issues/28) [#29](https://github.com/illdv/ai-for-developers-project-387/issues/29)

## [1.2.0](https://github.com/illdv/ai-for-developers-project-387/compare/v1.1.0...v1.2.0) (2026-12-13)


### Features

* тема звонка при бронировании и в списке встреч ([#9](https://github.com/illdv/ai-for-developers-project-387/issues/9)) ([19f6139](https://github.com/illdv/ai-for-developers-project-387/commit/19f6139fd0651bf75b3cbddc3a0ab78d4dbc0dd4)), closes [#10](https://github.com/illdv/ai-for-developers-project-387/issues/10) [#11](https://github.com/illdv/ai-for-developers-project-387/issues/11) [#12](https://github.com/illdv/ai-for-developers-project-387/issues/12)

## [1.1.0](https://github.com/illdv/ai-for-developers-project-387/compare/v1.0.0...v1.1.0) (2026-12-11)


### Features

* add hono server skeleton with health endpoint ([a90f4b3](https://github.com/illdv/ai-for-developers-project-387/commit/a90f4b3ea10f2558a089b63e8e60e72e26af03d7))
* add vite react mantine frontend skeleton ([62f362b](https://github.com/illdv/ai-for-developers-project-387/commit/62f362b219ec940ed4e4d3ece36b5e8bac192ef5))
* main page with event type catalog and booking stub ([d90a4c2](https://github.com/illdv/ai-for-developers-project-387/commit/d90a4c2f4d828eb1f5004be46b4ff60dde19560a))
* **server:** book slots with start rules and conflict mutex ([#15](https://github.com/illdv/ai-for-developers-project-387/issues/15)) ([7537b8d](https://github.com/illdv/ai-for-developers-project-387/commit/7537b8d76ad0179af76a033e6c9cfb2b8f9071ff))
* **server:** create event types with zod body validation ([#16](https://github.com/illdv/ai-for-developers-project-387/issues/16)) ([ecb9195](https://github.com/illdv/ai-for-developers-project-387/commit/ecb9195010b5d9b5292783ecc076cf71d89e54fe))
* **server:** scheduling policy and slots of booking window ([#14](https://github.com/illdv/ai-for-developers-project-387/issues/14)) ([bc251bb](https://github.com/illdv/ai-for-developers-project-387/commit/bc251bb6141db30d0143b187b9b9abd477143a7b))
* **server:** serve built web on the API origin ([#24](https://github.com/illdv/ai-for-developers-project-387/issues/24)) ([f8748f9](https://github.com/illdv/ai-for-developers-project-387/commit/f8748f9c24093ae81e8f5ff2ea2ac81438f94321))
* **server:** serve event type catalog from in-memory store ([#12](https://github.com/illdv/ai-for-developers-project-387/issues/12)) ([d0abec6](https://github.com/illdv/ai-for-developers-project-387/commit/d0abec65a896222a56d3b0f2bf352ad611fac40d))
* **server:** upcoming meetings list with type snapshot ([#17](https://github.com/illdv/ai-for-developers-project-387/issues/17)) ([96081a9](https://github.com/illdv/ai-for-developers-project-387/commit/96081a918105f09cb083fbbca0dbdda441e25efd))
* **web:** booking form, success screen and taken-slot alert ([#15](https://github.com/illdv/ai-for-developers-project-387/issues/15)) ([e9ffff7](https://github.com/illdv/ai-for-developers-project-387/commit/e9ffff7cf59116ca0de0e066ec5aa076b72a4fa5))
* **web:** booking window calendar and day slots ([#14](https://github.com/illdv/ai-for-developers-project-387/issues/14)) ([db0fc2f](https://github.com/illdv/ai-for-developers-project-387/commit/db0fc2f57992b1d1a3231b20df1690bb4083090b))
* **web:** load catalog and booking page header via SDK ([#12](https://github.com/illdv/ai-for-developers-project-387/issues/12)) ([8b0b1ed](https://github.com/illdv/ai-for-developers-project-387/commit/8b0b1ed95a3c34377f4a363901fef2a86610ff4c))
* **web:** owner screen creates event types ([#16](https://github.com/illdv/ai-for-developers-project-387/issues/16)) ([f859338](https://github.com/illdv/ai-for-developers-project-387/commit/f85933810b27f9062d0376531ac067c6d8b245cb))
* **web:** upcoming meetings table on owner screen ([#17](https://github.com/illdv/ai-for-developers-project-387/issues/17)) ([73b1cf1](https://github.com/illdv/ai-for-developers-project-387/commit/73b1cf13646adad08b9501381e68c25b98d3f743))
* календарь звонков по спеке ([#11](https://github.com/illdv/ai-for-developers-project-387/issues/11)) ([9d57b8f](https://github.com/illdv/ai-for-developers-project-387/commit/9d57b8fb3f919d89ceee5471e4bf4dc9a8d0fc42))
* проверка ответов API по контракту и генерируемая валидация ([#21](https://github.com/illdv/ai-for-developers-project-387/issues/21)) ([9939c51](https://github.com/illdv/ai-for-developers-project-387/commit/9939c515c10d75f87f6115def33da728e3a04d83))
* сервер валидирует тела сгенерированными схемами, тесты сверяют ответы с контрактом ([#21](https://github.com/illdv/ai-for-developers-project-387/issues/21)) ([d1d9315](https://github.com/illdv/ai-for-developers-project-387/commit/d1d9315dab3c3bc409d696697403c3921ebe2791))


### Bug Fixes

* **web:** headings readable on light background in dark OS theme ([#29](https://github.com/illdv/ai-for-developers-project-387/issues/29)) ([6d9775f](https://github.com/illdv/ai-for-developers-project-387/commit/6d9775fbbfc399eaab6a002275afd8da968389a9))
* **web:** owner meetings below the form on phones, table scrolls in place ([#29](https://github.com/illdv/ai-for-developers-project-387/issues/29)) ([7e4e910](https://github.com/illdv/ai-for-developers-project-387/commit/7e4e9102fb0feaa61494d31271edf5020385af97))
* **web:** заголовки на светлом фоне, список встреч под формой на телефоне ([#29](https://github.com/illdv/ai-for-developers-project-387/issues/29)) ([4c77c84](https://github.com/illdv/ai-for-developers-project-387/commit/4c77c848baebc33c20f259476f47379976e2a07a))

## 1.0.0 (2026-12-04)


### Features

* add hono server skeleton with health endpoint ([a90f4b3](https://github.com/illdv/ai-for-developers-project-386/commit/a90f4b3ea10f2558a089b63e8e60e72e26af03d7))
* add vite react mantine frontend skeleton ([62f362b](https://github.com/illdv/ai-for-developers-project-386/commit/62f362b219ec940ed4e4d3ece36b5e8bac192ef5))
* main page with event type catalog and booking stub ([d90a4c2](https://github.com/illdv/ai-for-developers-project-386/commit/d90a4c2f4d828eb1f5004be46b4ff60dde19560a))
* **server:** book slots with start rules and conflict mutex ([#15](https://github.com/illdv/ai-for-developers-project-386/issues/15)) ([7537b8d](https://github.com/illdv/ai-for-developers-project-386/commit/7537b8d76ad0179af76a033e6c9cfb2b8f9071ff))
* **server:** create event types with zod body validation ([#16](https://github.com/illdv/ai-for-developers-project-386/issues/16)) ([ecb9195](https://github.com/illdv/ai-for-developers-project-386/commit/ecb9195010b5d9b5292783ecc076cf71d89e54fe))
* **server:** scheduling policy and slots of booking window ([#14](https://github.com/illdv/ai-for-developers-project-386/issues/14)) ([bc251bb](https://github.com/illdv/ai-for-developers-project-386/commit/bc251bb6141db30d0143b187b9b9abd477143a7b))
* **server:** serve event type catalog from in-memory store ([#12](https://github.com/illdv/ai-for-developers-project-386/issues/12)) ([d0abec6](https://github.com/illdv/ai-for-developers-project-386/commit/d0abec65a896222a56d3b0f2bf352ad611fac40d))
* **server:** upcoming meetings list with type snapshot ([#17](https://github.com/illdv/ai-for-developers-project-386/issues/17)) ([96081a9](https://github.com/illdv/ai-for-developers-project-386/commit/96081a918105f09cb083fbbca0dbdda441e25efd))
* **web:** booking form, success screen and taken-slot alert ([#15](https://github.com/illdv/ai-for-developers-project-386/issues/15)) ([e9ffff7](https://github.com/illdv/ai-for-developers-project-386/commit/e9ffff7cf59116ca0de0e066ec5aa076b72a4fa5))
* **web:** booking window calendar and day slots ([#14](https://github.com/illdv/ai-for-developers-project-386/issues/14)) ([db0fc2f](https://github.com/illdv/ai-for-developers-project-386/commit/db0fc2f57992b1d1a3231b20df1690bb4083090b))
* **web:** load catalog and booking page header via SDK ([#12](https://github.com/illdv/ai-for-developers-project-386/issues/12)) ([8b0b1ed](https://github.com/illdv/ai-for-developers-project-386/commit/8b0b1ed95a3c34377f4a363901fef2a86610ff4c))
* **web:** owner screen creates event types ([#16](https://github.com/illdv/ai-for-developers-project-386/issues/16)) ([f859338](https://github.com/illdv/ai-for-developers-project-386/commit/f85933810b27f9062d0376531ac067c6d8b245cb))
* **web:** upcoming meetings table on owner screen ([#17](https://github.com/illdv/ai-for-developers-project-386/issues/17)) ([73b1cf1](https://github.com/illdv/ai-for-developers-project-386/commit/73b1cf13646adad08b9501381e68c25b98d3f743))
* календарь звонков по спеке ([#11](https://github.com/illdv/ai-for-developers-project-386/issues/11)) ([9d57b8f](https://github.com/illdv/ai-for-developers-project-386/commit/9d57b8fb3f919d89ceee5471e4bf4dc9a8d0fc42))
* проверка ответов API по контракту и генерируемая валидация ([#21](https://github.com/illdv/ai-for-developers-project-386/issues/21)) ([9939c51](https://github.com/illdv/ai-for-developers-project-386/commit/9939c515c10d75f87f6115def33da728e3a04d83))
* сервер валидирует тела сгенерированными схемами, тесты сверяют ответы с контрактом ([#21](https://github.com/illdv/ai-for-developers-project-386/issues/21)) ([d1d9315](https://github.com/illdv/ai-for-developers-project-386/commit/d1d9315dab3c3bc409d696697403c3921ebe2791))
