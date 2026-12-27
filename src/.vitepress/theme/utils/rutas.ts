/**
 * Añade la base del sitio (p. ej. `/curso/`) a una ruta absoluta del tema, como `/img/logo.png`.
 * Si la ruta ya lleva la base, o es externa o relativa, se devuelve tal cual.
 */
export function conBase(ruta: string, base: string): string {
  const prefijo = base.replace(/\/$/, '')
  if (!ruta.startsWith('/') || ruta.startsWith('//')) return ruta
  if (!prefijo || ruta === prefijo || ruta.startsWith(`${prefijo}/`)) return ruta
  return `${prefijo}${ruta}`
}
