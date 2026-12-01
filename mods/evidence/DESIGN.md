# Evidence design

Evidence shows what Claude's answer rests on, so you can tell at a glance what
to trust.

The basis sits apart from the answer in three cards, each answering its own
question: Checked (how?), Inferred (from what?) and Not checked (why?). The
Inferred card names the premises the answer quietly relies on, even likely
ones, so a guess never passes for a check.

The cards come with answers that rest on checks or assumptions. Each card holds
a few short points, and the text around the cards doesn't repeat them.

`/evidence` complements the automatic cards: run it when they didn't come or
you want more, for the last answer or an earlier one you describe in free text,
such as `/evidence the answer about caching`.

As a mod, Evidence gives Claude one tool that draws the cards in the chat, and
a short instruction on when to use it.
