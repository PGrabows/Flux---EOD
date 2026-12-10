<script setup lang="ts">
import { computed } from 'vue'
import { toast } from 'vue-sonner'

import {
  ERP_REQUEST_FORM_ROUTES,
  ErpErrorState,
  ErpPage,
  ErpPageHeader,
  ErpPageSkeleton,
} from '@/features/erp-portal'
import {
  RequestsListPanel,
  type RequestRow,
  toRequestRows,
  useErpRequestsQuery,
} from '@/features/erp-portal/requests'

const { data, isPending, isError, refetch } = useErpRequestsQuery()

const rows = computed(() => (data.value ? toRequestRows(data.value) : undefined))

// TODO(ERP): widok szczegółów wniosku (trasa `erp-request-details`) – na razie komunikat.
function onDetails(request: RequestRow) {
  toast.info(`Szczegóły wniosku ${request.number} będą dostępne wkrótce.`)
}
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      title="Wnioski"
      subtitle="Składaj wnioski i formularze oraz śledź ich status w jednym miejscu."
      action-label="Nowy wniosek"
      :action-to="ERP_REQUEST_FORM_ROUTES.generic"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie listy wniosków"
      :kpis="false"
      layout="single"
      data-testid="erp-requests-loading"
    />

    <!-- Błąd odświeżenia przy istniejących danych nie chowa listy. -->
    <ErpErrorState
      v-else-if="isError && !rows"
      message="Nie udało się wczytać wniosków."
      @retry="refetch()"
    />

    <RequestsListPanel v-else-if="rows" :requests="rows" @details="onDetails" />
  </ErpPage>
</template>
