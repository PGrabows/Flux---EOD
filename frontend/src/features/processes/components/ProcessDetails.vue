<script setup lang="ts">
import { CheckIcon } from '@lucide/vue'
import { computed, useId } from 'vue'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import {
  PROCESS_CARD_SUBTITLE_CLASS,
  PROCESS_CARD_TITLE_CLASS,
  PROCESS_PILL_CLASS,
  PROCESS_PILL_TONE_CLASSES,
} from '../styles'
import type { Process } from '../types'
import { formatProcessDate, formatStepCount, formatStepSla } from '../utils/format'

const props = defineProps<{ process: Process }>()

const updatedAt = computed(() => formatProcessDate(props.process.updatedAt))

const overviewTitleId = useId()
const stepsTitleId = useId()
const conditionsTitleId = useId()
const thresholdsTitleId = useId()

const CARD_CLASS = cn(EOD_CARD_CLASS, 'flex flex-col gap-3.5 p-[22px]')
</script>

<template>
  <!-- Kontener: układ dolnych kart zależy od szerokości kolumny, nie okna. -->
  <div class="@container flex min-w-0 flex-1 flex-col gap-6" data-testid="process-details">
    <section :class="CARD_CLASS" :aria-labelledby="overviewTitleId">
      <div class="flex flex-col gap-1">
        <h2 :id="overviewTitleId" class="text-lg leading-[22px] font-semibold text-eod-foreground">
          Proces akceptacji: {{ process.name }}
        </h2>
        <p :class="PROCESS_CARD_SUBTITLE_CLASS">Dotyczy: {{ process.appliesTo.join(', ') }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Badge :class="[PROCESS_PILL_CLASS, PROCESS_PILL_TONE_CLASSES.brand]">
          Wersja {{ process.version }}
        </Badge>
        <Badge :class="[PROCESS_PILL_CLASS, PROCESS_PILL_TONE_CLASSES.neutral]">
          Właściciel: {{ process.owner }}
        </Badge>
        <Badge :class="[PROCESS_PILL_CLASS, PROCESS_PILL_TONE_CLASSES.neutral]">
          Zmieniono <time :datetime="process.updatedAt">{{ updatedAt }}</time>
        </Badge>
      </div>
    </section>

    <section :class="CARD_CLASS" :aria-labelledby="stepsTitleId">
      <div class="flex flex-col gap-1">
        <h3 :id="stepsTitleId" :class="PROCESS_CARD_TITLE_CLASS">Przebieg akceptacji</h3>
        <p :class="PROCESS_CARD_SUBTITLE_CLASS">
          {{ formatStepCount(process.steps.length) }} — dokument przechodzi je po kolei
        </p>
      </div>
      <ol class="flex flex-col divide-y divide-eod-border">
        <li
          v-for="(step, index) in process.steps"
          :key="`${index}-${step.name}`"
          class="flex flex-wrap items-center gap-x-3.5 gap-y-2 py-3 first:pt-0 last:pb-0"
          data-testid="process-step"
        >
          <span
            class="flex size-7 shrink-0 items-center justify-center rounded-full bg-eod-primary-soft text-xs leading-[15px] font-semibold text-eod-primary-text"
            aria-hidden="true"
          >
            {{ index + 1 }}
          </span>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="text-[13px] leading-4 font-semibold text-eod-foreground">
              <span class="sr-only">Etap {{ index + 1 }}: </span>{{ step.name }}
            </span>
            <span class="text-xs leading-4 text-eod-muted-foreground">{{ step.role }}</span>
          </div>
          <Badge
            v-if="step.condition"
            :class="[PROCESS_PILL_CLASS, PROCESS_PILL_TONE_CLASSES.warning]"
          >
            <span class="sr-only">Warunek: </span>{{ step.condition }}
          </Badge>
          <span
            class="w-[90px] shrink-0 text-right text-xs leading-4 font-medium text-eod-muted-foreground"
          >
            <template v-if="step.slaDays === null">
              <span aria-hidden="true">—</span><span class="sr-only">Bez terminu</span>
            </template>
            <template v-else>{{ formatStepSla(step.slaDays) }}</template>
          </span>
        </li>
      </ol>
    </section>

    <div class="flex flex-col gap-6 @2xl:flex-row @2xl:items-start">
      <section :class="cn(CARD_CLASS, 'min-w-0 flex-1')" :aria-labelledby="conditionsTitleId">
        <div class="flex flex-col gap-1">
          <h3 :id="conditionsTitleId" :class="PROCESS_CARD_TITLE_CLASS">Warunki dla dokumentu</h3>
          <p :class="PROCESS_CARD_SUBTITLE_CLASS">
            Co musi być spełnione, aby dokument przeszedł proces
          </p>
        </div>
        <p v-if="process.conditions.length === 0" :class="PROCESS_CARD_SUBTITLE_CLASS">
          Brak dodatkowych warunków
        </p>
        <ul v-else class="flex flex-col gap-2.5">
          <li
            v-for="(condition, index) in process.conditions"
            :key="index"
            class="flex items-start gap-2.5"
            data-testid="process-condition"
          >
            <span
              class="flex size-5 shrink-0 items-center justify-center rounded-full bg-eod-status-approved text-eod-status-approved-foreground"
              aria-hidden="true"
            >
              <CheckIcon class="size-3" :stroke-width="3" />
            </span>
            <span class="text-[13px] leading-5 text-eod-foreground">{{ condition }}</span>
          </li>
        </ul>
      </section>

      <section
        :class="cn(CARD_CLASS, '@2xl:w-[300px] @2xl:shrink-0')"
        :aria-labelledby="thresholdsTitleId"
      >
        <div class="flex flex-col gap-1">
          <h3 :id="thresholdsTitleId" :class="PROCESS_CARD_TITLE_CLASS">Progi akceptacji</h3>
          <p :class="PROCESS_CARD_SUBTITLE_CLASS">{{ process.thresholds.basis }}</p>
        </div>
        <p v-if="process.thresholds.entries.length === 0" :class="PROCESS_CARD_SUBTITLE_CLASS">
          Brak progów kwotowych
        </p>
        <ul v-else class="flex flex-col divide-y divide-eod-border">
          <li
            v-for="(entry, index) in process.thresholds.entries"
            :key="index"
            class="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0"
            data-testid="process-threshold"
          >
            <span class="text-[13px] leading-4 font-semibold text-eod-foreground">
              {{ entry.range }}
            </span>
            <span class="text-xs leading-4 text-eod-muted-foreground">{{ entry.approvers }}</span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
