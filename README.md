# 📚 EduPress — Plantilla Educativa para VitePress

**Crea cursos y temarios online en Markdown, con diapositivas, ejercicios y colores corporativos.**  
Diseñada para docentes: sin frameworks complejos, sin base de datos, desplegable en GitHub Pages.

---

## [Demo](https://ggedu.github.io/EduPress/)

---

## 🔄 Elige tu camino

| ¿Qué necesitas? | Guía |
|---|---|
| Un solo módulo o asignatura | → [Crear un curso único](https://ggedu.github.io/EduPress/general/contenidos/4-curso-unico) |
| Varios módulos o unidades didácticas | → [Crear un curso modular](https://ggedu.github.io/EduPress/general/contenidos/5-curso-modular) |

## ¿Qué incluye?

- **Motor Markdown enriquecido** — Bloques informativos (`info-box`, `warning-box`, `tip-box`...), pestañas, diagramas Mermaid, imágenes centradas.
- **Sistema de presentaciones** — Diapositivas full-screen nativas desde Markdown con `SlidesViewer` y lightbox con zoom.
- **Ejercicios gamificados (parallax)** — Diseño visual tipo storytelling con imágenes de fondo en scroll.
- **Enunciados estándar** — Modelo Markdown limpio para ejercicios estructurados con criterios de evaluación.
- **Módulos / Unidades** — Soporte para módulo único o múltiples unidades (UD1, UD2, UD3...).
- **Identidad institucional** — Logos, colores corporativos y modo claro/oscuro configurables.
- **Configuración centralizada** — Toda la personalización (colores, logos, navegación, URL base) se concentra en la carpeta `src/.vitepress/config/`. Sin necesidad de editar CSS ni buscar ajustes dispersos por el proyecto.
- **Despliegue en GitHub Pages** — Build estático listo para publicar.
- **Docker opcional** — No se instala automáticamente. Requiere Docker instalado previamente si se usa.

---

## Inicio rápido

### Requisitos

- Node.js 22.12+ y npm 10+ (la misma versión que usa el despliegue en GitHub)
- Git
- *(Opcional)* Docker + Docker Compose

### Instalación

```bash
git clone https://github.com/GGEdu/EduPress.git
cd EduPress
npm install
```

### Arrancar

```bash
npm run docs:dev            # → http://localhost:5173/EduPress/
```

Con Docker (requiere Docker y Docker Compose instalados):

```bash
./start-project.sh          # Inicia servidor de desarrollo
./status-project.sh         # Ver URL de acceso
./stop-project.sh           # Detener
```

---

## Personalización rápida

Todos los ajustes se hacen en los 4 archivos de `src/.vitepress/config/`:

| Archivo | Qué configura |
|---------|---------------|
| `config/project.ts` | URL base, idioma, redes sociales, copyright y licencia |
| `config/colors.ts` | Selección de tema, colores corporativos y tipografía |
| `config/logos.ts` | Rutas de logos, alturas y modo claro/oscuro |
| `config/units.json` | Módulos/unidades activas, navbar y sidebar (dato puro; `units.ts` lo lee) |

---

## Licencia

EduPress se distribuye con licencia [MIT](LICENSE): puedes usarla, modificarla y redistribuirla para cualquier fin, manteniendo el aviso de copyright.

La excepción es `src/.vitepress/exe/motor.tar.gz`: son ficheros de [eXeLearning](https://github.com/exelearning/exelearning) sin modificar, con licencia AGPL-3.0-or-later, que hacen funcionar las actividades importadas de allí. Solo se publican en los cursos que tienen alguna. Más, en [`src/.vitepress/exe/LEEME.md`](src/.vitepress/exe/LEEME.md).

Los contenidos de cada curso son de quien los escribe y llevan su propia licencia. Se elige en `license`, dentro de `src/.vitepress/config/project.ts`, y aparece en el pie de página; la CC BY-NC-SA 4.0 que muestra la demo es solo un ejemplo de esa opción. Si quieres que otros docentes puedan adaptar y combinar tu material sin restricciones, las más abiertas son CC BY 4.0 y CC BY-SA 4.0. Antes de publicar un curso como recurso educativo abierto, comprueba que tienes permiso para todo lo que incluye (textos, imágenes, vídeos).

## Contribuir y citar

- Para proponer cambios, lee [CONTRIBUTING.md](CONTRIBUTING.md).
- Para citar EduPress en un trabajo académico, usa los datos de [CITATION.cff](CITATION.cff) (en GitHub, botón «Cite this repository»).

---

**Diseñado para la comunidad educativa** — Simplificando la creación de contenido didáctico digital.
