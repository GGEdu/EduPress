// Menús de navegación: cada enlace interno del sitio tiene su página, y el menú de unidades
// acumulativo no se rompe por un enlace externo al principio de la unidad.
import { before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolveConfig } from 'vitepress'
import { construirUnitNavbars } from '../src/.vitepress/unitHelpers.ts'

const RAIZ = fileURLToPath(new URL('../src', import.meta.url))

/** Todos los `link` interiores (que empiezan por /) de un menú o barra lateral, en cualquier nivel. */
function enlacesInternos(valor, salida = []) {
  if (Array.isArray(valor)) valor.forEach((v) => enlacesInternos(v, salida))
  else if (valor && typeof valor === 'object') {
    for (const [clave, v] of Object.entries(valor)) {
      if (clave === 'link' && typeof v === 'string' && v.startsWith('/') && !v.includes('://')) salida.push(v)
      else enlacesInternos(v, salida)
    }
  }
  return salida
}

/** ¿Existe la página de esta ruta? VitePress la sirve desde .md o desde carpeta/index.md. */
function existePagina(ruta) {
  const limpia = ruta.split(/[?#]/)[0].replace(/\.html$/, '').replace(/\/$/, '')
  const base = limpia === '' ? '/index' : limpia
  return existsSync(`${RAIZ}${base}.md`) || existsSync(`${RAIZ}${base}/index.md`) || existsSync(`${RAIZ}${base}/index.html`) || existsSync(`${RAIZ}${base}.html`)
}

describe('menús del sitio', () => {
  let tema

  before(async () => {
    const config = await resolveConfig(RAIZ, 'build', 'production')
    tema = config.site.themeConfig
  })

  test('cada enlace interno de los menús lleva a una página', () => {
    const enlaces = [...new Set([...enlacesInternos(tema.nav), ...enlacesInternos(tema.sidebar), ...enlacesInternos(tema.unitNavbars)])]
    assert.ok(enlaces.length > 0, 'el sitio debería tener enlaces internos')
    const rotos = enlaces.filter((e) => !existePagina(e))
    assert.deepEqual(rotos, [], `enlaces sin página: ${rotos.join(', ')}`)
  })
})

describe('menú de unidades acumulativo', () => {
  const unidad = (id, code, sidebar) => ({ id, code, title: id, fullTitle: id, icon: '📘', navbar: [], sidebar })
  const datos = { unitMenu: { mode: 'cumulative', label: 'Sesiones' } }

  test('un enlace externo al principio no cambia la página del desplegable', () => {
    const unidades = {
      root: unidad('root', 'root', []),
      uno: unidad('uno', 'ud1', [{ text: 'Aula', link: 'https://aula.example/' }, { text: 'Tema', link: '/tema-1' }]),
      dos: unidad('dos', 'ud2', [{ text: 'Tema', link: '/tema-2' }]),
    }
    const menu = construirUnitNavbars(datos, unidades, undefined)
    const enlaces = menu.ud2[0].items.map((i) => i.link)
    assert.deepEqual(enlaces, ['/ud1/tema-1', '/ud2/tema-2'])
  })

  test('una unidad sin icono sale solo con su nombre', () => {
    const { icon, ...sinIcono } = unidad('uno', 'ud1', [{ text: 'Tema', link: '/tema-1' }])
    const unidades = {
      root: unidad('root', 'root', []),
      uno: sinIcono,
      dos: unidad('dos', 'ud2', [{ text: 'Tema', link: '/tema-2' }]),
    }
    const menu = construirUnitNavbars(datos, unidades, undefined)
    assert.deepEqual(menu.ud2[0].items.map((i) => i.text), ['uno', '📘 dos'])
  })

  test('si la unidad solo tiene enlaces externos, apunta a su portada', () => {
    const unidades = {
      root: unidad('root', 'root', []),
      uno: unidad('uno', 'ud1', [{ text: 'Aula', link: 'https://aula.example/' }]),
      dos: unidad('dos', 'ud2', [{ text: 'Tema', link: '/tema-2' }]),
    }
    const menu = construirUnitNavbars(datos, unidades, undefined)
    assert.equal(menu.ud2[0].items[0].link, '/ud1/')
  })
})
