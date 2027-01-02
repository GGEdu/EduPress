---
layout: doc
title: Instalación y Arranque
sidebar: true
outline: [2, 3]
aside: true
---

# 🚀 Instalación y Arranque

## Requisitos

### Software necesario

- **Node.js 24** — [Descargar](https://nodejs.org/) (la misma versión que usa el despliegue en GitHub; la 22.12 también vale)
- **npm 10+** — Se instala con Node.js
- **Git** — [Descargar](https://git-scm.com/)
- *Opcional:* **Docker + Docker Compose** — Para entorno containerizado

> Docker no es obligatorio. No se instala automáticamente desde este proyecto. Si eliges usarlo, debes instalarlo tú previamente.

### Verificar instalación

```bash
node --version     # v24, o v22.12 como mínimo
npm --version      # 10 o superior
git --version      # cualquier versión reciente
```

## Instalación

```bash
# 1. Clonar el repositorio
git clone https://github.com/GGEdu/EduPress
cd EduPress

# 2. Instalar dependencias (~500MB, 2-5 minutos)
npm install

# 3. Verificar estructura
ls -la src/
# Debe mostrar: index.md  .vitepress/  general/  public/
```

## Arrancar el servidor

### Opción A: con npm (recomendada, sin Docker)

```bash
npm run docs:dev      # Desarrollo con recarga automática → http://localhost:5173/EduPress/
```

Para revisar la web tal como se publicará:

```bash
npm run docs:build    # Construye la web en docs/
npm run docs:preview  # Sirve la web construida → http://localhost:4173/EduPress/
```

Para parar el servidor, pulsa `Ctrl+C` en la terminal.

### Opción B: con Docker

Requiere Docker y Docker Compose instalados previamente. Los scripts gestionan los puertos y evitan conflictos:

```bash
./start-project.sh          # Inicia el servidor de desarrollo con Docker
./status-project.sh         # Ver URL de acceso y estado
./stop-project.sh           # Detener el servidor

./start-project.sh preview  # Preview de producción (opcional)
```

Sin los scripts: `docker compose up vitepress`, y luego abre `http://localhost:5173/EduPress/`.

## Primera verificación

Tras `npm run docs:dev` (o `./start-project.sh`) debería aparecer una URL similar a:

```
  ➜  Local:   http://localhost:5173/EduPress/
```

Abre esa URL en el navegador. Si ves la pantalla de inicio, la instalación es correcta.

**Siguiente paso:** [Estructura del Proyecto](./3-estructura)
