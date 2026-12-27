// Las imágenes de los componentes del tema reciben la base del sitio una sola vez.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { conBase } from '../src/.vitepress/theme/utils/rutas.ts'

describe('conBase', () => {
  test('añade la base a una ruta absoluta', () => {
    assert.equal(conBase('/img/logo.png', '/EduPress/'), '/EduPress/img/logo.png')
  })

  test('no la añade dos veces si la ruta ya la lleva', () => {
    assert.equal(conBase('/EduPress/img/logo.png', '/EduPress/'), '/EduPress/img/logo.png')
  })

  test('con base raíz no cambia nada', () => {
    assert.equal(conBase('/img/logo.png', '/'), '/img/logo.png')
  })

  test('las direcciones externas y las relativas no cambian', () => {
    assert.equal(conBase('https://ejemplo.org/a.png', '/EduPress/'), 'https://ejemplo.org/a.png')
    assert.equal(conBase('//cdn.ejemplo.org/a.png', '/EduPress/'), '//cdn.ejemplo.org/a.png')
    assert.equal(conBase('img/a.png', '/EduPress/'), 'img/a.png')
  })

  test('no confunde una ruta que solo empieza igual que la base', () => {
    assert.equal(conBase('/EduPressX/a.png', '/EduPress/'), '/EduPress/EduPressX/a.png')
  })
})
