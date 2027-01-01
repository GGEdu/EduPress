import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conEmoji, usaEmojis } from '../src/.vitepress/emojis.ts'

test('los emojis del diseño salen salvo que el curso ponga emojis: false', () => {
  assert.equal(usaEmojis({}), true) // un project.ts de antes de la opción
  assert.equal(usaEmojis({ emojis: true }), true)
  assert.equal(usaEmojis({ emojis: false }), false)
  assert.equal(conEmoji({}, '🏠', 'Inicio'), '🏠 Inicio')
  assert.equal(conEmoji({ emojis: false }, '🏠', 'Inicio'), 'Inicio')
})
