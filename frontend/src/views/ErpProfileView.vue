<script setup lang="ts">
import { computed } from 'vue'

import {
  ERP_COLUMN_CLASS,
  erpRequestFormRoute,
  ERP_TWO_COLUMN_CLASS,
  ErpEmptyText,
  ErpErrorState,
  ErpFieldGrid,
  ErpList,
  ErpListItem,
  ErpPage,
  ErpPageHeader,
  ErpPageSkeleton,
  ErpSectionCard,
} from '@/features/erp-portal'
import { toProfileViewModel, useErpProfileQuery } from '@/features/erp-portal/profile'

/*
 * Imię, nazwisko i e-mail pochodzą z kartoteki kadrowej ERP (dane profilu), a nie z konta
 * Fluxis EOD (`useCurrentUser`) – to kartoteka jest źródłem prawdy dla danych osobowych
 * i może różnić się od danych logowania.
 */
const { data, isPending, isError, refetch } = useErpProfileQuery()

const view = computed(() => (data.value ? toProfileViewModel(data.value) : undefined))

// Zmiany danych wymagają wniosku – akcje prowadzą do formularza właściwego rodzaju.
const routes = {
  personalData: erpRequestFormRoute('personal-data'),
  emergencyContact: erpRequestFormRoute('emergency-contact'),
  familyMember: erpRequestFormRoute('family-member'),
}
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      title="Moje dane"
      subtitle="Twoje dane osobowe i kadrowe. Zmiany wymagają złożenia wniosku."
      action-label="Zmień dane"
      :action-to="routes.personalData"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie danych"
      :kpis="false"
      data-testid="erp-profile-loading"
    />

    <ErpErrorState
      v-else-if="isError && !view"
      message="Nie udało się wczytać Twoich danych."
      @retry="refetch()"
    />

    <div v-else-if="view" :class="ERP_TWO_COLUMN_CLASS">
      <div :class="ERP_COLUMN_CLASS">
        <ErpSectionCard
          title="Dane osobowe"
          action-label="Zmień dane"
          :action-to="routes.personalData"
          data-testid="erp-profile-personal"
        >
          <ErpFieldGrid :fields="view.personal" />
        </ErpSectionCard>

        <ErpSectionCard title="Dane kadrowe" data-testid="erp-profile-employment">
          <ErpFieldGrid :fields="view.employment" />
        </ErpSectionCard>
      </div>

      <div :class="ERP_COLUMN_CLASS">
        <ErpSectionCard
          title="Kontakt awaryjny"
          :action-label="view.emergencyContact ? 'Zmień' : 'Dodaj'"
          :action-to="routes.emergencyContact"
          data-testid="erp-profile-emergency"
        >
          <ErpList v-if="view.emergencyContact">
            <ErpListItem
              :title="view.emergencyContact.title"
              :meta="view.emergencyContact.meta"
              :tone="view.emergencyContact.tone"
              :status="view.emergencyContact.status"
              :status-tone="view.emergencyContact.statusTone"
            />
          </ErpList>
          <ErpEmptyText v-else text="Nie podano kontaktu awaryjnego." />
        </ErpSectionCard>

        <ErpSectionCard
          title="Członkowie rodziny"
          action-label="Dodaj"
          :action-to="routes.familyMember"
          data-testid="erp-profile-family"
        >
          <ErpList v-if="view.familyMembers.length > 0">
            <ErpListItem
              v-for="member in view.familyMembers"
              :key="member.id"
              :title="member.title"
              :meta="member.meta"
              :tone="member.tone"
            />
          </ErpList>
          <ErpEmptyText v-else text="Nie zgłoszono członków rodziny." />
        </ErpSectionCard>
      </div>
    </div>
  </ErpPage>
</template>
