<script setup lang="ts">
import { ref } from 'vue'
import { withBase } from 'vitepress'
import { PROJECT } from '../../config/project'
import { usaEmojis } from '../../emojis'

const isGenerating = ref(false)
const errorPdf = ref('')
// Imagen transparente de 1 px: sustituye a las imágenes externas que no se pueden descargar.
const IMAGEN_CAIDA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const wrapperRef = ref<HTMLElement | null>(null)


// Carga una imagen y resuelve cuando está lista (para estampar la marca de agua).
const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

/**
 * Estampa el logo como marca de agua centrada en todas las páginas del PDF.
 * Sin rotación (el logo se mantiene en su orientación original) y con la
 * opacidad configurada en PROJECT.printWatermark. Si el logo no carga, no
 * interrumpe la generación del PDF.
 */
const stampWatermark = async (pdf: any, pdfWidth: number, pageHeight: number) => {
  try {
    const cfg = PROJECT.printWatermark
    if (!cfg?.logo) return
    const logo = await loadImage(withBase(cfg.logo))
    const opacity = cfg.opacity ?? 0.1
    const ratio = logo.naturalHeight / logo.naturalWidth || 1
    const wmWidth = pdfWidth * 0.6
    const wmHeight = wmWidth * ratio
    const wmX = (pdfWidth - wmWidth) / 2
    const wmY = (pageHeight - wmHeight) / 2
    const total = pdf.getNumberOfPages()
    for (let i = 1; i <= total; i++) {
      pdf.setPage(i)
      pdf.saveGraphicsState()
      pdf.setGState(new pdf.GState({ opacity }))
      pdf.addImage(logo, 'PNG', wmX, wmY, wmWidth, wmHeight)
      pdf.restoreGraphicsState()
    }
  } catch (error) {
    console.warn('No se pudo estampar la marca de agua en el PDF:', error)
  }
}

const handleDownload = async () => {
  if (PROJECT.pdfExportMode === 'text') {
    // Modo 'text': usamos impresión nativa del navegador
    // Funciona perfecto con CSS de impresión para ocultar menús
    window.print()
    return
  }

  // Modo 'image': usamos html2canvas-pro + jspdf
  try {
    isGenerating.value = true
    errorPdf.value = ''
    // Importación dinámica
    const htmlToImageModule = await import('html-to-image')
    const jsPDFModule = await import('jspdf')
    const jsPDF = jsPDFModule.jsPDF
    
    // Obtenemos el elemento que contiene el texto del artículo (VitePress usa .vp-doc)
    const element = document.querySelector('.vp-doc') as HTMLElement
    if (!element) {
      console.warn('No se encontró el contenido principal (.vp-doc)')
      return
    }

    const title = document.title ? document.title.split('|')[0].trim() : 'documento'

    // 1. Ocultar el botón de exportación temporalmente
    if (wrapperRef.value) {
      wrapperRef.value.style.display = 'none'
    }

    // 2. Forzar modo claro y desactivar transiciones
    // Esto evita que el texto quede gris/invisible al exportar desde el modo oscuro
    // Todo lo que se cambia en la página para capturarla se deshace al final, funcione o no.
    const html = document.documentElement
    const wasDark = html.classList.contains('dark')
    const style = document.createElement('style')
    const originalStyles = new Map<HTMLElement, string>()
    const originalPadding = element.style.padding
    const spacers: HTMLDivElement[] = []
    let imgData = ''

    try {
      style.innerHTML = `
        * { transition: none !important; }
        /* Prevenir desbordamiento horizontal que rompe el cálculo de páginas */
        pre, code, .line { 
          white-space: pre-wrap !important; 
          word-break: break-word !important; 
          overflow-x: hidden !important; 
        }
        .vp-doc { overflow-x: hidden !important; }
      `
      document.head.appendChild(style)

      if (wasDark) {
        html.classList.remove('dark')
      }

      // Ahorro de tinta: Aplicar estilos inline transparentes para asegurar que sobreescriban TODO
      // html-to-image a veces ignora las etiquetas <style> inyectadas si hay variables CSS muy específicas
      const elementsToClearBg = element.querySelectorAll<HTMLElement>('.custom-block, table tr, table th, table td, div[class*="language-"]')
    
      elementsToClearBg.forEach(el => {
        originalStyles.set(el, el.style.cssText)
        el.style.setProperty('background', 'transparent', 'important')
        el.style.setProperty('background-color', 'transparent', 'important')
      
        // Asegurar que el texto en los bloques de código sea visible si le quitamos el fondo oscuro
        if (el.className.includes('language-')) {
          el.style.setProperty('color', '#333333', 'important')
          const spans = el.querySelectorAll<HTMLElement>('span, code')
          spans.forEach(span => {
            if (!originalStyles.has(span)) {
              originalStyles.set(span, span.style.cssText)
            }
            span.style.setProperty('color', '#333333', 'important')
          })
        }
      })

      // Forzar reflow para que los estilos apliquen instantáneamente
      void document.body.offsetHeight

      // Esperar un poco para que Vue/Navegador apliquen las clases de light-mode
      await new Promise(resolve => setTimeout(resolve, 200))

      // Asegurar que todas las imágenes estén cargadas antes de capturar
      const images = Array.from(element.querySelectorAll('img'))
      images.forEach(img => {
        if (img.getAttribute('loading') === 'lazy') {
          img.setAttribute('loading', 'eager')
        }
      })
      await Promise.all(images.map(img => {
        if (img.complete) return Promise.resolve()
        return new Promise((resolve) => {
          img.onload = resolve
          img.onerror = resolve
        })
      }))

      // 3. Preparar contenedor
      element.style.padding = '40px' // Un poco más de margen para que se vea mejor

      // --- ALGORITMO DE PAGINACIÓN INTELIGENTE ---
      // Calculamos la altura de una página A4 en píxeles del DOM
      const A4_RATIO = 297 / 210
      const domPageHeight = element.offsetWidth * A4_RATIO

      // Seleccionar contenedores y bloques que no deben cortarse por la mitad
      // Incluimos div[class*="language-"] para capturar los bloques de código completos
      // e ignoramos tr/li para no romper el HTML, en su lugar empujamos el table/ul/ol padre si caben.
      const blocks = element.querySelectorAll('h1, h2, h3, h4, h5, p, .custom-block, div[class*="language-"], details, table, img, ul, ol, blockquote')
      Array.from(blocks).forEach(block => {
        const rect = block.getBoundingClientRect()
        const elementRect = element.getBoundingClientRect()
      
        const relativeTop = rect.top - elementRect.top
        const relativeBottom = relativeTop + rect.height
      
        const pageIndexTop = Math.floor(relativeTop / domPageHeight)
        const pageIndexBottom = Math.floor(relativeBottom / domPageHeight)
      
        // Si el bloque empieza en una página y termina en otra, y cabe entero en una página
        if (pageIndexTop !== pageIndexBottom && rect.height < domPageHeight) {
          // Calculamos cuánto hay que empujarlo para que empiece en la página siguiente
          const pushAmount = ((pageIndexBottom * domPageHeight) - relativeTop) + 20 // 20px de respiro
        
          // Evitamos insertar divs dentro de tablas o listas para no romper la estructura visual
          if (block.parentNode && !['UL', 'OL', 'TBODY', 'THEAD', 'TR', 'TABLE'].includes(block.parentNode.nodeName)) {
            const spacer = document.createElement('div')
            spacer.style.height = `${pushAmount}px`
            spacer.style.width = '100%'
            spacer.style.clear = 'both'
            block.parentNode.insertBefore(spacer, block)
            spacers.push(spacer)
          }
        }
      })
      // -------------------------------------------

      // Aumentar el scale/pixelRatio para mejorar considerablemente la nitidez
      const pixelRatio = window.devicePixelRatio > 2 ? window.devicePixelRatio : 3
      imgData = await htmlToImageModule.toPng(element, {
        pixelRatio,
        backgroundColor: '#ffffff',
        imagePlaceholder: IMAGEN_CAIDA,
        skipFonts: false,
        width: element.offsetWidth,
        height: element.offsetHeight,
        style: {
          margin: '0',
          transform: 'none'
        }
      })

    } finally {
      // Restaurar el DOM a su estado original (también si la captura ha fallado).
      element.style.padding = originalPadding
      spacers.forEach(spacer => spacer.remove())
      originalStyles.forEach((cssText, el) => {
        el.style.cssText = cssText
      })
      if (wasDark) {
        html.classList.add('dark')
      }
      style.remove()
    }

    // 5. Configurar PDF (A4 vertical) y paginar
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pdfWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    
    // Calcular las dimensiones de la imagen
    const img = new Image()
    img.src = imgData
    await new Promise(resolve => { img.onload = resolve })

    const pdfHeight = (img.height * pdfWidth) / img.width
    
    let heightLeft = pdfHeight
    let position = 0

    // Añadir primera página
    pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight, '', 'FAST')
    heightLeft -= pageHeight

    // Añadir páginas adicionales si el contenido es más largo que una página
    while (heightLeft > 0) {
      position -= pageHeight
      pdf.addPage()
      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight, '', 'FAST')
      heightLeft -= pageHeight
    }

    // Estampar la marca de agua (logo, sin rotar) en todas las páginas
    await stampWatermark(pdf, pdfWidth, pageHeight)
    
    pdf.save(`${title}.pdf`)
  } catch (error) {
    console.error('Error generando PDF:', error)
    errorPdf.value = 'No se pudo generar el PDF. Recarga la página e inténtalo de nuevo.'
  } finally {
    isGenerating.value = false
    // Asegurar que el botón vuelva a verse en caso de error
    if (wrapperRef.value) {
      wrapperRef.value.style.display = ''
    }
  }
}
</script>

<template>
  <div class="export-pdf-wrapper" ref="wrapperRef">
    <Button 
      variant="primary" 
      :iconLeft="usaEmojis(PROJECT) ? '📄' : undefined" 
      :loading="isGenerating"
      @click="handleDownload"
    >
      {{ isGenerating ? 'Generando PDF...' : 'Descargar PDF' }}
    </Button>
    <p v-if="errorPdf" class="export-pdf-error" role="alert">{{ errorPdf }}</p>
  </div>
</template>

<style scoped>
.export-pdf-wrapper {
  margin: var(--custom-space-4) 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.export-pdf-error {
  flex-basis: 100%;
  margin: var(--custom-space-2) 0 0;
  text-align: right;
  color: var(--vp-c-danger-1);
}

/* En caso de exportar a texto (impresión), ocultamos este mismo botón */
@media print {
  .export-pdf-wrapper {
    display: none !important;
  }
}
</style>
