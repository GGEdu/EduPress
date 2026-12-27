// Contraste de los textos del tema: en las seis paletas, el color de marca y el texto secundario
// llegan a 4,5:1 sobre los fondos donde se leen, y una paleta antigua (sin brandTextAccessible) también.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { fondosDeColor, razonDeContraste, sobreFondo, textosSobreColor, tonoLegible } from '../src/.vitepress/config/contraste.ts'
import { COLORS as P0 } from '../src/.vitepress/config/colors-0-coral-pizarra.ts'
import { COLORS as P1 } from '../src/.vitepress/config/colors-1-navy-naranja.ts'
import { COLORS as P2 } from '../src/.vitepress/config/colors-2-purpura-esmeralda.ts'
import { COLORS as P3 } from '../src/.vitepress/config/colors-3-pizarra-teal.ts'
import { COLORS as P4 } from '../src/.vitepress/config/colors-4-tierra-ambar.ts'
import { COLORS as P5 } from '../src/.vitepress/config/colors-5-azul-coral.ts'

const PALETAS = { P0, P1, P2, P3, P4, P5 }

/** Los fondos claros y oscuros donde se leen los textos (como en config.mts). */
const fondosClaros = (l) => [l.bg, l.bgSoft, l.bgAlt, l.codeBg, '#FFFFFF']
const fondosOscuros = (d) => [d.bg, d.bgSoft, d.bgAlt, d.codeBg]
const minimo = (c, fondos) => Math.min(...fondos.map((f) => razonDeContraste(c, f)))

describe('razón de contraste', () => {
  test('blanco sobre negro es 21:1', () => {
    assert.equal(Math.round(razonDeContraste('#ffffff', '#000000')), 21)
  })
})

describe('sobreFondo', () => {
  test('mezcla un color semitransparente con lo que tiene detrás, y deja igual uno opaco', () => {
    assert.equal(sobreFondo('rgba(0, 0, 0, 0.5)', '#FFFFFF'), '#808080')
    assert.equal(sobreFondo('#123456', '#FFFFFF'), '#123456')
  })
})

describe('tonoLegible', () => {
  test('un color que ya llega se devuelve igual', () => {
    assert.equal(tonoLegible('#003366', ['#ffffff']), '#003366')
  })

  test('oscurece el coral hasta 4,5:1 sobre el gris más oscuro del tema, con su matiz', () => {
    const tono = tonoLegible('#ed6e51', ['#F5F5F5', '#EDEDEE', '#E5E5E6'])
    assert.ok(minimo(tono, ['#F5F5F5', '#EDEDEE', '#E5E5E6']) >= 4.5)
    assert.ok(tono.startsWith('#b') || tono.startsWith('#c'), `tono ${tono}`)
  })
})

describe('paletas del tema', () => {
  for (const [nombre, paleta] of Object.entries(PALETAS)) {
    test(`${nombre}: marca y texto secundario llegan a 4,5:1 en claro y en oscuro`, () => {
      const l = paleta.light
      const d = paleta.dark
      const marcaClaro = tonoLegible(l.brandTextAccessible ?? l.brand, fondosClaros(l))
      const marcaOscuro = tonoLegible(d.brand1, fondosOscuros(d), 4.5, 'aclarar')
      const text2Claro = tonoLegible(l.text2, fondosClaros(l))
      const text2Oscuro = tonoLegible(d.text2, fondosOscuros(d), 4.5, 'aclarar')
      assert.ok(minimo(marcaClaro, fondosClaros(l)) >= 4.5, `marca clara ${marcaClaro}`)
      assert.ok(minimo(marcaOscuro, fondosOscuros(d)) >= 4.5, `marca oscura ${marcaOscuro}`)
      assert.ok(minimo(text2Claro, fondosClaros(l)) >= 4.5, `texto secundario claro ${text2Claro}`)
      assert.ok(minimo(text2Oscuro, fondosOscuros(d)) >= 4.5, `texto secundario oscuro ${text2Oscuro}`)
    })
  }

  for (const [nombre, paleta] of Object.entries(PALETAS)) {
    test(`${nombre}: el texto sobre color de marca se lee en claro y en oscuro`, () => {
      for (const [tema, p] of Object.entries({ claro: paleta.light, oscuro: paleta.dark })) {
        const textos = textosSobreColor(p, paleta.light)
        for (const [variable, fondos] of Object.entries(fondosDeColor(p, paleta.light))) {
          const contraste = minimo(textos[variable], fondos)
          // Un degradado de claro a oscuro no siempre admite 4,5:1 en los dos extremos: nunca menos de 3:1.
          assert.ok(contraste >= (fondos.length > 1 ? 3 : 4.5), `${tema} ${variable} ${textos[variable]}: ${contraste.toFixed(2)}`)
        }
      }
    })
  }

  test('una paleta oscura lleva texto claro en el botón, y una clara, oscuro', () => {
    assert.equal(textosSobreColor(P2.light, P2.light)['--vp-button-brand-text'], '#FFFFFF')
    assert.equal(textosSobreColor(P0.light, P0.light)['--vp-button-brand-text'], '#222222')
  })

  test('una paleta antigua, sin brandTextAccessible, funciona con el color de marca', () => {
    const antigua = { ...P0.light }
    delete antigua.brandTextAccessible
    const tono = tonoLegible(antigua.brandTextAccessible ?? antigua.brand, fondosClaros(antigua))
    assert.ok(minimo(tono, fondosClaros(antigua)) >= 4.5)
  })
})
