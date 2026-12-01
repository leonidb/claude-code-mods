import { describe, expect, test } from 'bun:test'

import { cardsTree, mobileTree, terminalTree } from '../../hooks/cards'
import type { CardElements } from '../../hooks/cards'

// Elements that draw plain data.
Object.assign(globalThis, {
  h: (
    type: unknown,
    props: Record<string, unknown> | null,
    ...children: unknown[]
  ) => ({ type, props: props ?? {}, children: children.flat() }),
  Fragment: 'Fragment',
})

const UI = {
  Box: 'Box',
  Text: 'Text',
  Markdown: 'Markdown',
} as unknown as CardElements

// Border and heading in the kind's colour, the text uncoloured.
const card = (heading: string, color: string, text: string) => ({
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
      props: { color, weight: 'semibold' },
      children: [heading],
    },
    { type: 'Markdown', props: { text }, children: [] },
  ],
})

const CHECKED = card('✓ Checked', 'success', '- read `a.py`')
const INFERRED = card('~ Inferred', 'warning', '- assumed prod matches')
const UNCHECKED = card('? Not checked', 'error', '- the database: no access')

describe('the cards', () => {
  test('the title in semibold with no border, then the cards in their fixed order', () => {
    expect(
      cardsTree(UI, {
        unchecked: '- the database: no access',
        inferred: '- assumed prod matches',
        checked: '- read `a.py`',
        title: 'Retention',
      }),
    ).toEqual({
      type: 'Box',
      props: { flexDirection: 'column' },
      children: [
        {
          type: 'Text',
          props: { weight: 'semibold' },
          children: ['Retention'],
        },
        CHECKED,
        INFERRED,
        UNCHECKED,
      ],
    })
  })

  test('a card with nothing is left out, and no title draws no title row', () => {
    expect(
      cardsTree(UI, {
        checked: '- read `a.py`',
        unchecked: '- the database: no access',
      }),
    ).toEqual({
      type: 'Box',
      props: { flexDirection: 'column' },
      children: [CHECKED, UNCHECKED],
    })
    expect(cardsTree(UI, { inferred: '- assumed prod matches' })).toEqual({
      type: 'Box',
      props: { flexDirection: 'column' },
      children: [INFERRED],
    })
  })
})

describe('the cards on the terminal', () => {
  test("start a line down and two columns in, where the transcript's text starts", () => {
    const cards = { title: 'Retention', checked: '- read `a.py`' }
    expect(terminalTree(UI, cards)).toEqual({
      type: 'Box',
      props: { flexDirection: 'column', marginTop: 1, paddingLeft: 2 },
      children: [cardsTree(UI, cards)],
    })
  })
})

describe('the cards in the mobile app', () => {
  test("share one rounded border in a subtle colour with the call's row", () => {
    const row = { type: 'engine', ref: 1 }
    const cards = { title: 'Retention', checked: '- read `a.py`' }
    expect(mobileTree(UI, row as never, cards)).toEqual({
      type: 'Box',
      props: {
        flexDirection: 'column',
        borderStyle: 'round',
        borderColor: 'subtle',
        gap: 1,
      },
      children: [row, cardsTree(UI, cards)],
    })
  })
})
