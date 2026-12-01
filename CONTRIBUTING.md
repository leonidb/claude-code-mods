# Contributing

## Principles

- **Logic apart from the UI.** Every decision is a pure function: no `$`, clock
  or randomness. UI files only draw and report raw input. The shell,
  `register.tsx`, only reads the state, calls the logic, writes the result and
  carries out the effects the logic returned.
- **Few files:** the logic, the UI and the shell. Split one only when part of it
  becomes its own domain. Each exported function's doc comment says what it
  decides.
- **Versioned state:** it lives under a shape tag, so older code's state reads
  as absent, not wrong. Check everything read back; never give a widget
  `undefined` props.
- Strict TypeScript, no `any`. Formatting follows `.prettierrc`.

## Tests

- **Unit** (`tests/unit/*.spec.ts`, Bun) cover the logic: fast, independent,
  deterministic, with time and randomness passed in. The logic imports only
  types from `claude-code`, so it runs outside Claude Code.
- **Engine** (`tests/engine/*.test.ts`, `claude plugin test`) cover the wiring,
  through Claude Code's test kit.
- Titles describe behavior in plain words.

## Checks

    scripts/check.sh               # format, manifests, types, both test sets
    scripts/check.sh unit|engine   # one test set

Needs Claude Code, Bun and Node; Prettier and TypeScript are pinned. Type
checking reads the types Claude Code writes when it loads a mod, so after
cloning run `claude --plugin-dir mods/<name>` once. Every commit passes
`scripts/check.sh`.

`scripts/benchmark.sh` measures whether Claude shows the evidence cards when,
and only when, it should, and finds the answer `/evidence` names. It calls the
model (about $5 a run) and its numbers vary, so it isn't a check: run it by hand
when the evidence mod's instructions to Claude change.

## Versions

Semver in each mod's `plugin.json`; a release bumps it and is tagged with
`claude plugin tag`. `main` is always releasable; unfinished work stays on a
branch. Each mod's README names the Claude Code version it was tested with.

## Assets

Each mod's images live in `assets/<mod>/`, not in the mod folder, since an
install copies that folder whole: the README image, and `social-card.png`, a
1280×640 card under 1 MB for posts about the mod.
