// Bloques `notas` del orador. Un bloque escrito mal no puede publicar su texto a la vista:
// o el build se para con un mensaje que dice dónde y cómo escribirlo, o no sale nada.
import { before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer, disposeMdItInstance, resolveConfig } from 'vitepress'

const RAIZ = fileURLToPath(new URL('../src', import.meta.url))
const SECRETO = 'RESPUESTA-SECRETA-123'

let md
const logger = { warn() {}, info() {}, error() {} }

before(async () => {
  const config = await resolveConfig(RAIZ, 'build', 'production')
  md = await createMarkdownRenderer(config.srcDir, config.markdown, config.site.base, logger)
  disposeMdItInstance()
})

const render = (texto) => md.render(texto, { relativePath: 'curso/tema.md' })

describe('bloques notas mal escritos', () => {
  const casos = [
    ['nombre con mayúscula', `::: Notas\n${SECRETO}\n:::\n`],
    ['nombre en singular', `::: nota\n${SECRETO}\n:::\n`],
    ['dos puntos al final del nombre', `::: notas:\n${SECRETO}\n:::\n`],
    ['bloque anidado con el mismo cierre', `::: notas\n::: tip\nVisible\n:::\n${SECRETO}\n:::\n`],
    ['sin cerrar', `::: notas\n${SECRETO}\n`],
  ]
  for (const [nombre, texto] of casos) {
    test(`${nombre}: el build se para y no publica el texto`, () => {
      let salida = null
      try {
        salida = render(texto)
      } catch (error) {
        assert.match(String(error.message), /tema\.md/, 'el mensaje dice en qué fichero')
        assert.match(String(error.message), /::: notas/, 'el mensaje dice cómo se escribe')
        return
      }
      assert.fail(`debería fallar; salió: ${salida}`)
    })
  }
})

describe('bloques que sí son válidos', () => {
  test('un contenedor normal sigue igual', () => {
    assert.match(render('::: info\nTexto visible\n:::\n'), /Texto visible/)
  })

  test('las notas en claro no salen en la página', () => {
    const salida = render(`::: notas\n${SECRETO}\n:::\n`)
    assert.doesNotMatch(salida, new RegExp(SECRETO))
  })
})
