import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount, type VueWrapper } from '@vue/test-utils'
import { expect, vi } from 'vitest'

import ErpPortalLayout from '@/layouts/ErpPortalLayout.vue'
import { createTestRouter } from '@/test/router'

import type { ErpRequestFormType } from '../../request-form-types'
import ErpFormSelect from '../components/ErpFormSelect.vue'

/*
 * Wspólne pomocniki testów formularzy wniosków: montowanie całej strony (layout portalu
 * z RouterView – działają guardy `onBeforeRouteLeave/Update`) i wyszukiwanie pól.
 */

export type ErpFormWrapper = VueWrapper

/**
 * Montuje formularz `type` w layoucie portalu i czeka na wczytanie danych (`readySelector`).
 * Wrapper trzeba odmontować w `afterEach` (testy trzymają go w zmiennej modułu).
 */
export async function mountForm(
  type: ErpRequestFormType,
  readySelector: string,
  /** Wcześniejszy wpis historii (np. katalog – test „Wstecz”). */
  previousPath?: string,
) {
  const formPath = `/erp-portal/requests/new/${type}`
  const router = await createTestRouter(previousPath ?? formPath)
  if (previousPath) await router.push(formPath)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = mount(ErpPortalLayout, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  })
  await vi.waitFor(() => expect(wrapper.find(readySelector).exists()).toBe(true))
  return { wrapper, router, queryClient }
}

/** Lista wyboru po atrybucie `name` (trafia na przycisk listy – `inheritAttrs: false`). */
export function selectByName(wrapper: ErpFormWrapper, name: string) {
  const select = wrapper
    .findAllComponents(ErpFormSelect)
    .find((component) => component.vm.$attrs.name === name)
  if (!select) throw new Error(`Brak listy ${name}`)
  return select
}

/** Komunikat błędu pola o etykiecie zaczynającej się od `label`. */
export function errorOf(wrapper: ErpFormWrapper, label: string) {
  return wrapper
    .findAll('[data-testid="erp-form-field"]')
    .find((field) => field.get('label').text().startsWith(label))
    ?.find('[data-testid="erp-form-error"]')
}

/** Zdarzenie `beforeunload` (anulowalne) – `defaultPrevented` = przeglądarka zapyta. */
export function dispatchBeforeUnload() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event
}
