// Empaqueta en src/.vitepress/exe/motor.tar.gz los ficheros de eXeLearning que hacen funcionar sus actividades.
//
//   node herramientas/empaquetar-motor-exe.mjs <carpeta con el código de eXeLearning> <etiqueta, p. ej. v4.0.6>
//
// Los ficheros se copian sin cambiar nada (AGPL-3.0-or-later): lo único propio es motor.json, el índice.
// El resultado es siempre el mismo para la misma versión: sin fechas ni dueños.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const [origen, version] = process.argv.slice(2)
if (!origen || !version) throw new Error('Uso: node herramientas/empaquetar-motor-exe.mjs <código de eXeLearning> <versión>')

/** Las actividades que admite el tema. Fuera: los textos (ya son Markdown) y lo que no funciona suelto (informes, descargas). */
const TIPOS = [
  'adaptative-quiz', 'az-quiz-game', 'beforeafter', 'challenge', 'checklist', 'classify', 'complete', 'crossword',
  'discover', 'dragdrop', 'electrical-circuits', 'flipcards', 'form', 'geogebra-activity', 'guess', 'hidden-image',
  'identify', 'interactive-video', 'map', 'mathematicaloperations', 'mathproblems', 'padlock', 'periodic-table',
  'puzzle', 'quick-questions', 'quick-questions-multiple-choice', 'quick-questions-video', 'relate', 'scrambled-list',
  'select-media-files', 'sort', 'trivial', 'trueorfalse', 'word-search',
]
const COMUNES = [
  'common.js', 'exe_export.js', 'exe_effects', 'exe_games', 'exe_highlighter', 'exe_lightbox', 'exe_math', 'exe_media',
  'exe_tooltips', 'i18n',
]
const LIBRERIAS = ['jquery', 'jquery-ui', 'bootstrap']

const ficheros = new Map()
const esPrueba = (nombre) => /\.(test|spec)\.m?js$|\.map$/.test(nombre)
function copiar(desde, hasta) {
  if (!existsSync(desde)) throw new Error(`No existe ${desde}`)
  for (const entrada of readdirSync(desde, { withFileTypes: true, recursive: true })) {
    const ruta = join(entrada.parentPath, entrada.name)
    if (entrada.isFile() && !esPrueba(entrada.name)) ficheros.set(`${hasta}/${relative(desde, ruta)}`, readFileSync(ruta))
  }
}

const publico = join(origen, 'public')
for (const nombre of COMUNES) {
  if (nombre.endsWith('.js')) ficheros.set(`libs/${nombre}`, readFileSync(join(publico, 'app/common', nombre)))
  else copiar(join(publico, 'app/common', nombre), `libs/${nombre}`)
}
for (const nombre of LIBRERIAS) copiar(join(publico, 'libs', nombre), `libs/${nombre}`)
ficheros.set('css/base.css', readFileSync(join(publico, 'style/workarea/base.css')))
copiar(join(publico, 'files/perm/themes/base/base/img'), 'theme/img')
ficheros.set('theme/style.css', readFileSync(join(publico, 'files/perm/themes/base/base/style.css')))

const indice = { version, tipos: {} }
for (const tipo of TIPOS) {
  const carpeta = join(publico, 'files/perm/idevices/base', tipo)
  copiar(join(carpeta, 'export'), `idevices/${tipo}`)
  const xml = readFileSync(join(carpeta, 'config.xml'), 'utf8')
  const etiqueta = (nombre) => xml.match(new RegExp(`<${nombre}>([^<]*)</${nombre}>`))?.[1].trim() ?? ''
  // El mismo orden que la exportación de eXeLearning: primero el fichero principal y luego el resto.
  const lista = (extension) =>
    readdirSync(join(carpeta, 'export'))
      .filter((f) => f.endsWith(extension) && !esPrueba(f))
      .sort((a, b) => (a === `${tipo}${extension}` ? -1 : b === `${tipo}${extension}` ? 1 : a.localeCompare(b)))
  const plantilla = etiqueta('export-template-filename')
  indice.tipos[tipo] = {
    json: etiqueta('component-type') === 'json',
    ...(plantilla ? { plantilla } : {}),
    js: lista('.js'),
    css: lista('.css'),
  }
}

for (const nombre of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) ficheros.set(nombre, readFileSync(join(origen, nombre)))
ficheros.set('LICENCIAS-DE-LIBRERIAS.md', readFileSync(join(publico, 'libs/LICENSES.md')))
ficheros.set('motor.json', Buffer.from(`${JSON.stringify(indice, null, 1)}\n`))

/** Una entrada de tar (ustar), sin fecha ni dueño. */
function entrada(nombre, datos) {
  const cabecera = Buffer.alloc(512)
  let prefijo = ''
  let corto = nombre
  if (Buffer.byteLength(nombre) > 100) {
    const corte = nombre.indexOf('/', nombre.length - 101)
    prefijo = nombre.slice(0, corte)
    corto = nombre.slice(corte + 1)
  }
  if (Buffer.byteLength(corto) > 100 || Buffer.byteLength(prefijo) > 155) throw new Error(`Nombre demasiado largo: ${nombre}`)
  cabecera.write(corto, 0)
  cabecera.write('0000644\0', 100)
  cabecera.write('0000000\0', 108)
  cabecera.write('0000000\0', 116)
  cabecera.write(`${datos.length.toString(8).padStart(11, '0')}\0`, 124)
  cabecera.write('00000000000\0', 136)
  cabecera.write('        ', 148)
  cabecera.write('0', 156)
  cabecera.write('ustar\x0000', 257, 'latin1')
  cabecera.write(prefijo, 345)
  const suma = cabecera.reduce((total, byte) => total + byte, 0)
  cabecera.write(`${suma.toString(8).padStart(6, '0')}\0 `, 148)
  return [cabecera, datos, Buffer.alloc((512 - (datos.length % 512)) % 512)]
}

const tar = Buffer.concat([
  ...[...ficheros].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([nombre, datos]) => entrada(nombre, datos)),
  Buffer.alloc(1024),
])
const paquete = gzipSync(tar, { level: 9 })
const destino = fileURLToPath(new URL('../src/.vitepress/exe/motor.tar.gz', import.meta.url))
writeFileSync(destino, paquete)
console.log(`${ficheros.size} ficheros, ${(paquete.length / 1e6).toFixed(2)} MB, sha256 ${createHash('sha256').update(paquete).digest('hex')}`)
