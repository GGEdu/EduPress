import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import type { HeadConfig } from 'vitepress'
import type Token from 'markdown-it/lib/token.mjs'
import { tabsMarkdownPlugin } from 'vitepress-plugin-tabs'
import container from 'markdown-it-container'
import { escapeTitle, lienzoContainers, notasPlugin } from './lienzo'
import { actividadesExe } from './actividades-exe'
import { avisoDobleDolarPlugin, dolarEnCodigoHtml, formulasSeguras, OPCIONES_MATEMATICAS } from './matematicas'
import { paginasExcluidas, servidorDeDesarrollo } from './opciones'

// ── Importar desde config/ ─────────────────────────────────────────────────
// 👤 Edita los archivos de config/ para personalizar el sitio.
// Este archivo (config.mts) no necesita modificarse habitualmente.
import { PROJECT } from './config/project'
import { conEmoji } from './emojis'
import { COLORS }  from './config/colors'
import { textosSobreColor, tonoLegible } from './contraste'
import { LOGOS, getDarkLogoPath } from './config/logos'
import { UNITS, getAllUnitsArray } from './config/units'
import { getNavbarForUnit, getSidebarForUnit, construirUnitNavbars, nombreEnMenu, unitMenuDe } from './unitHelpers'
import unitsData from './config/units.json'


// ── Helper: alineación del contenido en contenedores ───────────────────────
const ALIGN_TOKENS: Record<string, 'left' | 'center' | 'right'> = {
  left: 'left', start: 'left',
  center: 'center', centre: 'center', middle: 'center', centrado: 'center',
  right: 'right', end: 'right', derecha: 'right',
}
function parseAlignToken(word: string): 'left' | 'center' | 'right' | null {
  return ALIGN_TOKENS[word.toLowerCase()] ?? null
}

// ── Helper: contenedores Markdown → componentes Vue ────────────────────────
function createContainer(
  name: string,
  componentType: string,
  variant?: string,
): [typeof container, string, { render(tokens: Token[], idx: number): string }] {
  return [container, name, {
    render(tokens: Token[], idx: number) {
      const token = tokens[idx]
      if (token.nesting === 1) {
        let raw = token.info.trim().slice(name.length).trim()
        // Token de alineación opcional al inicio (left|center|right + alias).
        // Se traslada al prop `align` del componente; el resto es el título.
        let align: 'left' | 'center' | 'right' | null = null
        const first = raw.match(/^(\S+)/)
        if (first) {
          const parsed = parseAlignToken(first[1])
          if (parsed) {
            align = parsed
            raw = raw.slice(first[1].length).trim()
          }
        }
        const title = raw
        // El título va a un atributo: sin escapar, unas comillas lo romperían.
        const titleAttr = title ? ` title="${escapeTitle(title)}"` : ''
        const variantAttr = variant ? ` variant="${variant}"` : ''
        const alignAttr = align ? ` align="${align}"` : ''
        return `<${componentType}${variantAttr}${alignAttr}${titleAttr}>\n`
      } else {
        return `</${componentType}>\n`
      }
    }
  }]
}

// Degradados de aviso y de peligro propios del modo oscuro: solo si la paleta los define (si no, los del claro).
const DEGRADADOS = [
  ['warning-start', 'gradWarningStart'], ['warning-end', 'gradWarningEnd'],
  ['danger-start', 'gradDangerStart'], ['danger-end', 'gradDangerEnd'],
  ['orange-start', 'gradOrangeStart'], ['orange-end', 'gradOrangeEnd'],
] as const
function degradadosOscuros(oscuro: object): string {
  const colores = oscuro as Record<string, string | undefined>
  return DEGRADADOS.filter(([, clave]) => colores[clave])
    .map(([nombre, clave]) => `  --custom-gradient-${nombre}: ${colores[clave]};`).join('\n')
}

// ── Genera el bloque <style> con las variables CSS de colores ───────────────
// Las variables generadas aquí sobreescriben las de design-tokens.css porque
// están fuera de cualquier @layer CSS (las unlayered siempre ganan).
function buildCssVars(): string {
  const l = COLORS.light
  const d = COLORS.dark
  const t = COLORS.typography
  // Textos (enlaces, títulos, menú activo, foco y texto secundario) con 4,5:1 sobre los fondos donde se leen.
  // El tono es el de la paleta, más oscuro (claro) o más claro (oscuro) solo si hace falta, así que
  // funciona también con un fichero de paleta antiguo, sin la clave brandTextAccessible.
  const fondosClaros = [l.bg, l.bgSoft, l.bgAlt, l.codeBg, '#FFFFFF']
  const fondosOscuros = [d.bg, d.bgSoft, d.bgAlt, d.codeBg]
  const marcaClaro = tonoLegible((l as { brandTextAccessible?: string }).brandTextAccessible ?? l.brand, fondosClaros)
  const marcaOscuro = tonoLegible(d.brand1, fondosOscuros, 4.5, 'aclarar')
  const text2Claro = tonoLegible(l.text2, fondosClaros)
  const text2Oscuro = tonoLegible(d.text2, fondosOscuros, 4.5, 'aclarar')
  const sobreColor = (paleta: object) =>
    Object.entries(textosSobreColor(paleta as Record<string, string>, l as Record<string, string>)).map(([k, v]) => `  ${k}: ${v};`).join('\n')
  return `
:root {
  --vp-c-brand:           ${l.brand};
  --custom-brand-text:    ${marcaClaro};
  --vp-c-brand-1:         ${marcaClaro};
  --vp-c-brand-2:         ${l.brand2};
  --vp-c-brand-3:         ${l.brand3};
  --vp-c-brand-soft:      ${l.brandSoft};
  --vp-c-bg:              ${l.bg};
  --vp-c-bg-soft:         ${l.bgSoft};
  --vp-c-bg-alt:          ${l.bgAlt};
  --vp-c-bg-mute:         ${l.codeBg};
  --vp-c-text-1:          ${l.text1};
  --vp-c-text-2:          ${text2Claro};
  --vp-c-text-3:          ${l.text3};
  --vp-c-divider:         ${l.divider};
  --custom-brand-light:   ${l.brandLight};
  --custom-brand-lighter: ${l.brandLighter};
  --custom-brand-dark:    ${l.brandDark};
  --custom-brand-darker:  ${l.brandDarker};
  --custom-accent-mint:   ${l.accentMint};
  --custom-accent-teal:   ${l.accentTeal};
  --custom-accent-purple: ${l.accentPurple};
  --custom-accent-indigo: ${l.accentIndigo};
  --vp-c-note:            ${l.semanticNote};
  --vp-c-tip:             ${l.semanticTip};
  --vp-c-warning:         ${l.semanticWarning};
  --vp-c-caution:         ${l.semanticCaution};
  --vp-font-family-base:  ${t.fontBase};
  --vp-font-family-mono:  ${t.fontMono};
  --vp-c-important:       ${l.brandDark};
  --vp-c-note-text:       ${l.noteText};
  --vp-c-tip-text:        ${l.tipText};
  --vp-c-warning-text:    ${l.warningText};
  --vp-c-caution-text:    ${l.cautionText};
  --vp-c-important-text:  ${l.importantText};
  --custom-gradient-mint-start:    ${l.gradMintStart};
  --custom-gradient-mint-end:      ${l.gradMintEnd};
  --custom-gradient-blue-start:    ${l.gradBlueStart};
  --custom-gradient-blue-end:      ${l.gradBlueEnd};
  --custom-gradient-success-start: ${l.gradSuccessStart};
  --custom-gradient-success-end:   ${l.gradSuccessEnd};
  --custom-gradient-warning-start: ${l.gradWarningStart};
  --custom-gradient-warning-end:   ${l.gradWarningEnd};
  --custom-gradient-danger-start:  ${l.gradDangerStart};
  --custom-gradient-danger-end:    ${l.gradDangerEnd};
  --custom-gradient-info-start:    ${l.gradInfoStart};
  --custom-gradient-info-end:      ${l.gradInfoEnd};
  --custom-gradient-purple-start:  ${l.gradPurpleStart};
  --custom-gradient-purple-end:    ${l.gradPurpleEnd};
  --custom-gradient-orange-start:  ${l.gradOrangeStart};
  --custom-gradient-orange-end:    ${l.gradOrangeEnd};
  --custom-gradient-teal-start:    ${l.gradTealStart};
  --custom-gradient-teal-end:      ${l.gradTealEnd};
  --custom-bg-terminal:            ${l.bgTerminal};
  --custom-color-dark:             ${l.colorDark};
  --custom-text-on-gradient:       ${l.textOnGradient};
  --custom-text-on-gradient-dark:  ${l.textOnGradientDark};
  --vp-button-brand-active-bg:     ${l.brand2};
${sobreColor(l)}
  --custom-bg-brand-subtle:        ${l.bgBrandSubtle};
}
.dark {
  --vp-c-brand:           ${d.brand};
  --custom-brand-text:    ${marcaOscuro};
  --vp-c-brand-1:         ${marcaOscuro};
  --vp-c-brand-2:         ${d.brand2};
  --vp-c-brand-3:         ${d.brand3};
  --vp-c-brand-soft:      ${d.brandSoft};
  --vp-c-bg:              ${d.bg};
  --vp-c-bg-soft:         ${d.bgSoft};
  --vp-c-bg-alt:          ${d.bgAlt};
  --vp-c-bg-mute:         ${d.codeBg};
  --vp-c-text-1:          ${d.text1};
  --vp-c-text-2:          ${text2Oscuro};
  --vp-c-text-3:          ${d.text3};
  --vp-c-divider:         ${d.divider};
  --custom-brand-light:   ${d.brandLight};
  --custom-brand-lighter: ${d.brandLighter};
  --custom-brand-dark:    ${d.brandDark};
  --custom-brand-darker:  ${d.brandDarker};
  --vp-c-important:       ${d.brandDark};
  --vp-c-note-text:       ${d.noteText};
  --vp-c-tip-text:        ${d.tipText};
  --vp-c-warning-text:    ${d.warningText};
  --vp-c-caution-text:    ${d.cautionText};
  --vp-c-important-text:  ${d.importantText};
  --custom-bg-terminal:   ${d.bgTerminal};
  --custom-color-dark:    ${d.colorDark};
  --custom-text-on-gradient:      ${d.textOnGradient};
  --custom-text-on-gradient-dark: ${d.textOnGradientDark};
  --vp-button-brand-active-bg:    ${d.brand2};
${sobreColor(d)}
  --custom-bg-brand-subtle:       ${d.bgBrandSubtle};
${degradadosOscuros(d)}
}`
}

// ── Genera las CSS vars para las imágenes de ejercicios ────────────────────
// Convierte las URLs hardcodeadas en ejer_imgs.css en variables dinámicas
// que se actualizan automáticamente al cambiar basePath en config/project.ts
function buildExerciseImageVars(basePath: string): string {
  const base = basePath.endsWith('/') ? basePath : `${basePath}/`
  return `
:root {
  --ejer-img-initial:     url(${base}img/ejercicios/1.00.jpeg);
  --ejer-img-zero:        url(${base}img/ejercicios/1.01.jpeg);
  --ejer-img-first:       url(${base}img/ejercicios/1.02.jpeg);
  --ejer-img-second:      url(${base}img/ejercicios/1.03.jpeg);
  --ejer-img-third:       url(${base}img/ejercicios/1.04.jpeg);
  --ejer-img-fourth:      url(${base}img/ejercicios/1.05.jpeg);
  --ejer-img-img-first:   url(${base}img/ejercicios/1.10.jpeg);
  --ejer-img-img-first-1: url(${base}img/ejercicios/1.11.jpeg);
  --ejer-img-img-first-2: url(${base}img/ejercicios/1.12.jpeg);
}`
}

// ── Construir configuración ─────────────────────────────────────────────────
const devServer    = servidorDeDesarrollo(fileURLToPath(new URL('./config/dev-server.json', import.meta.url)))
const basePath     = PROJECT.basePath
const nonRootUnits = getAllUnitsArray().filter(u => u.id !== 'root')
// Unidad de referencia para título/siteTitle: la única unidad si hay una sola,
// o la entrada root si hay varias (en cursos multi-módulo).
const primaryUnit  = nonRootUnits.length === 1 ? nonRootUnits[0] : UNITS.root

// Logo del navbar (VitePress antepone basePath, por eso usamos ruta sin base)
const navbarLogoSrc = '/img/logo.png'
const navbarLogo = LOGOS.mode === 'separate'
  ? { light: navbarLogoSrc, dark: getDarkLogoPath(navbarLogoSrc, LOGOS.darkSuffix) }
  : navbarLogoSrc

// Visibilidad (logos.ts → visible). Un logos.ts antiguo, sin ese bloque, muestra todo.
const visible: Record<string, boolean> = {
  navbar: true, autor: true, gva: true, centro: true, footer: true,
  ...(LOGOS as { visible?: Record<string, boolean> }).visible,
}

// logoBranding: leído por los componentes Vue (SidebarLogos.vue, FooterLogo.vue)
// via:  useData().theme.value.logoBranding
const logosDeclarados = {
  autor:  { src: `${basePath}img/logo-autor.png`,  height: LOGOS.heights.autor  },
  gva:    { src: `${basePath}img/logo-gva.png`,    height: LOGOS.heights.gva    },
  centro: { src: `${basePath}img/logo-centro.png`, height: LOGOS.heights.centro },
  footer: { src: `${basePath}img/logo-autor.png`,  height: LOGOS.heights.footer },
}
const logoBranding = {
  mode:       LOGOS.mode,
  darkSuffix: LOGOS.darkSuffix,
  // Los logos ocultos no se declaran: los componentes no pintan lo que no existe.
  logos: Object.fromEntries(
    Object.entries(logosDeclarados).filter(([clave]) => visible[clave] !== false)
  ),
}

// ── Navbar global ─────────────────────────────────────────────────────────────
// Curso de una sola unidad: usa el navbar de esa unidad tal cual (con prefijos).
// Curso multi-unidad: Home + cada unidad como dropdown con sus ítems de nav.
// unitMenu.mode = 'cumulative' (con más de una unidad): solo el navbar de la raíz;
// cada unidad lleva su propio desplegable con ella y las anteriores (construirUnitNavbars, en unitHelpers.ts).
const unitMenu = unitMenuDe(unitsData)
const acumulativo = unitMenu.mode === 'cumulative' && nonRootUnits.length > 1
const navbar = acumulativo
  ? UNITS.root.navbar
  : nonRootUnits.length === 1
    ? getNavbarForUnit(nonRootUnits[0].navbar, nonRootUnits[0].code)
    : [
        { text: conEmoji(PROJECT, '🏠', 'Inicio'), link: '/' },
        ...nonRootUnits.map(u => ({
          text: nombreEnMenu(u.icon, u.title),
          items: getNavbarForUnit(u.navbar, u.code).filter((item: any) => item.link !== '/'),
        }))
      ]

// ── Sidebar multi-prefijo ─────────────────────────────────────────────────────
// VitePress sirve el sidebar de cada unidad según el prefijo de URL:
//   /EduPress/         → sin sidebar (raíz, página de inicio)
//   /EduPress/general/ → sidebar de MODULO
//   /EduPress/ud2/     → sidebar de UD2  (si existe)
const sidebar: Record<string, any> = {}
nonRootUnits.forEach(u => {
  sidebar[`/${u.code}/`] = getSidebarForUnit(u.sidebar, u.code)
})

// Tags del <head>
const headTags: HeadConfig[] = [
  ['link', { rel: 'icon', href: `${basePath}img/logo.png` }],
  ['style', {}, buildCssVars()],
  ['style', {}, buildExerciseImageVars(basePath)],
]
if (COLORS.typography.fontImportUrl) {
  headTags.push(['link', { rel: 'stylesheet', href: COLORS.typography.fontImportUrl }])
}
// Fuentes copiadas al curso (las que elige EduPress Studio): solo si el curso las tiene.
if (existsSync(fileURLToPath(new URL('../public/fonts/fonts.css', import.meta.url)))) {
  headTags.push(['link', { rel: 'stylesheet', href: `${basePath}fonts/fonts.css` }])
}

// ── Pre-extraer contenedores Markdown ────────────────────────────────────────
const infoBoxContainer    = createContainer('info-box',    'InfoBox', 'info')
const warningBoxContainer = createContainer('warning-box', 'InfoBox', 'warning')
const dangerBoxContainer  = createContainer('danger-box',  'InfoBox', 'danger')
const tipBoxContainer     = createContainer('tip-box',     'InfoBox', 'tip')
const noteBoxContainer    = createContainer('note-box',    'NoteBox')

// accent-box: parsea tokens de configuración al inicio (en cualquier orden) y deja el resto como título.
//   - gradiente: primary|success|warning|danger|info|purple|orange|teal
//   - alineación del contenido: left|center|right (+ alias) → prop `align`
// El título de accent-box siempre va centrado (flexbox del header); `align` solo afecta al contenido.
// Por defecto el contenido va centrado; con `left`/`right` cambia su alineación.
// Ejemplos:  ::: accent-box teal Mi título            → contenido centrado (por defecto)
//            ::: accent-box teal left Mi título       → título centrado + contenido a la izquierda
//            ::: accent-box teal right Mi título      → título centrado + contenido a la derecha
const accentBoxContainer: [typeof container, string, { render(tokens: Token[], idx: number): string }] = [container, 'accent-box', {
  render(tokens: Token[], idx: number) {
    const token = tokens[idx]
    if (token.nesting === 1) {
      const validGradients = ['primary', 'success', 'warning', 'danger', 'info', 'purple', 'orange', 'teal']
      let raw = token.info.trim().slice('accent-box'.length).trim()
      let gradient = 'primary'
      let align: 'left' | 'center' | 'right' | null = null
      // Consumir tokens de configuración del principio (gradiente y/o alineación) en cualquier orden.
      let changed = true
      while (changed) {
        changed = false
        const match = raw.match(/^(\S+)/)
        if (!match) break
        const word = match[1]
        if (validGradients.includes(word)) {
          gradient = word
          raw = raw.slice(word.length).trim()
          changed = true
        } else {
          const parsed = parseAlignToken(word)
          if (parsed) {
            align = parsed
            raw = raw.slice(word.length).trim()
            changed = true
          }
        }
      }
      const title = raw
      const titleAttr = title ? ` title="${escapeTitle(title)}"` : ''
      const alignAttr = align ? ` align="${align}"` : ''
      return `<AccentBox gradient="${gradient}"${alignAttr}${titleAttr}>\n`
    } else {
      return `</AccentBox>\n`
    }
  }
}]

// En `vitepress dev` no hay build que copie notas.json: el middleware lo sirve desde config/.
const notasEnDesarrollo = {
  name: 'edupress-notas-dev',
  configureServer(server: { middlewares: { use(fn: (req: { url?: string }, res: any, next: () => void) => void): void } }) {
    server.middlewares.use((req, res, next) => {
      if ((req.url ?? '').split('?')[0] !== `${basePath}notas.json`) return next()
      const origen = fileURLToPath(new URL('./config/notas.json', import.meta.url))
      if (!existsSync(origen)) return next()
      res.setHeader('Content-Type', 'application/json')
      res.end(readFileSync(origen))
    })
  },
}

// Actividades importadas de eXeLearning (actividades-exe.ts): una web sin ellas no lleva nada de esto.
const exe = actividadesExe({ vitepress: fileURLToPath(new URL('.', import.meta.url)), base: basePath, lang: PROJECT.lang })

const conEcuaciones = (PROJECT as { ecuaciones?: boolean }).ecuaciones !== false

// ── Exportar configuración VitePress ───────────────────────────────────────
export default defineConfig({
  base:   basePath,
  outDir: PROJECT.outDir,
  srcExclude: paginasExcluidas(PROJECT),
  // Las notas cifradas (config/notas.json, de EduPress Studio) se copian a la raíz del
  // sitio para la página ?notas. Solo llevan la sal, las vueltas y la llave envuelta.
  buildEnd(siteConfig) {
    const origen = fileURLToPath(new URL('./config/notas.json', import.meta.url))
    if (existsSync(origen)) copyFileSync(origen, join(siteConfig.outDir, 'notas.json'))
    exe.alCompilar(siteConfig.outDir)
  },
  vite: {
    plugins: [notasEnDesarrollo, exe.enDesarrollo],
    ...(devServer ? { server: devServer } : {}),
    build: {
      // El proyecto incluye bundles grandes (Mermaid/slides); elevamos el umbral
      // para evitar ruido en CI sin alterar el resultado de compilación.
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        // 'dompurify' NO puede ir aquí: Mermaid lo importa en tiempo de ejecución.
        // Al externalizarlo, el chunk de Mermaid conserva un `import "dompurify"`
        // que el navegador no sabe resolver; el import() dinámico de Mermaid falla,
        // el catch de theme/index.ts lo silencia y los diagramas se quedan como
        // bloques de código. html2canvas y canvg sí son opcionales de jspdf.
        external: ['html2canvas', 'canvg'],
      },
    },
  },
  markdown: {
    // Ecuaciones con $…$ y $$…$$ (MathJax, con markdown-it-mathjax3 en devDependencies).
    // En modo seguro (matematicas.ts): sin \href, \class, \style ni \cssId, y sin enlaces,
    // clases, ids ni estilos peligrosos se pongan con la orden que se pongan.
    // Se apagan con `ecuaciones: false` en config/project.ts; un project.ts antiguo, sin la opción, las tiene.
    math: conEcuaciones ? OPCIONES_MATEMATICAS : false,
    config(md) {
      md.use(tabsMarkdownPlugin)
      md.use(...infoBoxContainer)
      md.use(...warningBoxContainer)
      md.use(...dangerBoxContainer)
      md.use(...tipBoxContainer)
      md.use(...noteBoxContainer)
      md.use(...accentBoxContainer)
      md.use(exe.markdown)
      // Diapositivas libres (lienzo.ts y theme/css/lienzo.css).
      for (const plugin of lienzoContainers(basePath)) md.use(...plugin)
      md.use(notasPlugin)
      if (conEcuaciones) {
        md.use(avisoDobleDolarPlugin)
        md.use(formulasSeguras)
        md.use(dolarEnCodigoHtml)
      }
    }
  },
  head: headTags,
  locales: {
    root: {
      label: 'Español',
      lang: PROJECT.lang,
      link: '/',
      title: primaryUnit.fullTitle,
      description: PROJECT.description,
      themeConfig: {
        siteTitle: primaryUnit.siteTitle,
        outline: { label: 'En esta página', level: [2, 3] },
        docFooter: { prev: 'Anterior', next: 'Siguiente' },
        // Textos del tema en castellano (por defecto salen en inglés). La etiqueta visible y la
        // accesible del enlace son la misma, para que el control por voz lo encuentre.
        notFound: {
          title: 'Página no encontrada',
          quote: 'El enlace puede estar roto o la página puede haberse movido. Usa el menú o vuelve al inicio.',
          linkText: 'Volver al inicio',
          linkLabel: 'Volver al inicio',
        },
        sidebarMenuLabel: 'Menú',
        returnToTopLabel: 'Volver arriba',
        skipToContentLabel: 'Saltar al contenido',
        darkModeSwitchLabel: 'Apariencia',
        darkModeSwitchTitle: 'Cambiar a modo oscuro',
        lightModeSwitchTitle: 'Cambiar a modo claro',
        nav: navbar,
      }
    },
  },
  themeConfig: {
    // Sin logo del navbar: la clave no existe (el tema no pinta nada).
    ...(visible.navbar ? { logo: navbarLogo } : {}),
    socialLinks: PROJECT.socialLinks,
    logoBranding,
    // Desplegables por unidad: unitMenu (units.json) más lo escrito a mano en unitNavbars.
    unitNavbars: construirUnitNavbars(unitsData, UNITS, unitsData.unitNavbars),
    sidebar: sidebar,
    // Sin el `footer` de VitePress: el pie lo pinta FooterLogo.vue, y el copyright saldría dos veces.
    copyright: PROJECT.copyright,
    license: PROJECT.license,
    printWatermark: PROJECT.printWatermark
  } as any
})

// buildLogoFooter() eliminada: los logos se inyectan via SidebarLogos.vue (sidebar-nav-after)
// y FooterLogo.vue (layout-bottom) con soporte reactivo light/dark.
