// Opciones de cada curso (config/project.ts y config/dev-server.json, leídas en opciones.ts): lo que vale cada una si
// falta, y lo que cambia en la configuración del sitio. «Actualizar diseño» no toca config/, así que no se pierden.
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer, disposeMdItInstance, resolveConfig } from 'vitepress'
import { opcionesDelCurso } from '../src/.vitepress/opciones.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const temporales = []
after(() => temporales.forEach((d) => rmSync(d, { recursive: true, force: true })))

/** La configuración de un curso con este diseño, dos unidades y su project.ts cambiado. */
async function curso(cambiar, otros = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'edupress-curso-'))
  temporales.push(dir)
  cpSync(join(RAIZ, 'src/.vitepress'), join(dir, 'src/.vitepress'), { recursive: true, filter: (f) => !/\.vitepress\/(cache|dist)/.test(f) })
  symlinkSync(join(RAIZ, 'node_modules'), join(dir, 'node_modules'), 'dir')
  const project = join(dir, 'src/.vitepress/config/project.ts')
  writeFileSync(project, cambiar(readFileSync(project, 'utf8')))
  for (const [ruta, contenido] of Object.entries(otros)) writeFileSync(join(dir, 'src/.vitepress/config', ruta), contenido)
  const units = join(dir, 'src/.vitepress/config/units.json')
  const unidad = (id, title, icon) => ({ id, code: id, title, fullTitle: title, siteTitle: title, ...(icon ? { icon } : {}), navbar: [], sidebar: [] })
  writeFileSync(units, JSON.stringify({ formatVersion: 1, unitNavbars: {}, units: { root: unidad('root', 'Inicio'), ud1: unidad('ud1', 'Uno', '📘'), ud2: unidad('ud2', 'Dos') } }))
  writeFileSync(join(dir, 'src/index.md'), '# Inicio\n')
  mkdirSync(join(dir, 'src/public/datos'), { recursive: true })
  writeFileSync(join(dir, 'src/public/datos/LEEME.md'), '# No es una página\n')
  mkdirSync(join(dir, 'src/borradores'))
  writeFileSync(join(dir, 'src/borradores/idea.md'), '# Idea\n')
  const config = await resolveConfig(join(dir, 'src'), 'build', 'production')
  disposeMdItInstance()
  const md = await createMarkdownRenderer(config.srcDir, config.markdown, config.site.base, config.logger)
  return { config, md }
}

const menu = (config) => config.site.locales.root.themeConfig.nav.map((e) => e.text)

/** Quita del project.ts las opciones: un curso anterior a ellas. */
const sinOpciones = (texto) => texto.replace(/^  (math|emojis|srcExclude):.*\n/gm, '')
const con = (clave, valor) => (texto) => sinOpciones(texto).replace(/\n}\s*$/, `\n  ${clave}: ${valor},\n}\n`)

describe('opcionesDelCurso', () => {
  test('sin opciones, todo como siempre, y public/ nunca son páginas', () => {
    assert.deepEqual(opcionesDelCurso({}), { math: true, srcExclude: ['public/**'] })
  })

  test('lo que excluye el curso se suma a public/', () => {
    assert.deepEqual(opcionesDelCurso({ srcExclude: ['**/borradores/**'] }).srcExclude, ['public/**', '**/borradores/**'])
  })
})

describe('la configuración del sitio con las opciones del curso', () => {
  test('un project.ts anterior, sin ellas: fórmulas, emoji en «Inicio» y public/ fuera de las páginas', async () => {
    const { config, md } = await curso(sinOpciones)
    assert.match(md.render('Sea $x^2$.'), /<mjx-container v-pre /)
    assert.equal(config.vite.server, undefined)
    assert.deepEqual(menu(config), ['🏠 Inicio', '📘 Uno', 'Dos'])
    assert.deepEqual([...config.pages].sort(), ['borradores/idea.md', 'index.md'])
  })

  test('el copyright llega al pie del diseño y no al de VitePress, que lo repetiría', async () => {
    const { config } = await curso(sinOpciones)
    assert.match(config.site.themeConfig.copyright, /Copyright/)
    assert.equal(config.site.themeConfig.footer, undefined)
  })

  test('math: false deja cada `$` como está, también con dos en el mismo párrafo', async () => {
    const { md } = await curso(con('math', 'false'))
    const html = md.render('La variable $nombre pasa a $alumno y vale 5$.')
    assert.equal(html, '<p>La variable $nombre pasa a $alumno y vale 5$.</p>\n')
  })

  test('emojis: false quita el del menú', async () => {
    const { config } = await curso(con('emojis', 'false'))
    // El icono de una unidad lo pone el curso: se queda.
    assert.deepEqual(menu(config), ['Inicio', '📘 Uno', 'Dos'])
  })

  test('srcExclude del curso quita sus páginas', async () => {
    const { config } = await curso(con('srcExclude', "['**/borradores/**']"))
    assert.deepEqual(config.pages, ['index.md'])
  })

  test('dev-server.json llega a Vite y no a los datos que recibe el navegador', async () => {
    const { config } = await curso(sinOpciones, { 'dev-server.json': '{ "port": 5199, "allowedHosts": [".interno.example"] }' })
    assert.equal(config.vite.server.port, 5199)
    assert.doesNotMatch(JSON.stringify(config.site), /interno\.example/)
  })
})
