<script setup lang="ts">
import { CheckIcon } from '@lucide/vue'
import { computed, useSlots } from 'vue'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EOD_OUTLINE_BUTTON_CLASS, EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

import ErpErrorState from '../../components/ui/ErpErrorState.vue'
import ErpPageHeader from '../../components/ui/ErpPageHeader.vue'
import ErpPageSkeleton from '../../components/ui/ErpPageSkeleton.vue'
import { ERP_REQUEST_CATALOG_ROUTE } from '../../constants'
import { ERP_COLUMN_CLASS, ERP_TWO_COLUMN_CLASS } from '../../styles'
import type { ErpRequestFormController } from '../composables/useErpRequestForm'
import { getErpRequestForm } from '../registry'
import type { ErpFormStatus } from '../utils/status'

/**
 * Szkielet strony formularza wniosku (Figma 138:908): okruszek „‹ Nowy wniosek”, h1 = nazwa
 * formularza z rejestru, opis, akcje „Anuluj” / „Zapisz wersję roboczą” / akcja główna
 * (ikona Check, etykieta `submitLabel`), pod spodem siatka: sekcje (slot domyślny) i panel
 * boczny (slot `aside`, 384 px). Całość to jeden `<form>` – Enter w polu składa wniosek.
 *
 * Mobile (< 640 px): jedna kolumna, akcje w pasku przyklejonym do dołu ekranu (pod
 * formularzem w DOM – kolejność tabulacji: pola → akcje). Od `sm` akcje w nagłówku.
 *
 * `status`: `pending` – szkielet ładowania danych formularza, `error` – błąd z ponowieniem
 * (`retry`); w obu stanach akcje zapisu są nieaktywne. Dialog porzucenia zmian – sterowany
 * przez `controller` (`useErpRequestForm`).
 */
const props = withDefaults(
  defineProps<{
    controller: ErpRequestFormController
    subtitle: string
    /** Etykieta akcji głównej: „Złóż wniosek”, „Wyślij pomysł”, „Wyślij alert”. */
    submitLabel?: string
    status?: ErpFormStatus
    errorMessage?: string
  }>(),
  {
    submitLabel: 'Złóż wniosek',
    status: 'success',
    errorMessage: 'Nie udało się wczytać formularza.',
  },
)

const emit = defineEmits<{ retry: [] }>()

const slots = useSlots()
const title = computed(() => getErpRequestForm(props.controller.type).label)
const isReady = computed(() => props.status === 'success')

function onLeaveDialogOpen(open: boolean) {
  if (!open) props.controller.stayOnPage()
}
</script>

<template>
  <form
    :id="controller.formId"
    novalidate
    :aria-label="title"
    class="grid grid-cols-1 gap-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
    data-testid="erp-request-form"
    @submit.prevent="isReady && controller.submit($event)"
  >
    <ErpPageHeader
      :title="title"
      :subtitle="subtitle"
      back-label="Nowy wniosek"
      :back-to="ERP_REQUEST_CATALOG_ROUTE"
    />

    <div
      role="group"
      aria-label="Akcje formularza"
      class="order-last grid grid-cols-[auto_minmax(0,1fr)] gap-2 max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-4 max-sm:-mb-10 max-sm:border-t max-sm:border-eod-border max-sm:bg-eod-surface max-sm:px-4 max-sm:py-3 sm:order-none sm:flex sm:items-center"
      data-testid="erp-form-actions"
    >
      <Button
        type="button"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        :disabled="controller.isBusy"
        data-testid="erp-form-cancel"
        @click="controller.cancel()"
      >
        Anuluj
      </Button>
      <Button
        type="button"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        :disabled="!isReady || controller.isBusy"
        :aria-busy="controller.isSavingDraft ? 'true' : undefined"
        data-testid="erp-form-draft"
        @click="controller.saveDraft()"
      >
        Zapisz wersję roboczą
      </Button>
      <Button
        type="submit"
        :class="[EOD_PRIMARY_BUTTON_CLASS, 'col-span-2 py-2.5']"
        :disabled="!isReady || controller.isBusy"
        :aria-busy="controller.isSubmitting ? 'true' : undefined"
        data-testid="erp-form-submit"
      >
        <CheckIcon
          :size="14"
          :stroke-width="2"
          absolute-stroke-width
          class="size-3.5"
          aria-hidden="true"
        />
        {{ submitLabel }}
      </Button>
    </div>

    <div class="min-w-0 sm:col-span-2">
      <ErpPageSkeleton
        v-if="status === 'pending'"
        label="Wczytywanie formularza"
        :kpis="false"
        data-testid="erp-request-form-loading"
      />
      <ErpErrorState
        v-else-if="status === 'error'"
        :message="errorMessage"
        @retry="emit('retry')"
      />
      <div v-else :class="ERP_TWO_COLUMN_CLASS">
        <div :class="ERP_COLUMN_CLASS">
          <slot />
        </div>
        <aside v-if="slots.aside" :class="ERP_COLUMN_CLASS" aria-label="Informacje o wniosku">
          <slot name="aside" />
        </aside>
      </div>
    </div>
  </form>

  <Dialog :open="controller.leaveDialogOpen" @update:open="onLeaveDialogOpen">
    <DialogContent
      class="gap-5 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface p-6 text-eod-foreground ring-0 sm:max-w-md"
      :show-close-button="false"
      data-testid="erp-form-leave-dialog"
    >
      <DialogHeader class="gap-1.5">
        <DialogTitle class="text-base leading-5 font-semibold text-eod-foreground">
          Porzucić zmiany?
        </DialogTitle>
        <DialogDescription class="text-[13px] leading-4 text-eod-muted-foreground">
          Wprowadzone dane nie zostały zapisane. Aby do nich wrócić później, zapisz wersję roboczą.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter class="m-0 flex-row flex-wrap justify-end gap-2 border-0 bg-transparent p-0">
        <Button
          type="button"
          variant="outline"
          :class="EOD_OUTLINE_BUTTON_CLASS"
          data-testid="erp-form-leave-stay"
          @click="controller.stayOnPage()"
        >
          Wróć do formularza
        </Button>
        <Button
          type="button"
          variant="outline"
          :class="[
            EOD_OUTLINE_BUTTON_CLASS,
            'text-eod-status-rejected-foreground hover:text-eod-status-rejected-foreground',
          ]"
          data-testid="erp-form-leave-confirm"
          @click="controller.confirmLeave()"
        >
          Porzuć zmiany
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
