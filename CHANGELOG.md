# Changelog

All notable changes to this project are documented in this file.

This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
The changelog is maintained automatically by
[release-please](https://github.com/googleapis/release-please) from
[Conventional Commit](https://www.conventionalcommits.org/) messages — do not
edit it by hand.

## [1.17.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.16.0...v1.17.0) (2026-06-26)


### Features

* add dashboard-managed service agent runtime and call ingest ([f2a6acb](https://github.com/IncepTools/livekit-dashboard/commit/f2a6acb8e798f74f59cd1d59e6ef80548bb78929))

## [1.16.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.15.0...v1.16.0) (2026-06-26)


### Features

* document new monitoring endpoints and call volume analytics API ([#70](https://github.com/IncepTools/livekit-dashboard/issues/70)) ([eabca6d](https://github.com/IncepTools/livekit-dashboard/commit/eabca6d2b3abb8f766eaa147396ad402fd82f9b6))

## [1.15.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.14.4...v1.15.0) (2026-06-26)


### Features

* **monitoring:** per-tab sub-pages + call volume analytics ([#67](https://github.com/IncepTools/livekit-dashboard/issues/67)) ([11616f7](https://github.com/IncepTools/livekit-dashboard/commit/11616f7aa0faf6bbef07500c249b59571bcb1b9f))

## [1.14.4](https://github.com/IncepTools/livekit-dashboard/compare/v1.14.3...v1.14.4) (2026-06-25)


### Bug Fixes

* prevent overwrite of accurate call timestamps by returning null instead of Date.now() for missing join times ([f526ca2](https://github.com/IncepTools/livekit-dashboard/commit/f526ca25eb75b31e164d80a1d178c9ad6e6bd4be))

## [1.14.3](https://github.com/IncepTools/livekit-dashboard/compare/v1.14.2...v1.14.3) (2026-06-25)


### Bug Fixes

* **docker:** build on Alpine/musl to match sqlite3 native ABI ([9825443](https://github.com/IncepTools/livekit-dashboard/commit/9825443a0e926fae641cf3f37f367a529687623f))


### Code Refactoring

* improve call, session, and speech module architecture and update service configurations ([ba1d0b5](https://github.com/IncepTools/livekit-dashboard/commit/ba1d0b5e39658383989178db02eb2582ff1c36ef))

## [1.14.2](https://github.com/IncepTools/livekit-dashboard/compare/v1.14.1...v1.14.2) (2026-06-25)


### Code Refactoring

* move application code under src/ ([#55](https://github.com/IncepTools/livekit-dashboard/issues/55)) ([00bb497](https://github.com/IncepTools/livekit-dashboard/commit/00bb497fa6e1fcc25fbb35d12c76a4478c770099))

## [1.14.1](https://github.com/IncepTools/livekit-dashboard/compare/v1.14.0...v1.14.1) (2026-06-25)


### Code Refactoring

* class-based LiveKit webhook handlers, reconciler, and repositories ([#53](https://github.com/IncepTools/livekit-dashboard/issues/53)) ([8c81a1f](https://github.com/IncepTools/livekit-dashboard/commit/8c81a1ff9407397de05c69e125cfc4a9560e3c11))


### Continuous Integration

* add manual release_as trigger and richer changelog sections ([e15871d](https://github.com/IncepTools/livekit-dashboard/commit/e15871d0ee7abb8bcd42418fa59189cd53f6f41c))


### Miscellaneous

* release 1.14.1 ([4696079](https://github.com/IncepTools/livekit-dashboard/commit/469607935266c4126346c0858ce343484ae9977f))

## [1.14.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.13.0...v1.14.0) (2026-06-24)


### Features

* add agent edit and delete functionality via API routes and updated UI components ([c21c1eb](https://github.com/IncepTools/livekit-dashboard/commit/c21c1ebede116cd051aaadf88f9c7a5619c88f51))

## [1.13.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.12.0...v1.13.0) (2026-06-24)


### Features

* **calls:** vendor call-data webhook with normalized schema ([#49](https://github.com/IncepTools/livekit-dashboard/issues/49)) ([7e032c9](https://github.com/IncepTools/livekit-dashboard/commit/7e032c9ffabea61146ac23ca7f8d66d86d17fd7f))

## [1.12.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.11.0...v1.12.0) (2026-06-24)


### Features

* **auth:** OAuth providers, tenant policy, and centralized env validation ([#47](https://github.com/IncepTools/livekit-dashboard/issues/47)) ([3fdf1a8](https://github.com/IncepTools/livekit-dashboard/commit/3fdf1a8860d26454182f0d5593bca47bc55a42c6))

## [1.11.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.10.0...v1.11.0) (2026-06-23)


### Features

* **calls:** live-call join, dropped status, automatic room cleanup, and webhook mapping fixes ([#45](https://github.com/IncepTools/livekit-dashboard/issues/45)) ([0e55762](https://github.com/IncepTools/livekit-dashboard/commit/0e55762346ccd76a8798261d82e0c318077c1816))

## [1.10.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.9.0...v1.10.0) (2026-06-23)


### Features

* add call lifecycle metrics and visualization to timeline UI ([70a76f2](https://github.com/IncepTools/livekit-dashboard/commit/70a76f250191430346af0cb1c6bcfe8a7f0352d0))
* enhance calls dashboard with granular metrics, updated table layout, and new sorting options ([26adee6](https://github.com/IncepTools/livekit-dashboard/commit/26adee6e03fd30be9e3783992d192d7e74f7b2b1))

## [1.9.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.8.0...v1.9.0) (2026-06-23)


### Features

* implement call lifecycle metrics and tracking logic with UI updates to display duration and timing details ([d599adc](https://github.com/IncepTools/livekit-dashboard/commit/d599adc11afdced49b69261cc2123e516c38a9a3))

## [1.8.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.7.0...v1.8.0) (2026-06-23)


### Features

* internationalize LiveKit call session component and add missing translation keys ([a428d8d](https://github.com/IncepTools/livekit-dashboard/commit/a428d8d7c1bd489a9fa712fcb34d9801155d1f73))
* update translation files for multiple regional languages ([487e852](https://github.com/IncepTools/livekit-dashboard/commit/487e8522381a461d437cca5af9e1a1bfb02e4b54))

## [1.7.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.6.0...v1.7.0) (2026-06-23)


### Features

* improve call center dialer session flow ([#40](https://github.com/IncepTools/livekit-dashboard/issues/40)) ([3837f98](https://github.com/IncepTools/livekit-dashboard/commit/3837f98969185fdb164797a9b3b4ff5330f7c666))

## [1.6.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.5.0...v1.6.0) (2026-06-23)


### Features

* add call CRM dashboard workflows ([#38](https://github.com/IncepTools/livekit-dashboard/issues/38)) ([2d34bd4](https://github.com/IncepTools/livekit-dashboard/commit/2d34bd4dd64cd3aa1c6a2223bc3c35922dce10e0))

## [1.5.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.4.0...v1.5.0) (2026-06-22)


### Features

* implement call termination endpoint, consolidate server logging, and enhance call reconciliation logic ([820b70c](https://github.com/IncepTools/livekit-dashboard/commit/820b70c6cbcdb3cfdd0fe9a9d6eb5248fd8edf20))

## [1.4.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.3.0...v1.4.0) (2026-06-22)


### Features

* implement room join functionality using LiveKit SDK and update project dependencies ([ff87e97](https://github.com/IncepTools/livekit-dashboard/commit/ff87e979159f6f76a20690c037c71a1986d50544))

## [1.3.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.2.0...v1.3.0) (2026-06-22)


### Features

* **calls:** Sequelize data layer, paginated logs, outbound calling ([#34](https://github.com/IncepTools/livekit-dashboard/issues/34)) ([fc4d470](https://github.com/IncepTools/livekit-dashboard/commit/fc4d470f63a5506634ee62d3f345927784b2c6ed))

## [1.2.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.1.0...v1.2.0) (2026-06-19)


### Features

* **observability:** production-grade metrics + logs pipeline ([#29](https://github.com/IncepTools/livekit-dashboard/issues/29)) ([61ef2a9](https://github.com/IncepTools/livekit-dashboard/commit/61ef2a9cb0ab9dd1d91016128dc62945848ed7b1))

## [1.1.0](https://github.com/IncepTools/livekit-dashboard/compare/v1.0.0...v1.1.0) (2026-06-19)


### Features

* **dashboard:** real metrics via local SQLite time-series store ([#27](https://github.com/IncepTools/livekit-dashboard/issues/27)) ([8649761](https://github.com/IncepTools/livekit-dashboard/commit/8649761367f03cbf8648138e3a3efa777c7c4b0d))

## [1.0.0](https://github.com/IncepTools/livekit-dashboard/compare/v0.1.0...v1.0.0) (2026-06-19)


### Features

* initialize project with Docker infrastructure, CI/CD pipelines, and boilerplate documentation ([4d4dc55](https://github.com/IncepTools/livekit-dashboard/commit/4d4dc556ea67c18e5587ed0c1f95fc58a31e7e46))


### Bug Fixes

* **docker:** bump base image to node:22-alpine ([#14](https://github.com/IncepTools/livekit-dashboard/issues/14)) ([0861b7a](https://github.com/IncepTools/livekit-dashboard/commit/0861b7a931e3e2b1830f569f23304a1a316e49dc))

## 0.1.0

- Initial public release of the LiveKit Dashboard.
