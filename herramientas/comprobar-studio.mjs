// Comprueba que la plantilla sigue encajando con EduPress Studio, que la lee directamente de `main`:
//   - con ella crea los cursos nuevos;
//   - de ella saca el diseño que lleva «Actualizar diseño» a los cursos que ya existen.
//
//   node herramientas/comprobar-studio.mjs                  las reglas y los tres sitios de prueba
//   node herramientas/comprobar-studio.mjs --sin-sitios     solo las reglas (un segundo)
//   node herramientas/comprobar-studio.mjs --base main      avisa, además, si el diseño cambia y VERSION no sube
//
// Las reglas son una copia de las de Studio: si allí cambia una, se cambia aquí. No está en tests/ a propósito: esas
// pruebas las heredan los cursos y corren al publicarlos, y esto solo tiene sentido en la plantilla.
import { spawnSync } from 'node:child_process'
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CONFIG = 'src/.vitepress/config'
const VERSION = 'src/.vitepress/theme/VERSION'
const DESPLIEGUE = '.github/workflows/deploy.yml'

/** El primer commit con el menú en units.json: la configuración más antigua que puede tener un curso de Studio. */
const PRIMER_FORMATO = 'b6c1bdd909a8daa9d1e77b7891b4edfb0c7893b1'

const { values: opciones } = parseArgs({ options: { 'sin-sitios': { type: 'boolean' }, base: { type: 'string' } } })

const fallos = []
const avisos = []
const enActions = process.env.GITHUB_ACTIONS === 'true'
const exigir = (condicion, fallo) => condicion || fallos.push(fallo)
const leer = (ruta, raiz = RAIZ) => readFileSync(join(raiz, ruta), 'utf8')
const git = (...args) => spawnSync('git', args, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

// ── El menú: units.json ─────────────────────────────────────────────────────

const NOMBRE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/
const esTexto = (valor) => typeof valor === 'string' && valor !== ''

function fallosDeEntradas(entradas, donde) {
  return entradas.flatMap((entrada, i) => {
    if (!esTexto(entrada?.text)) return [`la entrada ${i + 1} de ${donde} no tiene «text»`]
    const malas = []
    if (entrada.link != null && typeof entrada.link !== 'string') malas.push(`el «link» de «${entrada.text}» no es un texto`)
    if (entrada.folder != null && !NOMBRE.test(entrada.folder)) malas.push(`el «folder» de «${entrada.text}» no vale`)
    if (entrada.items == null) return malas
    if (!Array.isArray(entrada.items)) return [...malas, `«items» de «${entrada.text}» no es una lista`]
    return [...malas, ...fallosDeEntradas(entrada.items, `«${entrada.text}»`)]
  })
}

function fallosDelMenu(datos) {
  if (datos?.formatVersion !== 1) return ['«formatVersion» no es 1, y Studio no abre ningún otro formato']
  if (!datos.units?.root) return ['falta la unidad «root»']
  const malas = []
  const codigos = new Set()
  for (const [clave, unidad] of Object.entries(datos.units)) {
    for (const campo of ['id', 'code', 'title', 'fullTitle', 'siteTitle']) {
      if (!esTexto(unidad?.[campo])) malas.push(`a la unidad «${clave}» le falta «${campo}»`)
    }
    if (unidad?.icon !== undefined && typeof unidad.icon !== 'string') malas.push(`el «icon» de «${clave}» no es un texto`)
    if (unidad?.id !== clave) malas.push(`el «id» de la unidad «${clave}» no es igual que su clave`)
    if (esTexto(unidad?.code) && !NOMBRE.test(unidad.code)) malas.push(`el «code» de «${clave}» no vale`)
    if (codigos.has(unidad?.code)) malas.push(`el «code» «${unidad.code}» está repetido`)
    codigos.add(unidad?.code)
    for (const menu of ['navbar', 'sidebar']) {
      if (Array.isArray(unidad?.[menu])) malas.push(...fallosDeEntradas(unidad[menu], `«${menu}» de «${clave}»`))
      else malas.push(`«${menu}» de «${clave}» no es una lista`)
    }
  }
  if (datos.unitMenu !== undefined) {
    const { mode, label } = datos.unitMenu ?? {}
    if (!['all', 'cumulative'].includes(mode)) malas.push('«unitMenu.mode» no es «all» ni «cumulative»')
    if (label != null && (typeof label !== 'string' || [...label].length > 40)) malas.push('«unitMenu.label» pasa de 40 caracteres')
  }
  return malas
}

function comprobarMenu() {
  const ruta = `${CONFIG}/units.json`
  if (!existsSync(join(RAIZ, ruta))) return fallos.push(`${ruta}: no existe, y sin él Studio no puede crear cursos`)
  try {
    fallos.push(...fallosDelMenu(JSON.parse(leer(ruta))).map((fallo) => `${ruta}: ${fallo}`))
  } catch (error) {
    fallos.push(`${ruta}: no se puede leer (${error.message})`)
  }
}

// ── Lo que Studio cambia en project.ts, logos.ts y colors.ts ────────────────

const CADENA = String.raw`'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|` + '`(?:\\\\.|[^`\\\\])*`'

/** El código sin comentarios. Las cadenas se respetan: una dirección web lleva `//`. */
const sinComentarios = (codigo) =>
  codigo.replace(new RegExp(String.raw`(${CADENA})|//.*|/\*[\s\S]*?\*/`, 'g'), (_, cadena) => cadena ?? '')

function valorDelLiteral(literal) {
  if (literal === 'true' || literal === 'false') return literal === 'true'
  if (!/^['"`]/.test(literal)) return Number(literal)
  return literal.includes('${') ? undefined : literal.slice(1, -1).replace(/\\(.)/g, '$1')
}

/** Studio cambia el valor en el texto del fichero: tiene que estar escrito tal cual y no salir de una variable. */
function estaEscrito(codigo, clave, valor) {
  const literales = codigo.matchAll(new RegExp(String.raw`\b${clave}\s*:\s*(${CADENA}|-?\d+(?:\.\d+)?|true|false)`, 'g'))
  return [...literales].some(([, literal]) => valorDelLiteral(literal) === valor)
}

function comprobarAjustes(ruta, objeto, nombre, campos) {
  const codigo = sinComentarios(leer(ruta))
  const veces = codigo.match(new RegExp(String.raw`\bconst\s+${nombre}\s*(?::[^=]*)?=\s*\{`, 'g'))?.length ?? 0
  exigir(veces === 1, `${ruta}: Studio busca un único «const ${nombre} = {», y hay ${veces}`)
  for (const [campo, vale] of Object.entries(campos)) {
    const valor = campo.split('.').reduce((dentro, clave) => dentro?.[clave], objeto)
    if (valor === undefined) fallos.push(`${ruta}: falta «${campo}», que se cambia en los Ajustes de Studio`)
    else if (!vale(valor)) fallos.push(`${ruta}: «${campo}» tiene un valor que Studio no entiende (${JSON.stringify(valor)})`)
    else exigir(estaEscrito(codigo, campo.split('.').at(-1), valor), `${ruta}: «${campo}» no está escrito con su valor delante, y Studio no sabrá cambiarlo`)
  }
}

const texto = (valor) => typeof valor === 'string'
const siONo = (valor) => typeof valor === 'boolean'
const unoDe = (...valores) => (valor) => valores.includes(valor)

async function importar(ruta, raiz = RAIZ) {
  return import(pathToFileURL(join(raiz, ruta)).href)
}

async function comprobarConfiguracion() {
  const { PROJECT } = await importar(`${CONFIG}/project.ts`)
  comprobarAjustes(`${CONFIG}/project.ts`, PROJECT, 'PROJECT', {
    basePath: texto, description: texto, copyright: texto,
    'license.text': texto, 'license.url': texto, 'license.icon': texto,
    pdfExportMode: unoDe('image', 'text'), 'printWatermark.opacity': (valor) => typeof valor === 'number',
  })
  exigir(Array.isArray(PROJECT.socialLinks), `${CONFIG}/project.ts: «socialLinks» no es una lista`)

  const { LOGOS } = await importar(`${CONFIG}/logos.ts`)
  const logos = ['navbar', 'autor', 'gva', 'centro', 'footer']
  comprobarAjustes(`${CONFIG}/logos.ts`, LOGOS, 'LOGOS', {
    mode: unoDe('same', 'invert', 'separate'),
    ...Object.fromEntries(logos.map((logo) => [`visible.${logo}`, siONo])),
    ...Object.fromEntries(logos.slice(1).map((logo) => [`heights.${logo}`, texto])),
  })

  const paletas = ['0-coral-pizarra', '1-navy-naranja', '2-purpura-esmeralda', '3-pizarra-teal', '4-tierra-ambar', '5-azul-coral']
  for (const paleta of paletas) {
    const ruta = `${CONFIG}/colors-${paleta}.ts`
    exigir(existsSync(join(RAIZ, ruta)) && /^export const COLORS\b/m.test(leer(ruta)), `${ruta}: Studio ofrece esta paleta, y falta o no exporta COLORS`)
  }
  const activas = leer(`${CONFIG}/colors.ts`).match(/^import \{ COLORS \} from '\.\/colors-\d+-[a-z-]+'/gm) ?? []
  exigir(activas.length === 1, `${CONFIG}/colors.ts: Studio cambia la línea «import { COLORS } from './colors-…'», y hay ${activas.length} activas`)

  for (const imagen of ['logo', 'logo-autor', 'logo-gva', 'logo-centro'].flatMap((logo) => [logo, `${logo}-dark`]).concat('logo-cc')) {
    exigir(existsSync(join(RAIZ, `src/public/img/${imagen}.png`)), `src/public/img/${imagen}.png: falta, y Studio la usa por esa ruta`)
  }
}

// ── La versión del diseño, las dependencias y el despliegue ─────────────────

const enPartes = (version) => version.trim().split('.').map(Number)
const esMayor = (a, b) => {
  const [x, y] = [enPartes(a), enPartes(b)]
  const distinta = x.findIndex((parte, i) => parte !== y[i])
  return distinta >= 0 && x[distinta] > y[distinta]
}

/** Lo que copia «Actualizar diseño»: todo `src/.vitepress/` menos lo de cada curso, y las dependencias. */
const esDiseno = (ruta) =>
  ['package.json', 'package-lock.json'].includes(ruta) ||
  (ruta.startsWith('src/.vitepress/') && !/^src\/\.vitepress\/(config|cache|dist)\//.test(ruta))

function comprobarVersion() {
  const version = existsSync(join(RAIZ, VERSION)) ? leer(VERSION).trim() : ''
  exigir(/^\d{4}\.\d{1,2}\.\d{1,3}$/.test(version), `${VERSION}: «${version}» no tiene la forma AAAA.M.N, y Studio no la entiende`)
  if (!opciones.base) return
  const cambios = git('diff', '--name-only', `${opciones.base}...HEAD`)
  const antes = git('show', `${opciones.base}:${VERSION}`)
  if (cambios.status !== 0 || antes.status !== 0) return fallos.push(`No se puede comparar con «${opciones.base}»: ${cambios.stderr || antes.stderr}`)
  if (cambios.stdout.split('\n').some(esDiseno) && !esMayor(version, antes.stdout)) {
    avisos.push(`El diseño cambia y ${VERSION} sigue en ${version}: Studio no ofrecerá «Actualizar diseño» hasta que suba.`)
  }
}

/** Studio solo instala paquetes publicados en npm y con su huella: una dependencia git puede ejecutar código al instalarse. */
function comprobarDependencias() {
  const { packages } = JSON.parse(leer('package-lock.json'))
  for (const [donde, paquete] of Object.entries(packages)) {
    if (donde === '') continue
    const deNpm = /^https:\/\/registry\.npmjs\.org\/(?:@[\w.-]+\/)?[\w.-]+\/-\/[\w.-]+\.tgz$/.test(paquete.resolved ?? '')
    exigir(deNpm && paquete.integrity && !paquete.link, `package-lock.json: «${donde}» no viene del registro de npm, y Studio no lo instala`)
  }
}

/**
 * Al publicar, Studio mira la ejecución de Actions de ese commit para saber si la web ha salido: la que lleva «pages» en el
 * nombre o, si aún no está, la que haya. Los cursos heredan los flujos: uno más que arranque al publicar lo confundiría.
 */
function comprobarDespliegue() {
  if (!existsSync(join(RAIZ, DESPLIEGUE))) return fallos.push(`${DESPLIEGUE}: no existe, y es el que publica los cursos en GitHub Pages`)
  exigir(/^name:.*pages/im.test(leer(DESPLIEGUE)), `${DESPLIEGUE}: su nombre tiene que llevar «Pages», o Studio no lo distingue`)
  const arrancaSolo = /^ {2}(push|schedule)\s*:|^on\s*:.*\b(push|schedule)\b|^ {2}- *(push|schedule)\b/m
  exigir(arrancaSolo.test(leer(DESPLIEGUE)), `${DESPLIEGUE}: no arranca al publicar en main`)
  for (const flujo of readdirSync(join(RAIZ, '.github/workflows'))) {
    const ruta = `.github/workflows/${flujo}`
    if (ruta === DESPLIEGUE) continue
    exigir(!arrancaSolo.test(leer(ruta)), `${ruta}: arranca con cada publicación, también en los cursos, y Studio puede tomarlo por el despliegue`)
  }
}

// ── Sitios de prueba ────────────────────────────────────────────────────────

const BASE_DEL_CURSO = '/curso-de-prueba/'
const DESCRIPCION = 'Curso de prueba: «comillas», \'apóstrofos\' y $1'
const MODULOS = [{ code: 'modulo-1', title: 'Módulo uno', icon: '📘' }, { code: 'modulo-2', title: 'Módulo dos' }]

const cadenaTs = (valor) => `'${valor.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`

/** Cómo escribe Studio un texto de project.ts: la primera `clave: 'texto'` del fichero. */
function ponerTexto(codigo, clave, valor) {
  const patron = new RegExp(String.raw`(\b${clave}\s*:\s*)(['"${'`'}])(?:\\.|(?!\2).)*\2`, 'u')
  return codigo.replace(patron, (_, delante) => delante + cadenaTs(valor))
}

function projectDeStudio(codigo) {
  const textos = { basePath: BASE_DEL_CURSO, description: DESCRIPCION, copyright: 'Copyright © 2027 Docente' }
  const conTextos = Object.entries(textos).reduce((ts, [clave, valor]) => ponerTexto(ts, clave, valor), codigo)
  return conTextos.replace(/(socialLinks:\s*\[)[^\]]*(\])/s, "$1\n    { icon: 'github', link: 'https://github.com/docente' },\n  $2")
}

/** Un bloque de cada tipo que escribe el editor de Studio, con un texto propio para buscarlo en la página. */
const BLOQUES = {
  ...Object.fromEntries(['info-box', 'tip-box', 'warning-box', 'danger-box', 'note-box', 'info', 'tip', 'warning', 'danger', 'details', 'accent-box teal left']
    .map((tipo) => [tipo, `::: ${tipo} Un título\nTexto de ${tipo.split(' ')[0]}.\n:::`])),
  tabs: '::: tabs\n== Una\nTexto de tabs.\n== Otra\nMás texto.\n:::',
  'code-group': '::: code-group\n```txt [uno]\nTexto de code-group.\n```\n:::',
}
const DIAPOSITIVA = [
  '<SlidesViewer>\n', '::::: lienzo fondo=#F5EFE9 transicion=fundido',
  ':::: caja x=6 y=8 w=56 h=auto tam=44 color=marca', '## Texto de caja', '::::\n',
  ':::: forma flecha x=48 y=80 w=14 h=8 relleno=marca decorativa', '::::\n',
  ':::: video x=12 y=26 w=76 titulo="Texto de video"', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', '::::',
  ':::::\n', '::: notas', 'v1:cHJ1ZWJhLWl2:Tm90YXMgZGUgZWplbXBsbywgY2lmcmFkYXM', ':::\n', '</SlidesViewer>',
].join('\n')

const pagina = (titulo, cuerpo, layout = 'doc') => `---\nlayout: ${layout}\ntitle: "${titulo}"\n---\n\n${cuerpo}\n`

/** Los ficheros que escribe Studio al crear un curso. El segundo módulo va sin icono, que es opcional. */
function contenidoDeStudio() {
  const inicio = { text: '🏠 Inicio', link: '/' }
  const nombre = 'Curso de prueba'
  const units = { root: { id: 'root', code: 'root', title: nombre, fullTitle: nombre, siteTitle: 'Curso</br>de prueba', icon: '🏠', navbar: [inicio], sidebar: [] } }
  const ficheros = {}
  for (const modulo of MODULOS) {
    units[modulo.code] = {
      id: modulo.code, ...modulo, fullTitle: `${modulo.title} · ${nombre}`, siteTitle: modulo.title,
      navbar: [inicio, { text: 'Presentación', link: '/index' }],
      sidebar: [{ text: 'Primeros pasos', folder: 'contenidos', collapsed: false, items: [{ text: 'Bienvenida', link: '/contenidos/bienvenida' }] }],
    }
    ficheros[`src/${modulo.code}/index.md`] = pagina(modulo.title, `# ${modulo.title}\n\n[Bienvenida](./contenidos/bienvenida)`)
    ficheros[`src/${modulo.code}/contenidos/bienvenida.md`] = pagina('Bienvenida', `# Bienvenida\n\n${Object.values(BLOQUES).join('\n\n')}`)
  }
  ficheros['src/modulo-1/contenidos/diapositivas.md'] = pagina('Diapositivas', DIAPOSITIVA, 'page')
  ficheros['src/index.md'] = `---\nlayout: home\n\nhero:\n  name: "${nombre}"\n  actions:\n    - theme: brand\n      text: "Empezar →"\n      link: /modulo-1/\n---\n`
  ficheros[`${CONFIG}/units.json`] = JSON.stringify({ formatVersion: 1, units, unitNavbars: {} }, null, 2)
  return ficheros
}

/** Una copia de la plantilla sin lo que no forma parte del sitio, con sus dependencias enlazadas. */
function copiarPlantilla(destino) {
  const fuera = new Set(['.git', 'node_modules', 'docs', 'src/.vitepress/cache', 'src/.vitepress/dist', 'src/.vitepress/temp'])
  cpSync(RAIZ, destino, { recursive: true, filter: (origen) => !fuera.has(relative(RAIZ, origen).split(sep).join('/')) })
  symlinkSync(realpathSync(join(RAIZ, 'node_modules')), join(destino, 'node_modules'), 'dir')
}

/** Como Studio: sustituye la documentación de la plantilla por el contenido de partida. */
function ponerContenido(destino) {
  for (const ruta of readdirSync(join(destino, 'src'), { recursive: true })) {
    if (ruta.endsWith('.md') && !ruta.startsWith('.vitepress')) rmSync(join(destino, 'src', ruta))
  }
  const ficheros = { ...contenidoDeStudio(), [`${CONFIG}/project.ts`]: projectDeStudio(leer(`${CONFIG}/project.ts`, destino)) }
  for (const [ruta, contenido] of Object.entries(ficheros)) {
    mkdirSync(dirname(join(destino, ruta)), { recursive: true })
    writeFileSync(join(destino, ruta), contenido)
  }
}

/** Un curso que ya existía: el diseño es el de ahora, y `config/`, el que tenía. */
function ponerConfiguracionAntigua(destino) {
  const lista = git('ls-tree', '-r', '--name-only', PRIMER_FORMATO, '--', CONFIG)
  const rutas = lista.stdout.split('\n').filter(Boolean)
  if (lista.status !== 0 || rutas.length === 0) throw new Error(`no está el commit ${PRIMER_FORMATO}: hace falta la historia completa (git fetch --unshallow)`)
  rmSync(join(destino, CONFIG), { recursive: true })
  mkdirSync(join(destino, CONFIG))
  for (const ruta of rutas) writeFileSync(join(destino, ruta), git('show', `${PRIMER_FORMATO}:${ruta}`).stdout)
}

const MB = 1024 * 1024
const NODE_DE_STUDIO = '24'
/** Lo que curso y construcción pueden usar, más los 512 MB por hilo que Node 24 aparta sin usar (VitePress lleva dos). */
const MEMORIA_DE_STUDIO = (2048 + 2 * 512) * MB

/** Los límites de Studio que se pueden poner aquí. En GitHub, todos; en otro equipo, los que deje el sistema. */
function limites() {
  const funciona = (orden) => spawnSync(orden[0], [...orden.slice(1), 'true']).status === 0
  // Cada versión de Node reserva la memoria a su manera: el tope solo dice algo con la de Studio.
  const memoria = process.versions.node.split('.')[0] === NODE_DE_STUDIO && ['prlimit', `--data=${MEMORIA_DE_STUDIO}`, `--fsize=${512 * MB}`, '--']
  // Las dependencias, de solo lectura, salvo la carpeta donde Vite compila la configuración, que va en memoria.
  const dependencias = realpathSync(join(RAIZ, 'node_modules'))
  const temporal = join(dependencias, '.vite-temp')
  mkdirSync(temporal, { recursive: true })
  const aislado = ['bwrap', '--unshare-net', '--bind', '/', '/', '--dev', '/dev', '--ro-bind', dependencias, dependencias, '--tmpfs', temporal, '--']
  const puestos = [memoria, aislado].filter((orden) => orden && funciona(orden))
  if (puestos.length === 2) return puestos.flat()
  if (enActions) throw new Error(`no se pueden poner los límites de Studio: hacen falta Node ${NODE_DE_STUDIO}, prlimit y bwrap`)
  console.log(`  (aquí, ${puestos.includes(memoria) ? 'con' : 'sin'} límite de memoria y ${puestos.includes(aislado) ? 'con' : 'sin'} aislamiento; en la PR, con todo lo de Studio)`)
  return puestos.flat()
}

/** Studio construye sin red, con 2 GB por proceso, sin tocar las dependencias y sin las variables de entorno de fuera. */
function construir(sitio, salida, delante) {
  const vitepress = [process.execPath, join('node_modules', 'vitepress', 'bin', 'vitepress.js'), 'build', 'src', '--outDir', salida]
  const orden = [...delante, ...vitepress]
  const entorno = {
    PATH: process.env.PATH, HOME: tmpdir(), LANG: 'C.UTF-8', CI: '1', FORCE_COLOR: '0',
    NODE_OPTIONS: '--max-old-space-size=1536', MIMALLOC_ARENA_EAGER_COMMIT: '0',
  }
  const { status, stdout, stderr, error } = spawnSync(orden[0], orden.slice(1), { cwd: sitio, env: entorno, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * MB })
  if (status === 0) return null
  const registro = `${stdout ?? ''}${stderr ?? ''}${error?.message ?? ''}`.replace(/\x1b\[[\d;]*m/g, '').trim()
  return registro.split('\n').slice(-25).join('\n')
}

/** Lo que se ve de una página: sin guiones, estilos ni etiquetas. */
const visible = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

async function comprobarCurso(sitio, salida) {
  const malas = []
  const { PROJECT } = await importar(`${CONFIG}/project.ts`, sitio)
  if (PROJECT.basePath !== BASE_DEL_CURSO) malas.push('Studio no consigue poner la dirección del curso («basePath»)')
  if (PROJECT.description !== DESCRIPCION) malas.push('Studio no consigue poner la descripción')
  if (PROJECT.copyright !== 'Copyright © 2027 Docente') malas.push('Studio no consigue poner el copyright')
  if (PROJECT.socialLinks?.length !== 1 || PROJECT.socialLinks[0].link !== 'https://github.com/docente') malas.push('Studio no consigue poner los enlaces sociales')

  const paginas = ['index.html', ...MODULOS.flatMap(({ code }) => [`${code}/index.html`, `${code}/contenidos/bienvenida.html`]), 'modulo-1/contenidos/diapositivas.html']
  for (const ruta of paginas) {
    if (!existsSync(join(salida, ruta))) { malas.push(`no se ha generado ${ruta}`); continue }
    const html = leer(ruta, salida)
    const seVe = visible(html)
    if (/\bundefined\b/.test(seVe)) malas.push(`${ruta}: se lee «undefined»`)
    if (/:::/.test(seVe)) malas.push(`${ruta}: hay un bloque sin convertir (${seVe.match(/.{0,30}:::.{0,40}/)[0]})`)
    if (/(?:src|href)="\/(?!\/|curso-de-prueba\/)/.test(html)) malas.push(`${ruta}: hay direcciones que no empiezan por ${BASE_DEL_CURSO}`)
    if (ruta.startsWith('modulo') && !MODULOS.every(({ title }) => seVe.includes(title))) malas.push(`${ruta}: el menú no lleva los módulos de units.json`)
  }
  const bienvenida = join(salida, 'modulo-1/contenidos/bienvenida.html')
  const seVe = existsSync(bienvenida) ? visible(readFileSync(bienvenida, 'utf8')) : ''
  for (const tipo of Object.keys(BLOQUES)) {
    if (!seVe.includes(`Texto de ${tipo.split(' ')[0]}.`)) malas.push(`el bloque «${tipo}» que escribe Studio no sale en la página`)
  }
  return malas
}

const SITIOS = {
  'la plantilla': null,
  'un curso nuevo': (sitio) => ponerContenido(sitio),
  'un curso antiguo con el diseño actualizado': (sitio) => { ponerConfiguracionAntigua(sitio); ponerContenido(sitio) },
}

async function comprobarSitios() {
  const trabajo = mkdtempSync(join(tmpdir(), 'edupress-studio-'))
  try {
    const delante = limites()
    for (const [nombre, preparar] of Object.entries(SITIOS)) {
      const inicio = Date.now()
      const carpeta = join(trabajo, nombre.replaceAll(' ', '-'))
      const sitio = join(carpeta, 'sitio')
      const salida = join(carpeta, 'salida')
      try {
        copiarPlantilla(sitio)
        preparar?.(sitio)
        const fallo = construir(sitio, salida, delante)
        if (fallo) fallos.push(`${nombre}: no se construye con los límites de Studio\n${fallo}`)
        else if (preparar) fallos.push(...(await comprobarCurso(sitio, salida)).map((malo) => `${nombre}: ${malo}`))
      } catch (error) {
        fallos.push(`${nombre}: ${error.message}`)
      }
      rmSync(carpeta, { recursive: true, force: true })
      console.log(`  ${nombre}: ${Math.round((Date.now() - inicio) / 1000)} s`)
    }
  } catch (error) {
    fallos.push(error.message)
  } finally {
    rmSync(trabajo, { recursive: true, force: true })
  }
}

// ── Todo ────────────────────────────────────────────────────────────────────

comprobarMenu()
await comprobarConfiguracion()
comprobarVersion()
comprobarDependencias()
comprobarDespliegue()
if (!opciones['sin-sitios']) {
  console.log('Sitios de prueba:')
  await comprobarSitios()
}

const anotar = (tipo, mensaje) => console.log(enActions ? `::${tipo}::${mensaje.replaceAll('%', '%25').replaceAll('\n', '%0A')}` : `${tipo === 'error' ? '✗' : '⚠'} ${mensaje}`)
for (const aviso of avisos) anotar('warning', aviso)
for (const fallo of fallos) anotar('error', fallo)
if (fallos.length > 0) process.exitCode = 1
else console.log('La plantilla encaja con EduPress Studio.')
