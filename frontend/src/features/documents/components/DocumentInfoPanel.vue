<script setup lang="ts">
import { computed, useId } from 'vue'

import { Badge } from '@/components/ui/badge'

import { DOCUMENT_SUBTYPE_LABELS, DOCUMENT_TYPE_LABELS, PARTY_ROLE_LABELS } from '../constants'
import {
  DOCUMENT_DIVIDER_CLASS,
  DOCUMENT_EMPTY_CLASS,
  DOCUMENT_FIELD_LABEL_CLASS,
  DOCUMENT_FIELD_VALUE_CLASS,
} from '../styles'
import type { DocumentDetails } from '../types'
import {
  formatDateLong,
  formatDateTimeLong,
  formatNip,
  getOrganizationBadge,
} from '../utils/format'

const props = defineProps<{ document: DocumentDetails }>()

const descriptionId = useId()
const partiesId = useId()

const fields = computed(() => {
  const { document } = props
  return [
    { label: 'Rodzaj dokumentu', value: DOCUMENT_TYPE_LABELS[document.type] },
    { label: 'Podtyp', value: document.subtype ? DOCUMENT_SUBTYPE_LABELS[document.subtype] : '—' },
    { label: 'Data rejestracji', value: formatDateTimeLong(document.registeredDateTime) },
    { label: 'Numer dokumentu', value: document.number },
    { label: 'Numer archiwalny', value: document.archiveNumber ?? '—' },
    {
      label: 'Odbiorca (w firmie)',
      value:
        [document.recipient?.name, document.recipient?.department].filter(Boolean).join(', ') ||
        '—',
    },
    ...(document.externalNumber
      ? [{ label: 'Numer wystawcy', value: document.externalNumber }]
      : []),
    ...(document.documentDate
      ? [{ label: 'Data wystawienia', value: formatDateLong(document.documentDate) }]
      : []),
  ]
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="field in fields" :key="field.label" class="flex min-w-0 flex-col gap-1">
        <dt :class="DOCUMENT_FIELD_LABEL_CLASS">{{ field.label }}</dt>
        <dd :class="DOCUMENT_FIELD_VALUE_CLASS">{{ field.value }}</dd>
      </div>
    </dl>

    <div :class="DOCUMENT_DIVIDER_CLASS" role="none" />

    <section :aria-labelledby="descriptionId" class="flex flex-col gap-1.5">
      <h3 :id="descriptionId" :class="DOCUMENT_FIELD_LABEL_CLASS">Opis</h3>
      <p
        class="text-[13px] leading-4 break-words whitespace-pre-line text-eod-foreground"
        data-testid="document-description"
      >
        {{ document.description }}
      </p>
    </section>

    <div :class="DOCUMENT_DIVIDER_CLASS" role="none" />

    <section :aria-labelledby="partiesId" class="flex flex-col gap-2.5">
      <h3 :id="partiesId" :class="DOCUMENT_FIELD_LABEL_CLASS">Kontrahenci</h3>
      <ul
        v-if="document.parties.length > 0"
        class="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2"
      >
        <li
          v-for="party in document.parties"
          :key="party.role"
          class="flex min-w-0 items-center gap-2.5"
          data-testid="document-party"
        >
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-(--eod-radius-sm) bg-eod-violet text-xs leading-[15px] font-bold text-eod-violet-foreground"
            aria-hidden="true"
          >
            {{ getOrganizationBadge(party.name) }}
          </span>
          <div class="flex min-w-0 flex-col gap-0.5">
            <span class="truncate text-[13px] leading-4 font-semibold text-eod-foreground">
              {{ party.name }}
            </span>
            <span v-if="party.nip" class="text-[11px] leading-[13px] text-eod-muted-foreground">
              NIP {{ formatNip(party.nip) }}
            </span>
          </div>
          <div class="flex-1" />
          <Badge
            class="h-auto shrink-0 rounded-full bg-eod-neutral px-2.5 py-[5px] text-xs leading-[15px] font-semibold text-eod-neutral-foreground"
          >
            {{ PARTY_ROLE_LABELS[party.role] }}
          </Badge>
        </li>
      </ul>
      <p v-else :class="DOCUMENT_EMPTY_CLASS">Brak kontrahentów.</p>
    </section>
  </div>
</template>
