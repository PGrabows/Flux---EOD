<script setup lang="ts">
import { computed } from 'vue'

import { navFeatureFlags } from '@/config/features'

import { EOD_LINK_CLASS } from '@/shared/styles/eod'

import {
  DOCUMENT_DIVIDER_CLASS,
  DOCUMENT_EMPTY_CLASS,
  DOCUMENT_FIELD_LABEL_CLASS,
  DOCUMENT_FIELD_VALUE_CLASS,
} from '../styles'
import type { DocumentFinance } from '../types'
import { formatDateLong, formatMoney } from '../utils/format'

const props = defineProps<{ finance: DocumentFinance | null }>()

const EMPTY_VALUE = '—'

// Netto, VAT i brutto celowo bez waluty – Figma pokazuje ją w osobnej kolumnie „Waluta”.
// Kwoty PO i budżetu (osobne wiersze bez kolumny waluty) mają walutę przy kwocie.

const showBudgetLink = navFeatureFlags.budgets

const vatLabel = computed(() =>
  props.finance?.vatRate != null ? `VAT ${props.finance.vatRate}%` : 'VAT',
)

const hasOrderRow = computed(
  () =>
    props.finance !== null &&
    (props.finance.purchaseOrder !== null || props.finance.paymentDueDate !== null),
)

function money(amount: number | null, currency?: string): string {
  return amount === null ? EMPTY_VALUE : formatMoney(amount, currency)
}
</script>

<template>
  <p v-if="finance === null" :class="DOCUMENT_EMPTY_CLASS">
    Ten dokument nie zawiera danych finansowych.
  </p>

  <div v-else class="flex flex-col gap-4">
    <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="flex min-w-0 flex-col gap-1">
        <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Wartość netto</dt>
        <dd :class="DOCUMENT_FIELD_VALUE_CLASS">{{ money(finance.netAmount) }}</dd>
      </div>
      <div class="flex min-w-0 flex-col gap-1">
        <dt :class="DOCUMENT_FIELD_LABEL_CLASS">{{ vatLabel }}</dt>
        <dd :class="DOCUMENT_FIELD_VALUE_CLASS">{{ money(finance.vatAmount) }}</dd>
      </div>
      <div class="flex min-w-0 flex-col gap-1">
        <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Wartość brutto</dt>
        <dd
          class="text-lg leading-[22px] font-bold break-words text-eod-foreground"
          data-testid="finance-gross"
        >
          {{ formatMoney(finance.grossAmount) }}
        </dd>
      </div>
      <div class="flex min-w-0 flex-col gap-1">
        <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Waluta</dt>
        <dd :class="DOCUMENT_FIELD_VALUE_CLASS">{{ finance.currency }}</dd>
      </div>
    </dl>

    <template v-if="hasOrderRow">
      <div :class="DOCUMENT_DIVIDER_CLASS" role="none" />
      <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="finance-order">
        <template v-if="finance.purchaseOrder">
          <div class="flex min-w-0 flex-col gap-1">
            <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Numer PO</dt>
            <dd :class="DOCUMENT_FIELD_VALUE_CLASS">{{ finance.purchaseOrder.code }}</dd>
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Wartość PO</dt>
            <dd :class="DOCUMENT_FIELD_VALUE_CLASS">
              {{ money(finance.purchaseOrder.amount, finance.currency) }}
            </dd>
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Pozostało z PO</dt>
            <dd :class="DOCUMENT_FIELD_VALUE_CLASS">
              {{ money(finance.purchaseOrder.remaining, finance.currency) }}
            </dd>
          </div>
        </template>
        <div v-if="finance.paymentDueDate" class="flex min-w-0 flex-col gap-1">
          <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Termin płatności</dt>
          <dd :class="DOCUMENT_FIELD_VALUE_CLASS">
            <time :datetime="finance.paymentDueDate">
              {{ formatDateLong(finance.paymentDueDate) }}
            </time>
          </dd>
        </div>
      </dl>
    </template>

    <template v-if="finance.budget">
      <div :class="DOCUMENT_DIVIDER_CLASS" role="none" />
      <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="finance-budget">
        <div class="flex min-w-0 flex-col gap-1 sm:col-span-2">
          <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Budżet</dt>
          <dd :class="DOCUMENT_FIELD_VALUE_CLASS">
            {{ [finance.budget.code, finance.budget.name].filter(Boolean).join(' · ') }}
          </dd>
        </div>
        <div
          v-if="finance.budget.remainingAfterPosting !== null"
          class="flex min-w-0 flex-col gap-1"
        >
          <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Pozostało po zaksięgowaniu</dt>
          <dd
            :class="[
              DOCUMENT_FIELD_VALUE_CLASS,
              finance.budget.remainingAfterPosting < 0
                ? 'text-eod-status-rejected-foreground'
                : undefined,
            ]"
            data-testid="finance-budget-remaining"
          >
            {{ formatMoney(finance.budget.remainingAfterPosting, finance.currency) }}
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-1">
          <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Szczegóły budżetu</dt>
          <dd :class="DOCUMENT_FIELD_VALUE_CLASS">
            <RouterLink
              v-if="showBudgetLink"
              :to="{ name: 'budget-details', params: { code: finance.budget.code } }"
              :class="[EOD_LINK_CLASS, 'text-[13px] leading-4']"
              :aria-label="`Zobacz budżet ${finance.budget.code}`"
            >
              Zobacz budżet →
            </RouterLink>
            <template v-else>{{ finance.budget.code }}</template>
          </dd>
        </div>
        <div
          v-if="finance.budget.note"
          class="flex min-w-0 flex-col gap-1 sm:col-span-2 lg:col-span-4"
        >
          <dt :class="DOCUMENT_FIELD_LABEL_CLASS">Uzasadnienie przekroczenia budżetu</dt>
          <dd :class="[DOCUMENT_FIELD_VALUE_CLASS, 'whitespace-pre-line']">
            {{ finance.budget.note }}
          </dd>
        </div>
      </dl>
    </template>
  </div>
</template>
