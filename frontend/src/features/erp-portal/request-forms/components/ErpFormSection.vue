<script setup lang="ts">
import ErpSectionCard from '../../components/ui/ErpSectionCard.vue'
import { ERP_FORM_OPTIONAL_LABEL } from '../utils/text'

/**
 * Karta sekcji formularza (Figma: p-20, odstęp 14 px, tytuł 14 px) z dopiskiem po prawej
 * stronie nagłówka: `optional` – „opcjonalnie”, `aside` – własny tekst (np. „wymagane”),
 * slot `aside` – własna treść (np. przycisk „jak poważne jest zdarzenie?”). Treść: pola
 * (`ErpFormField`) w wierszach `ERP_FORM_ROW_CLASSES`.
 */
withDefaults(defineProps<{ title: string; aside?: string; optional?: boolean }>(), {
  aside: undefined,
  optional: false,
})
</script>

<template>
  <ErpSectionCard :title="title">
    <template v-if="$slots.aside || aside || optional" #header-aside>
      <slot name="aside">
        <p
          class="shrink-0 text-xs leading-[15px] font-medium text-eod-muted-foreground"
          data-testid="erp-form-section-aside"
        >
          {{ aside ?? ERP_FORM_OPTIONAL_LABEL }}
        </p>
      </slot>
    </template>
    <slot />
  </ErpSectionCard>
</template>
