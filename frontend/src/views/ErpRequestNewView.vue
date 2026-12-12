<script setup lang="ts">
import {
  ERP_REQUESTS_ROUTE,
  ErpErrorState,
  ErpPage,
  ErpPageHeader,
  ErpPageSkeleton,
} from '@/features/erp-portal'
import {
  RequestCatalogPanel,
  useErpRequestCatalogQuery,
} from '@/features/erp-portal/request-catalog'

const { data, isPending, isError, refetch } = useErpRequestCatalogQuery()
</script>

<template>
  <ErpPage>
    <ErpPageHeader
      title="Nowy wniosek"
      subtitle="Wybierz rodzaj wniosku lub formularza, który chcesz wypełnić."
      back-label="Wnioski"
      :back-to="ERP_REQUESTS_ROUTE"
    />

    <ErpPageSkeleton
      v-if="isPending"
      label="Wczytywanie rodzajów wniosków"
      :kpis="false"
      layout="cards"
      data-testid="erp-request-new-loading"
    />

    <!-- Błąd odświeżenia przy istniejących danych nie chowa katalogu. -->
    <ErpErrorState
      v-else-if="isError && !data"
      message="Nie udało się wczytać rodzajów wniosków."
      @retry="refetch()"
    />

    <RequestCatalogPanel v-else-if="data" :items="data.items" />
  </ErpPage>
</template>
