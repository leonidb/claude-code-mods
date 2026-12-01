# Evidence

Shows what an answer rests on in three cards: what Claude checked, what it
inferred, and what it didn't check.

![A bold title above three bordered cards in the Claude Code transcript: a green ✓ Checked card, a yellow ~ Inferred card and a red ? Not checked card, each with a few short bullets](../../assets/evidence/cards.png)

- **✓ Checked: how?** What Claude checked, and how or where.
- **~ Inferred: from what?** What it inferred, including unstated premises.
- **? Not checked: why?** What it didn't check or couldn't see, and why.

The cards come with answers that rest on checks or assumptions, and when you
ask how sure Claude is. Actions and code changes get none.

Run `/evidence` for the last answer's cards, or describe an earlier answer:
`/evidence the answer about caching`. Claude runs no new checks for it.

## Install

    /plugin install evidence --marketplace leonidb/claude-code-mods

Needs Claude Code 2.1.332 or later. Nothing to set up.

To update, run these in your shell, then `/reload-plugins` in Claude Code:

    claude plugin marketplace update leonidb
    claude plugin update evidence@leonidb

To uninstall: `/plugin uninstall evidence@leonidb`

**What leaves your machine:** your usual session plus the mod's one tool and
short instruction. The mod makes no calls of its own and stores nothing.

An independent community mod, not affiliated with or endorsed by Anthropic.
[Apache License 2.0](LICENSE). Design notes: [DESIGN.md](DESIGN.md).
