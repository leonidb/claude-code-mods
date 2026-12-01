# claude-code-mods

[Mods](https://code.claude.com/docs/en/plugins/mods/overview) are Claude Code
plugins that can add to its interface, such as cards in the transcript or a
panel above the prompt.

## Evidence

Shows what an answer rests on in three cards, right in the chat: what Claude
checked, what it inferred, and what it didn't check.

![Evidence's three cards for "Can Jean silently drop an unacked event?": ✓ Checked in green, ~ Inferred in yellow and ? Not checked in red, each with a few bullets](assets/evidence/cards.png)

_The example above shows the cards for a question about
[Jean](https://github.com/leonidb/jean), a multi-agent orchestrator project._

    /plugin install evidence --marketplace leonidb/claude-code-mods

More in [mods/evidence](mods/evidence).

## All mods

| Mod                                         | What it does                                                                                                                                             |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Evidence](mods/evidence)                   | Shows what an answer rests on in three cards: what Claude checked, what it inferred, and what it didn't check.                                           |
| [Twenty Forty-Wait](mods/twenty-forty-wait) | A 2048 game above the prompt to keep your attention in Claude Code while it works, with a live view of Claude's work and a your-turn card when it stops. |

## Install

    /plugin install evidence --marketplace leonidb/claude-code-mods
    /plugin install twenty-forty-wait --marketplace leonidb/claude-code-mods

Or add the marketplace once, then install from it:

    /plugin marketplace add leonidb/claude-code-mods
    /plugin install evidence@leonidb
    /plugin install twenty-forty-wait@leonidb

## Requirements

Each mod needs a recent Claude Code:

- Evidence: 2.1.332 or later
- Twenty Forty-Wait: 2.1.332 or later

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

---

An independent community project, not affiliated with or endorsed by Anthropic.
[Apache License 2.0](LICENSE).
