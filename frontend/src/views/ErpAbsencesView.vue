<script setup lang="ts">
import { computed } from 'vue'

import {
  ERP_COLUMN_CLASS,
  ERP_REQUEST_FORM_ROUTES,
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
  AbsenceCalendar,
  toAbsencesViewModel,
  useErpAbsencesQuery,
} from '@/features/erp-portal/absences'

const { data, isPending, isError, refetch } = useErpAbsencesQuery()

const view = computed(() => (data.value ? toAbsencesViewModel(data.value) : undefined))
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      title="Nieobecności"
      subtitle="Saldo urlopów, zaplanowane nieobecności i historia."
      action-label="Wniosek urlopowy"
      :action-to="ERP_REQUEST_FORM_ROUTES.leave"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie nieobecności"
      data-testid="erp-absences-loading"
    />

    <!-- Błąd odświeżenia przy istniejących danych nie chowa widoku. -->
    <ErpErrorState
      v-else-if="isError && !view"
      message="Nie udało się wczytać nieobecności."
      @retry="refetch()"
    />

    <template v-else-if="view && data">
      <ErpKpiGrid :items="view.kpis" label="Podsumowanie urlopów" />

      <div :class="ERP_TWO_COLUMN_CLASS">
        <div :class="ERP_COLUMN_CLASS">
          <AbsenceCalendar :data="data" :initial-month="view.initialMonth" />

          <!-- TODO(ERP): pełna historia nieobecności – na razie link do listy wniosków. -->
          <ErpSectionCard
            :title="`Historia nieobecności ${view.year}`"
            action-label="Zobacz wszystkie"
            :action-to="{ name: 'erp-requests' }"
            data-testid="erp-absences-history"
          >
            <ErpList v-if="view.history.length > 0">
              <ErpListItem
                v-for="item in view.history"
                :key="item.id"
                :title="item.title"
                :meta="item.meta"
                :tone="item.tone"
                :status="item.status"
                :status-tone="item.statusTone"
              />
            </ErpList>
            <ErpEmptyText v-else :text="`Brak nieobecności w ${view.year} roku.`" />
          </ErpSectionCard>
        </div>

        <div :class="ERP_COLUMN_CLASS">
          <ErpSectionCard title="Zaplanowane nieobecności" data-testid="erp-absences-planned">
            <ErpList v-if="view.planned.length > 0">
              <ErpListItem
                v-for="item in view.planned"
                :key="item.id"
                :title="item.title"
                :meta="item.meta"
                :tone="item.tone"
                :status="item.status"
                :status-tone="item.statusTone"
              />
            </ErpList>
            <ErpEmptyText v-else text="Brak zaplanowanych nieobecności." />
          </ErpSectionCard>

          <ErpSectionCard title="Najbliższe dni wolne" data-testid="erp-absences-holidays">
            <ErpList v-if="view.upcomingHolidays.length > 0">
              <ErpListItem
                v-for="item in view.upcomingHolidays"
                :key="item.id"
                :title="item.title"
                :meta="item.meta"
                :tone="item.tone"
              />
            </ErpList>
            <ErpEmptyText v-else text="Brak dni wolnych w najbliższym czasie." />
          </ErpSectionCard>
        </div>
      </div>
    </template>
  </ErpPage>
</template>
