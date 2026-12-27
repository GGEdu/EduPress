// ============================================================================
// Contraste de color (WCAG 2.1) para los textos del tema.
// Un color de marca o de texto que no llega a 4,5:1 sobre el fondo donde se lee
// se oscurece (claro) o se aclara (oscuro) manteniendo su tono. Así funciona con
// cualquier paleta, también con un fichero de paleta antiguo.
// ============================================================================

/** Razón de contraste WCAG entre dos colores #rrggbb. */
export function razonDeContraste(a: string, b: string): number {
  const luz = (hex: string): number => {
    const canal = (i: number): number => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
  }
  const [mayor, menor] = [luz(a), luz(b)].sort((x, y) => y - x)
  return (mayor + 0.05) / (menor + 0.05)
}

function aHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h * 60, s, l]
}

function deHsl(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')
}

/**
 * El mismo tono (matiz y saturación) con la luminosidad mínima necesaria para llegar a
 * `minimo` sobre todos los `fondos`. Si el color ya llega, se devuelve tal cual.
 * `direccion`: 'oscurecer' para texto sobre fondos claros; 'aclarar' para fondos oscuros.
 */
export function tonoLegible(
  hex: string,
  fondos: string[],
  minimo = 4.5,
  direccion: 'oscurecer' | 'aclarar' = 'oscurecer',
): string {
  const cumple = (c: string) => fondos.every((f) => razonDeContraste(c, f) >= minimo)
  if (cumple(hex)) return hex
  const [h, s, l0] = aHsl(hex)
  const paso = direccion === 'oscurecer' ? -0.005 : 0.005
  for (let l = l0 + paso; l >= 0 && l <= 1; l += paso) {
    const candidato = deHsl(h, s, l)
    if (cumple(candidato)) return candidato
  }
  return direccion === 'oscurecer' ? '#000000' : '#ffffff'
}

/**
 * El primero de `candidatos` que llega a `minimo` sobre todos los `fondos` (los tramos de un degradado,
 * por ejemplo). Si ninguno llega, el que más contraste da en el peor de ellos.
 */
export function textoSobre(fondos: string[], candidatos: string[], minimo = 4.5): string {
  const peor = (c: string) => Math.min(...fondos.map((f) => razonDeContraste(c, f)))
  return candidatos.find((c) => peor(c) >= minimo) ?? candidatos.reduce((a, b) => (peor(b) > peor(a) ? b : a))
}

type Paleta = Record<string, string>

/** Un color de la paleta (#rrggbb o rgba(r, g, b, a)) tal como se ve encima de `fondo` (#rrggbb). */
export function sobreFondo(color: string, fondo: string): string {
  const rgba = /^rgba?\(([^)]+)\)$/.exec(color.trim())
  if (!rgba) return color
  const [r, g, b, a = 1] = rgba[1].split(/[\s,/]+/).map(Number)
  const canal = (v: number, i: number) => Math.round(v * a + parseInt(fondo.slice(i, i + 2), 16) * (1 - a))
  return '#' + [canal(r, 1), canal(g, 3), canal(b, 5)].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** Los fondos de color con texto encima, y las claves de la paleta que los forman (ver design-tokens.css). */
const FONDOS_DE_MARCA = {
  '--custom-text-on-brand': ['brand'],
  '--custom-accent-text-primary': ['brand', 'brandDark'],
  '--vp-button-brand-text': ['brand3'],
  '--vp-button-brand-hover-text': ['brand2'],
  '--vp-button-brand-active-text': ['brand2'],
}
const DEGRADADOS = ['success', 'warning', 'danger', 'info', 'purple', 'orange', 'teal']

/** Los colores que hay detrás de cada texto. Los degradados que no son de marca salen siempre de la paleta clara. */
export function fondosDeColor(paleta: Paleta, clara: Paleta): Record<string, string[]> {
  const fondos: Record<string, string[]> = {}
  for (const [variable, claves] of Object.entries(FONDOS_DE_MARCA)) fondos[variable] = claves.map((k) => paleta[k])
  for (const nombre of DEGRADADOS) {
    const clave = `grad${nombre[0].toUpperCase()}${nombre.slice(1)}`
    fondos[`--custom-accent-text-${nombre}`] = [clara[`${clave}Start`], clara[`${clave}End`]].map((c) => sobreFondo(c, paleta.bg))
  }
  return fondos
}

/**
 * Las variables CSS del texto que va sobre color de marca o sobre un degradado: claro u oscuro según lo
 * que tiene detrás, para que sirva con cualquier paleta.
 */
export function textosSobreColor(paleta: Paleta, clara: Paleta): Record<string, string> {
  const candidatos = [paleta.textOnGradient, paleta.textOnGradientDark, '#111111']
  const variables: Record<string, string> = {}
  for (const [variable, fondos] of Object.entries(fondosDeColor(paleta, clara))) {
    const texto = textoSobre(fondos, candidatos)
    variables[variable] = texto
    // La sombra oscura solo ayuda al texto claro; detrás de uno oscuro lo emborrona.
    if (variable.startsWith('--custom-accent-text-')) {
      variables[variable.replace('-text-', '-shadow-')] =
        razonDeContraste(texto, '#000000') > 10 ? 'var(--custom-text-shadow-gradient)' : 'none'
    }
  }
  return variables
}
