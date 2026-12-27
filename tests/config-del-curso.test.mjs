// `src/.vitepress/config/` es de cada curso: al actualizar el diseño se copia el resto de `src/.vitepress/` y esa
// carpeta no se toca. Lo que está fuera de ella solo puede importar los ficheros que todo curso ya tiene.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../src/.vitepress')
const CONFIG = join(RAIZ, 'config')
const DE_TODO_CURSO = ['colors', 'logos', 'project', 'units', 'units.json']

function ficheros(carpeta) {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return [CONFIG, join(RAIZ, 'cache'), join(RAIZ, 'dist')].includes(ruta) ? [] : ficheros(ruta)
    return /\.(m?ts|m?js|vue)$/.test(e.name) ? [ruta] : []
  })
}

test('el diseño solo importa de config/ lo que todo curso tiene', () => {
  const importados = new Set()
  for (const fichero of ficheros(RAIZ)) {
    for (const [, origen] of readFileSync(fichero, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const destino = relative(CONFIG, resolve(dirname(fichero), origen))
      if (!destino.startsWith('..')) importados.add(destino.replace(/\.ts$/, ''))
    }
  }
  assert.ok(importados.has('project'), 'no se ha encontrado ninguna importación: revisa la búsqueda')
  assert.deepEqual([...importados].filter((f) => !DE_TODO_CURSO.includes(f)), [])
})
