import type { ElementTable, RenderElement } from 'claude-code'

import { LOOKS, kindsOf } from './logic'
import type { Cards, Kind } from './logic'

/** Elements every surface has. */
export type CardElements = Pick<
  ElementTable<'terminal'>,
  'Box' | 'Text' | 'Markdown'
>

/** The title, if any, then one bordered card per kind. */
export function cardsTree(ui: CardElements, cards: Cards): RenderElement {
  const { Box, Text } = ui
  const rows = [
    ...(cards.title !== undefined
      ? [<Text weight="semibold">{cards.title}</Text>]
      : []),
    ...kindsOf(cards).map(kind => cardTree(ui, kind, cards[kind] ?? '')),
  ]
  return <Box flexDirection="column">{rows}</Box>
}

/**
 * The cards a line below what comes before and two columns in, where the
 * terminal transcript's text starts after its `⏺`.
 */
export function terminalTree(ui: CardElements, cards: Cards): RenderElement {
  const { Box } = ui
  return (
    <Box flexDirection="column" marginTop={1} paddingLeft={2}>
      {cardsTree(ui, cards)}
    </Box>
  )
}

/** The row and the cards in one border: the mobile app draws it as a card. */
export function mobileTree(
  ui: CardElements,
  row: RenderElement,
  cards: Cards,
): RenderElement {
  const { Box } = ui
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor="subtle"
      gap={1}
    >
      {row}
      {cardsTree(ui, cards)}
    </Box>
  )
}

// Heading and border in the kind's colour, the text in the default colour.
function cardTree(ui: CardElements, kind: Kind, text: string): RenderElement {
  const { Box, Text, Markdown } = ui
  const { label, mark, color } = LOOKS[kind]
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={color}
      paddingX={1}
    >
      <Text color={color} weight="semibold">
        {`${mark} ${label}`}
      </Text>
      <Markdown text={text} />
    </Box>
  )
}
