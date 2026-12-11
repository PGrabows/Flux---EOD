<script setup lang="ts">
import { computed } from 'vue'

/**
 * Ikona z pliku SVG (Figma) rysowana jako maska – kształt pochodzi z pliku bez zmian,
 * a kolor z tokenu motywu (klasa `bg-…`), więc ikona działa w trybie jasnym i ciemnym.
 */
const props = defineProps<{
  src: string
  /** Wymiary z atrybutów `width`/`height` pliku SVG (px). */
  width: number
  height: number
}>()

const style = computed(() => ({
  width: `${props.width}px`,
  height: `${props.height}px`,
  maskImage: `url("${props.src}")`,
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
  maskSize: '100% 100%',
}))
</script>

<template>
  <span class="block shrink-0" :style="style" aria-hidden="true" />
</template>
