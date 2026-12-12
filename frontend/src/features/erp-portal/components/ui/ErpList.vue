<script setup lang="ts">
/** Lista wierszy karty z separatorami (Figma: 14 px – linia – 14 px). Dzieci: `ErpListItem`. */
defineProps<{ label?: string }>()
</script>

<template>
  <ul
    class="flex flex-col gap-3.5 [&>li+li]:border-t [&>li+li]:border-eod-border [&>li+li]:pt-3.5"
    :aria-label="label"
  >
    <slot />
  </ul>
</template>
