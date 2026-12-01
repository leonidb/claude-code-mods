import { describe, expect, test } from 'bun:test'

import manifest from '../../.claude-plugin/plugin.json' with { type: 'json' }
import { MOD_NAME } from '../../hooks/logic'

describe('the manifest', () => {
  // No settings, so no settings screen on install.
  test('declares no settings', () => {
    expect(Object.keys(manifest)).not.toContain('userConfig')
  })

  test('says what the mod shows, in one line', () => {
    expect(manifest.description).toBe(
      "Shows what an answer rests on in three cards: what Claude checked, what it inferred, and what it didn't check.",
    )
  })

  test('names the mod as its tool does', () => {
    expect(manifest.name).toBe(MOD_NAME)
  })
})
