import { describe, expect, test } from 'bun:test'

import {
  CARD_TOOL,
  COMMAND,
  COMMAND_LINE,
  LOOKS,
  MOD_NAME,
  REMINDER,
  REMIND_AT,
  SECTION,
  TOOL_DESCRIPTION,
  TOOL_NAME,
  TOOL_SCHEMA,
  TURN_START,
  ackText,
  afterCards,
  afterTool,
  cardFallback,
  denyText,
  isGatheringTool,
  offerFallback,
  parseCards,
  promptLine,
  requestText,
} from '../../hooks/logic'
import type { Reminder } from '../../hooks/logic'

describe('reading a call into cards', () => {
  test('takes each card and the title, trimmed', () => {
    expect(
      parseCards({
        title: '  Retention  ',
        checked: '\n- read `config.py`\n',
        inferred: ' - assumed prod matches the repo ',
        unchecked: '- the live database: no access  ',
      }),
    ).toEqual({
      cards: {
        title: 'Retention',
        checked: '- read `config.py`',
        inferred: '- assumed prod matches the repo',
        unchecked: '- the live database: no access',
      },
    })
  })

  test('takes any one card alone', () => {
    expect(parseCards({ checked: 'a' })).toEqual({ cards: { checked: 'a' } })
    expect(parseCards({ inferred: 'b' })).toEqual({ cards: { inferred: 'b' } })
    expect(parseCards({ unchecked: 'c' })).toEqual({
      cards: { unchecked: 'c' },
    })
  })

  test('leaves blank text out', () => {
    expect(
      parseCards({ title: ' ', checked: 'a', inferred: '', unchecked: '\n\t' }),
    ).toEqual({ cards: { checked: 'a' } })
  })

  test('turns line ends into newlines and drops other control characters', () => {
    expect(
      parseCards({
        title: 'Re\u001btention',
        checked: '- read a\r\n- ran b\r- saw c',
        inferred: '\t- tabbed\u0000\u0007\u007f\u0085 ok',
        unchecked: '\u001b\u0000',
      }),
    ).toEqual({
      cards: {
        title: 'Retention',
        checked: '- read a\n- ran b\n- saw c',
        inferred: '- tabbed ok',
      },
    })
    expect(parseCards({ checked: 'a\tb' })).toEqual({
      cards: { checked: 'a\tb' },
    })
  })

  test("ignores the call's other keys", () => {
    expect(
      parseCards({ tool: CARD_TOOL, tool_use_id: 't1', checked: 'a' }),
    ).toEqual({ cards: { checked: 'a' } })
  })

  test('refuses a field that is not text', () => {
    expect(parseCards({ checked: 'a', inferred: 3 })).toEqual({
      error: 'inferred is not text',
    })
    expect(parseCards({ checked: ['a'] })).toEqual({
      error: 'checked is not text',
    })
    expect(parseCards({ title: null, checked: 'a' })).toEqual({
      error: 'title is not text',
    })
  })

  test('refuses an input that is not an object', () => {
    for (const input of [undefined, null, 'checked', 3]) {
      expect(parseCards(input)).toEqual({ error: 'the input is not an object' })
    }
  })

  test('refuses a title alone, all blank, and nothing', () => {
    const error = 'checked, inferred and unchecked are all empty'
    expect(parseCards({ title: 'Retention' })).toEqual({ error })
    expect(
      parseCards({ title: 'x', checked: ' ', inferred: '', unchecked: '\n' }),
    ).toEqual({ error })
    expect(parseCards({})).toEqual({ error })
  })
})

describe('what Claude reads back', () => {
  test('the acknowledgement names the cards shown, in their order', () => {
    expect(ackText({ unchecked: 'c', checked: 'a' })).toBe(
      "Shown to the person as cards (Checked, Not checked). Don't repeat them in your reply.",
    )
    expect(ackText({ title: 't', inferred: 'b' })).toBe(
      "Shown to the person as cards (Inferred). Don't repeat them in your reply.",
    )
  })

  test('a refusal says why nothing was drawn', () => {
    expect(denyText('the input is not an object')).toBe(
      'The evidence cards were not shown: the input is not an object.',
    )
  })
})

describe('when a hook fails', () => {
  test('the offer still goes to the main conversation alone', () => {
    expect(offerFallback(undefined)).toEqual({ isOffered: true })
    expect(offerFallback('a1')).toEqual({ isOffered: false })
  })

  test('the call is refused, with a reason', () => {
    expect(cardFallback()).toEqual({
      deny: 'The evidence cards were not shown: the mod failed on this call.',
    })
  })
})

describe('the tool as Claude reads it', () => {
  test('is the card tool of the evidence mod', () => {
    expect(CARD_TOOL).toBe('mcp__evidence__card')
  })

  // The hooks spell these names out, so validate can show them.
  test('has the names the hooks spell out', () => {
    expect(MOD_NAME).toBe('evidence')
    expect(TOOL_NAME).toBe('card')
    expect(CARD_TOOL).toBe(`mcp__${MOD_NAME}__${TOOL_NAME}`)
    expect(COMMAND.name).toBe('evidence')
  })

  test('says what the cards hold and asks for them in place of prose', () => {
    expect(TOOL_DESCRIPTION).toBe(
      'Shows the person what your answer rests on, as three cards: what you checked, what you inferred or assumed, and what you did not check and why. Call it instead of writing these as prose.',
    )
  })

  test('asks for a title and the three cards, each as text', () => {
    const { properties } = TOOL_SCHEMA
    expect(Object.keys(properties)).toEqual([
      'title',
      'checked',
      'inferred',
      'unchecked',
    ])
    expect(Object.values(properties).map(field => field.type)).toEqual([
      'string',
      'string',
      'string',
      'string',
    ])
    expect(properties.title.description).toBe(
      'What the answer is about, in a few words.',
    )
    expect(properties.checked.description).toBe(
      'What you checked, in your own words (markdown, a few bullets or sentences), saying how or where when it helps: "read in settings.py", "tested in practice". One mention can cover several points.',
    )
    expect(properties.inferred.description).toBe(
      'What you inferred or guessed rather than checked, and the premises your answer silently rests on, with what they rest on.',
    )
    expect(properties.unchecked.description).toBe(
      "What you didn't check or couldn't see, and why.",
    )
  })

  test('never says "findings", nor "where" twice', () => {
    const texts = JSON.stringify([TOOL_DESCRIPTION, TOOL_SCHEMA])
    expect(texts).not.toMatch(/findings/i)
    expect(texts).not.toMatch(/\bwhere where\b/)
  })
})

describe('the look of each card', () => {
  test('a mark, a label and a theme colour per kind', () => {
    expect(LOOKS).toEqual({
      checked: { label: 'Checked', mark: '✓', color: 'success' },
      inferred: { label: 'Inferred', mark: '~', color: 'warning' },
      unchecked: { label: 'Not checked', mark: '?', color: 'error' },
    })
  })
})

describe('which calls gather evidence', () => {
  test('reads, searches, listings, fetches, shell commands and subagents', () => {
    for (const tool of [
      'Read',
      'Grep',
      'Glob',
      'WebFetch',
      'WebSearch',
      'Bash',
      'Agent',
    ]) {
      expect(isGatheringTool(tool)).toBe(true)
    }
  })

  test('not code-symbol lookups, edits, writes, the cards, or other tools', () => {
    for (const tool of [
      'LSP',
      'Edit',
      'Write',
      'NotebookEdit',
      'TaskCreate',
      CARD_TOOL,
      'search',
    ]) {
      expect(isGatheringTool(tool)).toBe(false)
    }
  })

  test('a connector tool whose own name reads', () => {
    for (const tool of [
      'mcp__docs__search',
      'mcp__mail__get_thread',
      'mcp__tracker__fetchIssue',
      'mcp__db__run_query',
      'mcp__files__list_dir',
      'mcp__wiki__readPage',
      'mcp__api__v2Get',
    ]) {
      expect(isGatheringTool(tool)).toBe(true)
    }
  })

  test('not one whose name also sends, or says neither', () => {
    for (const tool of [
      'mcp__mail__send_message',
      'mcp__chat__get_and_reply',
      'mcp__queue__ackEvent',
      'mcp__blog__post_list',
      'mcp__tracker__create_issue',
      'mcp__mail__getaway',
      'mcp__mail__get_and_send',
      'mcp__queue__read_and_ack',
      'mcp__files__listing_status',
    ]) {
      expect(isGatheringTool(tool)).toBe(false)
    }
  })

  test("reads the tool's own name, not its server's", () => {
    expect(isGatheringTool('mcp__search__delete_item')).toBe(false)
    expect(isGatheringTool('mcp__send__get_item')).toBe(true)
    expect(isGatheringTool('mcp__a__b__list_items')).toBe(true)
  })
})

describe('the reminder', () => {
  // Whether the reminder was due after each call, from the turn's start.
  function run(
    calls: { tool: string; isSubagent?: boolean; isCards?: boolean }[],
    from: Reminder = TURN_START,
  ) {
    let reminder = from
    const due: number[] = []
    calls.forEach((call, n) => {
      if (call.isCards === true) {
        reminder = afterCards(reminder)
        return
      }
      const step = afterTool(reminder, call.tool, call.isSubagent === true)
      reminder = step.reminder
      if (step.isDue) due.push(n)
    })
    return { reminder, due }
  }

  test("is due on the turn's third gathering call, and only then", () => {
    expect(REMIND_AT).toBe(3)
    const reads = Array.from({ length: 6 }, () => ({ tool: 'Read' }))
    expect(run(reads).due).toEqual([2])
    expect(run(reads.slice(0, 2)).due).toEqual([])
  })

  test('counts only calls that gather', () => {
    expect(
      run([
        { tool: 'Read' },
        { tool: 'Edit' },
        { tool: 'LSP' },
        { tool: 'Write' },
        { tool: 'Bash' },
        { tool: CARD_TOOL },
        { tool: 'mcp__docs__search' },
      ]).due,
    ).toEqual([6])
  })

  test("leaves a subagent's calls out, and counts the call that starts one", () => {
    expect(
      run([
        { tool: 'Read' },
        { tool: 'Read', isSubagent: true },
        { tool: 'Bash', isSubagent: true },
        { tool: 'Agent' },
        { tool: 'Read', isSubagent: true },
        { tool: 'Grep' },
      ]).due,
    ).toEqual([5])
  })

  test('is spent by the cards, before or after it is due', () => {
    expect(
      run([
        { tool: 'Read' },
        { isCards: true, tool: '' },
        { tool: 'Read' },
        { tool: 'Read' },
      ]).due,
    ).toEqual([])
    const after = run([
      { tool: 'Read' },
      { tool: 'Read' },
      { tool: 'Read' },
      { isCards: true, tool: '' },
    ])
    expect(after.reminder).toEqual({ gathered: 3, isSpent: true })
  })

  test('starts each turn with nothing counted', () => {
    expect(TURN_START).toEqual({ gathered: 0, isSpent: false })
  })

  test('a spent reminder counts nothing more', () => {
    const spent = { gathered: 1, isSpent: true }
    expect(afterTool(spent, 'Read', false)).toEqual({
      reminder: spent,
      isDue: false,
    })
  })

  test('says what to do, in one line, for answers and claims, not actions', () => {
    expect(REMINDER).toBe(
      'If your reply answers a question or makes a claim, rather than reporting an action you took, show what it rests on with the evidence cards.',
    )
  })
})

describe('the instruction in the system prompt', () => {
  test("is the mod's own section, after the cache boundary", () => {
    expect(SECTION.id).toBe('evidence:card')
    expect(SECTION.scope).toBe('session')
  })

  test('is the exact text', () => {
    expect(SECTION.text).toBe(
      [
        '# The evidence cards',
        'An answer often blends what was checked with what was inferred, and leaves out the assumptions it rests on. The evidence cards, drawn by the `mcp__evidence__card` tool, set that apart for the person in three cards:',
        '- Checked: what you checked, and how or where when it helps ("read in settings.py", "tested in practice"). One mention can cover several points.',
        '- Inferred: what you inferred or guessed rather than checked, and the premises your answer silently rests on, with what they rest on. Name the premises you would normally leave unstated, including the ones you are fairly sure of, such as "assumed what is deployed matches the repo" or "assumed the docs describe the version in use".',
        "- Not checked: what you didn't check or couldn't see, and why (no access, not tried, not visible from here).",
        'Write each card in your own words, as a few bullets or sentences, and leave out a card with nothing to say.',
        'Use them when you answer a question, or say how something is or works, and the answer rests on checks you ran or tried to run, or on assumptions about the situation at hand. A check that failed or couldn\'t be run counts too. Use them also when the person asks how sure you are ("how do you know?", "are you sure?").',
        "Don't use them for general knowledge that rests on neither, for actions you took (even when you checked something first), confirmations, code changes, relaying a message, or a lookup with one obvious source.",
        "Call the tool rather than writing these parts as prose. Keep your text around the cards short and don't repeat what they show.",
      ].join('\n'),
    )
  })

  test('names the tool, the three cards and when to use them', () => {
    const { text } = SECTION
    expect(text.split('\n')[0]).toBe('# The evidence cards')
    expect(text).toContain('`mcp__evidence__card`')
    expect(text).toContain('- Checked: ')
    expect(text).toContain('- Inferred: ')
    expect(text).toContain('- Not checked: ')
    expect(text).toContain(
      'Use them when you answer a question, or say how something is or works, and the answer rests on checks you ran or tried to run, or on assumptions about the situation at hand.',
    )
    expect(text).toContain(
      'Use them also when the person asks how sure you are ("how do you know?", "are you sure?").',
    )
    expect(text).toContain(
      "Don't use them for general knowledge that rests on neither, for actions you took (even when you checked something first), confirmations, code changes, relaying a message, or a lookup with one obvious source.",
    )
    expect(text).toContain("don't repeat what they show")
  })

  test('gives the two neutral examples of an unstated premise', () => {
    expect(SECTION.text).toContain(
      '"assumed what is deployed matches the repo"',
    )
    expect(SECTION.text).toContain(
      '"assumed the docs describe the version in use"',
    )
  })

  test('never says "findings", nor "where" twice', () => {
    expect(SECTION.text).not.toMatch(/findings/i)
    expect(SECTION.text).not.toMatch(/\bwhere where\b/)
  })
})

describe('/evidence', () => {
  const LAST = [
    'Show what your last answer rests on as the evidence cards, including premises it left unstated.',
    "Run no new checks, and write at most one line besides the cards. If there's nothing to show, say so in one line, without cards.",
  ].join('\n')
  const DESCRIBED = [
    'Show what the answer described below rests on as the evidence cards, including premises it left unstated. It may be any earlier answer in this conversation, or a part of one, not only the last.',
    "Run no new checks, and write at most one line besides the cards. If no answer you can see matches, or there's nothing to show, say so in one line, without cards.",
  ].join('\n')

  test('is listed with which answer it takes and what it does', () => {
    expect(COMMAND).toEqual({
      name: 'evidence',
      description:
        'Show the evidence cards for the last answer, or for one you describe',
      argumentHint: '[which answer]',
    })
  })

  test("with no text, asks for the last answer's basis, with no new checks and one line at most", () => {
    expect(requestText('')).toBe(LAST)
    expect(requestText('  \t\n ')).toBe(LAST)
  })

  test('with text, asks for the answer it describes, any in the conversation or part of one', () => {
    expect(requestText('  the answer about caching ')).toBe(
      `${DESCRIBED}\nWhich answer: the answer about caching`,
    )
  })

  test('keeps text over several lines on its one line', () => {
    expect(requestText('the retention\n  part\r\nand\tthe queue')).toBe(
      `${DESCRIBED}\nWhich answer: the retention part and the queue`,
    )
  })

  test('never says "findings"', () => {
    expect(requestText('')).not.toMatch(/findings/i)
    expect(requestText('x')).not.toMatch(/findings/i)
  })

  test("the command's line is the same with text or without", () => {
    expect(COMMAND_LINE).toBe('Asked for the evidence cards.')
  })

  test('the prompt it sends names the last answer when no text is given', () => {
    expect(promptLine('')).toBe('Show the evidence cards for the last answer.')
    expect(promptLine(' \t\n ')).toBe(
      'Show the evidence cards for the last answer.',
    )
  })

  test('the prompt it sends repeats the text, on one line', () => {
    expect(promptLine('  the answer\r\n about\t  caching ')).toBe(
      'Show the evidence cards for: the answer about caching',
    )
  })

  test('keeps the text whole, whatever it says', () => {
    const which = `the last answer about caching, ${'and its retention '.repeat(8)}`
    const described = which.trim()
    expect(requestText(which)).toBe(`${DESCRIBED}\nWhich answer: ${described}`)
    expect(promptLine(which)).toBe(`Show the evidence cards for: ${described}`)
  })
})
