<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'

import {
  ERP_COLUMN_CLASS,
  ERP_REQUEST_FORM_ROUTES,
  ERP_TWO_COLUMN_CLASS,
  ErpEmptyText,
  ErpErrorState,
  ErpKpiGrid,
  ErpPage,
  ErpPageHeader,
  ErpPageSkeleton,
  ErpSectionCard,
  ErpWorkWeekCard,
} from '@/features/erp-portal'
import {
  WorkTimeMonthSummaryCard,
  WorkTimeTimesheetTable,
  getWorkTimeCsvFileName,
  toWorkTimeCsv,
  toWorkTimeViewModel,
  useErpWorkTimeQuery,
} from '@/features/erp-portal/work-time'
import { downloadTextFile } from '@/lib/download'

/** Kotwica tabeli ewidencji – cel linku „Szczegóły →” z karty tygodnia. */
const TIMESHEET_ID = 'ewidencja'

const route = useRoute()
const { data, isPending, isError, refetch } = useErpWorkTimeQuery()

const view = computed(() => (data.value ? toWorkTimeViewModel(data.value) : undefined))

/** „Pobierz zestawienie” – CSV z bieżących danych (po stronie klienta). */
function downloadTimesheet() {
  if (!data.value) return
  // TODO(ERP API): gdy powstanie endpoint eksportu (CSV/PDF z podpisem) – pobierać z serwera.
  downloadTextFile(toWorkTimeCsv(data.value), getWorkTimeCsvFileName(data.value.month))
}

/*
 * Przewinięcie do `#ewidencja` (link „Szczegóły →”) robi `scrollBehavior` routera; tu tylko
 * fokus na karcie tabeli (czytniki ekranu i klawiatura zaczynają od niej). Fokus przewija też
 * do karty, gdy przy pierwszym wejściu dane wczytały się dopiero po nawigacji.
 */
watch(
  () => [route.hash, view.value !== undefined] as const,
  async ([hash, ready]) => {
    if (hash !== `#${TIMESHEET_ID}` || !ready) return
    await nextTick()
    document.getElementById(TIMESHEET_ID)?.focus()
  },
  { immediate: true },
)
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      title="Czas pracy"
      subtitle="Ewidencja czasu pracy, wymiar i rozliczenie miesiąca."
      action-label="Zgłoś korektę"
      :action-to="ERP_REQUEST_FORM_ROUTES['work-time-correction']"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie czasu pracy"
      data-testid="erp-work-time-loading"
    />

    <!-- Błąd odświeżenia przy istniejących danych nie chowa widoku. -->
    <ErpErrorState
      v-else-if="isError && !view"
      message="Nie udało się wczytać ewidencji czasu pracy."
      @retry="refetch()"
    />

    <template v-else-if="view">
      <ErpKpiGrid :items="view.kpis" label="Podsumowanie czasu pracy" />

      <div :class="ERP_TWO_COLUMN_CLASS">
        <div :class="ERP_COLUMN_CLASS">
          <ErpSectionCard
            :id="TIMESHEET_ID"
            :title="view.timesheetTitle"
            :action-label="view.rows.length > 0 ? 'Pobierz zestawienie' : undefined"
            tabindex="-1"
            class="scroll-mt-6 outline-none"
            data-testid="erp-work-time-timesheet"
            @action="downloadTimesheet"
          >
            <WorkTimeTimesheetTable
              v-if="view.rows.length > 0"
              :rows="view.rows"
              :caption="view.timesheetTitle"
            />
            <ErpEmptyText v-else text="Brak wpisów w ewidencji w tym miesiącu." />
          </ErpSectionCard>
        </div>

        <div :class="ERP_COLUMN_CLASS">
          <ErpWorkWeekCard
            :days="view.week.days"
            :norm-minutes="view.week.normMinutes"
            :details-to="{ hash: `#${TIMESHEET_ID}` }"
          />
          <WorkTimeMonthSummaryCard :summary="view.monthSummary" />
        </div>
      </div>
    </template>
  </ErpPage>
</template>
