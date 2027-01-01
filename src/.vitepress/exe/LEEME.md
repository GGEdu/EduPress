# Motor de las actividades de eXeLearning

`motor.tar.gz` lleva los ficheros de [eXeLearning](https://github.com/exelearning/exelearning) 4.0.6 que hacen
funcionar sus actividades (juegos, tests, tarjetas…), **sin ningún cambio**.

- **Licencia:** eXeLearning es de sus autores y tiene licencia [AGPL-3.0-or-later](https://www.gnu.org/licenses/agpl-3.0.html),
  no la MIT del resto de EduPress. Las librerías que incluye (jQuery, Bootstrap, MathJax…) tienen las suyas. Los textos
  completos van dentro del paquete: `LICENSE`, `THIRD-PARTY-NOTICES.md` y `LICENCIAS-DE-LIBRERIAS.md`.
- **Código fuente:** <https://github.com/exelearning/exelearning/tree/v4.0.6>. Los ficheros del paquete son ese código.
- **Cómo se usa:** `actividades-exe.ts` saca del paquete solo lo que necesitan las actividades del curso y lo deja en
  `exe/motor/` de la web, con las licencias. Un curso sin actividades de eXeLearning no publica nada de esto.
- **Cómo se rehace:** `node herramientas/empaquetar-motor-exe.mjs <código de eXeLearning> v4.0.6`, en la plantilla EduPress.
