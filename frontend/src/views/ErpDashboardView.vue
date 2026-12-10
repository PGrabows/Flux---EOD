<script setup lang="ts">
import { computed } from 'vue'

import { useCurrentUser } from '@/features/auth'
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
  ErpWorkWeekCard,
  useErpRouteAccess,
} from '@/features/erp-portal'
import { toDashboardViewModel, useErpDashboardQuery } from '@/features/erp-portal/dashboard'
import type { AppRouteName } from '@/router/types'

const { user } = useCurrentUser()
const { canAccess } = useErpRouteAccess(() => user.value.permissions)

/**
 * Cel linku do zakładki („Zobacz wszystkie”, „Kalendarz”, „Szczegóły”) – tylko gdy użytkownik
 * ma do niej dostęp (jak zakładki w nagłówku); inaczej karta bez akcji.
 */
function tabLink(name: AppRouteName) {
  const to = { name }
  return canAccess(to) ? to : undefined
}
const requestsLink = computed(() => tabLink('erp-requests'))
const absencesLink = computed(() => tabLink('erp-absences'))
const workTimeLink = computed(() => tabLink('erp-work-time'))
const { data, isPending, isError, refetch } = useErpDashboardQuery()

const firstName = computed(() => user.value.fullName.trim().split(/\s+/)[0] ?? '')
const greeting = computed(() =>
  firstName.value ? `Dzień dobry, ${firstName.value}` : 'Dzień dobry',
)

const view = computed(() => (data.value ? toDashboardViewModel(data.value) : undefined))

/** Data z danych (chwila serwera); do czasu wczytania – sam opis. */
const subtitle = computed(() =>
  [view.value?.dateLabel, 'Najnowsze informacje z Twojego konta.'].filter(Boolean).join(' · '),
)
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      :title="greeting"
      :subtitle="subtitle"
      action-label="Nowy wniosek"
      :action-to="ERP_REQUEST_FORM_ROUTES.generic"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie pulpitu"
      data-testid="erp-dashboard-loading"
    />

    <!-- Błąd odświeżenia przy istniejących danych nie chowa pulpitu. -->
    <ErpErrorState
      v-else-if="isError && !view"
      message="Nie udało się wczytać pulpitu."
      @retry="refetch()"
    />

    <template v-else-if="view">
      <ErpKpiGrid :items="view.kpis" label="Podsumowanie" />

      <div :class="ERP_TWO_COLUMN_CLASS">
        <div :class="ERP_COLUMN_CLASS">
          <ErpSectionCard
            title="Ostatnie wnioski"
            :action-label="requestsLink && 'Zobacz wszystkie'"
            :action-to="requestsLink"
            data-testid="erp-dashboard-requests"
          >
            <ErpList v-if="view.recentRequests.length > 0">
              <ErpListItem
                v-for="item in view.recentRequests"
                :key="item.id"
                :title="item.title"
                :meta="item.meta"
                :tone="item.tone"
                :status="item.status"
                :status-tone="item.statusTone"
              />
            </ErpList>
            <ErpEmptyText v-else text="Nie masz jeszcze żadnych wniosków." />
          </ErpSectionCard>

          <ErpSectionCard
            title="Nadchodzące nieobecności"
            :action-label="absencesLink && 'Kalendarz'"
            :action-to="absencesLink"
            data-testid="erp-dashboard-absences"
          >
            <ErpList v-if="view.upcomingAbsences.length > 0">
              <ErpListItem
                v-for="item in view.upcomingAbsences"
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
        </div>

        <div :class="ERP_COLUMN_CLASS">
          <ErpWorkWeekCard
            :days="view.week.days"
            :norm-minutes="view.week.normMinutes"
            :details-to="workTimeLink"
          />

          <ErpSectionCard title="Aktualności i alerty" data-testid="erp-dashboard-news">
            <ErpList v-if="view.news.length > 0">
              <ErpListItem
                v-for="item in view.news"
                :key="item.id"
                :title="item.title"
                :meta="item.meta"
                :tone="item.tone"
              />
            </ErpList>
            <ErpEmptyText v-else text="Brak nowych aktualności." />
          </ErpSectionCard>
        </div>
      </div>
    </template>
  </ErpPage>
</template>
