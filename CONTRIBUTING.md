# Contributing

Pull requests are the reason this code is public. Bug reports, fixes and features are all
welcome.

## Licence terms for contributions

MoonCellar is source-available, not open source — see [`LICENSE`](LICENSE) and
[docs/license.md](docs/license.md). Two points matter before you start:

- You may clone the repository and run it locally to develop and test a change. You may not
  deploy it or make it available to anyone else.
- By opening a pull request you grant the copyright holders a perpetual, irrevocable,
  sublicensable licence to use, modify and relicense your contribution as part of the project,
  and you confirm the work is your own. This is section 4 of the licence; there is no separate
  CLA to sign.

If either of those is a problem for you, please open an issue instead of a pull request.

## Getting set up

Follow **Running the monorepo locally** in the [README](README.md#running-the-monorepo-locally).
Short version:

```bash
bun install
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
docker compose -f infra/docker-compose.yml up -d
bun run dev
```

This project uses **bun** exclusively. Do not run `npm install`, and never commit a
`package-lock.json` — the lockfile is shared across the whole monorepo and `bun.lock` is the
only one allowed.

## Node version

The dev server and Storybook run on the Node version pinned in [`.nvmrc`](.nvmrc) (Node 26);
the root [`package.json`](package.json) repeats it as `engines.node`, and CI installs the same
file with `actions/setup-node`, so a fresh checkout, your machine and CI all use one version.
After cloning, `nvm install && nvm use` (or your version manager reading `.nvmrc`) picks it up.

Do not run the dev server on a different major: Node 27 makes every App Router page fail with
`rawHeaders.hasOwnProperty is not a function` (Next.js reads that method off plain request
headers, which Node 27 no longer provides), and Storybook refuses runtimes outside
`>=20.19 <22 || >=22.12` with "To run Storybook, you need Node.js version …".

## Before you open the pull request

```bash
bun run lint          # every workspace
bun run build         # every workspace
bun run format:check  # prettier
```

`lint-staged` runs the linters for the touched workspace on commit, and the build is what CI
checks, so running both locally saves a round trip.

## Commit messages

Commits are validated by commitlint on the `commit-msg` hook:

- [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`,
  `refactor:`, `chore:`, and so on.
- At least 5 characters in the header.
- **Latin letters only** — a Cyrillic character anywhere in the header fails the hook.

```
feat(gauntlet): add a filter for unreleased games
fix(api): keep partial settings updates from wiping other keys
```

## Scope of a pull request

One change per pull request. If a fix needs a refactor to make room for it, the refactor is
easier to review as its own commit inside the same pull request than mixed into the fix.

## Merging

A task's pull request goes into `dev`, which rolls the dev server; production is not part of a
task. A merge into `dev` still waits for an explicit confirmation, and for the person to try the
change on `dev.mooncellar.space` first — a green CI run, an approved review or a request to do the
work are not confirmations. Agents open the pull request and stop there.

Production is released in batches: `dev` reaches `main` as its own `dev` → `main` pull request,
opened by the release owner once enough changes have accumulated or something critical cannot
wait. A finished task never triggers that release. A fix that cannot wait is cut from `main`,
gets a pull request to `main` with the same confirmation, and `main` is merged back into `dev`
afterwards.

The task stays open in the hub until its pull request is merged into `dev` — a finished branch is
not a finished task. The rules are in [`CLAUDE.md`](CLAUDE.md) and
[`docs/dev-environment.md`](docs/dev-environment.md).

Repository-wide conventions that reviewers will check are collected in
[`CLAUDE.md`](CLAUDE.md) — the monorepo rules, the shared `@mooncellar/schemas` package, and the
constraints that are not visible from the code that breaks when they are violated.

Codex reads the same rules through [`AGENTS.md`](AGENTS.md) and the project's
`.codex/config.toml`. Its `$hub` and `$task` skills mirror Claude Code's `/hub` and `/task`
commands; see [Codex setup](docs/codex.md). Keep the two workflows consistent when changing
branches, pull requests or checks.
