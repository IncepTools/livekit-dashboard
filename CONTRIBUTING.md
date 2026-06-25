# Contributing to LiveKit Dashboard

Thank you for considering a contribution! Bug reports, features, and docs are all welcome. Please be respectful and constructive in all interactions.

By contributing, you agree to license your work under this project's [CC BY-NC 4.0](LICENSE) license.

## Getting started

```sh
git clone https://github.com/IncepTools/livekit-dashboard.git
cd livekit-dashboard
bun install
cp .env.example .env.local      # add your LiveKit credentials
bun run dev                        # http://localhost:3000
```

See [README.md](README.md) for Docker usage and [docs/development.md](docs/development.md) for the module layout, conventions, and how to add features.

## Reporting bugs & requesting features

Open an issue using the templates (Bug report / Feature request). For bugs, include reproduction steps, expected vs. actual behavior, and your environment (OS, Node/Docker version, LiveKit server version). For security issues, **do not** open a public issue — follow the [Security Policy](SECURITY.md).

## Pull requests

1. Fork the repo and create a branch off `main`.
2. Keep changes focused; match the existing code style and structure.
3. Update documentation when you change behavior or APIs — the README, [`docs/`](docs/) (architecture, api-reference, development, observability), and [`AGENTS.md`](AGENTS.md). New user-facing strings go in `lib/i18n/messages/locales/en.json` (other locales fall back to English).
4. Verify locally before pushing:
   ```sh
   bun run build        # production build must succeed
   bun run typecheck    # report-only; avoid introducing new type errors
   bun run lint         # eslint
   ```
   CI runs the same build plus a Docker image build on every PR.
5. Open the PR using the template and link any related issues.

## Commit messages — Conventional Commits

This project uses [Conventional Commits](https://www.conventionalcommits.org/) to drive automated releases ([release-please](https://github.com/googleapis/release-please)) and the changelog. Prefix your commits:

| Prefix | When | Release effect |
|--------|------|----------------|
| `feat:` | new functionality | minor bump |
| `fix:` | bug fix | patch bump |
| `docs:` / `chore:` / `refactor:` / `test:` / `ci:` | non-shipping changes | no release |
| `feat!:` or `BREAKING CHANGE:` | breaking change | major bump |

Example: `feat(sip): add outbound call button to trunks page`

Merging conventional commits to `main` opens a release PR; merging that tags a version and publishes a container image to GHCR.
