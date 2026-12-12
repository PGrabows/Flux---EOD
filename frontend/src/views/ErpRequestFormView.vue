<script setup lang="ts">
import { type Component, computed, defineAsyncComponent, h, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'

import {
  ERP_REQUEST_CATALOG_ROUTE,
  ErpEmptyText,
  ErpErrorState,
  ErpPage,
  ErpPageHeader,
  ErpPageSkeleton,
  isErpRequestFormType,
  parseRequestFormVariant,
} from '@/features/erp-portal'
import { getErpRequestForm } from '@/features/erp-portal/request-forms'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

/*
 * Formularz wniosku danego rodzaju (`/erp-portal/requests/new/:type`). Widok tylko rozwiązuje
 * definicję z rejestru: komponent formularza renderuje całą treść strony (nagłówek z akcjami,
 * sekcje, panel boczny – `ErpRequestFormLayout`); rodzaj bez komponentu – nagłówek i komunikat
 * „wkrótce”. Rodzaj waliduje już wzorzec ścieżki; sprawdzenie tutaj chroni przed
 * niespójnością rejestru i trasy.
 */
const route = useRoute()

const FormLoading = () => h(ErpPageSkeleton, { label: 'Wczytywanie formularza', kpis: false })
// Błąd pobrania chunka (np. po wdrożeniu nowej wersji) – odświeżenie strony pobiera go ponownie.
const FormLoadError = () =>
  h(ErpErrorState, {
    message: 'Nie udało się wczytać formularza.',
    onRetry: () => window.location.reload(),
  })

const type = computed(() => {
  const raw = route.params.type
  return isErpRequestFormType(raw) ? raw : null
})
const form = computed(() => (type.value ? getErpRequestForm(type.value) : null))
const variant = computed(() =>
  type.value ? parseRequestFormVariant(type.value, route.query.variant) : null,
)

// Komponent formularza ładowany leniwie (szkielet w trakcie, błąd chunka – stan błędu);
// nowa instancja tylko przy zmianie rodzaju.
const formComponent = shallowRef<Component | null>(null)
watch(
  () => form.value?.component,
  (loader) => {
    formComponent.value = loader
      ? defineAsyncComponent({
          loader: async () => (await loader()).default,
          loadingComponent: FormLoading,
          errorComponent: FormLoadError,
          delay: 150,
        })
      : null
  },
  { immediate: true },
)
</script>

<template>
  <ErpPage>
    <component :is="formComponent" v-if="formComponent && type" :type="type" :variant="variant" />

    <template v-else>
      <ErpPageHeader
        :title="form?.label ?? 'Nowy wniosek'"
        back-label="Nowy wniosek"
        :back-to="ERP_REQUEST_CATALOG_ROUTE"
      />
      <section
        :class="[EOD_CARD_CLASS, 'p-5']"
        aria-label="Formularz wniosku"
        data-testid="erp-request-form-unavailable"
      >
        <ErpEmptyText text="Formularz będzie dostępny wkrótce." />
      </section>
    </template>
  </ErpPage>
</template>
