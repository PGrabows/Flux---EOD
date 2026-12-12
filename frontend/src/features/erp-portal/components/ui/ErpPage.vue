<script setup lang="ts">
import { ERP_PAGE_CLASS } from '../../styles'
</script>

<template>
  <!-- Kontener widoku portalu: marginesy jak w nagłówku, odstęp 24 px między blokami. -->
  <div :class="ERP_PAGE_CLASS">
    <slot />
  </div>
</template>
