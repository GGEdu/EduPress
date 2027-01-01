<script setup lang="ts">
/**
 * FooterLogo.vue
 *
 * Inyectado en el slot 'layout-bottom' del Layout de VitePress.
 * Muestra el logo del autor/docente en el footer con adaptación reactiva
 * al modo light/dark, visible en todas las páginas (incluido móvil).
 * Debajo del logo muestra el copyright y la licencia del sitio.
 *
 * Los datos se leen de themeConfig (configurado en config.mts):
 *   - logoBranding: logos institucionales
 *   - footer.copyright: texto de copyright
 *   - license: { text, url, icon } de la licencia
 */
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import ThemedImage from './ThemedImage.vue'

interface Logo { src: string; height: string }

const { theme } = useData()
const branding = computed(() => theme.value.logoBranding as {
  mode: 'same' | 'invert' | 'separate'
  darkSuffix: string
  logos: Partial<Record<string, Logo>>
} | undefined)

const footerLogo = computed(() => branding.value?.logos?.footer)
const mode = computed(() => branding.value?.mode ?? 'same')
const darkSuffix = computed(() => branding.value?.darkSuffix ?? '-dark')

const copyright = computed(() => (theme.value.footer as { copyright?: string })?.copyright ?? (theme.value as { copyright?: string }).copyright ?? '')
const license = computed(() => theme.value.license as { text?: string; url?: string; icon?: string } | undefined)
const licenseIcon = computed(() => (license.value?.icon ? withBase(license.value.icon) : ''))
</script>

<template>
  <div class="footer-logo-wrap">
    <ThemedImage
      v-if="footerLogo?.src"
      :src="footerLogo.src"
      :mode="mode"
      :darkSuffix="darkSuffix"
      :height="footerLogo.height"
      alt=""
      imgStyle="display:block;margin:0 auto;"
    />
    
    <div v-if="copyright || license?.text" class="footer-legal">
      <span v-if="copyright" class="footer-copyright">{{ copyright }}</span>

      <span v-if="copyright && license?.text" class="footer-sep" aria-hidden="true">·</span>

      <span v-if="license?.text" class="footer-license">
        <a
          v-if="license.url"
          :href="license.url"
          target="_blank"
          rel="license noopener"
        >
          <img v-if="licenseIcon" :src="licenseIcon" class="footer-license-icon" alt="" />
          {{ license.text }}
        </a>
        <template v-else>
          <img v-if="licenseIcon" :src="licenseIcon" class="footer-license-icon" alt="" />
          {{ license.text }}
        </template>
      </span>
    </div>
  </div>
</template>

<style scoped>
.footer-logo-wrap {
  text-align: center;
  padding: 24px 24px 8px;
  border-top: 1px solid var(--vp-c-divider);
}

.footer-legal {
  margin-top: 12px;
  font-size: 0.8rem;
  color: var(--vp-c-text-2);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
}

.footer-sep {
  color: var(--vp-c-text-3);
}

.footer-license a {
  color: var(--vp-c-text-2);
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color var(--custom-duration-base, 0.25s) var(--custom-ease-out, ease);
}

.footer-license a:hover {
  color: var(--vp-c-brand);
}

.footer-license-icon {
  height: 1.1em;
  vertical-align: middle;
}
</style>
