// Actividades de eXeLearning (src/.vitepress/actividades-exe.ts): la caja que deja EduPress Studio se cambia por la
// actividad, y lo que trae el proyecto no se publica como página ni como fichero suelto de la web.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import container from 'markdown-it-container'
import { createMarkdownRenderer, disposeMdItInstance } from 'vitepress'
import { actividadesExe, leerMotor } from '../src/.vitepress/actividades-exe.ts'

const VITEPRESS = fileURLToPath(new URL('../src/.vitepress', import.meta.url))
const ofuscar = (texto) => escape(Array.from(texto, (c) => String.fromCharCode(c.charCodeAt(0) ^ 146)).join(''))
const juego = (datos) => `<div class="juego-IDevice"><div class="juego-DataGame js-hidden">${ofuscar(datos)}</div></div>`
const caja = (id, titulo = 'Actividad de eXeLearning: Adivina') =>
  `Antes\n\n::: warning-box ${titulo}\nTexto de la caja.\n\n<!-- exe:${id} -->\n:::\n\nDespués\n`

let carpeta
let n = 0
before(() => {
  carpeta = mkdtempSync(join(tmpdir(), 'exe-'))
  mkdirSync(join(carpeta, 'config/exe'), { recursive: true })
  cpSync(join(VITEPRESS, 'exe'), join(carpeta, 'exe'), { recursive: true })
})
after(() => rmSync(carpeta, { recursive: true, force: true }))

function guardar(datos) {
  const id = (++n).toString(16).padStart(12, '0')
  const actividad = { version: 1, type: 'guess', html: '<p>Hola</p>', json: null, images: {}, files: {}, ...datos }
  writeFileSync(join(carpeta, `config/exe/${id}.json`), typeof datos === 'string' ? datos : JSON.stringify(actividad))
  return id
}
async function curso(lang = 'es-ES') {
  const exe = actividadesExe({ vitepress: carpeta, base: '/curso/', lang })
  const md = await createMarkdownRenderer(carpeta, { config: (it) => { it.use(container, 'warning-box').use(exe.markdown) } }, '/curso/', { warn() {}, info() {}, error() {} })
  disposeMdItInstance()
  const compilar = () => {
    const salida = mkdtempSync(join(carpeta, 'dist-'))
    exe.alCompilar(salida)
    return salida
  }
  return { md, compilar }
}
const pagina = (salida, id) => JSON.parse(readFileSync(join(salida, `exe/${id}.json`), 'utf8')).html

describe('la caja de una actividad', () => {
  test('se cambia por el componente, y lo de alrededor se queda', async () => {
    const id = guardar({})
    const html = await (await curso()).md.render(caja(id, 'Actividad de eXeLearning: "Rosco" <b>'))
    assert.match(html, new RegExp(`<ExeActividad id="${id}" titulo="Actividad de eXeLearning: &quot;Rosco&quot; &lt;b&gt;" />`))
    assert.match(html, /Antes[\s\S]*Después/)
    assert.doesNotMatch(html, /Texto de la caja/)
  })

  const quedan = {
    'sin fichero de datos': () => 'ffffffffffff',
    'con datos que no son JSON': () => guardar('{'),
    'con otra versión del formato': () => guardar({ version: 2 }),
    'de un tipo que no lleva el motor': () => guardar({ type: 'progress-report' }),
    'con un tipo que se sale de la carpeta': () => guardar({ type: '../../config' }),
    'de GeoGebra': () => guardar({ type: 'geogebra-activity', html: '<a href="https://www.geogebra.org/m/x">x</a>' }),
    'que es un vídeo de YouTube, ofuscado': () => guardar({ type: 'quick-questions-video', html: juego('{"url":"https://youtu.be/z9yBJ9GXhpY"}') }),
  }
  for (const [caso, crear] of Object.entries(quedan)) {
    test(`${caso}: se queda`, async () => {
      const { md, compilar } = await curso()
      const html = md.render(caja(crear()))
      assert.match(html, /Texto de la caja/)
      assert.doesNotMatch(html, /ExeActividad/)
      assert.deepEqual(readdirSync(compilar()), [], 'no se publica nada')
    })
  }

  test('una caja corriente no se toca', async () => {
    assert.match((await curso()).md.render('::: warning-box Ojo\nCuidado.\n:::\n'), /Cuidado/)
  })
})

describe('lo que se publica', () => {
  test('solo las actividades que salen en alguna página, y solo los ficheros del motor que usan', async () => {
    guardar({ type: 'trivial' })
    const id = guardar({ html: juego('{"a":1}') })
    const { md, compilar } = await curso()
    md.render(caja(id))
    const salida = compilar()
    assert.deepEqual(readdirSync(join(salida, 'exe')).sort(), [`${id}.json`, 'motor'])
    assert.deepEqual(readdirSync(join(salida, 'exe/motor/idevices')), ['guess'])
    assert.ok(!existsSync(join(salida, 'exe/motor/libs/exe_math')), 'sin fórmulas no hace falta MathJax')
    assert.match(readFileSync(join(salida, 'exe/motor/LICENSE'), 'utf8'), /GNU AFFERO GENERAL PUBLIC LICENSE/)
    for (const [, fichero] of pagina(salida, id).matchAll(/(?:script src|stylesheet" href)="([^"]+)"/g)) {
      assert.ok(existsSync(join(salida, 'exe/motor', fichero)), `falta ${fichero}`)
    }
  })

  test('las fórmulas ofuscadas de un juego llevan MathJax', async () => {
    const id = guardar({ html: juego(String.raw`{"q":"\\(x^2\\)"}`) })
    const { md, compilar } = await curso()
    md.render(caja(id))
    assert.ok(existsSync(join(compilar(), 'exe/motor/libs/exe_math/tex-mml-svg.js')))
  })

  test('las imágenes son las del curso; los SVG y los sonidos van dentro, sin fichero propio', async () => {
    const id = guardar({
      html: '<img src="{{context_path}}/a//foto.png"><img src="{{context_path}}/content/resources/b.svg"><img src="{{context_path}}/c.png"><img src="{{context_path}}/d.png">',
      images: { 'a/foto.png': '/img/studio/foto-1.png', 'c.png': 'https://malo.example/c.png' },
      files: { 'b.svg': 'PHN2Zz4=' },
    })
    const { md, compilar } = await curso()
    md.render(caja(id))
    const html = pagina(compilar(), id)
    assert.match(html, /src="%RAIZ%img\/studio\/foto-1\.png"/)
    assert.match(html, /src="data:image\/svg\+xml;base64,PHN2Zz4="/)
    assert.equal(html.match(/%RAIZ%exe\/falta/g).length, 2)
    assert.doesNotMatch(html, /malo\.example|context_path/)
  })

  test('los datos de una actividad con JSON no se salen de su atributo', async () => {
    const id = guardar({ type: 'trueorfalse', json: { pregunta: '"><script>alert(1)</script>' } })
    const { md, compilar } = await curso()
    md.render(caja(id))
    const html = pagina(compilar(), id)
    assert.doesNotMatch(html, /<script>alert/)
    assert.match(html, /data-idevice-json-data="\{&quot;pregunta&quot;/)
  })

  test('los textos del motor van en el idioma del curso', async () => {
    const id = guardar({})
    const textos = async (lang) => {
      const { md, compilar } = await curso(lang)
      md.render(caja(id))
      return readFileSync(join(compilar(), 'exe/motor/libs/common_i18n.js'), 'utf8')
    }
    assert.match(await textos('es-ES'), /"previous": "Anterior"/)
    assert.match(await textos('en'), /"previous": "Previous"/)
    assert.equal(await textos('xx'), await textos('es'))
  })
})

test('el marco no comparte origen con la web del curso', () => {
  const componente = readFileSync(join(VITEPRESS, 'theme/components/content/ExeActividad.vue'), 'utf8')
  const sandbox = componente.match(/\bsandbox="([^"]+)"/)[1].split(' ')
  assert.ok(sandbox.includes('allow-scripts'))
  assert.ok(!sandbox.includes('allow-same-origin') && !sandbox.some((permiso) => permiso.startsWith('allow-top-navigation')))
})

test('el motor trae todos los ficheros que dice su índice', () => {
  const { version, tipos, ficheros } = leerMotor(join(VITEPRESS, 'exe/motor.tar.gz'))
  assert.equal(version, 'v4.0.6')
  for (const [tipo, { js, css, plantilla }] of Object.entries(tipos)) {
    for (const fichero of [...js, ...css, ...(plantilla ? [plantilla] : [])]) assert.ok(ficheros.has(`idevices/${tipo}/${fichero}`), `${tipo}/${fichero}`)
  }
})
