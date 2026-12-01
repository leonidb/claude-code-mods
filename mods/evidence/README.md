# Evidence

Shows what an answer rests on in three cards, right in the chat: what Claude
checked, what it inferred, and what it didn't check.

![Evidence's three cards for "Can Jean silently drop an unacked event?": ✓ Checked in green, ~ Inferred in yellow and ? Not checked in red, each with a few bullets](../../assets/evidence/cards.png)

_The example above shows the cards for a question about
[Jean](https://github.com/leonidb/jean), a multi-agent orchestrator project._

## What it does

It sorts what an answer rests on into three groups. Each answers a different
question:

- **✓ Checked: how?** What Claude checked, and how or where.
- **\~ Inferred: from what?** What it inferred, including unstated premises.
- **? Not checked: why?** What it didn't check or couldn't see, and why.

The cards come with answers that rest on checks or assumptions. Actions and
code changes get none.

Run `/evidence` when the cards didn't come or you want more: for the last
answer, or an earlier one you describe, such as
`/evidence the answer about caching`.

## Privacy

The cards come from the same model that runs your chat, and they stay in that
conversation. The mod saves nothing and sends nothing beyond your usual Claude
Code session.

## Install

    /plugin install evidence --marketplace leonidb/claude-code-mods

Needs Claude Code 2.1.332 or later. Nothing to set up.

To update, run these in your shell, then `/reload-plugins` in Claude Code:

    claude plugin marketplace update leonidb
    claude plugin update evidence@leonidb

To uninstall: `/plugin uninstall evidence@leonidb`

An independent community mod, not affiliated with or endorsed by Anthropic.
[Apache License 2.0](LICENSE). Design notes: [DESIGN.md](DESIGN.md).
