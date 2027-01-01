// ── Opciones de cada curso ──────────────────────────────────────────────────
// «Actualizar diseño» sustituye `src/.vitepress/` menos `config/`: lo que un curso quiera distinto va ahí y no como un
// retoque de config.mts, que se perdería. Todas son opcionales; un curso anterior a ellas se comporta como siempre.
// (`emojis`, también de project.ts, está en emojis.ts.)

import { existsSync, readFileSync } from 'node:fs'
import type { UserConfig } from 'vitepress'

type ServidorDeDesarrollo = NonNullable<NonNullable<UserConfig['vite']>['server']>

export interface OpcionesDelCurso {
  /** Fórmulas con `$…$`. En `false`, un `$` es solo un dólar. */
  math: boolean
  /** Páginas `.md` que no se publican, además de las de `public/`. */
  srcExclude: string[]
}

/** Las opciones de un `PROJECT`, con lo que vale cada una si falta. */
export function opcionesDelCurso(proyecto: object): OpcionesDelCurso {
  const o = proyecto as Partial<OpcionesDelCurso>
  return {
    math: o.math !== false,
    // `public/` se copia tal cual a la web: sin excluirla, un .md de ahí se publicaría además como página, y su
    // contenido acabaría en /assets/public_*, fuera de las rutas que protege un curso cerrado.
    srcExclude: ['public/**', ...(Array.isArray(o.srcExclude) ? o.srcExclude : [])],
  }
}

/**
 * Ajustes de `npm run dev` (las opciones `server` de Vite) de config/dev-server.json, si el curso lo tiene.
 * En un fichero aparte y no en project.ts, que llega al navegador: aquí van nombres de máquinas y puertos.
 */
export function servidorDeDesarrollo(fichero: string): ServidorDeDesarrollo | undefined {
  return existsSync(fichero) ? (JSON.parse(readFileSync(fichero, 'utf8')) as ServidorDeDesarrollo) : undefined
}
