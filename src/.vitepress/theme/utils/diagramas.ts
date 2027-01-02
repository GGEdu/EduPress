import type { MermaidConfig } from 'mermaid'

/**
 * El aspecto de los diagramas. Mermaid 13 cambió sus temas por defecto: `classic` y `classic-dark` son los de siempre.
 * EduPress Studio los dibuja con estos mismos ajustes (`diagramLook`): si cambian aquí, cambian allí.
 */
export function ajustesDeDiagramas(oscuro: boolean): MermaidConfig {
  return {
    startOnLoad: false,
    theme: oscuro ? 'classic-dark' : 'classic',
    flowchart: { curve: 'basis', wrappingWidth: 200 },
  }
}

/** El diagrama dentro de su caja, listo para la página. */
export function cajaDelDiagrama(svg: string): HTMLDivElement {
  const caja = document.createElement('div')
  caja.className = 'mermaid-container'
  caja.innerHTML = svg
  // Mermaid 13 pone su clase al propio dibujo: con ella llevaría otro marco y saldría dos veces al ampliarlo.
  caja.querySelector('svg')?.classList.remove('mermaid')
  return caja
}
