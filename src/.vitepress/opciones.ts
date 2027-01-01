// ── Opciones de cada curso ──────────────────────────────────────────────────
// «Actualizar diseño» sustituye `src/.vitepress/` menos `config/`: lo que un curso quiera distinto va ahí y no como un
// retoque de config.mts, que se perdería. Todas son opcionales; un curso anterior a ellas se comporta como siempre.
// (`emojis` y `ecuaciones`, también de project.ts, se leen en emojis.ts y en config.mts.)

import { existsSync, readFileSync } from 'node:fs'
import type { UserConfig } from 'vitepress'

type ServidorDeDesarrollo = NonNullable<NonNullable<UserConfig['vite']>['server']>

/** Las páginas `.md` que no se publican: las de `public/` y las de `srcExclude` en project.ts. */
export function paginasExcluidas(proyecto: object): string[] {
  const propias = (proyecto as { srcExclude?: unknown }).srcExclude
  // `public/` se copia tal cual a la web: sin excluirla, un .md de ahí se publicaría además como página, y su
  // contenido acabaría en /assets/public_*, fuera de las rutas que protege un curso cerrado.
  return ['public/**', ...(Array.isArray(propias) ? (propias as string[]) : [])]
}

/**
 * Ajustes de `npm run dev` (las opciones `server` de Vite) de config/dev-server.json, si el curso lo tiene.
 * En un fichero aparte y no en project.ts, que llega al navegador: aquí van nombres de máquinas y puertos.
 */
export function servidorDeDesarrollo(fichero: string): ServidorDeDesarrollo | undefined {
  return existsSync(fichero) ? (JSON.parse(readFileSync(fichero, 'utf8')) as ServidorDeDesarrollo) : undefined
}
