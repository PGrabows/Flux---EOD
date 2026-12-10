<script setup lang="ts">
import { ArrowRightIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { ErpBadge, ErpIconTile, ErpStatusBadge } from '../../components/ui'
import { REQUEST_LIST_COLUMNS } from '../constants'
import type { RequestRow } from '../types'

defineProps<{ request: RequestRow }>()

const emit = defineEmits<{ details: [request: RequestRow] }>()
</script>

<template>
  <li
    class="flex h-[72px] items-center gap-4 rounded-(--eod-radius-md) border border-eod-border bg-eod-surface pr-3.5 pl-4 transition-colors focus-within:bg-eod-input hover:bg-eod-input"
    data-testid="request-row"
  >
    <!-- Figma listy „Wnioski”: wszystkie kafelki niebieskie (kolor wg kategorii – tylko Pulpit). -->
    <ErpIconTile size="lg" tone="blue" :class="REQUEST_LIST_COLUMNS.icon" />

    <div :class="[REQUEST_LIST_COLUMNS.request, 'flex min-w-0 flex-col gap-1']">
      <span
        class="truncate text-sm leading-[17px] font-semibold text-eod-foreground"
        :title="request.title"
      >
        {{ request.title }}
      </span>
      <span class="truncate text-[11px] leading-[13px] text-eod-muted-foreground">
        {{ request.number }}
      </span>
    </div>

    <div :class="REQUEST_LIST_COLUMNS.category">
      <ErpBadge size="md" data-testid="request-category">{{ request.categoryLabel }}</ErpBadge>
    </div>

    <div :class="[REQUEST_LIST_COLUMNS.subject, 'flex min-w-0 flex-col gap-1']">
      <span
        class="truncate text-[13px] leading-4 font-semibold text-eod-foreground"
        :title="request.subjectTitle"
      >
        {{ request.subjectTitle }}
      </span>
      <span
        v-if="request.subjectDetail"
        class="truncate text-[11px] leading-[13px] text-eod-muted-foreground"
      >
        {{ request.subjectDetail }}
      </span>
    </div>

    <time
      :datetime="request.updatedAt"
      :class="[REQUEST_LIST_COLUMNS.updatedAt, 'flex flex-col gap-1']"
    >
      <span class="text-[13px] leading-4 font-medium text-eod-foreground">
        {{ request.updatedDate }}
      </span>
      <!-- Separator dla czytników ekranu (linie są osobnymi blokami). -->
      <span class="sr-only">, </span>
      <span class="text-[11px] leading-[13px] text-eod-muted-foreground">
        {{ request.updatedTime }}
      </span>
    </time>

    <div :class="REQUEST_LIST_COLUMNS.status">
      <ErpStatusBadge :status="request.statusLabel" :tone="request.statusTone" size="md" />
    </div>

    <div class="flex-1" />

    <!-- TODO(ERP): trasa szczegółów wniosku – na razie przycisk z komunikatem (widok). -->
    <Button
      type="button"
      variant="outline"
      :class="[EOD_OUTLINE_BUTTON_CLASS, 'pr-3.5 pl-4']"
      :aria-label="`Szczegóły wniosku ${request.number}`"
      data-testid="request-details"
      @click="emit('details', request)"
    >
      Szczegóły
      <ArrowRightIcon class="size-3.5 text-eod-primary-text" aria-hidden="true" />
    </Button>
  </li>
</template>
