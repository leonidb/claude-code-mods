// Names, texts and rules of the evidence cards. Pure, so Bun tests it directly.
import type { ThemeKey, ToolOfferResult } from 'claude-code'

/** Must match `plugin.json`. */
export const MOD_NAME = 'evidence'

export const TOOL_NAME = 'card'

/** The tool's name as the model sees it. */
export const CARD_TOOL = `mcp__${MOD_NAME}__${TOOL_NAME}`

/** In drawing order. */
export const KINDS = ['checked', 'inferred', 'unchecked'] as const

export type Kind = (typeof KINDS)[number]

export type Cards = { title?: string } & Partial<Record<Kind, string>>

export type CardsParse = { cards: Cards } | { error: string }

/** Colours are theme keys, so they follow the theme. */
export const LOOKS: Record<
  Kind,
  { label: string; mark: string; color: ThemeKey }
> = {
  checked: { label: 'Checked', mark: '✓', color: 'success' },
  inferred: { label: 'Inferred', mark: '~', color: 'warning' },
  unchecked: { label: 'Not checked', mark: '?', color: 'error' },
}

export const TOOL_DESCRIPTION =
  'Shows the person what your answer rests on, as three cards: what you checked, what you inferred or assumed, and what you did not check and why. Call it instead of writing these as prose.'

export const TOOL_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'What the answer is about, in a few words.',
    },
    checked: {
      type: 'string',
      description:
        'What you checked, in your own words (markdown, a few bullets or sentences), saying how or where when it helps: "read in settings.py", "tested in practice". One mention can cover several points.',
    },
    inferred: {
      type: 'string',
      description:
        'What you inferred or guessed rather than checked, and the premises your answer silently rests on, with what they rest on.',
    },
    unchecked: {
      type: 'string',
      description: "What you didn't check or couldn't see, and why.",
    },
  },
} as const

// Control characters except tab and newline.
const UNDRAWABLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g

/**
 * Normalises line ends, drops control characters, trims, and skips blank
 * fields. A title alone is an error.
 */
export function parseCards(input: unknown): CardsParse {
  if (typeof input !== 'object' || input === null) {
    return { error: 'the input is not an object' }
  }
  const fields = input as Record<string, unknown>
  const cards: Cards = {}
  for (const key of ['title', ...KINDS] as const) {
    const value = fields[key]
    if (value === undefined) continue
    if (typeof value !== 'string') return { error: `${key} is not text` }
    const text = value.replace(/\r\n?/g, '\n').replace(UNDRAWABLE, '').trim()
    if (text !== '') cards[key] = text
  }
  if (KINDS.every(kind => cards[kind] === undefined)) {
    return { error: 'checked, inferred and unchecked are all empty' }
  }
  return { cards }
}

export function kindsOf(cards: Cards): Kind[] {
  return KINDS.filter(kind => cards[kind] !== undefined)
}

export function ackText(cards: Cards): string {
  const shown = kindsOf(cards)
    .map(kind => LOOKS[kind].label)
    .join(', ')
  return `Shown to the person as cards (${shown}). Don't repeat them in your reply.`
}

export function denyText(error: string): string {
  return `The evidence cards were not shown: ${error}.`
}

/** If the offer hook fails: offered to the main conversation only. */
export function offerFallback(agentId: string | undefined): ToolOfferResult {
  return { isOffered: agentId === undefined }
}

/** If the call hook fails: denied, so it never asks for permission. */
export function cardFallback(): { deny: string } {
  return { deny: denyText('the mod failed on this call') }
}

// When to show the cards

/** Fixed text, so the prompt cache holds across turns. */
export const SECTION = {
  id: `${MOD_NAME}:card`,
  scope: 'session',
  text: [
    '# The evidence cards',
    `An answer often blends what was checked with what was inferred, and leaves out the assumptions it rests on. The evidence cards, drawn by the \`${CARD_TOOL}\` tool, set that apart for the person in three cards:`,
    '- Checked: what you checked, and how or where when it helps ("read in settings.py", "tested in practice"). One mention can cover several points.',
    '- Inferred: what you inferred or guessed rather than checked, and the premises your answer silently rests on, with what they rest on. Name the premises you would normally leave unstated, including the ones you are fairly sure of, such as "assumed what is deployed matches the repo" or "assumed the docs describe the version in use".',
    "- Not checked: what you didn't check or couldn't see, and why (no access, not tried, not visible from here).",
    'Write each card in your own words, as a few bullets or sentences, and leave out a card with nothing to say.',
    'Use them when you answer a question, or say how something is or works, and the answer rests on checks you ran or tried to run, or on assumptions about the situation at hand. A check that failed or couldn\'t be run counts too. Use them also when the person asks how sure you are ("how do you know?", "are you sure?").',
    "Don't use them for general knowledge that rests on neither, for actions you took (even when you checked something first), confirmations, code changes, relaying a message, or a lookup with one obvious source.",
    "Call the tool rather than writing these parts as prose. Keep your text around the cards short and don't repeat what they show.",
  ].join('\n'),
} as const

/** Added to the result of the turn's third gathering call. */
export const REMINDER =
  'If your reply answers a question or makes a claim, rather than reporting an action you took, show what it rests on with the evidence cards.'

export const REMIND_AT = 3

/** Per turn, for the main conversation only. */
export type Reminder = { gathered: number; isSpent: boolean }

export const TURN_START: Reminder = { gathered: 0, isSpent: false }

// Built-in tools that read, search, fetch or delegate.
const GATHERING_TOOLS = new Set([
  'Read',
  'Grep',
  'Glob',
  'WebFetch',
  'WebSearch',
  'Agent',
  'Bash',
])

// Words in an MCP tool's name. A sending word overrides a reading one.
const READING_WORDS = new Set([
  'search',
  'get',
  'fetch',
  'query',
  'list',
  'read',
])
const SENDING_WORDS = new Set(['send', 'reply', 'ack', 'post'])

/**
 * A built-in that reads, or an MCP tool whose own name (not its server's)
 * reads and doesn't send: `search_issues`, `getPage`, not `post_message`.
 */
export function isGatheringTool(tool: string): boolean {
  if (GATHERING_TOOLS.has(tool)) return true
  if (!tool.startsWith('mcp__') || tool === CARD_TOOL) return false
  const name = tool.split('__').slice(2).join('_')
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
  return (
    words.some(word => READING_WORDS.has(word)) &&
    !words.some(word => SENDING_WORDS.has(word))
  )
}

/** Due once, on the third gathering call. Subagent calls don't count. */
export function afterTool(
  reminder: Reminder,
  tool: string,
  isSubagent: boolean,
): { reminder: Reminder; isDue: boolean } {
  if (isSubagent || reminder.isSpent || !isGatheringTool(tool)) {
    return { reminder, isDue: false }
  }
  const gathered = reminder.gathered + 1
  const isDue = gathered >= REMIND_AT
  return { reminder: { gathered, isSpent: isDue }, isDue }
}

/** Showing the cards spends the reminder for the turn. */
export function afterCards(reminder: Reminder): Reminder {
  return { ...reminder, isSpent: true }
}

// /evidence

export const COMMAND = {
  name: MOD_NAME,
  description:
    'Show the evidence cards for the last answer, or for one you describe',
  argumentHint: '[which answer]',
} as const

// Blank text means the last answer.
function oneLine(which: string): string {
  return which.trim().replace(/\s+/g, ' ')
}

/** The hidden request: the last answer, or the one the text describes. */
export function requestText(which: string): string {
  const described = oneLine(which)
  if (described === '') {
    return [
      'Show what your last answer rests on as the evidence cards, including premises it left unstated.',
      "Run no new checks, and write at most one line besides the cards. If there's nothing to show, say so in one line, without cards.",
    ].join('\n')
  }
  return [
    'Show what the answer described below rests on as the evidence cards, including premises it left unstated. It may be any earlier answer in this conversation, or a part of one, not only the last.',
    "Run no new checks, and write at most one line besides the cards. If no answer you can see matches, or there's nothing to show, say so in one line, without cards.",
    `Which answer: ${described}`,
  ].join('\n')
}

export const COMMAND_LINE = 'Asked for the evidence cards.'

/** The visible prompt that starts the turn. */
export function promptLine(which: string): string {
  const described = oneLine(which)
  return described === ''
    ? 'Show the evidence cards for the last answer.'
    : `Show the evidence cards for: ${described}`
}
