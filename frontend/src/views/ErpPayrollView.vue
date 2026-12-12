<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { toast } from 'vue-sonner'

import { Button } from '@/components/ui/button'
import {
  ERP_COLUMN_CLASS,
  erpRequestFormRoute,
  ERP_TWO_COLUMN_CLASS,
  ErpEmptyText,
  ErpErrorState,
  ErpKpiGrid,
  ErpList,
  ErpListItem,
  ErpPage,
  ErpPageHeader,
  ErpPageSkeleton,
  ErpSectionCard,
} from '@/features/erp-portal'
import {
  PayrollBreakdownCard,
  PayrollPdfButton,
  PayslipTable,
  toPayrollViewModel,
  useErpPayrollQuery,
} from '@/features/erp-portal/payroll'
import { EOD_LINK_CLASS, EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

/** Ile ostatnich pasków widać przed rozwinięciem „Wszystkie”. */
const PAYSLIP_PREVIEW_COUNT = 5

// „Zaświadczenie o zarobkach” – formularz zaświadczenia z wariantem „zarobki”.
const salaryCertificateRoute = erpRequestFormRoute('certificate', { variant: 'salary' })

const { data, isPending, isError, refetch } = useErpPayrollQuery()

const view = computed(() => (data.value ? toPayrollViewModel(data.value) : undefined))

const showAllPayslips = ref(false)
const payslipTableId = useId()
const visiblePayslips = computed(() => {
  const rows = view.value?.payslips ?? []
  return showAllPayslips.value ? rows : rows.slice(0, PAYSLIP_PREVIEW_COUNT)
})
const hasMorePayslips = computed(() => (view.value?.payslips.length ?? 0) > PAYSLIP_PREVIEW_COUNT)

/** Okres w „Składzie wynagrodzenia”; brak wyboru – ostatnia wypłata. */
const selectedPeriod = ref<string>()
const breakdownPeriod = computed({
  get: () => selectedPeriod.value ?? view.value?.defaultPeriod,
  set: (period) => {
    selectedPeriod.value = period
  },
})

// TODO(ERP API): pobieranie PDF (pasek, PIT-11) z autoryzowanego endpointu serwera.
function downloadPdf(documentName: string) {
  toast.info('Pobieranie PDF będzie dostępne wkrótce.', { description: documentName })
}
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      title="Wynagrodzenia"
      subtitle="Paski wypłat, składniki wynagrodzenia i dokumenty podatkowe."
      action-label="Zaświadczenie o zarobkach"
      :action-to="salaryCertificateRoute"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie wynagrodzeń"
      data-testid="erp-payroll-loading"
    />

    <!-- Błąd odświeżenia przy istniejących danych nie chowa widoku. -->
    <ErpErrorState
      v-else-if="isError && !view"
      message="Nie udało się wczytać wynagrodzeń."
      @retry="refetch()"
    />

    <template v-else-if="view">
      <ErpKpiGrid :items="view.kpis" label="Podsumowanie wynagrodzeń" />

      <div :class="ERP_TWO_COLUMN_CLASS">
        <div :class="ERP_COLUMN_CLASS">
          <ErpSectionCard title="Paski wypłat" data-testid="erp-payroll-payslips">
            <template v-if="hasMorePayslips" #header-aside>
              <button
                type="button"
                :class="[EOD_LINK_CLASS, 'shrink-0 cursor-pointer whitespace-nowrap']"
                :aria-expanded="showAllPayslips"
                :aria-controls="payslipTableId"
                data-testid="erp-payroll-toggle-payslips"
                @click="showAllPayslips = !showAllPayslips"
              >
                <template v-if="showAllPayslips">Pokaż mniej</template>
                <template v-else>Wszystkie <span aria-hidden="true">→</span></template>
              </button>
            </template>
            <PayslipTable
              v-if="view.payslips.length > 0"
              :id="payslipTableId"
              :rows="visiblePayslips"
              :currency="view.currency"
              @download="(row) => downloadPdf(`Pasek wypłaty – ${row.periodLabel}`)"
            />
            <ErpEmptyText v-else text="Brak pasków wypłat." />
          </ErpSectionCard>

          <ErpSectionCard title="Dokumenty podatkowe" data-testid="erp-payroll-tax-documents">
            <ErpList v-if="view.taxDocuments.length > 0">
              <ErpListItem
                v-for="item in view.taxDocuments"
                :key="item.id"
                :title="item.title"
                :meta="item.meta"
              >
                <template #aside>
                  <PayrollPdfButton :document-name="item.title" @click="downloadPdf(item.title)" />
                </template>
              </ErpListItem>
            </ErpList>
            <ErpEmptyText v-else text="Brak dokumentów podatkowych." />
          </ErpSectionCard>
        </div>

        <div :class="ERP_COLUMN_CLASS">
          <PayrollBreakdownCard v-model:period="breakdownPeriod" :breakdowns="view.breakdowns" />

          <ErpSectionCard title="Potrzebujesz zaświadczenia?" data-testid="erp-payroll-certificate">
            <p class="text-xs leading-[15px] text-eod-muted-foreground">
              Zaświadczenie o zatrudnieniu lub zarobkach przygotuje dział HR, zwykle w ciągu 2 dni.
            </p>
            <Button
              as-child
              variant="outline"
              :class="[EOD_OUTLINE_BUTTON_CLASS, 'self-start px-3.5 py-[11px]']"
            >
              <RouterLink :to="salaryCertificateRoute" data-testid="erp-payroll-certificate-action">
                Złóż wniosek
              </RouterLink>
            </Button>
          </ErpSectionCard>
        </div>
      </div>
    </template>
  </ErpPage>
</template>
