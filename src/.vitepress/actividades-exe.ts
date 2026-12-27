// ── Actividades de eXeLearning que se pueden hacer en la web ──
//
// EduPress Studio importa una actividad como una caja con una marca, y guarda sus datos aparte:
//
//   ::: warning-box Actividad de eXeLearning: Rosco
//   Instrucciones…
//
//   <!-- exe:0123456789ab -->
//   :::
//
//   src/.vitepress/config/exe/0123456789ab.json
//
// Aquí la caja se cambia por <ExeActividad>, y al compilar se escribe `exe/<id>.json` con la página de la
// actividad y `exe/motor/` con los ficheros de eXeLearning que usa (exe/LEEME.md). Sin datos, con datos que no
// se entienden o de un tipo que el motor no tiene, se queda la caja.
//
// Los datos vienen de un proyecto que pudo hacer cualquiera y llevan código. Por eso la actividad nunca es una
// página de la web: va como texto y el componente la mete en un marco aislado (sandbox sin allow-same-origin),
// sin acceso a la web del curso ni a lo que guarda en el navegador.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type MarkdownIt from 'markdown-it'

/** En la página de la actividad, la dirección de la raíz de la web. La pone el componente. */
export const RAIZ = '%RAIZ%'

const MARCA = /<!--\s*exe:([0-9a-f]{12})\s*-->/
const TIPO = /^[a-z0-9][a-z0-9-]{0,59}$/
const IMAGEN = /^\/img\/[\w\-./]+$/
const LICENCIAS = ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'LICENCIAS-DE-LIBRERIAS.md']

interface Actividad {
  type: string
  html: string
  json: Record<string, unknown> | null
  images: Record<string, string>
  files: Record<string, string>
}

interface TipoDelMotor {
  json: boolean
  plantilla?: string
  js: string[]
  css: string[]
}

export interface Motor {
  version: string
  tipos: Record<string, TipoDelMotor>
  ficheros: Map<string, Buffer>
}

/** Ficheros de un .tar (formato ustar, el que escribe herramientas/empaquetar-motor-exe.mjs). */
function abrirTar(tar: Buffer): Map<string, Buffer> {
  const ficheros = new Map<string, Buffer>()
  const texto = (desde: number, largo: number) => tar.toString('utf8', desde, desde + largo).replace(/\0[\s\S]*$/, '')
  for (let i = 0; i + 512 <= tar.length && tar[i] !== 0; ) {
    const prefijo = texto(i + 345, 155)
    const nombre = prefijo ? `${prefijo}/${texto(i, 100)}` : texto(i, 100)
    const largo = Number.parseInt(texto(i + 124, 12), 8)
    ficheros.set(nombre, tar.subarray(i + 512, i + 512 + largo))
    i += 512 + Math.ceil(largo / 512) * 512
  }
  return ficheros
}

export function leerMotor(ruta: string): Motor | null {
  if (!existsSync(ruta)) return null
  const ficheros = abrirTar(gunzipSync(readFileSync(ruta)))
  const { version, tipos } = JSON.parse(String(ficheros.get('motor.json')))
  return { version, tipos, ficheros }
}

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const textos = (valor: unknown): Record<string, string> =>
  esObjeto(valor) ? (Object.fromEntries(Object.entries(valor).filter(([, v]) => typeof v === 'string')) as Record<string, string>) : {}

/** El contrato es el de EduPress Studio (`docs/repo-contract.md`). Lo que no cuadra es null. */
function leerActividad(ruta: string): Actividad | null {
  let valor: unknown
  try {
    valor = JSON.parse(readFileSync(ruta, 'utf8'))
  } catch {
    return null
  }
  if (!esObjeto(valor) || valor.version !== 1 || typeof valor.type !== 'string' || !TIPO.test(valor.type) || typeof valor.html !== 'string') return null
  return {
    type: valor.type,
    html: valor.html,
    json: esObjeto(valor.json) ? valor.json : null,
    images: textos(valor.images),
    files: textos(valor.files),
  }
}

const atributo = (texto: string) => texto.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const TIPOS_DE_FICHERO: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', weba: 'audio/webm',
  mp4: 'video/mp4', webm: 'video/webm', vtt: 'text/vtt', srt: 'text/plain', pdf: 'application/pdf',
}

/** Cambia `{{context_path}}/…` por la imagen del curso o por el propio contenido. No se publica ningún fichero suelto. */
function conSusFicheros(texto: string, actividad: Actividad): string {
  return texto.replace(/\{\{context_path\}\}\/([^"'<>\\\n{}]+)/g, (_todo, citado: string) => {
    let nombre = citado.trim().split(/[?#]/)[0]
    try {
      nombre = decodeURIComponent(nombre)
    } catch {
      // Se usa tal cual.
    }
    nombre = nombre.replace(/\/{2,}/g, '/').replace(/^content\/resources\//, '')
    const imagen = Object.hasOwn(actividad.images, nombre) ? actividad.images[nombre] : ''
    if (IMAGEN.test(imagen) && !imagen.includes('..')) return `${RAIZ}${imagen.slice(1)}`
    const datos = Object.hasOwn(actividad.files, nombre) ? actividad.files[nombre] : ''
    if (/^[A-Za-z0-9+/]+=*$/.test(datos)) {
      const extension = nombre.split('.').pop()?.toLowerCase() ?? ''
      return `data:${TIPOS_DE_FICHERO[extension] ?? 'application/octet-stream'};base64,${datos}`
    }
    // Un fichero que no se pudo traer: una dirección que no existe, no una que pida otra cosa.
    return `${RAIZ}exe/falta`
  })
}

/** Los juegos guardan sus preguntas ofuscadas (XOR 146). Aquí solo se leen, para saber qué necesitan. */
function datosOfuscados(html: string): string {
  const datos = html.match(/<div[^>]*class="[^"]*DataGame[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1]
  return datos ? Array.from(unescape(datos), (c) => String.fromCharCode(c.charCodeAt(0) ^ 146)).join('') : ''
}

const conFormulas = (html: string): boolean => /\\\(|\\\[|<math[\s>]/i.test(html) || /\\\(|\\\[/.test(datosOfuscados(html))

/** Librerías que no usan todas las actividades, con lo que hace falta para saberlo: como la exportación de eXeLearning. */
function libreriasDe(html: string): { js: string[]; css: string[]; carpetas: string[] } {
  const clase = (nombre: string) => new RegExp(`class="[^"]*${nombre}`).test(html)
  const js: string[] = []
  const css: string[] = []
  const carpetas: string[] = []
  const usar = (carpeta: string, ...ficheros: string[]) => {
    carpetas.push(`libs/${carpeta}/`)
    for (const fichero of ficheros) (fichero.endsWith('.css') ? css : js).push(`libs/${carpeta}/${fichero}`)
  }
  if (/(?:ordena|clasifica|relaciona|dragdrop|completa)-IDevice/.test(html)) usar('jquery-ui', 'jquery-ui.min.js')
  if (clase('exe-fx')) usar('exe_effects', 'exe_effects.js', 'exe_effects.css')
  if (clase('exe-game')) usar('exe_games', 'exe_games.js', 'exe_games.css')
  if (clase('(?:highlighted-code|language-)')) usar('exe_highlighter', 'exe_highlighter.js', 'exe_highlighter.css')
  if (/rel="[^"]*lightbox/.test(html) || clase('imageGallery')) usar('exe_lightbox', 'exe_lightbox.js', 'exe_lightbox.css')
  if (clase('exe-tooltip')) usar('exe_tooltips', 'exe_tooltips.js')
  if (clase('mediaelement')) usar('exe_media', 'exe_media.js', 'exe_media.css')
  // MathJax lo carga common.js cuando lo necesita.
  if (conFormulas(html)) usar('exe_math')
  return { js, css, carpetas }
}

// Lo primero que se ejecuta en el marco. Allí leer localStorage o las cookies lanza un error que pararía la
// actividad: van en memoria. YouTube tampoco funciona ahí: un reproductor de mentira deja jugar y pone un enlace al
// vídeo. Además avisa de su altura y evita que un enlace cambie la página del marco.
const PREPARAR = `(function(){
function memoria(){var d=new Map();return{getItem:function(k){return d.has(String(k))?d.get(String(k)):null},setItem:function(k,v){d.set(String(k),String(v))},removeItem:function(k){d.delete(String(k))},clear:function(){d.clear()},key:function(i){return Array.from(d.keys())[i]||null},get length(){return d.size}}}
['localStorage','sessionStorage'].forEach(function(n){Object.defineProperty(window,n,{value:memoria(),configurable:true})});
var galletas=new Map();
Object.defineProperty(document,'cookie',{configurable:true,get:function(){return Array.from(galletas,function(p){return p.join('=')}).join('; ')},set:function(t){var p=String(t).split(';')[0],i=p.indexOf('=');if(i>0)galletas.set(p.slice(0,i).trim(),p.slice(i+1).trim())}});
document.documentElement.classList.add('js');
document.addEventListener('DOMContentLoaded',function(){
var caja=document.getElementById('actividad'),antes=0;
function avisar(){var alto=Math.ceil(caja.getBoundingClientRect().height);if(alto!==antes){antes=alto;parent.postMessage({exeAlto:alto},'*')}}
new ResizeObserver(avisar).observe(caja);avisar();
});
function enlace(url,texto){var p=document.createElement('p'),a=document.createElement('a');p.style.cssText='display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-height:6rem;margin:0;background:#fff';a.href=url;a.target='_blank';a.rel='noopener';a.textContent='▶ '+texto+' (se abre en otra pestaña)';p.appendChild(a);return p}
function Video(donde,opciones){
var el=typeof donde==='string'?document.getElementById(donde):donde,yo=this,inicio=0,desde=0;
function poner(v,s){if(v&&typeof v==='object'){s=v.startSeconds;v=v.videoId}inicio=Number(s)||0;desde=Date.now();if(el&&/^[\\w-]{6,20}$/.test(v||''))el.replaceChildren(enlace('https://www.youtube.com/watch?v='+v+(inicio>0?'&t='+Math.floor(inicio)+'s':''),'Ver el vídeo en YouTube'))}
this.loadVideoById=this.cueVideoById=poner;
this.getCurrentTime=function(){return inicio+(desde?(Date.now()-desde)/1000:0)};
['playVideo','pauseVideo','stopVideo','seekTo','mute','unMute','setVolume','setSize','destroy'].forEach(function(n){yo[n]=function(){}});
this.getIframe=function(){return el};this.getDuration=this.getPlayerState=function(){return 0};this.isMuted=function(){return false};
poner(opciones&&opciones.videoId,0);
var listo=opciones&&opciones.events&&opciones.events.onReady;if(listo)setTimeout(function(){listo({target:yo})},0);
}
window.YT={Player:Video,loaded:1,PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5}};
var src=Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype,'src');
Object.defineProperty(HTMLScriptElement.prototype,'src',{configurable:true,get:src.get,set:function(u){
if(/youtube\\.com\\/iframe_api/.test(u)){setTimeout(function(){if(window.onYouTubeIframeAPIReady)window.onYouTubeIframeAPIReady()},0);return}src.set.call(this,u)}});
new MutationObserver(function(){document.querySelectorAll('iframe[src]').forEach(function(f){
var v=/(?:youtube(?:-nocookie)?\\.com\\/embed\\/|youtu\\.be\\/)([\\w-]{6,20})/.exec(f.src);
if(v)f.replaceWith(enlace('https://www.youtube.com/watch?v='+v[1],'Ver el vídeo en YouTube'));
else if(/geogebra\\.org/.test(f.src))f.replaceWith(enlace(f.src,'Abrir en GeoGebra'))
})}).observe(document,{childList:true,subtree:true});
window.addEventListener('click',function(e){
var a=e.target.closest&&e.target.closest('a[href]');if(!a||e.defaultPrevented)return;
var destino=a.getAttribute('href');
if(destino.charAt(0)==='#'){e.preventDefault();var el=destino.length>1&&document.getElementById(destino.slice(1));if(el)el.scrollIntoView();return}
if(/^https?:/i.test(destino)){a.target='_blank';a.rel='noopener'}
});
})()`

/**
 * YouTube y GeoGebra necesitan un origen propio, y en el marco no lo hay. Si la actividad es eso, se queda la caja;
 * si solo lleva algún vídeo, se hace igual, con un enlace (PREPARAR). La misma regla, en Studio (`activities.ts`).
 */
const WEB_EXTERNA = /youtube(?:-nocookie)?\.com|youtu\.be|geogebra\.org/i
const SOLO_CON_WEB = new Set(['geogebra-activity', 'interactive-video', 'quick-questions-video'])

/** Lo que se necesita para una actividad: su página, que se escribe en un marco, y sus ficheros del motor. */
export function montarActividad(id: string, actividad: Actividad, motor: Motor): { html: string; ficheros: string[] } | null {
  if (!Object.hasOwn(motor.tipos, actividad.type)) return null
  const todo = `${actividad.html}\n${JSON.stringify(actividad.json)}\n${datosOfuscados(actividad.html)}`
  if (SOLO_CON_WEB.has(actividad.type) && WEB_EXTERNA.test(todo)) return null
  const tipo = motor.tipos[actividad.type]
  const contenido = conSusFicheros(actividad.html, actividad)
  const datos = tipo.json && actividad.json ? conSusFicheros(JSON.stringify(actividad.json), actividad) : ''
  const librerias = libreriasDe(`${actividad.html}\n${tipo.json && actividad.json ? JSON.stringify(actividad.json) : ''}`)
  const carpeta = `idevices/${actividad.type}/`
  const plantilla = tipo.plantilla ? String(motor.ficheros.get(carpeta + tipo.plantilla) ?? '') : ''

  const js = [
    'libs/jquery/jquery.min.js', 'libs/common_i18n.js', 'libs/common.js', 'libs/exe_export.js',
    'libs/bootstrap/bootstrap.bundle.min.js', ...librerias.js, ...tipo.js.map((f) => carpeta + f),
  ]
  const css = ['libs/bootstrap/bootstrap.min.css', ...librerias.css, ...tipo.css.map((f) => carpeta + f), 'css/base.css', 'theme/style.css']
  const carpetas = [carpeta, 'theme/img/', ...librerias.carpetas]
  const sueltos = new Set([...js, ...css])
  const ficheros = [...motor.ficheros.keys()].filter((f) => sueltos.has(f) || carpetas.some((c) => f.startsWith(c)))

  const atributos = [
    `id="${id}"`,
    `class="idevice_node ${actividad.type}"`,
    `data-idevice-path="${carpeta}"`,
    `data-idevice-type="${actividad.type}"`,
    ...(tipo.json ? ['data-idevice-component-type="json"'] : []),
    ...(datos ? [`data-idevice-json-data="${atributo(datos)}"`] : []),
    ...(tipo.json && plantilla ? [`data-idevice-template="${atributo(plantilla)}"`] : []),
  ].join(' ')
  // El título ya va en la página del curso, y el aviso de que «no es un paquete SCORM» aquí no dice nada.
  const html = `<!DOCTYPE html>
<html lang="es" id="exe-index">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<base href="${RAIZ}exe/motor/">
<script>${PREPARAR}</script>
${css.map((f) => `<link rel="stylesheet" href="${f}">`).join('\n')}
${js.map((f) => `<script src="${f}"></script>`).join('\n')}
<style>html,body{margin:0;background:#fff;overflow-x:auto}#actividad{padding:1rem;box-sizing:border-box}.exe-content .page,.exe-content .page-content{margin:0!important;padding:0!important;max-width:none}.exe-content .box{margin:0!important;border:0}.exe-content .box-head,.Games-RepeatActivity{display:none!important}</style>
</head>
<body class="exe-export exe-single-page js">
<div class="exe-content exe-export" id="actividad"><main class="page"><div class="page-content"><article class="box no-header"><div class="box-content">
<div ${atributos}>
${contenido}
</div>
</div></article></div></main></div>
</body>
</html>
`
  return { html, ficheros }
}

const idiomaDelMotor = (lang: string, motor: Motor): string => {
  const idioma = /valencia/i.test(lang) ? 'va' : lang.slice(0, 2).toLowerCase()
  return motor.ficheros.has(`libs/i18n/common_i18n.${idioma}.js`) ? idioma : 'es'
}

/**
 * @param vitepress carpeta `.vitepress` del curso
 * @param base dirección base de la web, con barras (`/curso/`)
 */
export function actividadesExe({ vitepress, base, lang }: { vitepress: string; base: string; lang: string }) {
  const carpeta = join(vitepress, 'config/exe')
  // El motor pesa: solo se abre si el curso tiene actividades.
  let motor: Motor | null | undefined
  const elMotor = () => (motor === undefined ? (motor = leerMotor(join(vitepress, 'exe/motor.tar.gz'))) : motor)
  const usadas = new Set<string>()

  const montar = (id: string) => {
    const ruta = join(carpeta, `${id}.json`)
    if (!existsSync(ruta)) return null
    const actividad = leerActividad(ruta)
    const abierto = actividad && elMotor()
    return actividad && abierto ? montarActividad(id, actividad, abierto) : null
  }
  const delMotor = (nombre: string): Buffer | undefined => {
    const abierto = elMotor()
    if (!abierto) return undefined
    return abierto.ficheros.get(nombre === 'libs/common_i18n.js' ? `libs/i18n/common_i18n.${idiomaDelMotor(lang, abierto)}.js` : nombre)
  }

  /** Cambia por <ExeActividad> cada `::: warning-box` con la marca de una actividad que se puede hacer. */
  const markdown = (md: MarkdownIt) => {
    md.core.ruler.after('block', 'actividades_exe', (state) => {
      const salida: typeof state.tokens = []
      for (let i = 0; i < state.tokens.length; i++) {
        const token = state.tokens[i]
        if (token.type === 'container_warning-box_open') {
          let cierre = i + 1
          while (cierre < state.tokens.length && !(state.tokens[cierre].type === 'container_warning-box_close' && state.tokens[cierre].level === token.level)) cierre++
          const id = state.tokens
            .slice(i, cierre)
            .map((t) => (t.type === 'html_block' || t.type === 'inline' ? t.content.match(MARCA)?.[1] : undefined))
            .find(Boolean)
          const montada = id ? montar(id) : null
          if (id && montada) {
            usadas.add(id)
            const titulo = token.info.trim().slice('warning-box'.length).trim()
            const nuevo = new state.Token('html_block', '', 0)
            nuevo.content = `<ExeActividad id="${id}" titulo="${atributo(titulo)}" />\n`
            nuevo.level = token.level
            nuevo.map = token.map
            salida.push(nuevo)
            i = cierre
            continue
          }
        }
        salida.push(token)
      }
      state.tokens = salida
    })
  }

  /** Al compilar: solo las actividades que salen en alguna página y solo los ficheros del motor que usan. */
  const alCompilar = (outDir: string) => {
    const ficheros = new Set<string>()
    for (const id of usadas) {
      const montada = montar(id)
      if (!montada) continue
      mkdirSync(join(outDir, 'exe'), { recursive: true })
      writeFileSync(join(outDir, 'exe', `${id}.json`), JSON.stringify({ html: montada.html }))
      for (const fichero of montada.ficheros) ficheros.add(fichero)
    }
    if (ficheros.size === 0) return
    for (const nombre of [...ficheros, 'libs/common_i18n.js', ...LICENCIAS]) {
      const datos = delMotor(nombre)
      if (!datos) continue
      const destino = join(outDir, 'exe/motor', nombre)
      mkdirSync(dirname(destino), { recursive: true })
      writeFileSync(destino, datos)
    }
  }

  const MIME: Record<string, string> = { js: 'text/javascript', css: 'text/css', json: 'application/json', ...TIPOS_DE_FICHERO }
  /** En `vitepress dev` no hay compilación: se sirven al pedirlos. */
  const enDesarrollo = {
    name: 'edupress-actividades-exe-dev',
    configureServer(server: { middlewares: { use(fn: (req: { url?: string }, res: any, next: () => void) => void): void } }) {
      server.middlewares.use((req, res, next) => {
        const ruta = decodeURI((req.url ?? '').split('?')[0])
        if (!ruta.startsWith(`${base}exe/`)) return next()
        const nombre = ruta.slice(`${base}exe/`.length)
        const id = nombre.match(/^([0-9a-f]{12})\.json$/)?.[1]
        const montada = id ? montar(id) : null
        const datos = montada ? Buffer.from(JSON.stringify({ html: montada.html })) : nombre.startsWith('motor/') ? delMotor(nombre.slice('motor/'.length)) : undefined
        if (!datos) return next()
        res.setHeader('Content-Type', MIME[nombre.split('.').pop() ?? ''] ?? 'application/octet-stream')
        // El marco no tiene origen: sin esto no podría cargar las fuentes ni los módulos.
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.end(datos)
      })
    },
  }

  return { markdown, alCompilar, enDesarrollo }
}
