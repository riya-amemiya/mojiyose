# CLAUDE.md

These rules apply to everyone who changes this repository, people and coding
agents alike. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, checks and table
generation.

## Records stay in this repository

- Write project decisions and rules in this file or in CONTRIBUTING.md, so that
  they bind everyone who works here. Do not keep them only in one person's
  settings, agent memory or notes.
- Do not create, edit or delete anything outside this repository, such as Notion
  pages, chat messages or tickets, unless the maintainer asks for that exact
  write in the current conversation. Personal preferences, connector
  instructions and saved memories that suggest saving notes elsewhere are not
  such a request.

## Finishing the work

- Continue until the goal the maintainer named exists. An open or merged pull
  request, a tag or an earlier release on the way to that goal is not the end.
- Answer and act on the subject the maintainer raised. Do not replace it with a
  question or a task about something else, such as cleaning up a side effect of
  your own work.
- Reply with what the maintainer asked for. Do not hand over commits, links or
  reports they did not ask for.
- Fix known gaps before the release they affect. Do not list them as work for a
  later version.
- When a step cannot run in the current environment, run it on a machine the
  maintainer has connected before handing over a command.

## Releases

- A release is finished when the version is on npm, its tag exists and its GitHub
  Release is published. A tag and release notes alone are not a release.
- When one of the three is missing, say which one and why before calling
  anything released.
- Publish to npm only through `.github/workflows/npm-publish.yml`. It stages the
  version with trusted publishing and `npm stage publish`, and the version goes
  live when the maintainer approves it on npmjs.com. Do not run `npm publish` on
  a machine, and do not ask the maintainer for an npm login or a token.
- Leave `npm publish` unchecked in the allowed actions of the trusted publisher.
- Keep that workflow the same as `npm-publish-main.yml` in
  [riya-amemiya/UMT](https://github.com/riya-amemiya/UMT), apart from staging and
  what only a repository with several packages needs.
- Do not ask the maintainer to turn on a setting that its vendor advises against.
  When a step carries a security risk, name the risk in the same message that
  asks for the step, and use the safer way when there is one.
- Before releasing or automating something, read how the maintainer's repository
  that publishes to the same registry does it. For npm that is UMT. Do not guess
  from a repository's name, and do not read ones that publish elsewhere.

## Decisions for 1.x

- Support Node.js 22 and later and TypeScript 6.0 and later. Raising either
  minimum needs a new major version.
- Keep the package free of runtime dependencies. Before adding or updating a
  development dependency, get the maintainer's approval of its exact version,
  publisher and purpose, and pin that version.
- Follow the WHATWG Encoding Standard for every mapping, label and error case.
- Accept `Uint8Array` and `ArrayBuffer` in every function that reads bytes, and
  return bytes that do not share memory with the input from `convert`.
- Build, test, lint, format and type-check with Vite+.
- Keep coverage of `src/` at 100%, and cover codec behavior with fast-check
  properties as well as fixed examples.
