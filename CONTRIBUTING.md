# Cómo contribuir a EduPress

Gracias por querer mejorar la plantilla. Aquí se explica cómo proponer un cambio y qué pasa con él hasta que llega a la [demo](https://ggedu.github.io/EduPress/).

## El camino de un cambio

1. **Abre una incidencia** (*issue*) contando qué falla o qué echas en falta. Para una errata o un cambio pequeño puedes saltarte este paso e ir directo a la PR.
2. **Trabaja en una rama**, no en `main`. Si no tienes permiso de escritura en el repo, haz un *fork* y crea la rama en tu copia.
3. **Comprueba el cambio en local** antes de subirlo:

   ```bash
   npm ci --legacy-peer-deps   # instala las dependencias
   npm test                    # pruebas (tests/*.test.mjs)
   npx vitepress build src     # el build que hará el despliegue
   npm run docs:dev            # para verlo en http://localhost:5173/EduPress/
   ```

4. **Abre una *pull request* contra `main`** explicando qué cambia y por qué. Si toca algo visible, añade una captura.
5. **El flujo `Pruebas`** (`.github/workflows/pruebas.yml`) repite las pruebas y el build en cada PR. Tiene que quedar en verde.
6. **Revisión.** Alguien con permiso revisa la PR, comenta lo que haga falta y la integra.
7. **Publicación.** Al llegar a `main`, el flujo `Deploy VitePress to GitHub Pages` (`.github/workflows/deploy.yml`) construye el sitio y actualiza la demo.

## Convenciones

- **Mensajes de commit y títulos de PR** con el formato `tipo(ámbito): descripción`, en español y en minúscula: `feat(slides): …`, `fix(ecuaciones): …`, `docs: …`, `chore(theme): …`.
- **Una PR, un cambio.** Si arreglas dos cosas sin relación, abre dos PR.
- **Versión del tema.** Si tu cambio toca `src/.vitepress/theme/`, sube la versión de `src/.vitepress/theme/VERSION` (formato `AAAA.MM.N`). Así los cursos hechos con la plantilla saben qué versión del tema llevan.
- **Configuración centralizada.** Lo que un docente deba poder ajustar va en `src/.vitepress/config/`, no repartido por el CSS o los componentes.
- **Documentación.** Si añades o cambias un componente, actualiza su página en `src/general/contenidos/`.

## Qué no debe entrar en el repo

El repositorio y su historial son públicos:

- nada de datos del alumnado (nombres, notas, entregas) ni credenciales;
- solo imágenes y textos propios o con permiso para publicarlos, indicando autoría y licencia.

## Licencia de las contribuciones

EduPress se distribuye con licencia [MIT](LICENSE). Al enviar una contribución aceptas que se publique con esa misma licencia.
