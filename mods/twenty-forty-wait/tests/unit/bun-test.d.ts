// Types `bun:test` as the Claude Code test kit, so tsc checks the specs
// without a package.json and they use only matchers both runners have.
declare module 'bun:test' {
  export { describe, expect, test } from 'claude-code/testing'
}

// For checkers that don't read JSON modules.
declare module '*/plugin.json' {
  const manifest: Record<string, unknown>
  export default manifest
}
