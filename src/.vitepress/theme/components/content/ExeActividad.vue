<script setup lang="ts">
/**
 * Una actividad de eXeLearning (actividades-exe.ts), en un marco aislado: sin allow-same-origin no puede leer
 * ni tocar la web del curso. Se carga al acercarse a ella: cada una trae sus propias librerías.
 */
import { withBase } from 'vitepress'
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ id: string; titulo?: string }>()

const caja = ref<HTMLElement>()
const marco = ref<HTMLIFrameElement>()
const pagina = ref('')
const fallo = ref(false)
const alto = ref(320)
let observador: IntersectionObserver | undefined

async function cargar() {
  fallo.value = false
  try {
    const respuesta = await fetch(withBase(`/exe/${props.id}.json`))
    if (!respuesta.ok) throw new Error(String(respuesta.status))
    const { html } = await respuesta.json()
    pagina.value = String(html).split('%RAIZ%').join(new URL(withBase('/'), location.href).href)
  } catch {
    fallo.value = true
  }
}

function alAvisar(evento: MessageEvent) {
  if (!marco.value || evento.source !== marco.value.contentWindow) return
  const valor = Number(evento.data?.exeAlto)
  if (valor > 0) alto.value = Math.min(Math.max(valor, 120), 6000)
}

onMounted(() => {
  window.addEventListener('message', alAvisar)
  observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((entrada) => entrada.isIntersecting)) return
      observador?.disconnect()
      void cargar()
    },
    { rootMargin: '400px' },
  )
  if (caja.value) observador.observe(caja.value)
})
onBeforeUnmount(() => {
  window.removeEventListener('message', alAvisar)
  observador?.disconnect()
})
</script>

<template>
  <div ref="caja" class="exe-actividad">
    <iframe
      v-if="pagina"
      ref="marco"
      :srcdoc="pagina"
      :title="titulo || 'Actividad interactiva'"
      :style="{ height: `${alto}px` }"
      sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads"
      allow="fullscreen; autoplay"
    />
    <p v-else-if="fallo" class="exe-actividad-aviso" role="alert">
      No se ha podido cargar la actividad.
      <button type="button" @click="cargar">Reintentar</button>
    </p>
    <p v-else class="exe-actividad-aviso">Cargando la actividad…</p>
    <p class="exe-actividad-impresa">{{ titulo || 'Actividad interactiva' }}: se hace en la web del curso.</p>
  </div>
</template>

<style scoped>
.exe-actividad {
  margin: 1.5rem 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
}
.exe-actividad iframe {
  display: block;
  width: 100%;
  border: 0;
  background: #fff;
}
.exe-actividad-aviso {
  margin: 0;
  padding: 3rem 1rem;
  text-align: center;
  color: var(--vp-c-text-2);
}
.exe-actividad-aviso button {
  margin-left: 0.5rem;
  color: var(--vp-c-brand-1);
  text-decoration: underline;
}
.exe-actividad-impresa {
  display: none;
}
@media print {
  .exe-actividad iframe,
  .exe-actividad-aviso {
    display: none;
  }
  .exe-actividad-impresa {
    display: block;
    margin: 0;
    padding: 1rem;
  }
}
</style>
