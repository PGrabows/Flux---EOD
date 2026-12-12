<script setup lang="ts">
import { computed, nextTick, useId, useTemplateRef } from 'vue'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { ErpFormOption } from '../types'

defineOptions({ inheritAttrs: false })

/**
 * Pole „chipsy” (Figma: IdeaBox – „Osoby i zespoły…”, Alert BHP – „Kto brał udział…”): wybrane
 * pozycje jako chipy z przyciskiem „×” oraz przycisk „+ Dodaj …” otwierający listę pozostałych
 * opcji. Wartość – lista `value` w kolejności dodania. `id` i atrybuty aria (`aria-invalid`,
 * `aria-describedby`) trafiają na przycisk dodawania (fokus pierwszego błędu); nazwa
 * przycisku = etykieta pola (`labelledby`) + „Dodaj …”. `locked` – pozycje bez „×” (np.
 * zgłaszający). Po usunięciu chipa fokus przechodzi na sąsiedni „×” albo „+ Dodaj …”.
 * Lista niemodalna – nie blokuje strony (pierwsze kliknięcie poza nią działa).
 */
const props = withDefaults(
  defineProps<{
    id?: string
    modelValue: readonly string[]
    options: readonly ErpFormOption[]
    /** Etykieta przycisku dodawania, np. „Dodaj osobę lub zespół”. */
    addLabel: string
    /** `id` etykiety pola (`ErpFormField` – `labelId`) – część nazwy przycisku dodawania. */
    labelledby?: string
    locked?: readonly string[]
    disabled?: boolean
  }>(),
  { id: undefined, labelledby: undefined, locked: () => [], disabled: false },
)

const emit = defineEmits<{ 'update:modelValue': [value: string[]]; blur: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const addTextId = useId()

const labels = computed(() => new Map(props.options.map((option) => [option.value, option.label])))
const selected = computed(() =>
  props.modelValue.map((value) => ({ value, label: labels.value.get(value) ?? value })),
)
const available = computed(() =>
  props.options.filter((option) => !props.modelValue.includes(option.value)),
)

function add(value: string) {
  emit('update:modelValue', [...props.modelValue, value])
}

const removeButtons = () =>
  Array.from(root.value?.querySelectorAll<HTMLElement>('[data-chip-remove]') ?? [])

async function remove(value: string) {
  const index = removeButtons().findIndex((button) => button.dataset.chipRemove === value)
  emit(
    'update:modelValue',
    props.modelValue.filter((item) => item !== value),
  )
  emit('blur')
  // Fokus nie może zniknąć razem z przyciskiem: następny „×”, poprzedni, a gdy brak – „+ Dodaj”.
  await nextTick()
  const remaining = removeButtons()
  const next =
    remaining[Math.min(Math.max(index, 0), remaining.length - 1)] ??
    root.value?.querySelector<HTMLElement>('[data-testid="erp-form-chips-add"]')
  next?.focus()
}

function onOpenChange(open: boolean) {
  if (!open) emit('blur')
}
</script>

<template>
  <div
    ref="root"
    class="flex min-h-10 flex-wrap items-center gap-2 rounded-(--eod-radius-sm) border border-eod-border bg-eod-surface px-[13px] py-2"
    :class="$attrs['aria-invalid'] === 'true' && 'border-destructive ring-3 ring-destructive/20'"
    data-testid="erp-form-chips"
  >
    <ul v-if="selected.length" class="contents">
      <li
        v-for="item in selected"
        :key="item.value"
        class="flex items-center gap-1.5 rounded-full border border-eod-primary-soft-border bg-eod-primary-soft py-[5px] pr-2.5 pl-3 text-eod-primary-text"
        data-testid="erp-form-chip"
      >
        <span class="text-xs leading-[15px] font-semibold">{{ item.label }}</span>
        <!-- Cel kliknięcia 24×24 px (WCAG 2.5.8) – niewidoczne rozszerzenie `after:` wokół 16 px. -->
        <button
          v-if="!locked.includes(item.value)"
          type="button"
          class="relative -my-1 flex size-4 cursor-pointer items-center justify-center rounded-full text-sm leading-4 font-medium outline-none after:absolute after:-inset-1 after:content-[''] hover:bg-eod-primary-soft-strong focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed"
          :aria-label="`Usuń: ${item.label}`"
          :disabled="disabled"
          :data-chip-remove="item.value"
          @click="remove(item.value)"
        >
          <span aria-hidden="true">×</span>
        </button>
      </li>
    </ul>

    <DropdownMenu :modal="false" @update:open="onOpenChange">
      <DropdownMenuTrigger as-child :disabled="disabled || available.length === 0">
        <button
          :id="id"
          v-bind="$attrs"
          type="button"
          :aria-labelledby="labelledby ? `${labelledby} ${addTextId}` : undefined"
          class="cursor-pointer rounded-full border border-eod-border bg-eod-surface px-3 py-[5px] text-xs leading-[15px] font-semibold text-eod-muted-foreground outline-none hover:bg-eod-input focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          data-testid="erp-form-chips-add"
        >
          <span aria-hidden="true">+ </span><span :id="addTextId">{{ addLabel }}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        class="w-auto min-w-56 rounded-(--eod-radius-sm) border border-eod-border bg-eod-surface p-1 text-eod-foreground ring-0"
      >
        <DropdownMenuItem
          v-for="option in available"
          :key="option.value"
          class="rounded-(--eod-radius-xs) py-2 pl-2.5 text-[13px] leading-4 focus:bg-eod-neutral"
          @select="add(option.value)"
        >
          {{ option.label }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
