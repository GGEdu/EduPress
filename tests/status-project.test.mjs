// status-project.sh lee el .env que escribe start-project.sh. Un nombre de carpeta
// con órdenes dentro no debe ejecutarse al consultar el estado.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = dirname(fileURLToPath(new URL('../package.json', import.meta.url)))

test('status-project.sh no ejecuta órdenes que venga en el .env', () => {
  const dir = mkdtempSync(join(tmpdir(), 'edupress-status-'))
  try {
    const marca = join(dir, 'ejecutado')
    // Un docker de mentira que dice que hay un contenedor en marcha: así el script llega a leer el .env.
    const bin = join(dir, 'bin')
    execFileSync('mkdir', [bin])
    writeFileSync(join(bin, 'docker'), '#!/bin/sh\necho "vitepress-dev Up"\n')
    chmodSync(join(bin, 'docker'), 0o755)
    writeFileSync(
      join(dir, '.env'),
      `DEV_PORT=5173\nHMR_PORT=24678\nPREVIEW_PORT=4173\nPROJECT_NAME=curso$(touch ${marca})\n`,
    )
    execFileSync('bash', [join(RAIZ, 'status-project.sh')], {
      cwd: dir,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      stdio: 'pipe',
    })
    assert.equal(existsSync(marca), false, 'la orden del .env no debe ejecutarse')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
