import type { ClassicResultOf, Register } from 'claude-code'

import { cardsTree, mobileTree, terminalTree } from './cards'
import type { CardElements } from './cards'
import {
  CARD_TOOL,
  COMMAND,
  COMMAND_LINE,
  REMINDER,
  SECTION,
  TOOL_DESCRIPTION,
  TOOL_SCHEMA,
  TURN_START,
  ackText,
  afterCards,
  afterTool,
  cardFallback,
  denyText,
  offerFallback,
  parseCards,
  promptLine,
  requestText,
} from './logic'
import type { Reminder } from './logic'

/**
 * Registers the card tool (main conversation only) and `/evidence`, adds the
 * system prompt section, draws a call's row as the cards, and adds a
 * reminder to the turn's third gathering call.
 */
export const register: Register = on => {
  // Updated synchronously, so calls that end together are each counted.
  let reminder: Reminder = TURN_START

  // Appends the reminder when due, keeping what other hooks answered.
  const reminded = <A extends { additionalContext?: string[] }>(
    answer: A,
    tool: string,
    agentId: string | undefined,
  ): A => {
    const step = afterTool(reminder, tool, agentId !== undefined)
    reminder = step.reminder
    if (!step.isDue) return answer
    return {
      ...answer,
      additionalContext: [...(answer.additionalContext ?? []), REMINDER],
    }
  }

  // The tool and the command register independently.
  on('session.start', async ($, e, next) => {
    const refused = (what: string) => (error: unknown) => {
      $.ui.log(`could not offer ${what}: ${String(error)}`, { to: 'debug' })
    }
    await $.tool
      .register({
        name: 'card',
        description: TOOL_DESCRIPTION,
        inputSchema: TOOL_SCHEMA,
        isDeferred: false,
      })
      .catch(refused('the tool'))
    await $.command
      .register({
        name: 'evidence',
        description: COMMAND.description,
        argumentHint: COMMAND.argumentHint,
      })
      .catch(refused('/evidence'))
    return next(e)
  }).catch(($, e, next) => next(e))

  // Subagents report in text, so they never get the tool.
  on('tool.offer', { tool: 'mcp__evidence__card' }, ($, e, next) =>
    e.agentId === undefined ? next(e) : { isOffered: false },
  ).catch(($, e) => offerFallback(e.agentId))

  // Answered here, without `next`, so it never asks for permission.
  on('tool.call', { tool: 'mcp__evidence__card' }, ($, e) => {
    const parsed = parseCards(e)
    if ('error' in parsed) return { deny: denyText(parsed.error) }
    if (e.agentId === undefined) reminder = afterCards(reminder)
    return { result: ackText(parsed.cards) }
  }).catch(() => cardFallback())

  // Shows one line and passes the request as hidden context. The prompt is
  // sent after the hook returns, since it waits for the session to go idle.
  on('command.run', { command: 'evidence' }, ($, e) => {
    $.clock.after(0, () => {
      void $.prompt
        .submit({ text: promptLine(e.args) })
        .catch((error: unknown) => {
          $.ui.log(`could not ask for the cards: ${String(error)}`, {
            to: 'debug',
          })
        })
    })
    return {
      text: COMMAND_LINE,
      isTextDisplayOnly: true,
      context: [requestText(e.args)],
    }
  }).catch(($, e, next) => next(e))

  // Only where the tool is offered, so never to a subagent.
  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    if (!e.tools.includes(CARD_TOOL)) return composed
    return { ...composed, sections: [...composed.sections, SECTION] }
  }).catch(($, e, next) => next(e))

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) reminder = TURN_START
    return next(e)
  }).catch(($, e, next) => next(e))

  // The reminder rides in the result of a finished or failed call.
  on('classic.PostToolUse', async ($, e, next) => {
    const answer: ClassicResultOf['classic.PostToolUse'] = await next(e)
    return reminded(answer, e.tool_name, e.agent_id)
  }).catch(($, e, next) => next(e))

  on('classic.PostToolUseFailure', async ($, e, next) => {
    const answer: ClassicResultOf['classic.PostToolUseFailure'] = await next(e)
    return reminded(answer, e.tool_name, e.agent_id)
  }).catch(($, e, next) => next(e))

  // Replaces the call's row with the cards, lined up with the transcript's text
  // on the terminal; on mobile, the row and the cards share one border.
  // Failed, interrupted or invalid calls keep their row.
  on(
    'ui.render',
    { component: 'ToolUse', props: { tool: 'mcp__evidence__card' } },
    async ($, e, next) => {
      const { isErrored, isInterrupted, isRunning, input } = e.props
      if (isErrored || isInterrupted) return next(e)
      const ui = $.ui.resolve(e) as CardElements
      const isMobile = e.surface === 'mobile'
      // A hook above may still refuse the call.
      if (isRunning) return isMobile ? next(e) : <ui.Box />
      const parsed = parseCards(input)
      if ('error' in parsed) return next(e)
      if (isMobile) return mobileTree(ui, await next(e), parsed.cards)
      return e.surface === 'terminal'
        ? terminalTree(ui, parsed.cards)
        : cardsTree(ui, parsed.cards)
    },
  ).catch(($, e, next) => next(e))

  // The result is for Claude only; errors still show.
  on(
    'ui.render',
    { component: 'ToolResult', props: { tool: 'mcp__evidence__card' } },
    ($, e, next) => {
      if (e.props.isErrored) return next(e)
      const { Box } = $.ui.resolve(e) as CardElements
      return <Box />
    },
  ).catch(($, e, next) => next(e))
}
