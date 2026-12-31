# Contributing to mojiyose

Please read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening an issue or
pull request.

## Setup

This repository uses [Bun](https://bun.sh) and Node.js. The `engines` field
requires Node.js 22 or later, and Vite+ needs 22.18 or later in the 22 line.

```sh
bun install
```

## Checks

These scripts run the toolchain of [Vite+](https://viteplus.dev), configured in
`vite.config.ts`.

```sh
bun run test
bun run check
bun run build
```

`bun run test` fails when coverage of `src/` drops below 100%. `bun run check`
checks formatting, lint rules and types. `bun run format` rewrites files with
the Vite+ formatter.

## Encoding tables

The `src/*-table.ts` modules are generated from the WHATWG index files under
`scripts/`. Do not edit the generated modules by hand. After changing an index
file, regenerate with:

```sh
bun run generate:table
```

## Pull requests

Target `main` and fill in the pull request template. Add tests under `test/`
when encoding or decoding behavior changes.

## Security

Report vulnerabilities as described in [SECURITY.md](SECURITY.md). Do not open
a public issue for a security problem.
