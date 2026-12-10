<script setup lang="ts">
import { type Component, computed, defineAsyncComponent, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'

import {
  ERP_REQUEST_CATALOG_ROUTE,
  ErpEmptyText,
  ErpPage,
  ErpPageHeader,
  isErpRequestFormType,
  parseRequestFormVariant,
} from '@/features/erp-portal'
import { getErpRequestForm } from '@/features/erp-portal/request-forms'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

/*
 * Formularz wniosku danego rodzaju (`/erp-portal/requests/new/:type`). Rodzaj waliduje już
 * wzorzec ścieżki; sprawdzenie tutaj chroni przed niespójnością rejestru i trasy.
 */
const route = useRoute()

const type = computed(() => {
  const raw = route.params.type
  return isErpRequestFormType(raw) ? raw : null
})
const form = computed(() => (type.value ? getErpRequestForm(type.value) : null))
const variant = computed(() =>
  type.value ? parseRequestFormVariant(type.value, route.query.variant) : null,
)

// Komponent formularza ładowany leniwie; nowa instancja tylko przy zmianie rodzaju.
const formComponent = shallowRef<Component | null>(null)
watch(
  () => form.value?.component,
  (loader) => {
    formComponent.value = loader ? defineAsyncComponent(loader) : null
  },
  { immediate: true },
)
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      :title="form?.label ?? 'Nowy wniosek'"
      back-label="Nowy wniosek"
      :back-to="ERP_REQUEST_CATALOG_ROUTE"
    />

    <component :is="formComponent" v-if="formComponent && type" :type="type" :variant="variant" />

    <section
      v-else
      :class="[EOD_CARD_CLASS, 'p-5']"
      aria-label="Formularz wniosku"
      data-testid="erp-request-form-unavailable"
    >
      <ErpEmptyText text="Formularz będzie dostępny wkrótce." />
    </section>
  </ErpPage>
</template>
