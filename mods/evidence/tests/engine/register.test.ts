import type { On, RenderSurface } from 'claude-code'
import { describe, expect, mock, test, tier } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import {
  REMINDER,
  SECTION,
  TOOL_DESCRIPTION,
  TOOL_SCHEMA,
} from '../../hooks/logic'

tier('user')

const TOOL = 'mcp__evidence__card'
const PROVIDER = { plugin: 'evidence', tier: 'user' } as const

const INPUT = {
  title: 'Retention',
  checked: '- read `config.py`',
  inferred: '- assumed prod matches the repo',
  unchecked: '- the live database: no access',
}

// Claude Code's own system prompt sections.
const ENGINE_SECTIONS = [
  { id: 'intro', text: 'You are Claude Code.', scope: 'shared' },
  { id: 'tools', text: 'Use the tools.', scope: 'session' },
] as const

// What other hooks answer after a call; the reminder must keep it.
const OTHERS = {
  additionalContext: ['another hook says this'],
  block: 'another hook blocks this',
  preventContinuation: true,
  stopReason: 'another hook stops here',
  updatedToolOutput: { lines: 3 },
  updatedMCPToolOutput: { rows: 2 },
}

// Claude Code beneath the mod, recording what the mod registers, logs and
// sends. The kit's tool calls raise no offer, so the subagent refusal is
// tested at the offer.
function worldOf(on: On) {
  const heard = {
    tools: [] as unknown[],
    commands: [] as unknown[],
    debug: [] as string[],
    core: [] as unknown[],
    isRegistrationBroken: false,
    isOfferBroken: false,
    afterCall: {} as Record<string, unknown>,
    footprint: [] as string[],
    // Prompts the mod sent, and whether sending fails.
    submits: [] as unknown[],
    isSubmitBroken: false,
    clock: mock.clock(on),
  }
  on('prompt.submit', ($, e) => {
    if (heard.isSubmitBroken) throw new Error('the session is gone')
    heard.submits.push({ text: e.text, origin: e.origin })
    return { text: e.text } as never
  })
  for (const event of [
    'model.complete',
    'store.set',
    'store.get',
    'state.set',
    'state.get',
    'http.fetch',
    'fs.write',
    'process.run',
    'agent.spawn',
    'session.append',
  ] as const) {
    on(event, () => {
      heard.footprint.push(event)
      return { value: undefined } as never
    })
  }
  on('prompt.compose', () => ({ sections: ENGINE_SECTIONS }))
  on('command.run', ($, e) => ({ text: `Claude Code ran /${e.command}` }))
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('classic.PostToolUse', () => heard.afterCall as never)
  on('classic.PostToolUseFailure', () => heard.afterCall as never)
  on('session.start', $ => ({ cwd: '/repo' }) as never)
  on('tool.register', ($, e) => {
    if (heard.isRegistrationBroken) return { deny: 'no tools here' } as never
    heard.tools.push(e)
    return { value: {} } as never
  })
  on('command.register', ($, e) => {
    heard.commands.push(e)
    return { value: {} } as never
  })
  on('ui.log', ($, e) => {
    heard.debug.push((e as { text: string }).text)
    return { value: undefined } as never
  })
  on('tool.offer', () => {
    if (heard.isOfferBroken) throw new Error('no offer here')
    return { isOffered: true }
  })
  on('tool.call', ($, e) => {
    heard.core.push(e)
    return { result: 'Claude Code ran it' }
  })
  return heard
}

function compose($: Engine, tools: readonly string[]) {
  return $.prompt.compose({
    model: 'claude-test',
    promptModel: 'claude-test',
    surfaces: ['terminal'],
    tools,
    outputStyle: null,
    traits: [],
  } as never)
}

function ended(
  $: Engine,
  tool: string,
  change: { agentId?: string; isFailed?: boolean } = {},
) {
  const call = {
    tool_name: tool,
    tool_input: {},
    tool_use_id: `toolu_${tool}`,
    ...(change.agentId === undefined ? {} : { agent_id: change.agentId }),
  }
  return change.isFailed === true
    ? $.classic.PostToolUseFailure({ ...call, error: 'no such file' } as never)
    : $.classic.PostToolUse({ ...call, tool_response: 'ok' } as never)
}

async function reminders(
  $: Engine,
  tools: readonly string[],
  change: { agentId?: string; isFailed?: boolean } = {},
): Promise<boolean[]> {
  const carried: boolean[] = []
  for (const tool of tools) {
    const answer = (await ended($, tool, change)) as {
      additionalContext?: string[]
    }
    carried.push(answer.additionalContext?.includes(REMINDER) === true)
  }
  return carried
}

function evidence($: Engine, args: string) {
  return $.command.run({
    command: 'evidence',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 100 },
  } as never)
}

const REQUEST = [
  'Show what your last answer rests on as the evidence cards, including premises it left unstated.',
  "Run no new checks, and write at most one line besides the cards. If there's nothing to show, say so in one line, without cards.",
].join('\n')

const DESCRIBED = [
  'Show what the answer described below rests on as the evidence cards, including premises it left unstated. It may be any earlier answer in this conversation, or a part of one, not only the last.',
  "Run no new checks, and write at most one line besides the cards. If no answer you can see matches, or there's nothing to show, say so in one line, without cards.",
].join('\n')

async function start($: Engine): Promise<void> {
  await $.session.start({
    cwd: '/repo',
    surface: 'terminal',
    isInteractive: true,
  })
}

function row(change: Record<string, unknown> = {}) {
  return {
    tool_use_id: 'toolu_1',
    tool: TOOL,
    input: INPUT,
    isRunning: false,
    isErrored: false,
    isInterrupted: false,
    output: 'Shown to the person as cards.',
    ...change,
  }
}

function mountRow(
  $: Engine,
  surface: RenderSurface,
  props: Record<string, unknown>,
) {
  return $.ui.mount({
    plugin: 'evidence',
    surface,
    component: 'ToolUse',
    requestId: String(props.tool_use_id),
    props: props as never,
  })
}

const HEADINGS = ['✓ Checked', '~ Inferred', '? Not checked']
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

const CARDS_TEXT = [
  'Retention',
  HEADINGS[0],
  INPUT.checked,
  HEADINGS[1],
  INPUT.inferred,
  HEADINGS[2],
  INPUT.unchecked,
]

// Every Text child and Markdown text, in order.
function textsOf(node: unknown): string[] {
  if (typeof node === 'string') return [node]
  if (typeof node !== 'object' || node === null) return []
  const { type, props, children } = node as {
    type?: unknown
    props?: { text?: unknown }
    children?: unknown[]
  }
  const own =
    type === 'Markdown' && typeof props?.text === 'string' ? [props.text] : []
  return [...own, ...(children ?? []).flatMap(textsOf)]
}

describe('registration', () => {
  test('offers the card tool with its schema in the prompt, and /evidence', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(heard.tools).toEqual([
      {
        name: 'card',
        description: TOOL_DESCRIPTION,
        inputSchema: TOOL_SCHEMA,
        isDeferred: false,
      },
    ])
    // Only /evidence: the mod needs no command to turn on.
    expect(heard.commands).toEqual([
      {
        name: 'evidence',
        description:
          'Show the evidence cards for the last answer, or for one you describe',
        argumentHint: '[which answer]',
      },
    ])
  })

  test('a failed registration is logged, and the session starts', async ($, on) => {
    const heard = worldOf(on)
    heard.isRegistrationBroken = true
    await start($)
    expect(heard.debug).toEqual([
      'could not offer the tool: HooksError: evidence: $.tool.register: no tools here',
    ])
  })
})

describe('who is offered the tool', () => {
  test('the main conversation, in its list and at a call', async ($, on) => {
    worldOf(on)
    await start($)
    for (const at of ['list', 'call'] as const) {
      expect(
        await $.tool.offer({ tool: TOOL, provider: PROVIDER, for: at }),
      ).toEqual({ isOffered: true })
    }
  })

  test('never a subagent, in its list or at a call', async ($, on) => {
    worldOf(on)
    await start($)
    for (const at of ['list', 'call'] as const) {
      expect(
        await $.tool.offer({
          tool: TOOL,
          provider: PROVIDER,
          for: at,
          agentId: 'a1',
          subagentType: 'Explore',
        }),
      ).toEqual({ isOffered: false })
    }
  })

  test("still offered to the main conversation when Claude Code's own offer fails", async ($, on) => {
    const heard = worldOf(on)
    await start($)
    heard.isOfferBroken = true
    expect(
      await $.tool.offer({ tool: TOOL, provider: PROVIDER, for: 'list' }),
    ).toEqual({ isOffered: true })
  })

  test("other tools' offers are left alone", async ($, on) => {
    worldOf(on)
    await start($)
    expect(
      await $.tool.offer({
        tool: 'Read',
        provider: { plugin: 'engine', tier: 'core' },
        for: 'list',
        agentId: 'a1',
      }),
    ).toEqual({ isOffered: true })
  })
})

describe('a call of the tool', () => {
  test('is answered with the acknowledgement, never asking for permission', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(await $.tool.call({ tool: TOOL, ...INPUT })).toEqual({
      result:
        "Shown to the person as cards (Checked, Inferred, Not checked). Don't repeat them in your reply.",
    })
    expect(heard.core).toEqual([])
  })

  test('with nothing to show is refused, saying why', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(
      await $.tool.call({ tool: TOOL, title: 'Retention', checked: '  ' }),
    ).toEqual({
      deny: 'The evidence cards were not shown: checked, inferred and unchecked are all empty.',
    })
    expect(
      await $.tool.call({ tool: TOOL, checked: 'a', unchecked: 4 }),
    ).toEqual({
      deny: 'The evidence cards were not shown: unchecked is not text.',
    })
    expect(heard.core).toEqual([])
  })

  test("leaves other tools' calls to Claude Code", async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(await $.tool.call({ tool: 'Read', file_path: 'config.py' })).toEqual(
      { result: 'Claude Code ran it' },
    )
    expect(heard.core).toEqual([
      expect.objectContaining({ tool: 'Read', file_path: 'config.py' }),
    ])
  })
})

// A card as drawn: the apps add bold to a semibold heading.
const card = (heading: string, color: string, text: string, isApp = false) => ({
  type: 'Box',
  props: {
    flexDirection: 'column',
    borderStyle: 'round',
    borderColor: color,
    paddingX: 1,
  },
  children: [
    {
      type: 'Text',
      props: { color, weight: 'semibold', ...(isApp ? { bold: true } : {}) },
      children: [heading],
    },
    { type: 'Markdown', props: { text } },
  ],
})

// INPUT's title and cards as drawn.
const cardsOf = (isApp = false) => ({
  type: 'Box',
  props: { flexDirection: 'column' },
  children: [
    {
      type: 'Text',
      props: { weight: 'semibold', ...(isApp ? { bold: true } : {}) },
      children: [INPUT.title],
    },
    card('✓ Checked', 'success', INPUT.checked, isApp),
    card('~ Inferred', 'warning', INPUT.inferred, isApp),
    card('? Not checked', 'error', INPUT.unchecked, isApp),
  ],
})

const PART = { plugin: 'evidence' }

describe("the call's row", () => {
  test("is replaced by the cards: on the terminal a line down and two columns in, under the transcript's text; on desktop and VS Code as they are", async ($, on) => {
    worldOf(on)
    await start($)
    const drawn: Record<string, unknown> = {}
    for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
      const ui = await mountRow($, surface, row())
      expect(await ui.keepsBeneath()).toBe(false)
      drawn[surface] = await ui.drawn()
      await ui.unmount()
    }
    expect(drawn).toEqual({
      terminal: {
        type: 'Box',
        props: { flexDirection: 'column', marginTop: 1, paddingLeft: 2 },
        children: [cardsOf()],
        part: PART,
      },
      desktop: { ...cardsOf(true), part: PART },
      vscode: { ...cardsOf(true), part: PART },
    })
  })

  test('draws cards whose text holds line ends and control characters', async ($, on) => {
    worldOf(on)
    await start($)
    const input = {
      title: 'Re\u001btention',
      checked: '- read a\r\n- ran b',
      unchecked: '- c\u0007',
    }
    for (const surface of SURFACES) {
      const ui = await mountRow($, surface, row({ input }))
      expect(textsOf(await ui.drawn())).toEqual(
        expect.arrayContaining(['Retention', '- read a\n- ran b', '- c']),
      )
      await ui.unmount()
    }
  })

  test('keeps the row in the mobile app, with the cards under it in one border', async ($, on) => {
    worldOf(on)
    await start($)
    const ui = await mountRow($, 'mobile', row())
    expect(await ui.keepsBeneath()).toBe(true)
    const drawn = (await ui.drawn()) as {
      props: Record<string, unknown>
      children: unknown[]
    }
    expect(drawn.props).toMatchObject({
      borderStyle: 'round',
      borderColor: 'subtle',
    })
    expect(drawn.children[0]).toMatchObject({ type: 'engine' })
    expect(textsOf(drawn)).toEqual(CARDS_TEXT)
    // The terminal's inset stays off the app's card.
    expect(JSON.stringify(drawn)).not.toMatch(/marginTop|paddingLeft/)
  })

  test('draws nothing while the call runs, and the cards once it is done', async ($, on) => {
    worldOf(on)
    await start($)
    const ui = await mountRow($, 'terminal', row({ isRunning: true }))
    expect(await ui.keepsBeneath()).toBe(false)
    expect(textsOf(await ui.drawn())).toEqual([])
    await ui.redraw(row() as never)
    expect(textsOf(await ui.drawn())).toEqual(expect.arrayContaining(HEADINGS))
  })

  test('keeps the row alone in the mobile app while the call runs', async ($, on) => {
    worldOf(on)
    await start($)
    const ui = await mountRow($, 'mobile', row({ isRunning: true }))
    expect(await ui.keepsBeneath()).toBe(true)
    expect(textsOf(await ui.drawn())).toEqual([])
  })

  test('keeps the usual row for a failed, interrupted or unreadable call', async ($, on) => {
    worldOf(on)
    await start($)
    const calls = [
      row({ isErrored: true }),
      row({ isInterrupted: true }),
      row({ isInterrupted: true, isRunning: true }),
      row({ isErrored: true, isRunning: true }),
      row({ input: { title: 'Retention' } }),
      row({ input: 'checked' }),
      row({ input: { checked: 3 } }),
    ]
    for (const [n, props] of calls.entries()) {
      const ui = await mountRow($, 'terminal', {
        ...props,
        tool_use_id: `t${n}`,
      })
      expect(await ui.keepsBeneath()).toBe(true)
      expect(textsOf(await ui.drawn())).not.toEqual(
        expect.arrayContaining([HEADINGS[0]]),
      )
      await ui.unmount()
    }
  })

  test("leaves other tools' rows alone", async ($, on) => {
    worldOf(on)
    await start($)
    const ui = await mountRow($, 'terminal', row({ tool: 'Read' }))
    expect(await ui.keepsBeneath()).toBe(true)
  })
})

describe('the acknowledgement under the cards', () => {
  const result = (change: Record<string, unknown> = {}) => ({
    tool_use_id: 'toolu_1',
    tool: TOOL,
    output: 'Shown to the person as cards.',
    isErrored: false,
    ...change,
  })

  test('is hidden, on every surface', async ($, on) => {
    worldOf(on)
    await start($)
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({
        plugin: 'evidence',
        surface,
        component: 'ToolResult',
        props: result(),
      })
      expect(await ui.keepsBeneath()).toBe(false)
      expect(textsOf(await ui.drawn())).toEqual([])
      await ui.unmount()
    }
  })

  test('shows an error, on every surface', async ($, on) => {
    worldOf(on)
    await start($)
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({
        plugin: 'evidence',
        surface,
        component: 'ToolResult',
        props: result({ isErrored: true }),
      })
      expect(await ui.keepsBeneath()).toBe(true)
      await ui.unmount()
    }
  })

  test("leaves other tools' results alone", async ($, on) => {
    worldOf(on)
    await start($)
    const ui = await $.ui.mount({
      plugin: 'evidence',
      surface: 'terminal',
      component: 'ToolResult',
      props: result({ tool: 'Read' }),
    })
    expect(await ui.keepsBeneath()).toBe(true)
  })
})

describe('the instruction in the system prompt', () => {
  test("is added after Claude Code's own where the request offers the tool, the same each time", async ($, on) => {
    worldOf(on)
    await start($)
    const tools = ['Read', TOOL]
    const first = await compose($, tools)
    expect(first.sections).toEqual([...ENGINE_SECTIONS, SECTION])
    expect(await compose($, tools)).toEqual(first)
    await $.turn.start({ text: 'go', turnId: 't1' })
    await reminders($, ['Read', 'Read', 'Read'])
    expect(await compose($, tools)).toEqual(first)
    await $.tool.call({ tool: TOOL, ...INPUT })
    expect(await compose($, tools)).toEqual(first)
    await $.turn.start({ text: 'again', turnId: 't2' })
    expect(await compose($, tools)).toEqual(first)
  })

  test('is left out where the tool is not offered, as for a subagent', async ($, on) => {
    worldOf(on)
    await start($)
    expect((await compose($, ['Read', 'Bash'])).sections).toEqual(
      ENGINE_SECTIONS,
    )
  })
})

describe('the reminder', () => {
  test("rides on the turn's third gathering call, once", async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'how is logging set up?', turnId: 't1' })
    expect(
      await reminders($, [
        'Read',
        'Edit',
        'LSP',
        'Bash',
        'Read',
        'Read',
        'Read',
      ]),
    ).toEqual([false, false, false, false, true, false, false])
  })

  test('counts failed calls too', async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    expect(
      await reminders($, ['Read', 'Read', 'Bash'], { isFailed: true }),
    ).toEqual([false, false, true])
  })

  test('keeps what the other hooks answered', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    heard.afterCall = OTHERS
    await reminders($, ['Read', 'Read'])
    expect(await ended($, 'Read')).toEqual({
      ...OTHERS,
      additionalContext: [...OTHERS.additionalContext, REMINDER],
    })
    const { updatedToolOutput, updatedMCPToolOutput, ...failed } = OTHERS
    void updatedToolOutput
    void updatedMCPToolOutput
    heard.afterCall = failed
    await $.turn.start({ text: 'again', turnId: 't2' })
    await reminders($, ['Read', 'Read'], { isFailed: true })
    expect(await ended($, 'Read', { isFailed: true })).toEqual({
      ...failed,
      additionalContext: [...failed.additionalContext, REMINDER],
    })
    heard.afterCall = { additionalContext: [] }
    await $.turn.start({ text: 'once more', turnId: 't3' })
    await reminders($, ['Read', 'Read'])
    expect(await ended($, 'Read')).toEqual({ additionalContext: [REMINDER] })
  })

  test('counts successes and failures together, once, even when calls end together', async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    expect(await reminders($, ['Read', 'Read'])).toEqual([false, false])
    expect(await reminders($, ['Bash', 'Bash'], { isFailed: true })).toEqual([
      true,
      false,
    ])
    await $.turn.start({ text: 'again', turnId: 't2' })
    const together = (await Promise.all(
      ['Read', 'Grep', 'Bash', 'Read'].map(tool => ended($, tool)),
    )) as { additionalContext?: string[] }[]
    expect(
      together.filter(answer => answer.additionalContext?.includes(REMINDER)),
    ).toHaveLength(1)
  })

  test('is not given once the cards were shown that turn', async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    await reminders($, ['Read'])
    await $.tool.call({ tool: TOOL, ...INPUT })
    expect(await reminders($, ['Read', 'Read', 'Read'])).toEqual([
      false,
      false,
      false,
    ])
  })

  test('a call that drew no cards does not spend it', async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    await $.tool.call({ tool: TOOL, title: 'Retention', checked: ' ' })
    expect(await reminders($, ['Read', 'Read', 'Read'])).toEqual([
      false,
      false,
      true,
    ])
  })

  test("leaves a subagent's calls and turns out of the count", async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    expect(await reminders($, ['Agent'])).toEqual([false])
    await $.turn.start({ text: 'look', turnId: 't2', agentId: 'a1' })
    expect(
      await reminders($, ['Read', 'Read', 'Read'], { agentId: 'a1' }),
    ).toEqual([false, false, false])
    expect(await reminders($, ['Read'])).toEqual([false])
    await $.turn.start({ text: 'more', turnId: 't3', agentId: 'a1' })
    expect(await reminders($, ['Grep'])).toEqual([true])
  })

  test('starts over with each turn', async ($, on) => {
    worldOf(on)
    await start($)
    await $.turn.start({ text: 'go', turnId: 't1' })
    expect(await reminders($, ['Read', 'Read', 'Read'])).toEqual([
      false,
      false,
      true,
    ])
    await $.turn.start({ text: 'again', turnId: 't2' })
    expect(await reminders($, ['Read', 'Read', 'Read'])).toEqual([
      false,
      false,
      true,
    ])
    await $.turn.start({ text: 'once more', turnId: 't3' })
    await reminders($, ['Read', 'Read'])
    await $.turn.start({ text: 'and again', turnId: 't4' })
    expect(await reminders($, ['Read', 'Read'])).toEqual([false, false])
  })
})

describe('/evidence', () => {
  test('shows one line, hands Claude the request hidden, and asks once the command has ended', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(await evidence($, '')).toMatchObject({
      text: 'Asked for the evidence cards.',
      isTextDisplayOnly: true,
      context: [REQUEST],
    })
    expect(heard.submits).toEqual([])
    await heard.clock.settle()
    expect(heard.submits).toEqual([
      {
        text: 'Show the evidence cards for the last answer.',
        origin: expect.objectContaining({ kind: 'plugin', name: 'evidence' }),
      },
    ])
  })

  test('leaves other commands to Claude Code, asking nothing', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(
      await $.command.run({
        command: 'help',
        args: '',
        origin: { kind: 'composer' },
        presentation: { isFullscreen: true, columns: 100 },
      } as never),
    ).toMatchObject({ text: 'Claude Code ran /help' })
    await heard.clock.settle()
    expect(heard.submits).toEqual([])
  })

  test('blank text asks for the last answer, in the request and the prompt', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(await evidence($, ' \t\n ')).toMatchObject({
      context: [REQUEST],
    })
    await heard.clock.settle()
    expect(heard.submits).toEqual([
      expect.objectContaining({
        text: 'Show the evidence cards for the last answer.',
      }),
    ])
  })

  test('with text, asks for the answer it describes, and the prompt repeats the text', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    expect(await evidence($, '  the answer about\n caching ')).toMatchObject({
      text: 'Asked for the evidence cards.',
      isTextDisplayOnly: true,
      context: [`${DESCRIBED}\nWhich answer: the answer about caching`],
    })
    await heard.clock.settle()
    expect(heard.submits).toEqual([
      {
        text: 'Show the evidence cards for: the answer about caching',
        origin: expect.objectContaining({ kind: 'plugin', name: 'evidence' }),
      },
    ])
  })

  test('a prompt that cannot be sent is logged', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    heard.isSubmitBroken = true
    await evidence($, '')
    await heard.clock.settle()
    expect(heard.debug).toEqual([
      expect.stringMatching(/^could not ask for the cards: /),
    ])
  })
})

describe('what the mod leaves behind', () => {
  test('no model call, nothing stored, no session state', async ($, on) => {
    const heard = worldOf(on)
    await start($)
    await compose($, [TOOL])
    await $.turn.start({ text: 'go', turnId: 't1' })
    await reminders($, ['Read', 'Read', 'Read'])
    await $.tool.call({ tool: TOOL, ...INPUT })
    const ui = await mountRow($, 'terminal', row())
    await ui.drawn()
    await evidence($, 'the answer about caching')
    await heard.clock.settle()
    expect(heard.footprint).toEqual([])
  })
})
